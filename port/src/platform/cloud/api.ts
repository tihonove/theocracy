// Этап 67: клиент API облачных сохранений (stages/65-cloud-server/out/api.md). fetch — шов (браузер: window.fetch; тесты —
// настоящий сервер этапа 65 или подделка). Cookie нет: credentials не указываются (api.md §7). Ошибки — CloudError с
// error.code сервера (стабильные коды, api.md §5), retryAfter (429/503) и slot (412). Сеть, таймаут — status 0, code 'network'.
// Платформа не знает игры: слот — номер, байты и метка.

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/** Метаданные версии слота в облаке (api.md §4: GET /v1/slots, ответ PUT, тело 412). */
export interface SlotMeta {
  slot: number;
  size: number;
  version: string;
  label: string | null;
  updatedAt: string;
}

/** Лимиты сервера (api.md §4, GET /v1/slots). */
export interface Limits { slotCount: number; maxSlotBytes: number; maxLabelBytes: number }

export interface LoginResult {
  token: string;
  expiresAt: string;
  userId: string;
  newUser: boolean;
}

export interface SlotData {
  bytes: Uint8Array;
  version: string;
  label: string | null;
  updatedAt: string | null;
}

/** Условие записи (api.md §4, PUT): ifMatch — версия облака; ifNoneMatch — только создать; force — If-Match: * (явный выбор). */
export type PutCondition = { ifMatch: string } | { ifNoneMatch: true } | { force: true };

export class CloudError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfter?: number;
  /** У 412: метаданные слота в облаке (null — слот пуст). */
  readonly slot?: SlotMeta | null;
  constructor(status: number, code: string, message: string, extra: { retryAfter?: number; slot?: SlotMeta | null } = {}) {
    super(message);
    this.name = 'CloudError';
    this.status = status;
    this.code = code;
    if (extra.retryAfter !== undefined) this.retryAfter = extra.retryAfter;
    if (extra.slot !== undefined) this.slot = extra.slot;
  }
  /** Сбой, после которого стоит повторить позже (сеть, таймаут, 429, 5xx, 507). */
  get transient(): boolean { return this.status === 0 || this.status === 429 || this.status >= 500; }
}

const unquote = (etag: string | null): string => (etag ?? '').replace(/^"|"$/g, '');

async function errorOf(r: Response): Promise<CloudError> {
  const body = await r.json().catch(() => null) as { error?: { code?: string; message?: string }; slot?: SlotMeta | null; retryAfter?: number } | null;
  const ra = Number(r.headers.get('Retry-After'));
  return new CloudError(r.status, body?.error?.code ?? `http_${r.status}`, body?.error?.message ?? `HTTP ${r.status}`, {
    ...(Number.isFinite(ra) && ra > 0 ? { retryAfter: ra } : typeof body?.retryAfter === 'number' ? { retryAfter: body.retryAfter } : {}),
    ...(body && 'slot' in body ? { slot: body.slot ?? null } : {}),
  });
}

export class CloudApi {
  readonly base: string;
  private readonly fetchFn: FetchFn;
  private readonly token: () => string | null;
  private readonly timeoutMs: number;

  constructor(base: string, fetchFn: FetchFn, token: () => string | null, timeoutMs: number) {
    this.base = base; this.fetchFn = fetchFn; this.token = token; this.timeoutMs = timeoutMs;
  }

  /** Запрос; auth — с токеном сервера (нет токена — ошибка без запроса). Ответ ≥ 400 — CloudError (кроме разрешённых `ok`). */
  private async call(method: string, path: string, opts: { auth?: boolean; headers?: Record<string, string>; body?: BodyInit; ok?: number[] } = {}): Promise<Response> {
    const headers: Record<string, string> = { ...opts.headers };
    if (opts.auth !== false) {
      const t = this.token();
      if (!t) throw new CloudError(401, 'unauthorized', 'no token — the request was not sent');
      headers.Authorization = `Bearer ${t}`;
    }
    let r: Response;
    try {
      r = await this.fetchFn(`${this.base}${path}`, { method, headers, ...(opts.body !== undefined ? { body: opts.body } : {}), signal: AbortSignal.timeout(this.timeoutMs) });
    } catch (e) {
      throw new CloudError(0, 'network', e instanceof Error ? e.message : String(e));
    }
    if (r.status >= 400 && !opts.ok?.includes(r.status)) throw await errorOf(r);
    return r;
  }

  /** POST /v1/auth/google: ID-токен Google → токен сервера. ID-токен не разбирается и не хранится. */
  async login(credential: string): Promise<LoginResult> {
    const r = await this.call('POST', '/v1/auth/google', { auth: false, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ credential }) });
    const j = await r.json() as { token: string; expiresAt: string; user: { id: string }; newUser: boolean };
    return { token: j.token, expiresAt: j.expiresAt, userId: j.user.id, newUser: j.newUser };
  }

  /** POST /v1/auth/logout — отзыв текущего токена. */
  async logout(): Promise<void> { await this.call('POST', '/v1/auth/logout'); }

  /** GET /v1/me — проверка токена (продлевает его). */
  async me(): Promise<{ userId: string }> {
    const j = await (await this.call('GET', '/v1/me')).json() as { user: { id: string } };
    return { userId: j.user.id };
  }

  /** DELETE /v1/me — аккаунт, все токены и слоты на сервере. */
  async deleteAccount(): Promise<void> { await this.call('DELETE', '/v1/me'); }

  /** GET /v1/slots — непустые слоты облака и лимиты сервера. */
  async list(): Promise<{ slots: SlotMeta[]; limits: Limits | null }> {
    const j = await (await this.call('GET', '/v1/slots')).json() as { slots: SlotMeta[]; limits?: Limits };
    return { slots: j.slots, limits: j.limits ?? null };
  }

  /** GET /v1/slots/{n}; пуст — null. */
  async read(n: number): Promise<SlotData | null> {
    const r = await this.call('GET', `/v1/slots/${n}`, { ok: [404] });
    if (r.status === 404) { await r.body?.cancel(); return null; }
    const label = r.headers.get('X-Save-Label');
    return { bytes: new Uint8Array(await r.arrayBuffer()), version: unquote(r.headers.get('ETag')), label: label === null ? null : decodeURIComponent(label),
      updatedAt: r.headers.get('X-Save-Updated-At') };
  }

  /** PUT /v1/slots/{n} — записать с условием; метка — X-Save-Label (encodeURIComponent). → метаданные новой версии. */
  async write(n: number, bytes: Uint8Array, label: string | null, cond: PutCondition): Promise<SlotMeta> {
    const headers: Record<string, string> = { 'Content-Type': 'application/octet-stream' };
    if ('force' in cond) headers['If-Match'] = '*';
    else if ('ifMatch' in cond) headers['If-Match'] = `"${cond.ifMatch}"`;
    else headers['If-None-Match'] = '*';
    if (label) headers['X-Save-Label'] = encodeURIComponent(label);
    return await (await this.call('PUT', `/v1/slots/${n}`, { headers, body: bytes as Uint8Array<ArrayBuffer> })).json() as SlotMeta;
  }

  /** DELETE /v1/slots/{n} (If-Match — версия). Игра слоты не удаляет — метод для полноты контракта и тестов. */
  async remove(n: number, ifMatch?: string): Promise<void> {
    await this.call('DELETE', `/v1/slots/${n}`, { headers: ifMatch ? { 'If-Match': `"${ifMatch}"` } : {} });
  }
}
