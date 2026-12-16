// HTTP-сервис облачных сохранений. createApp(deps) — всё подставляемое: настройки, база, часы, ключи Google, лог.
import { createHash, randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { Config } from './config.ts';
import {
  fetchJwks,
  GoogleUnavailable,
  InvalidGoogleToken,
  JwksCache,
  verifyGoogleIdToken,
  type JwksFetcher,
} from './google.ts';
import { RateLimiter } from './ratelimit.ts';
import type { Session, SlotMeta, Store, WriteCondition } from './store.ts';

export interface AppDeps {
  config: Config;
  store: Store;
  /** Часы, мс от эпохи. */
  now?: () => number;
  jwksFetcher?: JwksFetcher;
  /** Строка лога (по умолчанию — stdout). */
  log?: (line: string) => void;
}

export interface App {
  server: Server;
  handle: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
  /** Чистка просроченных токенов и счётчиков частоты (её же делает таймер). */
  sweep: () => void;
  /** Останавливает приём соединений и таймер; базу не закрывает. */
  close: () => Promise<void>;
}

/** Ошибка с HTTP-кодом и стабильным машинным кодом. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly extra: Record<string, unknown> | undefined;
  readonly headers: Record<string, string> | undefined;
  constructor(
    status: number,
    code: string,
    message: string,
    extra?: Record<string, unknown>,
    headers?: Record<string, string>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
    this.headers = headers;
  }
}

const ALLOW_METHODS = 'GET, HEAD, PUT, POST, DELETE, OPTIONS';
const ALLOW_HEADERS = 'Authorization, Content-Type, If-Match, If-None-Match, X-Save-Label';
const EXPOSE_HEADERS = 'ETag, Last-Modified, Retry-After, X-Save-Label, X-Save-Updated-At, WWW-Authenticate';
const PREFLIGHT_MAX_AGE = '7200';
const TOKEN_RE = /^Bearer ([A-Za-z0-9_-]{43})$/;
const SLOT_PATH_RE = /^\/v1\/slots\/([^/]*)$/;

/** Шаблон Origin: точное совпадение или `scheme://host:*` (любой порт или без порта). */
export function originMatcher(patterns: string[]): (origin: string) => boolean {
  const exact = new Set<string>();
  const res: RegExp[] = [];
  for (const p of patterns) {
    if (p.endsWith(':*')) {
      const base = p.slice(0, -2).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
      res.push(new RegExp(`^${base}(?::\\d{1,5})?$`));
    } else {
      exact.add(p);
    }
  }
  return (origin) => exact.has(origin) || res.some((r) => r.test(origin));
}

/** Адрес клиента: при hops > 0 — hops-й с конца адрес X-Forwarded-For (его дописал доверенный прокси). */
export function clientIp(req: IncomingMessage, hops: number): string {
  const sock = req.socket.remoteAddress ?? 'unknown';
  if (hops <= 0) return sock;
  const raw = req.headers['x-forwarded-for'];
  const list = (Array.isArray(raw) ? raw.join(',') : (raw ?? ''))
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
  if (list.length === 0) return sock;
  return list[Math.max(0, list.length - hops)] as string;
}

/** Разбор If-Match / If-None-Match: `*` или список сильных ETag. Слабые (W/) не совпадают ни с чем. */
export function parseEtagList(value: string): '*' | string[] {
  const v = value.trim();
  if (v === '*') return '*';
  const out: string[] = [];
  for (const part of v.split(',')) {
    const t = part.trim();
    const m = /^(W\/)?"([\x21\x23-\x7e]*)"$/.exec(t);
    if (!m) throw new HttpError(400, 'bad_precondition', 'Malformed If-Match / If-None-Match header');
    if (!m[1]) out.push(m[2] as string);
  }
  return out;
}

/** Метка слота из X-Save-Label (percent-encoded UTF-8). Пустая — null. */
export function parseLabel(raw: string | undefined, maxHeaderChars: number, maxBytes: number): string | null {
  if (raw === undefined) return null;
  const bad = (msg: string) => new HttpError(400, 'bad_label', msg);
  if (raw.length > maxHeaderChars) throw bad('X-Save-Label is too long');
  let label: string;
  try {
    label = decodeURIComponent(raw);
  } catch {
    throw bad('X-Save-Label must be percent-encoded UTF-8');
  }
  if (Buffer.byteLength(label, 'utf8') > maxBytes) throw bad(`X-Save-Label is longer than ${maxBytes} bytes`);
  if (/[\u0000-\u001f\u007f]/.test(label)) throw bad('X-Save-Label contains control characters');
  return label === '' ? null : label;
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

function metaJson(m: SlotMeta) {
  return { slot: m.slot, size: m.size, version: m.version, label: m.label, updatedAt: iso(m.updatedAt) };
}

function sha256(s: string): Buffer {
  return createHash('sha256').update(s).digest();
}

interface Ctx {
  req: IncomingMessage;
  res: ServerResponse;
  method: string;
  path: string;
  ip: string;
  /** Тело прочитано (или его нет): иначе соединение закрывается после ответа. */
  bodyConsumed: boolean;
}

interface Authed {
  session: Session;
  tokenHash: Buffer;
}

export function createApp(deps: AppDeps): App {
  const { config, store } = deps;
  const L = config.limits;
  const now = deps.now ?? Date.now;
  const log = deps.log ?? ((line: string) => process.stdout.write(`${line}\n`));
  const allowedOrigin = originMatcher(config.corsOrigins);
  const jwks = new JwksCache({
    url: config.googleJwksUrl,
    fetcher: deps.jwksFetcher ?? fetchJwks,
    now,
    defaultMaxAgeSec: L.jwksDefaultMaxAgeSec,
    refetchCooldownSec: L.jwksRefetchCooldownSec,
    fetchTimeoutMs: L.jwksFetchTimeoutMs,
  });
  const rateIp = new RateLimiter(L.rateIp, L.rateMaxEntries, now);
  const rateLogin = new RateLimiter(L.rateLogin, L.rateMaxEntries, now);
  const rateAccount = new RateLimiter(L.rateAccount, L.rateMaxEntries, now);

  // ---- ответы ----

  function finish(ctx: Ctx, status: number, headers: Record<string, string>, body?: Buffer | Uint8Array): void {
    const { res } = ctx;
    if (!ctx.bodyConsumed) res.setHeader('Connection', 'close');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
    if (body !== undefined) res.setHeader('Content-Length', String(body.byteLength));
    res.writeHead(status);
    res.end(body);
  }

  function json(ctx: Ctx, status: number, value: unknown, headers: Record<string, string> = {}): void {
    finish(ctx, status, { 'Content-Type': 'application/json; charset=utf-8', ...headers }, Buffer.from(JSON.stringify(value)));
  }

  function sendError(ctx: Ctx, e: HttpError): void {
    json(ctx, e.status, { error: { code: e.code, message: e.message }, ...e.extra }, e.headers);
  }

  function rateLimited(retryAfterSec: number): HttpError {
    return new HttpError(429, 'rate_limited', 'Too many requests, retry later', { retryAfter: retryAfterSec }, {
      'Retry-After': String(retryAfterSec),
    });
  }

  function take(limiter: RateLimiter, key: string): void {
    const d = limiter.take(key);
    if (!d.ok) throw rateLimited(d.retryAfterSec);
  }

  // ---- тело ----

  function declaredLength(ctx: Ctx, max: number): number | null {
    const raw = ctx.req.headers['content-length'];
    if (raw === undefined) return null;
    const n = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(n)) throw new HttpError(400, 'bad_request', 'Bad Content-Length');
    if (n > max) throw new HttpError(413, 'payload_too_large', `Request body is larger than ${max} bytes`);
    return n;
  }

  /** Читает тело не больше max байт; Content-Length сверх лимита — отказ до чтения, chunked — обрыв на лету. */
  function readBody(ctx: Ctx, max: number): Promise<Buffer> {
    const declared = declaredLength(ctx, max);
    const chunked = ctx.req.headers['transfer-encoding'] !== undefined;
    if (declared === null && !chunked) {
      ctx.bodyConsumed = true;
      return Promise.resolve(Buffer.alloc(0));
    }
    return new Promise((resolve, reject) => {
      const parts: Buffer[] = [];
      let size = 0;
      let done = false;
      const fail = (e: Error) => {
        if (done) return;
        done = true;
        ctx.req.removeListener('data', onData);
        ctx.req.pause();
        reject(e);
      };
      const onData = (chunk: Buffer) => {
        size += chunk.byteLength;
        if (size > max) {
          fail(new HttpError(413, 'payload_too_large', `Request body is larger than ${max} bytes`));
          return;
        }
        parts.push(chunk);
      };
      ctx.req.on('data', onData);
      ctx.req.on('end', () => {
        if (done) return;
        done = true;
        ctx.bodyConsumed = true;
        resolve(Buffer.concat(parts, size));
      });
      ctx.req.on('error', fail);
      ctx.req.on('aborted', () => fail(new HttpError(400, 'bad_request', 'Request aborted')));
    });
  }

  async function readJson(ctx: Ctx): Promise<Record<string, unknown>> {
    const body = await readBody(ctx, L.maxJsonBytes);
    let v: unknown;
    try {
      v = JSON.parse(body.toString('utf8'));
    } catch {
      throw new HttpError(400, 'bad_request', 'Body must be JSON');
    }
    if (typeof v !== 'object' || v === null || Array.isArray(v)) {
      throw new HttpError(400, 'bad_request', 'Body must be a JSON object');
    }
    return v as Record<string, unknown>;
  }

  // ---- авторизация ----

  function authenticate(ctx: Ctx): Authed {
    const header = ctx.req.headers.authorization;
    const www = { 'WWW-Authenticate': 'Bearer' };
    if (header === undefined) throw new HttpError(401, 'unauthorized', 'Authorization: Bearer <token> required', undefined, www);
    const m = TOKEN_RE.exec(header);
    const t = now();
    const tokenHash = m ? sha256(m[1] as string) : null;
    const session = tokenHash ? store.findSession(tokenHash, t) : null;
    if (!tokenHash || !session) {
      throw new HttpError(401, 'invalid_token', 'Token is invalid, expired or revoked; sign in again', undefined, {
        'WWW-Authenticate': 'Bearer error="invalid_token"',
      });
    }
    take(rateAccount, session.userId);
    if (t - session.lastUsedAt >= L.tokenTouchIntervalMs) {
      session.lastUsedAt = t;
      session.expiresAt = t + L.tokenTtlMs;
      store.touchToken(tokenHash, t, session.expiresAt);
    }
    return { session, tokenHash };
  }

  // ---- маршруты ----

  async function login(ctx: Ctx): Promise<void> {
    take(rateLogin, ctx.ip);
    const body = await readJson(ctx);
    const cred = body.credential;
    if (typeof cred !== 'string' || cred === '' || cred.length > L.maxCredentialChars) {
      throw new HttpError(400, 'bad_request', 'Field "credential" (Google ID token) is required');
    }
    let sub: string;
    try {
      ({ sub } = await verifyGoogleIdToken(cred, jwks, {
        clientId: config.googleClientId,
        now,
        clockSkewSec: L.clockSkewSec,
      }));
    } catch (e) {
      if (e instanceof InvalidGoogleToken) {
        log(`${iso(now())} auth rejected: ${e.message}`);
        throw new HttpError(401, 'invalid_google_token', 'Google ID token is not valid for this service');
      }
      if (e instanceof GoogleUnavailable) {
        log(`${iso(now())} google unavailable: ${e.message}`);
        throw new HttpError(503, 'google_unavailable', 'Cannot verify Google sign-in right now, retry later', undefined, {
          'Retry-After': '30',
        });
      }
      throw e;
    }
    const t = now();
    const { user, created } = store.upsertUser(sub, randomBytes(12).toString('base64url'), t);
    const token = randomBytes(32).toString('base64url');
    const expiresAt = t + L.tokenTtlMs;
    store.createToken(sha256(token), user.id, t, expiresAt, L.maxSessionsPerAccount);
    json(ctx, 200, {
      token,
      tokenType: 'Bearer',
      expiresAt: iso(expiresAt),
      user: { id: user.id, createdAt: iso(user.createdAt) },
      newUser: created,
    });
  }

  function limitsJson() {
    return { slotCount: L.slotCount, maxSlotBytes: L.maxSlotBytes, maxLabelBytes: L.maxLabelBytes };
  }

  function parseSlot(raw: string): number {
    if (!/^\d{1,2}$/.test(raw) || Number(raw) >= L.slotCount || (raw.length > 1 && raw.startsWith('0'))) {
      throw new HttpError(400, 'bad_slot', `Slot must be an integer 0..${L.slotCount - 1}`);
    }
    return Number(raw);
  }

  function slotNotFound(): HttpError {
    return new HttpError(404, 'slot_not_found', 'Slot is empty');
  }

  function mismatch(current: SlotMeta | null): HttpError {
    return new HttpError(412, 'version_mismatch', 'Slot version differs from the expected one', {
      slot: current ? metaJson(current) : null,
    });
  }

  function getSlot(ctx: Ctx, a: Authed, n: number): void {
    const s = store.getSlot(a.session.userId, n);
    if (!s) throw slotNotFound();
    const headers: Record<string, string> = {
      ETag: `"${s.version}"`,
      'Last-Modified': new Date(s.updatedAt).toUTCString(),
      'X-Save-Updated-At': iso(s.updatedAt),
    };
    if (s.label !== null) headers['X-Save-Label'] = encodeURIComponent(s.label);
    const inm = ctx.req.headers['if-none-match'];
    if (inm !== undefined) {
      const list = parseEtagList(inm);
      if (list === '*' || list.includes(s.version)) {
        finish(ctx, 304, headers);
        return;
      }
    }
    finish(ctx, 200, { ...headers, 'Content-Type': 'application/octet-stream' }, s.data);
  }

  async function putSlot(ctx: Ctx, a: Authed, n: number): Promise<void> {
    declaredLength(ctx, L.maxSlotBytes); // 413 до чтения тела
    const im = ctx.req.headers['if-match'];
    const inm = ctx.req.headers['if-none-match'];
    let cond: WriteCondition;
    if (im !== undefined && inm !== undefined) {
      throw new HttpError(400, 'bad_precondition', 'Use either If-Match or If-None-Match, not both');
    } else if (inm !== undefined) {
      if (parseEtagList(inm) !== '*') throw new HttpError(400, 'bad_precondition', 'PUT supports only If-None-Match: *');
      cond = { kind: 'create' };
    } else if (im !== undefined) {
      const list = parseEtagList(im);
      cond = list === '*' ? { kind: 'force' } : { kind: 'match', versions: list };
    } else {
      throw new HttpError(428, 'precondition_required', 'PUT needs If-Match: "<version>", If-None-Match: * or If-Match: *');
    }
    const label = parseLabel(ctx.req.headers['x-save-label'] as string | undefined, L.maxLabelHeaderChars, L.maxLabelBytes);
    const data = await readBody(ctx, L.maxSlotBytes);
    if (data.byteLength === 0) throw new HttpError(400, 'empty_body', 'Save data must not be empty');
    const r = store.writeSlot(
      a.session.userId,
      n,
      data,
      label,
      cond,
      randomBytes(9).toString('base64url'),
      now(),
      config.maxTotalBytes,
    );
    if (!r.ok) {
      if (r.reason === 'storage_full') {
        log(`${iso(now())} storage full (MAX_TOTAL_BYTES=${config.maxTotalBytes})`);
        throw new HttpError(507, 'storage_full', 'Server storage is full');
      }
      throw mismatch(r.current);
    }
    json(ctx, r.created ? 201 : 200, metaJson(r.meta), {
      ETag: `"${r.meta.version}"`,
      ...(r.created ? { Location: `/v1/slots/${n}` } : {}),
    });
  }

  function deleteSlot(ctx: Ctx, a: Authed, n: number): void {
    const im = ctx.req.headers['if-match'];
    const list = im === undefined ? '*' : parseEtagList(im);
    const r = store.deleteSlot(a.session.userId, n, list === '*' ? null : list);
    if (!r.ok) throw r.reason === 'not_found' ? slotNotFound() : mismatch(r.current);
    finish(ctx, 204, {});
  }

  function notAllowed(allow: string): HttpError {
    return new HttpError(405, 'method_not_allowed', 'Method not allowed', undefined, { Allow: allow });
  }

  async function route(ctx: Ctx): Promise<void> {
    const { method, path, req, res } = ctx;

    if (path === '/healthz') {
      if (method !== 'GET' && method !== 'HEAD') throw notAllowed('GET, HEAD');
      if (!store.ping()) throw new HttpError(503, 'unavailable', 'Database is not available');
      json(ctx, 200, { status: 'ok' });
      return;
    }

    // CORS
    res.setHeader('Vary', 'Origin');
    const origin = req.headers.origin;
    if (origin !== undefined) {
      if (!allowedOrigin(origin)) throw new HttpError(403, 'origin_not_allowed', 'Origin is not allowed');
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Expose-Headers', EXPOSE_HEADERS);
    }
    if (method === 'OPTIONS') {
      finish(ctx, 204, {
        'Access-Control-Allow-Methods': ALLOW_METHODS,
        'Access-Control-Allow-Headers': ALLOW_HEADERS,
        'Access-Control-Max-Age': PREFLIGHT_MAX_AGE,
        Allow: ALLOW_METHODS,
      });
      return;
    }

    if (!path.startsWith('/v1/')) throw new HttpError(404, 'not_found', 'Not found');
    take(rateIp, ctx.ip);

    if (path === '/v1/auth/google') {
      if (method !== 'POST') throw notAllowed('POST');
      await login(ctx);
      return;
    }
    if (path === '/v1/auth/logout') {
      if (method !== 'POST') throw notAllowed('POST');
      const a = authenticate(ctx);
      store.revokeToken(a.tokenHash);
      finish(ctx, 204, {});
      return;
    }
    if (path === '/v1/me') {
      if (method !== 'GET' && method !== 'DELETE') throw notAllowed('GET, DELETE');
      const a = authenticate(ctx);
      if (method === 'DELETE') {
        store.deleteUser(a.session.userId);
        finish(ctx, 204, {});
        return;
      }
      json(ctx, 200, {
        user: { id: a.session.userId, createdAt: iso(a.session.userCreatedAt) },
        session: { createdAt: iso(a.session.createdAt), expiresAt: iso(a.session.expiresAt) },
        usage: store.usage(a.session.userId),
        limits: limitsJson(),
      });
      return;
    }
    if (path === '/v1/slots') {
      if (method !== 'GET') throw notAllowed('GET');
      const a = authenticate(ctx);
      json(ctx, 200, { slots: store.listSlots(a.session.userId).map(metaJson), limits: limitsJson() });
      return;
    }
    const m = SLOT_PATH_RE.exec(path);
    if (m) {
      if (!['GET', 'HEAD', 'PUT', 'DELETE'].includes(method)) throw notAllowed('GET, HEAD, PUT, DELETE');
      const a = authenticate(ctx);
      const n = parseSlot(m[1] as string);
      if (method === 'PUT') await putSlot(ctx, a, n);
      else if (method === 'DELETE') deleteSlot(ctx, a, n);
      else getSlot(ctx, a, n);
      return;
    }
    throw new HttpError(404, 'not_found', 'Not found');
  }

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const started = performance.now();
    const method = req.method ?? 'GET';
    let path = '/';
    try {
      path = new URL(req.url ?? '/', 'http://localhost').pathname;
    } catch {
      // путь останется «/» и уйдёт в 404
    }
    const ctx: Ctx = {
      req,
      res,
      method,
      path,
      ip: clientIp(req, config.trustedProxyHops),
      bodyConsumed: req.headers['content-length'] === undefined && req.headers['transfer-encoding'] === undefined,
    };
    res.on('finish', () => {
      // Лог: без IP, токенов, тел и меток. Путь обрезан.
      const ms = (performance.now() - started).toFixed(1);
      log(`${iso(now())} ${method} ${path.slice(0, 64)} ${res.statusCode} ${ms}ms`);
    });
    try {
      await route(ctx);
    } catch (e) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      if (e instanceof HttpError) {
        sendError(ctx, e);
      } else {
        log(`${iso(now())} internal error on ${method} ${path.slice(0, 64)}: ${(e as Error)?.stack ?? String(e)}`);
        sendError(ctx, new HttpError(500, 'internal', 'Internal server error'));
      }
    }
  }

  const server = createServer({
    headersTimeout: L.headersTimeoutMs,
    requestTimeout: L.requestTimeoutMs,
    keepAliveTimeout: L.keepAliveTimeoutMs,
  });
  server.on('request', (req, res) => void handle(req, res));

  function sweep(): void {
    try {
      store.purgeExpiredTokens(now());
    } catch (e) {
      log(`${iso(now())} sweep failed: ${(e as Error).message}`);
    }
    rateIp.sweep();
    rateLogin.sweep();
    rateAccount.sweep();
  }
  sweep();
  const timer = setInterval(sweep, L.sweepIntervalMs);
  timer.unref();

  function close(): Promise<void> {
    clearInterval(timer);
    return new Promise((resolve) => {
      if (!server.listening) {
        resolve();
        return;
      }
      server.close(() => resolve());
      server.closeIdleConnections();
    });
  }

  return { server, handle, sweep, close };
}
