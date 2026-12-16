// Интеграция через HTTP: вход, «кто я», продление и истечение токена, отзыв, потолок сессий.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { bearer, CLIENT_ID, idToken, makeKey, startHarness, type Harness } from './helpers.ts';

const DAY = 24 * 3600 * 1000;

async function postLogin(h: Harness, body: unknown, raw?: string) {
  return fetch(`${h.base}/v1/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: raw ?? JSON.stringify(body),
  });
}

async function errCode(res: Response): Promise<string> {
  const j = (await res.json()) as { error: { code: string } };
  return j.error.code;
}

describe('вход POST /v1/auth/google', () => {
  let h: Harness;
  before(async () => {
    h = await startHarness();
  });
  after(() => h.close());

  it('верный токен → свой токен, срок год, внутренний id (не sub)', async () => {
    const res = await postLogin(h, { credential: idToken(h.key, h.clock.t) });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const j = (await res.json()) as {
      token: string;
      tokenType: string;
      expiresAt: string;
      user: { id: string; createdAt: string };
      newUser: boolean;
    };
    assert.match(j.token, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(j.tokenType, 'Bearer');
    assert.equal(Date.parse(j.expiresAt), h.clock.t + 365 * DAY);
    assert.notEqual(j.user.id, '100000000000000000001');
    assert.equal(j.newUser, true);
    // в базе — только хэш токена, никакой почты/имени
    const rows = h.store.db.prepare('SELECT hash FROM tokens').all() as { hash: Uint8Array }[];
    const hash = createHash('sha256').update(j.token).digest();
    assert.ok(rows.some((r) => Buffer.from(r.hash).equals(hash)));
    const dump = JSON.stringify(h.store.db.prepare('SELECT * FROM users').all());
    assert.ok(!dump.includes('example.com') && !dump.includes('Secret Player'));
    assert.ok(!dump.includes(j.token));
    // повторный вход — тот же пользователь
    const again = (await (await postLogin(h, { credential: idToken(h.key, h.clock.t) })).json()) as typeof j;
    assert.equal(again.user.id, j.user.id);
    assert.equal(again.newUser, false);
    assert.notEqual(again.token, j.token);
  });

  const bad: [string, () => string][] = [
    ['чужой aud', () => idToken(h.key, h.clock.t, { aud: 'someone-else.apps.googleusercontent.com' })],
    ['просроченный', () => idToken(h.key, h.clock.t - 2 * 3600_000)],
    ['битая подпись', () => idToken(h.key, h.clock.t).slice(0, -4) + 'AAAA'],
    ['чужой iss', () => idToken(h.key, h.clock.t, { iss: 'https://evil.example' })],
    ['неизвестный kid (чужой ключ)', () => idToken(makeKey('stranger'), h.clock.t)],
    ['alg none', () => {
      const [, p] = idToken(h.key, h.clock.t).split('.');
      return `${Buffer.from('{"alg":"none","kid":"x"}').toString('base64url')}.${p}.AAAA`;
    }],
    ['мусор', () => 'not-a-jwt'],
  ];
  for (const [name, make] of bad) {
    it(`отказ 401 invalid_google_token: ${name}`, async () => {
      const res = await postLogin(h, { credential: make() });
      assert.equal(res.status, 401);
      assert.equal(await errCode(res), 'invalid_google_token');
    });
  }

  it('400 на неверное тело', async () => {
    for (const body of [{}, { credential: 5 }, { credential: '' }, { credential: 'x'.repeat(5000) }, [1], null]) {
      const res = await postLogin(h, body);
      assert.equal(res.status, 400, JSON.stringify(body));
      assert.equal(await errCode(res), 'bad_request');
    }
    const res = await postLogin(h, null, '{broken');
    assert.equal(res.status, 400);
    const empty = await fetch(`${h.base}/v1/auth/google`, { method: 'POST' });
    assert.equal(empty.status, 400);
  });

  it('413 на слишком большое JSON-тело', async () => {
    const res = await postLogin(h, null, JSON.stringify({ credential: 'x'.repeat(9000) }));
    assert.equal(res.status, 413);
    assert.equal(await errCode(res), 'payload_too_large');
  });

  it('405 на GET', async () => {
    const res = await fetch(`${h.base}/v1/auth/google`);
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('allow'), 'POST');
  });
});

describe('вход при недоступном Google', () => {
  it('503 google_unavailable с Retry-After, а не 500', async () => {
    const h = await startHarness();
    try {
      h.jwks.fail = true;
      const res = await postLogin(h, { credential: idToken(h.key, h.clock.t) });
      assert.equal(res.status, 503);
      assert.equal(res.headers.get('retry-after'), '30');
      assert.equal(await errCode(res), 'google_unavailable');
      h.jwks.fail = false;
      assert.equal((await postLogin(h, { credential: idToken(h.key, h.clock.t) })).status, 200);
    } finally {
      await h.close();
    }
  });
});

describe('токен сервера: «кто я», продление, истечение, отзыв', () => {
  let h: Harness;
  before(async () => {
    h = await startHarness();
  });
  after(() => h.close());

  const me = (token: string) => fetch(`${h.base}/v1/me`, { headers: bearer(token) });

  it('GET /v1/me', async () => {
    const token = await h.login('sub-me');
    const res = await me(token);
    assert.equal(res.status, 200);
    const j = (await res.json()) as Record<string, any>;
    assert.ok(j.user.id);
    assert.equal(j.usage.slots, 0);
    assert.equal(j.usage.bytes, 0);
    assert.equal(j.limits.slotCount, 10);
    assert.equal(j.limits.maxSlotBytes, 2097152);
    assert.equal(Date.parse(j.session.expiresAt), h.clock.t + 365 * DAY);
  });

  it('без токена 401 unauthorized; кривой/неизвестный 401 invalid_token', async () => {
    const none = await fetch(`${h.base}/v1/me`);
    assert.equal(none.status, 401);
    assert.equal(none.headers.get('www-authenticate'), 'Bearer');
    assert.equal(await errCode(none), 'unauthorized');
    for (const auth of ['Bearer abc', 'Basic Zm9vOmJhcg==', `Bearer ${'A'.repeat(43)}`]) {
      const res = await fetch(`${h.base}/v1/me`, { headers: { Authorization: auth } });
      assert.equal(res.status, 401, auth);
      assert.equal(await errCode(res), 'invalid_token');
    }
  });

  it('скользящий срок: обращение продлевает на год; без обращений год — истекает', async () => {
    const token = await h.login('sub-slide');
    // 300 дней спустя токен жив, и обращение продлевает его
    h.clock.advance(300 * DAY);
    let res = await me(token);
    assert.equal(res.status, 200);
    let j = (await res.json()) as Record<string, any>;
    assert.equal(Date.parse(j.session.expiresAt), h.clock.t + 365 * DAY);
    // ещё 300 дней (всего 600 от входа) — жив, так как продлён
    h.clock.advance(300 * DAY);
    res = await me(token);
    assert.equal(res.status, 200);
    j = (await res.json()) as Record<string, any>;
    // частые обращения не пишут в базу каждый раз (раз в минуту), но срок не уменьшается
    h.clock.advance(10_000);
    res = await me(token);
    assert.equal(Date.parse(((await res.json()) as any).session.expiresAt), Date.parse(j.session.expiresAt));
    // год и секунда без обращений — истёк
    h.clock.advance(365 * DAY + 1000);
    res = await me(token);
    assert.equal(res.status, 401);
    assert.equal(await errCode(res), 'invalid_token');
  });

  it('чистка удаляет просроченные токены из базы', async () => {
    await h.login('sub-purge');
    const count = () => (h.store.db.prepare('SELECT COUNT(*) AS n FROM tokens').get() as { n: number }).n;
    const before = count();
    h.clock.advance(366 * DAY);
    h.app.sweep();
    assert.ok(count() < before);
    assert.equal(count(), 0);
  });

  it('выход отзывает только текущий токен', async () => {
    const a = await h.login('sub-out');
    const b = await h.login('sub-out');
    const res = await fetch(`${h.base}/v1/auth/logout`, { method: 'POST', headers: bearer(a) });
    assert.equal(res.status, 204);
    assert.equal((await me(a)).status, 401);
    assert.equal((await me(b)).status, 200);
    assert.equal((await fetch(`${h.base}/v1/auth/logout`, { method: 'POST', headers: bearer(a) })).status, 401);
    assert.equal((await fetch(`${h.base}/v1/auth/logout`, { headers: bearer(b) })).status, 405);
  });

  it('потолок сессий: 21-й вход вытесняет самый давно использованный токен', async () => {
    const tokens: string[] = [];
    for (let i = 0; i < 20; i++) {
      tokens.push(await h.login('sub-many'));
      h.clock.advance(1000);
    }
    // первый токен используем — он становится свежим (продление раз в минуту)
    h.clock.advance(61_000);
    assert.equal((await me(tokens[0] as string)).status, 200);
    tokens.push(await h.login('sub-many'));
    assert.equal((await me(tokens[0] as string)).status, 200);
    assert.equal((await me(tokens[1] as string)).status, 401); // вытеснен
    assert.equal((await me(tokens[20] as string)).status, 200);
  });

  it('Client ID в проверке — наш', () => {
    assert.equal(h.config.googleClientId, CLIENT_ID);
  });
});
