// Проверка Google ID-токена (JWT RS256) по ключам Google (JWKS) с кэшем.
import { createPublicKey, verify, type KeyObject } from 'node:crypto';

/** Ответ загрузчика ключей: набор JWK и срок кэша (из Cache-Control: max-age), если есть. */
export interface JwksResponse {
  keys: unknown[];
  maxAgeSec: number | null;
}

export type JwksFetcher = (url: string, timeoutMs: number) => Promise<JwksResponse>;

/** Токен не прошёл проверку (401). */
export class InvalidGoogleToken extends Error {}
/** Ключи Google недоступны (503). */
export class GoogleUnavailable extends Error {}

/** Загрузчик по умолчанию: fetch с таймаутом. */
export const fetchJwks: JwksFetcher = async (url, timeoutMs) => {
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), redirect: 'error' });
  } catch (e) {
    throw new GoogleUnavailable(`JWKS: сеть: ${(e as Error).message}`);
  }
  if (!res.ok) throw new GoogleUnavailable(`JWKS: HTTP ${res.status}`);
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new GoogleUnavailable('JWKS: ответ не JSON');
  }
  const keys = (body as { keys?: unknown }).keys;
  if (!Array.isArray(keys)) throw new GoogleUnavailable('JWKS: нет поля keys');
  return { keys, maxAgeSec: parseMaxAge(res.headers.get('cache-control')) };
};

export function parseMaxAge(cacheControl: string | null): number | null {
  const m = cacheControl ? /(?:^|[,\s])max-age=(\d+)/i.exec(cacheControl) : null;
  return m ? Number(m[1]) : null;
}

export interface JwksCacheOptions {
  url: string;
  fetcher: JwksFetcher;
  now: () => number;
  defaultMaxAgeSec: number;
  refetchCooldownSec: number;
  fetchTimeoutMs: number;
}

/** Кэш ключей: по сроку max-age; при неизвестном kid — перезапрос не чаще cooldown. */
export class JwksCache {
  #opts: JwksCacheOptions;
  #keys = new Map<string, KeyObject>();
  #expiresAt = 0;
  #lastFetchAt = -Infinity;
  #inflight: Promise<void> | null = null;

  constructor(opts: JwksCacheOptions) {
    this.#opts = opts;
  }

  async #refresh(): Promise<void> {
    if (!this.#inflight) {
      this.#inflight = (async () => {
        const now = this.#opts.now();
        this.#lastFetchAt = now;
        const res = await this.#opts.fetcher(this.#opts.url, this.#opts.fetchTimeoutMs);
        const keys = new Map<string, KeyObject>();
        for (const jwk of res.keys) {
          const k = jwk as { kid?: unknown; kty?: unknown; alg?: unknown; use?: unknown };
          if (typeof k.kid !== 'string' || k.kty !== 'RSA') continue;
          if (k.alg !== undefined && k.alg !== 'RS256') continue;
          if (k.use !== undefined && k.use !== 'sig') continue;
          try {
            keys.set(k.kid, createPublicKey({ key: jwk as never, format: 'jwk' }));
          } catch {
            // битый ключ пропускаем
          }
        }
        if (keys.size === 0) throw new GoogleUnavailable('JWKS: нет пригодных ключей');
        this.#keys = keys;
        this.#expiresAt = now + (res.maxAgeSec ?? this.#opts.defaultMaxAgeSec) * 1000;
      })().finally(() => {
        this.#inflight = null;
      });
    }
    return this.#inflight;
  }

  /** Ключ по kid. Неизвестный kid → null. Сеть Google лежит и ключа нет → GoogleUnavailable. */
  async getKey(kid: string): Promise<KeyObject | null> {
    const now = this.#opts.now();
    const fresh = now < this.#expiresAt;
    const known = this.#keys.get(kid);
    if (fresh && known) return known;
    const mayRefetch = !fresh || now - this.#lastFetchAt >= this.#opts.refetchCooldownSec * 1000;
    if (mayRefetch) {
      try {
        await this.#refresh();
      } catch (e) {
        // Google недоступен: устаревший, но известный ключ лучше отказа.
        if (known) return known;
        if (e instanceof GoogleUnavailable) throw e;
        throw new GoogleUnavailable(`JWKS: ${(e as Error).message}`);
      }
    }
    return this.#keys.get(kid) ?? null;
  }
}

export interface GoogleClaims {
  sub: string;
}

export interface VerifyOptions {
  clientId: string;
  now: () => number;
  clockSkewSec: number;
}

const ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

function b64json(part: string, what: string): Record<string, unknown> {
  let v: unknown;
  try {
    v = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  } catch {
    throw new InvalidGoogleToken(`${what}: не JSON`);
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new InvalidGoogleToken(`${what}: не объект`);
  return v as Record<string, unknown>;
}

/**
 * Проверяет ID-токен Google и возвращает только sub. Почта, имя, картинка
 * из токена не читаются и никуда не передаются.
 */
export async function verifyGoogleIdToken(token: string, jwks: JwksCache, opts: VerifyOptions): Promise<GoogleClaims> {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) {
    throw new InvalidGoogleToken('не JWT');
  }
  const [h, p, s] = parts as [string, string, string];
  const header = b64json(h, 'заголовок');
  if (header.alg !== 'RS256') throw new InvalidGoogleToken('alg не RS256');
  if (typeof header.kid !== 'string' || header.kid === '') throw new InvalidGoogleToken('нет kid');
  const key = await jwks.getKey(header.kid);
  if (!key) throw new InvalidGoogleToken('неизвестный kid');
  const ok = verify('RSA-SHA256', Buffer.from(`${h}.${p}`), key, Buffer.from(s, 'base64url'));
  if (!ok) throw new InvalidGoogleToken('подпись неверна');

  const c = b64json(p, 'тело');
  if (typeof c.iss !== 'string' || !ISSUERS.has(c.iss)) throw new InvalidGoogleToken('чужой iss');
  const aud = c.aud;
  const audOk = typeof aud === 'string' ? aud === opts.clientId : Array.isArray(aud) && aud.includes(opts.clientId);
  if (!audOk) throw new InvalidGoogleToken('чужой aud');
  const nowSec = opts.now() / 1000;
  if (typeof c.exp !== 'number' || nowSec > c.exp + opts.clockSkewSec) throw new InvalidGoogleToken('токен просрочен');
  if (typeof c.iat === 'number' && c.iat > nowSec + opts.clockSkewSec) throw new InvalidGoogleToken('iat в будущем');
  if (typeof c.nbf === 'number' && c.nbf > nowSec + opts.clockSkewSec) throw new InvalidGoogleToken('nbf в будущем');
  if (typeof c.sub !== 'string' || c.sub === '' || c.sub.length > 255) throw new InvalidGoogleToken('нет sub');
  return { sub: c.sub };
}
