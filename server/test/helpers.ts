// Общие помощники тестов: подставные ключи Google, подпись ID-токенов, сервер на порту 0, управляемые часы.
import { generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createApp, type App } from '../src/app.ts';
import { DEFAULT_GOOGLE_CLIENT_ID, loadConfig, type Config } from '../src/config.ts';
import type { JwksFetcher, JwksResponse } from '../src/google.ts';
import { Store } from '../src/store.ts';

export const CLIENT_ID = DEFAULT_GOOGLE_CLIENT_ID;
export const T0 = Date.UTC(2026, 11, 16, 12, 0, 0);

export interface TestKey {
  kid: string;
  privateKey: KeyObject;
  jwk: Record<string, unknown>;
}

export function makeKey(kid = `kid-${randomBytes(4).toString('hex')}`): TestKey {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' };
  return { kid, privateKey, jwk };
}

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');

/** Подписанный ID-токен в духе Google. claims переопределяют значения по умолчанию. */
export function idToken(
  key: TestKey,
  nowMs: number,
  claims: Record<string, unknown> = {},
  header: Record<string, unknown> = {},
): string {
  const iat = Math.floor(nowMs / 1000);
  const h = b64({ alg: 'RS256', kid: key.kid, typ: 'JWT', ...header });
  const p = b64({
    iss: 'https://accounts.google.com',
    aud: CLIENT_ID,
    azp: CLIENT_ID,
    sub: '100000000000000000001',
    email: 'player@example.com',
    email_verified: true,
    name: 'Secret Player Name',
    picture: 'https://example.com/photo.jpg',
    iat,
    exp: iat + 3600,
    ...claims,
  });
  const s = sign('RSA-SHA256', Buffer.from(`${h}.${p}`), key.privateKey).toString('base64url');
  return `${h}.${p}.${s}`;
}

/** Подставной загрузчик JWKS: отдаёт текущий набор ключей, считает вызовы, умеет «падать». */
export class FakeJwks {
  keys: TestKey[];
  calls = 0;
  fail = false;
  maxAgeSec: number | null = 3600;
  constructor(keys: TestKey[]) {
    this.keys = keys;
  }
  fetcher: JwksFetcher = async (): Promise<JwksResponse> => {
    this.calls++;
    if (this.fail) throw new Error('network down');
    return { keys: this.keys.map((k) => k.jwk), maxAgeSec: this.maxAgeSec };
  };
}

export class Clock {
  t: number;
  constructor(t = T0) {
    this.t = t;
  }
  now = (): number => this.t;
  advance(ms: number): void {
    this.t += ms;
  }
}

export interface Harness {
  app: App;
  store: Store;
  config: Config;
  clock: Clock;
  jwks: FakeJwks;
  key: TestKey;
  logs: string[];
  base: string;
  close: (closeStore?: boolean) => Promise<void>;
  /** Вход: вернёт токен сервера. */
  login: (sub?: string) => Promise<string>;
}

export interface HarnessOptions {
  env?: Record<string, string>;
  dbPath?: string;
  clock?: Clock;
  jwks?: FakeJwks;
  key?: TestKey;
  store?: Store;
  tweak?: (c: Config) => void;
}

export async function startHarness(o: HarnessOptions = {}): Promise<Harness> {
  const config = loadConfig({
    DB_PATH: o.dbPath ?? ':memory:',
    // частота в обычных тестах не мешает; свои пределы — в тестах частоты
    RATE_IP_BURST: '100000',
    RATE_LOGIN_BURST: '100000',
    RATE_ACCOUNT_BURST: '100000',
    ...o.env,
  });
  o.tweak?.(config);
  const store = o.store ?? new Store(config.dbPath);
  const clock = o.clock ?? new Clock();
  const key = o.key ?? makeKey();
  const jwks = o.jwks ?? new FakeJwks([key]);
  const logs: string[] = [];
  const app = createApp({ config, store, now: clock.now, jwksFetcher: jwks.fetcher, log: (l) => logs.push(l) });
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  const h: Harness = {
    app,
    store,
    config,
    clock,
    jwks,
    key,
    logs,
    base,
    close: async (closeStore = true) => {
      app.server.closeAllConnections();
      await app.close();
      if (closeStore) store.close();
    },
    login: async (sub = '100000000000000000001') => {
      const res = await fetch(`${base}/v1/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: idToken(key, clock.t, { sub }) }),
      });
      if (res.status !== 200) throw new Error(`login ${res.status}: ${await res.text()}`);
      return ((await res.json()) as { token: string }).token;
    },
  };
  return h;
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Тестовое «сохранение» — случайные байты (настоящие сохранения в тесты не кладём). */
export const fakeSave = (n: number) => new Uint8Array(randomBytes(n));
