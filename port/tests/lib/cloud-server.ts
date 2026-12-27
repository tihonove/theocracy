// Этап 67: настоящий сервер облачных сохранений этапа 65 (server/src/main.ts), поднятый дочерним процессом для тестов клиента,
// с подставным «Google» — server/scripts/dev-idp.ts (api.md §10) или своим (testIdp: ID-токены с почтой и именем — тест
// приватности). База — в памяти (DB_PATH=:memory:), порты — свободные (параллельные воркеры не дерутся), лимиты частоты —
// переменными окружения сервера (RATE_*). На боевой сервер тесты не ходят. Сервер не меняем.
import { spawn, type ChildProcess } from 'node:child_process';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { repoRoot } from '../../src/platform/node/gamedir.ts';

const SERVER_DIR = join(repoRoot, 'server');
const CLIENT_ID = '936100227183-g33j548j8s2ler5pv3m0fcarfuch5hmm.apps.googleusercontent.com';

/** Свободный порт (занять 0 и отпустить). */
export async function freePort(): Promise<number> {
  const s = createServer();
  await new Promise<void>(ok => s.listen(0, '127.0.0.1', ok));
  const p = (s.address() as AddressInfo).port;
  await new Promise<void>(ok => s.close(() => ok()));
  return p;
}

/** Дочерний процесс; ждём строку `ready` в stdout. */
function start(args: string[], env: Record<string, string>, ready: RegExp): Promise<{ proc: ChildProcess; match: RegExpExecArray; log: string[] }> {
  const proc = spawn(process.execPath, args, { cwd: SERVER_DIR, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  const log: string[] = [];
  return new Promise((ok, fail) => {
    let buf = '';
    const t = setTimeout(() => fail(new Error(`не дождались запуска ${args.join(' ')}:\n${buf}`)), 20_000); // число: мс на запуск
    proc.stdout!.on('data', (d: Buffer) => {
      buf += d.toString(); log.push(...d.toString().split('\n').filter(Boolean));
      const m = ready.exec(buf);
      if (m) { clearTimeout(t); ok({ proc, match: m, log }); }
    });
    proc.stderr!.on('data', (d: Buffer) => { buf += d.toString(); });
    proc.on('exit', c => { clearTimeout(t); fail(new Error(`${args.join(' ')} завершился (${c}):\n${buf}`)); });
  });
}

const stop = (p: ChildProcess) => new Promise<void>(ok => {
  if (p.exitCode !== null || p.signalCode !== null) { ok(); return; }
  p.removeAllListeners('exit');
  p.once('exit', () => ok());
  p.kill('SIGTERM');
});

export interface Idp {
  jwks: string;
  /** ID-токен для аккаунта sub. */
  credential(sub: string, ttlSec?: number): Promise<string>;
  close(): Promise<void>;
}

/** server/scripts/dev-idp.ts на свободном порту. */
export async function devIdp(): Promise<Idp> {
  const port = await freePort();
  const { proc } = await start(['scripts/dev-idp.ts'], { DEV_IDP_PORT: String(port), DEV_IDP_HOST: '127.0.0.1' }, /dev-idp: /);
  const base = `http://127.0.0.1:${port}`;
  return {
    jwks: `${base}/certs`,
    async credential(sub, ttl = 3600) { return ((await (await fetch(`${base}/token?sub=${encodeURIComponent(sub)}&ttl=${ttl}`)).json()) as { credential: string }).credential; }, // число: с — срок ID-токена (как у Google, ~1 ч)
    close: () => stop(proc),
  };
}

/** Свой подставной «Google» в процессе теста: ID-токены несут почту, имя, картинку — как настоящие (тест приватности). */
export async function testIdp(claims: Record<string, unknown>, port = 0): Promise<Idp> {
  const kid = `t-${randomBytes(4).toString('hex')}`;
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }); // число: бит ключа RSA
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' };
  const srv: Server = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://localhost');
    res.setHeader('Content-Type', 'application/json'); res.setHeader('Access-Control-Allow-Origin', '*');
    // /token?sub=… — как у dev-idp этапа 65 (e2e, tests/lib/test-idp.ts)
    if (u.pathname === '/token') void me.credential(u.searchParams.get('sub') ?? 'e2e').then(credential => res.end(JSON.stringify({ credential })));
    else res.end(JSON.stringify({ keys: [jwk] }));
  });
  await new Promise<void>(ok => srv.listen(port, '127.0.0.1', ok));
  const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const me: Idp = {
    jwks: `http://127.0.0.1:${(srv.address() as AddressInfo).port}/certs`,
    async credential(sub, ttl = 3600) { // число: с
      const iat = Math.floor(Date.now() / 1000); // число: мс → с
      const h = b64({ alg: 'RS256', kid, typ: 'JWT' });
      const p = b64({ iss: 'https://accounts.google.com', aud: CLIENT_ID, azp: CLIENT_ID, sub, iat, exp: iat + ttl, ...claims });
      return `${h}.${p}.${sign('RSA-SHA256', Buffer.from(`${h}.${p}`), privateKey).toString('base64url')}`;
    },
    close: () => new Promise<void>(ok => srv.close(() => ok())),
  };
  return me;
}

export interface CloudServer {
  url: string;
  port: number;
  /** Строки журнала сервера (stdout). */
  log: string[];
  stop(): Promise<void>;
  /** Поднять заново на том же порту (база в памяти — пустая). */
  restart(): Promise<void>;
}

/** Сервер этапа 65 (node server/src/main.ts): база в памяти, порт — свободный или заданный; env — лимиты (RATE_*, MAX_TOTAL_BYTES). */
export async function cloudServer(idp: Idp, env: Record<string, string> = {}, port = 0): Promise<CloudServer> {
  const run = (p: number) => start(['src/main.ts'], { PORT: String(p), HOST: '127.0.0.1', DB_PATH: ':memory:', GOOGLE_JWKS_URL: idp.jwks, ...env }, /listening on [\d.]+:(\d+)/);
  let s = await run(port);
  const real = Number(s.match[1]);
  const me: CloudServer = {
    url: `http://127.0.0.1:${real}`, port: real, log: s.log,
    stop: () => stop(s.proc),
    async restart() { await stop(s.proc); s = await run(real); me.log = s.log; },
  };
  return me;
}
