// Юнит: проверка ID-токена Google и кэш ключей JWKS.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';
import {
  fetchJwks,
  GoogleUnavailable,
  InvalidGoogleToken,
  JwksCache,
  parseMaxAge,
  verifyGoogleIdToken,
} from '../src/google.ts';
import { CLIENT_ID, Clock, FakeJwks, idToken, makeKey } from './helpers.ts';

const key = makeKey('k1');
const other = makeKey('k2');

function setup(keys = [key]) {
  const clock = new Clock();
  const jw = new FakeJwks(keys);
  const cache = new JwksCache({
    url: 'http://jwks.invalid',
    fetcher: jw.fetcher,
    now: clock.now,
    defaultMaxAgeSec: 3600,
    refetchCooldownSec: 60,
    fetchTimeoutMs: 1000,
  });
  const verify = (t: string) => verifyGoogleIdToken(t, cache, { clientId: CLIENT_ID, now: clock.now, clockSkewSec: 60 });
  return { clock, jw, cache, verify };
}

async function rejects(p: Promise<unknown>, re: RegExp) {
  await assert.rejects(p, (e: unknown) => e instanceof InvalidGoogleToken && re.test(e.message));
}

describe('verifyGoogleIdToken', () => {
  it('принимает верный токен и возвращает только sub', async () => {
    const { clock, verify } = setup();
    const claims = await verify(idToken(key, clock.t));
    assert.deepEqual(claims, { sub: '100000000000000000001' });
  });

  it('принимает iss без схемы и aud-массив с нашим Client ID', async () => {
    const { clock, verify } = setup();
    assert.equal((await verify(idToken(key, clock.t, { iss: 'accounts.google.com', aud: ['x', CLIENT_ID] }))).sub.length > 0, true);
  });

  it('отказывает: чужой aud, чужой iss, просрочен, нет sub, iat/nbf в будущем', async () => {
    const { clock, verify } = setup();
    const t = clock.t;
    await rejects(verify(idToken(key, t, { aud: 'other.apps.googleusercontent.com' })), /aud/);
    await rejects(verify(idToken(key, t, { aud: ['a', 'b'] })), /aud/);
    await rejects(verify(idToken(key, t, { iss: 'https://evil.example.com' })), /iss/);
    await rejects(verify(idToken(key, t, { exp: Math.floor(t / 1000) - 61 })), /просрочен/);
    await rejects(verify(idToken(key, t, { exp: 'never' })), /просрочен/);
    await rejects(verify(idToken(key, t, { sub: '' })), /sub/);
    await rejects(verify(idToken(key, t, { sub: 'x'.repeat(256) })), /sub/);
    await rejects(verify(idToken(key, t, { iat: Math.floor(t / 1000) + 3600 })), /iat/);
    await rejects(verify(idToken(key, t, { nbf: Math.floor(t / 1000) + 3600 })), /nbf/);
  });

  it('допуск часов 60 с на exp', async () => {
    const { clock, verify } = setup();
    const tok = idToken(key, clock.t, { exp: Math.floor(clock.t / 1000) - 30 });
    assert.ok(await verify(tok));
  });

  it('отказывает: битая подпись, чужой ключ с тем же kid, alg none/HS256, нет kid, неизвестный kid, мусор', async () => {
    const { clock, verify } = setup();
    const good = idToken(key, clock.t);
    const [h, p, s] = good.split('.') as [string, string, string];
    const flipped = s[0] === 'A' ? `B${s.slice(1)}` : `A${s.slice(1)}`;
    await rejects(verify(`${h}.${p}.${flipped}`), /подпись/);
    // подменённое тело с исходной подписью
    const p2 = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, 'base64url').toString()), sub: 'attacker' })).toString('base64url');
    await rejects(verify(`${h}.${p2}.${s}`), /подпись/);
    await rejects(verify(idToken({ ...other, kid: 'k1' }, clock.t)), /подпись/);
    const none = `${Buffer.from(JSON.stringify({ alg: 'none', kid: 'k1' })).toString('base64url')}.${p}.`;
    await rejects(verify(none), /JWT|alg/);
    await rejects(verify(idToken(key, clock.t, {}, { alg: 'HS256' })), /alg/);
    await rejects(verify(idToken(key, clock.t, {}, { kid: undefined })), /kid/);
    await rejects(verify(idToken(other, clock.t)), /kid/);
    await rejects(verify('garbage'), /JWT/);
    await rejects(verify('a.b.c'), /JSON/);
    await rejects(verify(`${Buffer.from('[1]').toString('base64url')}.e30.c2ln`), /объект/);
  });
});

describe('JwksCache', () => {
  it('кэширует по max-age и перезапрашивает после истечения', async () => {
    const { clock, jw, cache } = setup();
    jw.maxAgeSec = 100;
    assert.ok(await cache.getKey('k1'));
    assert.ok(await cache.getKey('k1'));
    assert.equal(jw.calls, 1);
    clock.advance(101_000);
    assert.ok(await cache.getKey('k1'));
    assert.equal(jw.calls, 2);
  });

  it('без max-age — срок по умолчанию', async () => {
    const { clock, jw, cache } = setup();
    jw.maxAgeSec = null;
    await cache.getKey('k1');
    clock.advance(3599_000);
    await cache.getKey('k1');
    assert.equal(jw.calls, 1);
    clock.advance(2000);
    await cache.getKey('k1');
    assert.equal(jw.calls, 2);
  });

  it('неизвестный kid: перезапрос не чаще раза в минуту; новый ключ подхватывается', async () => {
    const { clock, jw, cache } = setup();
    await cache.getKey('k1');
    assert.equal(await cache.getKey('k2'), null);
    assert.equal(jw.calls, 1); // только что загружали — cooldown
    clock.advance(61_000);
    jw.keys = [key, other];
    assert.ok(await cache.getKey('k2'));
    assert.equal(jw.calls, 2);
    assert.equal(await cache.getKey('zzz'), null);
    assert.equal(jw.calls, 2);
  });

  it('сбой сети: без ключа — GoogleUnavailable; с известным устаревшим ключом — работает', async () => {
    const { clock, jw, cache } = setup();
    jw.fail = true;
    await assert.rejects(cache.getKey('k1'), GoogleUnavailable);
    jw.fail = false;
    await cache.getKey('k1');
    clock.advance(7200_000);
    jw.fail = true;
    assert.ok(await cache.getKey('k1'));
  });

  it('пропускает непригодные ключи; ни одного пригодного — GoogleUnavailable', async () => {
    const clock = new Clock();
    const bad = [
      { kty: 'EC', kid: 'e' },
      { kty: 'RSA', kid: 'h', alg: 'HS256' },
      { kty: 'RSA', kid: 'enc', use: 'enc' },
      { kty: 'RSA' },
      { kty: 'RSA', kid: 'broken' },
    ];
    const mk = (keys: unknown[]) =>
      new JwksCache({
        url: 'x',
        fetcher: async () => ({ keys, maxAgeSec: null }),
        now: clock.now,
        defaultMaxAgeSec: 10,
        refetchCooldownSec: 0,
        fetchTimeoutMs: 10,
      });
    await assert.rejects(mk(bad).getKey('e'), GoogleUnavailable);
    assert.ok(await mk([...bad, key.jwk]).getKey('k1'));
  });

  it('параллельные запросы делят одну загрузку', async () => {
    const { jw, cache } = setup();
    await Promise.all([cache.getKey('k1'), cache.getKey('k1'), cache.getKey('k1')]);
    assert.equal(jw.calls, 1);
  });

  it('чужое исключение загрузчика превращается в GoogleUnavailable', async () => {
    const cache = new JwksCache({
      url: 'x',
      fetcher: async () => {
        throw new TypeError('boom');
      },
      now: () => 0,
      defaultMaxAgeSec: 10,
      refetchCooldownSec: 0,
      fetchTimeoutMs: 10,
    });
    await assert.rejects(cache.getKey('k'), GoogleUnavailable);
  });
});

describe('fetchJwks (по умолчанию) на локальном HTTP', () => {
  it('читает keys и max-age; ошибки → GoogleUnavailable', async () => {
    let mode = 'ok';
    const srv = createServer((req, res) => {
      if (mode === 'ok') {
        res.setHeader('Cache-Control', 'public, max-age=19845, must-revalidate');
        res.end(JSON.stringify({ keys: [key.jwk] }));
      } else if (mode === '500') {
        res.statusCode = 500;
        res.end('x');
      } else if (mode === 'html') {
        res.end('<html>');
      } else {
        res.end('{"nokeys":1}');
      }
    });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}/certs`;
    try {
      const r = await fetchJwks(url, 2000);
      assert.equal(r.keys.length, 1);
      assert.equal(r.maxAgeSec, 19845);
      for (const m of ['500', 'html', 'nokeys']) {
        mode = m;
        await assert.rejects(fetchJwks(url, 2000), GoogleUnavailable);
      }
    } finally {
      srv.closeAllConnections();
      srv.close();
    }
    await assert.rejects(fetchJwks(url, 500), GoogleUnavailable); // сервер закрыт — сеть
  });

  it('parseMaxAge', () => {
    assert.equal(parseMaxAge(null), null);
    assert.equal(parseMaxAge('no-cache'), null);
    assert.equal(parseMaxAge('max-age=5'), 5);
    assert.equal(parseMaxAge('public,max-age=7'), 7);
    assert.equal(parseMaxAge('s-maxage=9'), null);
  });
});
