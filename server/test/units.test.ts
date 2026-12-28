// Юнит: настройки, счётчики частоты, разбор заголовков, хранилище.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';
import { HttpError, originMatcher, parseEtagList, parseLabel } from '../src/app.ts';
import { clientIp, playerOf, rangeMatcher } from '../src/clientip.ts';
import { DEFAULT_LIMITS, loadConfig } from '../src/config.ts';
import { RateLimiter } from '../src/ratelimit.ts';
import { SCHEMA_VERSION, Store } from '../src/store.ts';
import { Clock } from './helpers.ts';

describe('loadConfig', () => {
  it('значения по умолчанию', () => {
    const c = loadConfig({});
    assert.equal(c.port, 8080);
    assert.equal(c.host, '0.0.0.0');
    assert.equal(c.dbPath, './data/theocracy.db');
    assert.match(c.googleClientId, /^936100227183-.*\.apps\.googleusercontent\.com$/);
    assert.equal(c.googleJwksUrl, 'https://www.googleapis.com/oauth2/v3/certs');
    assert.deepEqual(c.corsOrigins, ['https://tihonove.github.io', 'http://localhost:*', 'http://127.0.0.1:*']);
    assert.equal(c.trustedProxyHops, 0);
    assert.equal(c.maxTotalBytes, 4 * 1024 ** 3);
    assert.equal(c.limits.slotCount, 10);
    assert.equal(c.limits.maxSlotBytes, 2 * 1024 * 1024);
    assert.deepEqual(c.limits.rateLogin, DEFAULT_LIMITS.rateLogin);
  });

  it('переопределение из окружения и отказ на мусоре', () => {
    const c = loadConfig({
      PORT: '5192',
      HOST: '127.0.0.1',
      DB_PATH: ':memory:',
      CORS_ORIGINS: ' https://a.example , ,http://b:* ',
      TRUSTED_PROXY_HOPS: '1',
      MAX_TOTAL_BYTES: '1000',
      RATE_IP_BURST: '5',
      RATE_IP_PER_MIN: '6',
      GOOGLE_CLIENT_ID: 'x',
      GOOGLE_JWKS_URL: 'http://127.0.0.1:5193/certs',
    });
    assert.equal(c.port, 5192);
    assert.deepEqual(c.corsOrigins, ['https://a.example', 'http://b:*']);
    assert.equal(c.trustedProxyHops, 1);
    assert.equal(c.maxTotalBytes, 1000);
    assert.deepEqual(c.limits.rateIp, { burst: 5, perMinute: 6 });
    assert.throws(() => loadConfig({ PORT: 'abc' }), /PORT/);
    assert.throws(() => loadConfig({ MAX_TOTAL_BYTES: '0' }), /MAX_TOTAL_BYTES/);
    assert.throws(() => loadConfig({ PORT: '99999999999999999999' }), /PORT/);
  });
});

describe('RateLimiter', () => {
  it('всплеск, отказ с Retry-After, пополнение', () => {
    const clock = new Clock();
    const r = new RateLimiter({ burst: 3, perMinute: 6 }, 100, clock.now);
    for (let i = 0; i < 3; i++) assert.deepEqual(r.take('a'), { ok: true });
    const d = r.take('a');
    assert.equal(d.ok, false);
    assert.equal(!d.ok && d.retryAfterSec, 10); // 6 в минуту — жетон раз в 10 с
    assert.equal(r.take('b').ok, true); // другой ключ не задет
    clock.advance(10_000);
    assert.equal(r.take('a').ok, true);
    assert.equal(r.take('a').ok, false);
  });

  it('чистка полных вёдер и потолок памяти', () => {
    const clock = new Clock();
    const r = new RateLimiter({ burst: 2, perMinute: 60 }, 5, clock.now);
    for (let i = 0; i < 20; i++) r.take(`ip${i}`);
    assert.equal(r.size, 5);
    clock.advance(1000);
    r.take('fresh');
    r.take('fresh');
    r.sweep(); // вёдра ip* за секунду пополнились до 2 — удалены; fresh — нет
    assert.equal(r.size, 1);
  });
});

describe('разбор заголовков', () => {
  it('originMatcher', () => {
    const m = originMatcher(['https://tihonove.github.io', 'http://localhost:*']);
    assert.ok(m('https://tihonove.github.io'));
    assert.ok(m('http://localhost:5173'));
    assert.ok(m('http://localhost'));
    assert.ok(!m('http://localhost.evil.com'));
    assert.ok(!m('http://localhost:5173.evil.com'));
    assert.ok(!m('https://localhost:5173'));
    assert.ok(!m('https://tihonove.github.io.evil.com'));
    assert.ok(!m('null'));
  });

  it('parseEtagList', () => {
    assert.equal(parseEtagList(' * '), '*');
    assert.deepEqual(parseEtagList('"a", "b-c"'), ['a', 'b-c']);
    assert.deepEqual(parseEtagList('W/"a"'), []);
    assert.throws(() => parseEtagList('abc'), HttpError);
  });

  it('parseLabel', () => {
    assert.equal(parseLabel(undefined, 100, 10), null);
    assert.equal(parseLabel('', 100, 10), null);
    assert.equal(parseLabel(encodeURIComponent('Миссия 3'), 100, 64), 'Миссия 3');
    assert.throws(() => parseLabel('%E0%A4%A', 100, 64), /percent/);
    assert.throws(() => parseLabel(encodeURIComponent('ббббб'), 100, 9), /longer/);
    assert.throws(() => parseLabel('x'.repeat(101), 100, 1000), /too long/);
    assert.throws(() => parseLabel('a%0Ab', 100, 64), /control/);
  });

  it('clientIp', () => {
    const req = (xff?: string | string[]) =>
      ({ socket: { remoteAddress: '10.0.0.1' }, headers: xff === undefined ? {} : { 'x-forwarded-for': xff } }) as never;
    assert.equal(clientIp(req('1.1.1.1'), 0), '10.0.0.1');
    assert.equal(clientIp(req('6.6.6.6, 2.2.2.2'), 1), '2.2.2.2'); // левый адрес подделан клиентом — не берём
    assert.equal(clientIp(req('6.6.6.6, 2.2.2.2, 3.3.3.3'), 2), '2.2.2.2');
    assert.equal(clientIp(req('2.2.2.2'), 3), '2.2.2.2');
    assert.equal(clientIp(req(['1.1.1.1', '2.2.2.2']), 1), '2.2.2.2');
    assert.equal(clientIp(req(), 1), '10.0.0.1');
    assert.equal(clientIp({ socket: {}, headers: {} } as never, 0), 'unknown');
  });

  it('rangeMatcher: диапазоны Cloudflare, границы, IPv6, мусор', () => {
    const cf = rangeMatcher(loadConfig({}).cloudflareRanges);
    for (const ip of ['173.245.48.0', '173.245.63.255', '172.71.0.9', '::ffff:104.16.0.1', '2606:4700::1', '2A06:98C7:ffff::1']) assert.ok(cf(ip), ip);
    for (const ip of ['173.245.64.0', '8.8.8.8', '2606:4701::1', '::1', 'unknown', '', '104.16.0.1, 1.1.1.1']) assert.ok(!cf(ip), ip);
    assert.equal(loadConfig({}).cloudflareRanges.length, 22);
    assert.deepEqual(loadConfig({ CLOUDFLARE_RANGES: 'none' }).cloudflareRanges, []);
    assert.deepEqual(loadConfig({ CLOUDFLARE_RANGES: ' 10.0.0.0/8, fd00::/8 ' }).cloudflareRanges, ['10.0.0.0/8', 'fd00::/8']);
    for (const bad of ['1.2.3.4', '1.2.3.4/33', 'fd00::/129', 'x/8', '1.2.3/8']) assert.throws(() => rangeMatcher([bad]), /CLOUDFLARE_RANGES/);
  });

  it('playerOf: CF-Connecting-IP — только от узла Cloudflare', () => {
    const cf = rangeMatcher(loadConfig({}).cloudflareRanges);
    const of = (peer: string, header?: string, xff?: string) =>
      playerOf(
        {
          socket: { remoteAddress: '10.42.0.5' },
          headers: { 'x-forwarded-for': xff ?? peer, ...(header === undefined ? {} : { 'cf-connecting-ip': header }) },
        } as never,
        1,
        cf,
      );
    assert.deepEqual(of('172.71.0.9', '1.1.1.1'), { key: '1.1.1.1', via: 'cloudflare' });
    assert.deepEqual(of('172.71.0.9', '::ffff:1.1.1.1'), { key: '1.1.1.1', via: 'cloudflare' });
    // напрямую: заголовок и левая часть X-Forwarded-For подделаны
    assert.deepEqual(of('8.8.8.8', '1.1.1.1'), { key: '8.8.8.8', via: 'direct' });
    assert.deepEqual(of('', '1.1.1.1', '172.71.0.9, 8.8.8.8'), { key: '8.8.8.8', via: 'direct' });
    // IPv6: узел и игрок; ключ — сеть /64
    assert.equal(of('2606:4700:10::1', '2001:DB8:1:2:aaaa::1').key, '2001:db8:1:2::/64');
    assert.equal(of('2606:4700:10::1', '2001:0db8:1:2:bbbb:0:0:7').key, '2001:db8:1:2::/64');
    assert.equal(of('2606:4700:10::1', '2001:db8::7').key, '2001:db8:0:0::/64');
    assert.equal(of('2606:4700:10::1', '::1').key, '0:0:0:0::/64');
    // пусто или мусор — считаем по узлу
    for (const bad of [undefined, '', ' ', 'abc', '1.1.1.1, 2.2.2.2', '1.1.1.1:80']) assert.equal(of('172.71.0.9', bad).key, '172.71.0.9');
  });
});

describe('Store', () => {
  it('создаёт каталог, схему с user_version, WAL', () => {
    const dir = mkdtempSync(join(tmpdir(), 'theo-store-'));
    try {
      const path = join(dir, 'nested', 'deeper', 'db.sqlite');
      const s = new Store(path);
      assert.ok(s.ping());
      const v = s.db.prepare('PRAGMA user_version').get() as { user_version: number };
      assert.equal(v.user_version, SCHEMA_VERSION);
      const jm = s.db.prepare('PRAGMA journal_mode').get() as { journal_mode: string };
      assert.equal(jm.journal_mode, 'wal');
      s.close();
      s.close(); // повторно — без ошибки
      assert.equal(s.ping(), false);
      new Store(path).close(); // повторное открытие — без миграции
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('отказывается открывать базу новее себя', () => {
    const dir = mkdtempSync(join(tmpdir(), 'theo-store-'));
    try {
      const path = join(dir, 'db.sqlite');
      const raw = new DatabaseSync(path);
      raw.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1}`);
      raw.close();
      assert.throws(() => new Store(path), /новее/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('ошибка внутри транзакции откатывает её', () => {
    const s = new Store(':memory:');
    s.upsertUser('sub', 'u1', 1);
    assert.throws(() => s.createToken(new Uint8Array(32), 'no-such-user', 1, 2, 5)); // внешний ключ
    assert.equal((s.db.prepare('SELECT COUNT(*) AS n FROM tokens').get() as { n: number }).n, 0);
    s.close();
  });
});
