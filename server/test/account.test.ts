// Интеграция через HTTP: удаление аккаунта, изоляция аккаунтов, перезапуск с файлом базы, запуск сервиса.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { startServer } from '../src/server.ts';
import { bearer, Clock, fakeSave, FakeJwks, idToken, makeKey, startHarness, type Harness } from './helpers.ts';

const put = (h: Harness, token: string, n: number, data: Uint8Array) =>
  fetch(`${h.base}/v1/slots/${n}`, { method: 'PUT', headers: { ...bearer(token), 'If-Match': '*' }, body: data as BodyInit });

describe('аккаунты: изоляция и удаление', () => {
  let h: Harness;
  before(async () => {
    h = await startHarness();
  });
  after(() => h.close());

  it('аккаунты не видят слоты друг друга', async () => {
    const a = await h.login('iso-a');
    const b = await h.login('iso-b');
    const dataA = fakeSave(100);
    await put(h, a, 0, dataA);
    const listB = (await (await fetch(`${h.base}/v1/slots`, { headers: bearer(b) })).json()) as any;
    assert.deepEqual(listB.slots, []);
    assert.equal((await fetch(`${h.base}/v1/slots/0`, { headers: bearer(b) })).status, 404);
    // запись B в свой слот 0 не трогает слот 0 у A
    await put(h, b, 0, fakeSave(50));
    const back = new Uint8Array(await (await fetch(`${h.base}/v1/slots/0`, { headers: bearer(a) })).arrayBuffer());
    assert.deepEqual(back, dataA);
    // B не может удалить слот A
    await fetch(`${h.base}/v1/slots/0`, { method: 'DELETE', headers: bearer(b) });
    assert.equal((await fetch(`${h.base}/v1/slots/0`, { headers: bearer(a) })).status, 200);
  });

  it('DELETE /v1/me: аккаунт, все его токены и слоты исчезают; другой аккаунт не задет', async () => {
    const a1 = await h.login('del-a');
    const a2 = await h.login('del-a');
    const b = await h.login('del-b');
    for (let n = 0; n < 3; n++) await put(h, a1, n, fakeSave(1000));
    const dataB = fakeSave(777);
    await put(h, b, 5, dataB);
    const meA = (await (await fetch(`${h.base}/v1/me`, { headers: bearer(a1) })).json()) as any;

    const res = await fetch(`${h.base}/v1/me`, { method: 'DELETE', headers: bearer(a1) });
    assert.equal(res.status, 204);
    assert.equal((await fetch(`${h.base}/v1/me`, { headers: bearer(a1) })).status, 401);
    assert.equal((await fetch(`${h.base}/v1/slots`, { headers: bearer(a2) })).status, 401);
    const db = h.store.db;
    const cnt = (sql: string, ...p: string[]) => (db.prepare(sql).get(...p) as { n: number }).n;
    assert.equal(cnt('SELECT COUNT(*) AS n FROM users WHERE id = ?', meA.user.id), 0);
    assert.equal(cnt('SELECT COUNT(*) AS n FROM tokens WHERE user_id = ?', meA.user.id), 0);
    assert.equal(cnt('SELECT COUNT(*) AS n FROM slots WHERE user_id = ?', meA.user.id), 0);
    assert.equal(cnt("SELECT COUNT(*) AS n FROM users WHERE google_sub = 'del-a'"), 0);
    // B цел
    const back = new Uint8Array(await (await fetch(`${h.base}/v1/slots/5`, { headers: bearer(b) })).arrayBuffer());
    assert.deepEqual(back, dataB);
    // повторный вход тем же Google — новый пустой аккаунт с новым id
    const again = await fetch(`${h.base}/v1/auth/google`, {
      method: 'POST',
      body: JSON.stringify({ credential: idToken(h.key, h.clock.t, { sub: 'del-a' }) }),
    });
    const j = (await again.json()) as any;
    assert.equal(j.newUser, true);
    assert.notEqual(j.user.id, meA.user.id);
    const list = (await (await fetch(`${h.base}/v1/slots`, { headers: bearer(j.token) })).json()) as any;
    assert.deepEqual(list.slots, []);
  });
});

describe('перезапуск с файлом базы', () => {
  let dir: string;
  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'theo-restart-'));
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  it('после закрытия и открытия заново токен и слоты на месте', async () => {
    const dbPath = join(dir, 'sub', 'theocracy.db');
    const clock = new Clock();
    const key = makeKey();
    const jwks = new FakeJwks([key]);
    const h1 = await startHarness({ dbPath, clock, key, jwks });
    const token = await h1.login('restart');
    const data = fakeSave(4321);
    const r = await fetch(`${h1.base}/v1/slots/9`, {
      method: 'PUT',
      headers: { ...bearer(token), 'If-None-Match': '*', 'X-Save-Label': 'Save%201' },
      body: data as BodyInit,
    });
    const etag = r.headers.get('etag');
    await h1.close(); // закрывает и базу

    clock.advance(24 * 3600_000);
    const h2 = await startHarness({ dbPath, clock, key, jwks });
    try {
      const res = await fetch(`${h2.base}/v1/slots/9`, { headers: bearer(token) });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('etag'), etag);
      assert.equal(res.headers.get('x-save-label'), 'Save%201');
      assert.deepEqual(new Uint8Array(await res.arrayBuffer()), data);
      assert.equal((await fetch(`${h2.base}/v1/me`, { headers: bearer(token) })).status, 200);
    } finally {
      await h2.close();
    }
  });
});

describe('startServer и node src/main.ts', () => {
  it('startServer: слушает порт из PORT, отвечает /healthz, stop закрывает базу', async () => {
    const logs: string[] = [];
    const key = makeKey();
    const run = await startServer(
      { PORT: '0', HOST: '127.0.0.1', DB_PATH: ':memory:' },
      { log: (l) => logs.push(l), jwksFetcher: new FakeJwks([key]).fetcher },
    );
    assert.ok(run.port > 0);
    assert.equal((await fetch(`http://127.0.0.1:${run.port}/healthz`)).status, 200);
    await Promise.all([run.stop(), run.stop()]);
    assert.equal(run.store.isOpen, false);
    assert.ok(logs.some((l) => l.includes('listening')) && logs.some((l) => l.includes('stopped')));
  });

  it('startServer: занятый порт — ошибка, база закрыта', async () => {
    const a = await startServer({ PORT: '0', HOST: '127.0.0.1', DB_PATH: ':memory:' }, { log: () => {} });
    try {
      await assert.rejects(startServer({ PORT: String(a.port), HOST: '127.0.0.1', DB_PATH: ':memory:' }, { log: () => {} }));
    } finally {
      await a.stop();
    }
  });

  it('node src/main.ts: стартует, отвечает, по SIGTERM завершается с кодом 0', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'theo-main-'));
    try {
      const child = spawn(process.execPath, ['src/main.ts'], {
        cwd: new URL('..', import.meta.url).pathname,
        env: { ...process.env, PORT: '0', HOST: '127.0.0.1', DB_PATH: join(dir, 'db', 'x.db') },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let out = '';
      const port = await new Promise<number>((resolve, reject) => {
        child.stdout.on('data', (c) => {
          out += c;
          const m = /listening on [^:]+:(\d+)/.exec(out);
          if (m) resolve(Number(m[1]));
        });
        child.on('exit', (code) => reject(new Error(`exited ${code}: ${out}`)));
        setTimeout(() => reject(new Error(`timeout: ${out}`)), 10_000);
      });
      assert.equal((await fetch(`http://127.0.0.1:${port}/healthz`)).status, 200);
      const code = await new Promise<number | null>((resolve) => {
        child.on('exit', (c) => resolve(c));
        child.kill('SIGTERM');
      });
      assert.equal(code, 0);
      assert.match(out, /stopped/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
