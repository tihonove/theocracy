// Этап 67: синхронизация слотов сохранений с облаком по api.md §8 (stages/65-cloud-server/out/api.md).
//
// Главное хранилище — локальное (IndexedDB порта); облако — копия. Правила:
//  - на слот храним baseVersion (версия облака, с которой локальная копия последний раз совпадала) и sha256 этой копии;
//    «dirty» = локальные байты отличаются от неё (считается по содержимому, а не флагом: не теряется, если вкладку закрыли
//    между записью сохранения и записью флага);
//  - отправка: base есть → PUT If-Match: "base"; нет → If-None-Match: *; 412 → конфликт (ничего не перезаписываем);
//  - сверка (вход, открытие страницы, сохранение в игре, окно Load): GET /v1/slots; версия = base → ничего (или отправить
//    свою, если dirty); иначе не dirty → скачать; dirty → скачать и сравнить: те же байты — принять версию, иначе конфликт;
//  - слот с base есть локально, а в облаке нет → «удалён в облаке»: локальный НЕ удаляется, игрок может отправить заново;
//  - конфликт решает игрок: «оставить мою» (PUT If-Match: "версия облака" / If-None-Match: *) или «взять из облака» (локальная
//    копия перед заменой уходит в резерв — одна на слот, её можно скачать файлом);
//  - сбои (сеть, 5xx, 507, 429) — слот остаётся dirty, повтор с нарастающей задержкой (429 — не раньше Retry-After), при
//    событии online и при следующем сохранении; 413 — слот помечен «слишком большой», пока байты не сменятся;
//  - 401 — забыть токен, «войдите снова»; локальные сохранения не трогаются;
//  - без токена — ни одного запроса;
//  - сжатие (pack.ts): в облако уходит gzip (предел сервера — на сжатый размер), из облака gzip распознаётся по сигнатуре и
//    распаковывается, несжатое (записанное клиентом до сжатия) берётся как есть. Всё остальное — sha256 базовой копии, «те же
//    байты», резерв, запись в локальное хранилище — только на несжатых байтах; сжатое в локальные слоты не попадает. Слот,
//    который в облаке не распаковался, — пометка «повреждён в облаке», локальное не трогается. Локальный слот в gzip (его мог
//    скачать открытый клиент без сжатия) при сверке распаковывается на месте.
//  - гонка с игрой (этап 74): игрок может сохранить в слот, пока клиент ждёт сеть. Каждая запись в локальный слот
//    (скачанное, «взять из облака», распакованное) — LocalSlots.replace: «записать, если слот побайтно тот же, по которому
//    решали (в том числе «слота не было»)», одной неделимой операцией хранилища (IndexedDB — одна транзакция readwrite).
//    Не тот — не пишем: те же байты, что в облаке, — принять версию, иначе конфликт (у «взять из облака» — конфликт остаётся). После отправки запоминается хэш ОТПРАВЛЕННЫХ байтов: слот, изменённый за
//    время PUT, остаётся «грязным» и уходит следующей сверкой;
//  - обрыв соединения при отправке тела больше предела (сервер отвечает 413 до чтения тела и закрывает соединение — fetch
//    видит сбой сети, а не 413) — тоже «слишком большой» (предел — из списка сервера, без него — api.md §6, config.ts).
// Платформа не знает игры: слоты — номера 0…count−1, байты и метка (метку даёт LocalSlots — слой app).

import { sha256Hex } from '../files.ts';
import { CloudApi, CloudError, type FetchFn, type Limits, type PutCondition, type SlotData, type SlotMeta } from './api.ts';
import { CLOUD_KEYS, type CloudConfig } from './config.ts';
import type { KeyValue } from './kv.ts';
import { isGzip, pack, PackError, unpack } from './pack.ts';
import { whoOf } from './who.ts';

/** Локальные слоты (слой app: хранилище сохранений порта). Запись — без отправки в облако. */
export interface LocalSlots {
  readonly count: number;
  read(n: number): Promise<Uint8Array | undefined>;
  /** Записать bytes в слот n, только если в нём сейчас ровно expected (undefined — слота нет), — неделимо (сравнение и запись
   *  одной транзакцией хранилища). → записано ли и что в слоте теперь. */
  replace(n: number, expected: Uint8Array | undefined, bytes: Uint8Array): Promise<{ ok: boolean; now: Uint8Array | undefined }>;
  /** Метка (имя позиции) для X-Save-Label; нет — null. */
  label(bytes: Uint8Array): string | null;
  /** Резерв слота (проигравшая локальная копия при «взять из облака»): одна на слот, новая заменяет старую. */
  writeBackup(n: number, bytes: Uint8Array): Promise<void>;
}

export interface Timers {
  now(): number;
  setTimeout(f: () => void, ms: number): unknown;
  clearTimeout(h: unknown): void;
}

const realTimers: Timers = { now: () => Date.now(), setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: h => clearTimeout(h as ReturnType<typeof setTimeout>) };

/** Запись слота в состоянии синхронизации. */
interface SlotRec {
  base: string | null;
  hash: string | null;
  /** Когда игрок сохранил в слот на этом устройстве (для показа в конфликте). */
  savedAt?: string | null;
  /** Когда сохранён резерв слота (null — резерва нет). */
  backupAt?: string | null;
  /** sha256 (несжатых) байтов, на которые сервер ответил 413: их не отправляем снова. */
  tooLarge?: string | null;
}
interface SyncFile { userId: string; lastSync: string | null; slots: SlotRec[] }
interface Session { token: string; userId: string; who?: string }

export type IssueKind = 'conflict' | 'deleted' | 'too_large' | 'broken';
export interface LocalInfo { size: number; label: string | null; savedAt: string | null }
/** Слот, который требует внимания игрока: конфликт версий, удалён в облаке, слишком большой (и сжатым), повреждён в облаке
 *  (не распаковался). cloud.size у конфликта — несжатый размер (версия облака скачана для сравнения); у «повреждён» — сжатый,
 *  как его знает сервер. */
export interface SlotIssue { slot: number; kind: IssueKind; local: LocalInfo | null; cloud: SlotMeta | null }

export interface CloudStatus {
  /** Есть токен сервера. */
  signedIn: boolean;
  /** Кто вошёл — почта или имя для показа (who.ts); вошли до этапа 102 или в токене их нет — null. */
  who: string | null;
  /** Сервер ответил 401 — токен забыт, нужен новый вход. */
  needLogin: boolean;
  busy: boolean;
  /** Время последней успешной сверки (ISO). */
  lastSync: string | null;
  /** Последняя ошибка (по-русски) или null. */
  error: string | null;
  /** Когда будет повтор после сбоя (мс по timers.now) или null. */
  retryAt: number | null;
  issues: SlotIssue[];
  /** Слоты с резервом (скачать файлом). */
  backups: { slot: number; savedAt: string }[];
}

export interface CloudSyncOptions {
  config: CloudConfig;
  fetch: FetchFn;
  kv: KeyValue;
  slots: LocalSlots;
  timers?: Timers;
  /** Состояние сменилось (оболочка перерисовывается). */
  onChange?: (s: CloudStatus) => void;
  /** Слот n заменён байтами из облака (окно Load перечитывает подписи). */
  onDownloaded?: (n: number) => void;
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** Сообщение игроку по ошибке облака. */
export function errorText(e: unknown): string {
  if (!(e instanceof CloudError)) return `cloud error: ${e instanceof Error ? e.message : String(e)}`;
  if (e.status === 0) return 'can’t reach the cloud server (are you offline?) — will retry later';
  if (e.code === 'invalid_google_token') return 'Google did not confirm the sign-in — please try again';
  if (e.status === 401) return 'your sign-in has expired — please sign in again (the saves on this device are safe)';
  if (e.code === 'google_unavailable') return 'the cloud server could not reach Google — try signing in later';
  if (e.status === 429) return `too many requests to the cloud — will retry in ${e.retryAfter ?? '…'} s`;
  if (e.status === 507) return 'the cloud is full — your saves stay on this device; will retry later';
  if (e.status >= 500) return `cloud server error (HTTP ${e.status}) — will retry later`;
  if (e.status === 403) return 'the cloud server does not accept requests from this site address';
  return `cloud error: ${e.code} (HTTP ${e.status})`;
}

export class CloudSync {
  readonly api: CloudApi;
  private readonly cfg: CloudConfig;
  private readonly kv: KeyValue;
  private readonly slots: LocalSlots;
  private readonly timers: Timers;
  private readonly onChange: (s: CloudStatus) => void;
  private readonly onDownloaded: (n: number) => void;
  private chain: Promise<void> = Promise.resolve();
  private syncQueued = false;
  private busy = 0;
  private needLogin = false;
  private error: string | null = null;
  private issues = new Map<number, SlotIssue>();
  private retryTimer: unknown = null;
  private retryAt: number | null = null;
  private failures = 0;
  /** Лимиты сервера из последнего списка: слишком большое сохранение не отправляем (413 — тоже понимаем). */
  private limits: Limits | null = null;
  /** Время сохранения игрока по слотам с начала текущей сверки (slotSaved во время операции; см. saveSync). */
  private readonly savedAt = new Map<number, string>();

  constructor(o: CloudSyncOptions) {
    this.cfg = o.config; this.kv = o.kv; this.slots = o.slots; this.timers = o.timers ?? realTimers;
    this.onChange = o.onChange ?? (() => {}); this.onDownloaded = o.onDownloaded ?? (() => {});
    this.api = new CloudApi(o.config.api, o.fetch, () => this.session()?.token ?? null, o.config.requestTimeoutMs);
  }

  // ------------------------------------------------------------------ состояние
  private session(): Session | null {
    try {
      const s = JSON.parse(this.kv.get(CLOUD_KEYS.session) ?? 'null') as Session | null;
      return s && typeof s.token === 'string' && typeof s.userId === 'string' ? s : null;
    } catch { return null; }
  }
  private syncFile(userId: string): SyncFile {
    let f: SyncFile | null = null;
    try { f = JSON.parse(this.kv.get(CLOUD_KEYS.sync) ?? 'null') as SyncFile | null; } catch { f = null; }
    if (!f || f.userId !== userId || !Array.isArray(f.slots)) f = { userId, lastSync: null, slots: [] };
    for (let i = 0; i < this.slots.count; i++) f.slots[i] ??= { base: null, hash: null };
    return f;
  }
  /** Записать состояние слотов. Время сохранения игрока (slotSaved), пришедшее, пока операция шла над своей копией f, не
   *  затирается (этап 74). */
  private saveSync(f: SyncFile): void {
    for (const [n, t] of this.savedAt) if (f.slots[n]) f.slots[n].savedAt = t;
    this.kv.set(CLOUD_KEYS.sync, JSON.stringify(f));
  }

  status(): CloudStatus {
    const s = this.session();
    const f = s ? this.syncFile(s.userId) : null;
    return {
      signedIn: s !== null, who: typeof s?.who === 'string' ? s.who : null, needLogin: this.needLogin, busy: this.busy > 0, lastSync: f?.lastSync ?? null, error: this.error,
      retryAt: this.retryAt, issues: [...this.issues.values()].sort((a, b) => a.slot - b.slot),
      backups: f ? f.slots.flatMap((r, slot) => (r.backupAt ? [{ slot, savedAt: r.backupAt }] : [])) : [],
    };
  }
  private changed(): void { this.onChange(this.status()); }

  /** Дождаться всех начатых операций (тесты, e2e). */
  idle(): Promise<void> { return this.chain; }

  /** Операции — по одной (общие состояние слотов и токен). Ошибка — в состояние; 401 — выход; сбой — повтор позже. */
  private run(f: () => Promise<void>): Promise<void> {
    this.chain = this.chain.then(async () => {
      this.busy++; this.changed();
      try {
        await f();
        this.error = null; this.failures = 0;
      } catch (e) {
        this.fail(e);
      } finally { this.busy--; this.changed(); }
    });
    return this.chain;
  }

  private fail(e: unknown): void {
    this.error = errorText(e);
    if (e instanceof CloudError && e.status === 401 && e.code !== 'invalid_google_token') { this.forget(); this.needLogin = true; return; }
    if (e instanceof CloudError && e.transient && this.session()) {
      const back = Math.min(this.cfg.retryMaxMs, this.cfg.retryFirstMs * this.cfg.retryFactor ** this.failures);
      this.failures++;
      this.schedule(Math.max(back, (e.retryAfter ?? 0) * 1000)); // число: с → мс (Retry-After — секунды)
    }
  }

  private schedule(ms: number): void {
    this.cancelRetry();
    this.retryAt = this.timers.now() + ms;
    this.retryTimer = this.timers.setTimeout(() => { this.retryTimer = null; this.retryAt = null; void this.sync(); }, ms);
  }
  private cancelRetry(): void {
    if (this.retryTimer !== null) this.timers.clearTimeout(this.retryTimer);
    this.retryTimer = null; this.retryAt = null;
  }

  private forget(): void {
    this.kv.remove(CLOUD_KEYS.session);
    this.cancelRetry();
    this.issues.clear();
    this.failures = 0;
  }

  // ------------------------------------------------------------------ вход и выход
  /** Открытие страницы: есть токен — сверка; нет — ничего (ни одного запроса). */
  start(): Promise<void> { return this.session() ? this.sync() : Promise.resolve(); }

  /** Вход: ID-токен Google (credential GIS) → токен сервера; сразу сверка. ID-токен не хранится; подпись «кто вошёл» — who.ts. */
  signIn(credential: string): Promise<void> {
    return this.run(async () => {
      const r = await this.api.login(credential);
      const who = whoOf(credential);
      this.kv.set(CLOUD_KEYS.session, JSON.stringify({ token: r.token, userId: r.userId, ...(who ? { who } : {}) } satisfies Session));
      this.needLogin = false;
      this.saveSync(this.syncFile(r.userId)); // другой аккаунт — состояние слотов с нуля
      await this.doSync();
    });
  }

  /** Выход: отозвать токен на сервере (если не вышло — всё равно забыть локально). Сохранения не трогаются. */
  signOut(): Promise<void> {
    return this.run(async () => {
      if (this.session()) await this.api.logout().catch(() => {});
      this.forget();
      this.needLogin = false;
    });
  }

  /** Удалить аккаунт и все сохранения на сервере (подтверждение — забота оболочки). Локальные сохранения остаются. */
  deleteAccount(): Promise<void> {
    return this.run(async () => {
      if (!this.session()) return;
      await this.api.deleteAccount();
      this.forget();
      this.kv.remove(CLOUD_KEYS.sync);
      this.needLogin = false;
    });
  }

  /** Сеть вернулась (событие online): повтор сразу. */
  online(): Promise<void> { return this.session() && (this.retryTimer !== null || this.error) ? (this.cancelRetry(), this.sync()) : Promise.resolve(); }

  /** Остановить таймер повтора (страница закрывается, тесты). */
  dispose(): void { this.cancelRetry(); }

  // ------------------------------------------------------------------ синхронизация
  /** Игрок сохранил в слот n: запомнить время и сверить (отправит слот). Без входа — ничего. */
  slotSaved(n: number): Promise<void> {
    const s = this.session();
    if (!s) return Promise.resolve();
    const f = this.syncFile(s.userId);
    this.savedAt.set(n, new Date(this.timers.now()).toISOString());
    this.saveSync(f);
    return this.sync();
  }

  /** Сверка всех слотов (повторный вызов, пока сверка в очереди, — та же сверка). */
  sync(): Promise<void> {
    if (!this.session()) return Promise.resolve();
    if (this.syncQueued) return this.chain;
    this.syncQueued = true;
    return this.run(async () => { this.syncQueued = false; await this.doSync(); });
  }

  private async doSync(): Promise<void> {
    const s = this.session();
    if (!s) return;
    this.cancelRetry();
    const f = this.syncFile(s.userId);
    this.savedAt.clear(); // уже в f
    const listed = await this.api.list();
    this.limits = listed.limits;
    const cloud = new Map(listed.slots.map(m => [m.slot, m]));
    const issues = new Map<number, SlotIssue>();
    let n = 0;
    try {
      for (; n < this.slots.count; n++) {
        const rec = f.slots[n], local = await this.readLocal(n);
        const hash = local ? await sha256Hex(local) : null;
        const dirty = local !== undefined && hash !== rec.hash;
        const c = cloud.get(n);
        if (c) {
          try {
            if (!local) await this.download(n, f, local, issues, c);
            else if (c.version === rec.base) { if (dirty) await this.push(n, f, local, hash!, { ifMatch: c.version }, issues); }
            else if (!dirty) await this.download(n, f, local, issues, c);
            else await this.reconcile(n, rec, local, hash!, issues, c); // облако изменилось, а локальная копия тоже
          } catch (e) {
            if (!(e instanceof PackError)) throw e;
            issues.set(n, this.issue(n, 'broken', local, rec, c)); // в облаке не распаковалось: локальное не тронуто
          }
        } else if (rec.base !== null) {
          if (local) issues.set(n, this.issue(n, 'deleted', local, rec, null)); // удалён на другом устройстве: локальный не трогаем
          else { rec.base = null; rec.hash = null; }
        } else if (local) await this.push(n, f, local, hash!, { ifNoneMatch: true }, issues);
      }
      f.lastSync = new Date(this.timers.now()).toISOString();
    } finally {
      this.saveSync(f);
      // сбой посреди сверки: у ещё не сверенных слотов — прежние пометки (конфликт не пропадает из-за сети)
      for (const [k, v] of this.issues) if (k >= n && !issues.has(k)) issues.set(k, v);
      this.issues = issues;
    }
  }

  private issue(n: number, kind: IssueKind, local: Uint8Array | undefined, rec: SlotRec, cloud: SlotMeta | null): SlotIssue {
    return { slot: n, kind, cloud, local: local ? { size: local.length, label: this.slots.label(local), savedAt: rec.savedAt ?? null } : null };
  }

  /** Локальный слот; в gzip (скачан клиентом без сжатия) — распаковать и записать на место несжатым. Не распаковался — как есть.
   *  Слот сменился за время распаковки — не пишем, читаем заново. */
  private async readLocal(n: number): Promise<Uint8Array | undefined> {
    const b = await this.slots.read(n);
    if (!b || !isGzip(b)) return b;
    let raw: Uint8Array;
    try { raw = await unpack(b, this.cfg.maxUnpackedBytes); } catch (e) { if (e instanceof PackError) return b; throw e; }
    if (!(await this.slots.replace(n, b, raw)).ok) return this.readLocal(n);
    this.onDownloaded(n);
    return raw;
  }

  /** Слот из облака, несжатый; пуст — null; не распаковался — PackError. */
  private async cloudRead(n: number): Promise<SlotData | null> {
    const d = await this.api.read(n);
    return d && { ...d, bytes: await unpack(d.bytes, this.cfg.maxUnpackedBytes) };
  }

  /** Облако не совпадает с базовой копией, локальная изменена: те же (несжатые) байты — принять версию облака, иначе конфликт
   *  (размер облачной версии — несжатый), пусто — «удалён». Не распаковалось — PackError. */
  private async reconcile(n: number, rec: SlotRec, local: Uint8Array, hash: string, issues: Map<number, SlotIssue>, seen: SlotMeta): Promise<void> {
    this.compare(n, rec, local, hash, await this.cloudRead(n), issues, seen);
  }

  /** Версия облака d против локальных байтов: те же — принять версию (хэш базы — этих байтов: если слот с тех пор сменился,
   *  он «грязный»), иначе конфликт; d нет — «удалён». */
  private compare(n: number, rec: SlotRec, local: Uint8Array, hash: string, d: SlotData | null, issues: Map<number, SlotIssue>, seen: SlotMeta): void {
    if (d && sameBytes(d.bytes, local)) { rec.base = d.version; rec.hash = hash; rec.tooLarge = null; return; }
    issues.set(n, this.issue(n, d ? 'conflict' : 'deleted', local, rec,
      d ? { slot: n, size: d.bytes.length, version: d.version, label: d.label, updatedAt: d.updatedAt ?? seen.updatedAt } : null));
  }

  private async push(n: number, f: SyncFile, local: Uint8Array, hash: string, cond: PutCondition, issues: Map<number, SlotIssue>): Promise<void> {
    const rec = f.slots[n];
    if (rec.tooLarge === hash) { issues.set(n, this.issue(n, 'too_large', local, rec, null)); return; }
    const body = await pack(local);
    if (this.limits && body.length > this.limits.maxSlotBytes) { issues.set(n, this.issue(n, 'too_large', local, rec, null)); return; }
    try {
      const m = await this.api.write(n, body, this.slots.label(local), cond);
      rec.base = m.version; rec.hash = hash; rec.tooLarge = null;
    } catch (e) {
      if (!(e instanceof CloudError)) throw e;
      if (e.code === 'version_mismatch' && e.slot) {
        // облако изменилось: скачать и сравнить несжатое (сжатые байты разных клиентов не сравнимы)
        try { await this.reconcile(n, rec, local, hash, issues, e.slot); } catch (x) {
          if (!(x instanceof PackError)) throw x;
          issues.set(n, this.issue(n, 'broken', local, rec, e.slot));
        }
      } else if (e.code === 'version_mismatch') issues.set(n, this.issue(n, 'deleted', local, rec, null));
      else if (e.status === 413 || (e.status === 0 && body.length > (this.limits?.maxSlotBytes ?? this.cfg.maxSlotBytes))) {
        // 413 — или обрыв соединения на теле больше предела: сервер ответил 413, не дочитав тело, и закрыл соединение
        rec.tooLarge = hash; issues.set(n, this.issue(n, 'too_large', local, rec, null));
      } else throw e;
    }
  }

  /** Скачать версию облака в слот, локальная копия которого была before (не изменена или нет). Игрок сохранил в слот, пока шёл
   *  GET (или в любой момент до записи — replace неделим), — не пишем: свежее сохранение сверяется с облаком как изменённая локальная копия (те же байты или конфликт). */
  private async download(n: number, f: SyncFile, before: Uint8Array | undefined, issues: Map<number, SlotIssue>, seen: SlotMeta): Promise<void> {
    const d = await this.cloudRead(n);
    if (!d) return; // удалили между списком и чтением — в следующую сверку
    const rec = f.slots[n], h = await sha256Hex(d.bytes);
    const { ok, now } = await this.slots.replace(n, before, d.bytes);
    if (!ok) {
      if (now) this.compare(n, rec, now, await sha256Hex(now), d, issues, seen);
      return; // слот исчез — в следующую сверку
    }
    rec.base = d.version; rec.hash = h; rec.savedAt = d.updatedAt; this.savedAt.delete(n);
    this.onDownloaded(n);
  }

  // ------------------------------------------------------------------ решения игрока
  /** «Оставить мою» (конфликт, повреждён в облаке) или «отправить заново» (удалён в облаке): записать локальную поверх того,
   *  что в облаке сейчас. */
  keepMine(n: number): Promise<void> {
    return this.run(async () => {
      const s = this.session(), is = this.issues.get(n);
      if (!s || !is) return;
      const f = this.syncFile(s.userId), local = await this.readLocal(n);
      const issues = new Map(this.issues);
      issues.delete(n);
      try {
        if (local) await this.push(n, f, local, await sha256Hex(local), is.cloud ? { ifMatch: is.cloud.version } : { ifNoneMatch: true }, issues);
      } finally { this.saveSync(f); this.issues = issues; }
    });
  }

  /** «Взять из облака»: локальная копия — в резерв слота, на её место — версия облака. */
  takeCloud(n: number): Promise<void> {
    return this.run(async () => {
      const s = this.session(), is = this.issues.get(n);
      if (!s || !is) return;
      const f = this.syncFile(s.userId), rec = f.slots[n];
      let d: SlotData | null;
      try { d = await this.cloudRead(n); } catch (e) {
        if (!(e instanceof PackError)) throw e;
        this.issues.set(n, { ...is, kind: 'broken' }); return; // локальное не тронуто
      }
      if (!d) { this.issues.set(n, { ...is, kind: 'deleted', cloud: null }); return; }
      const local = await this.readLocal(n), h = await sha256Hex(d.bytes);
      if (local) { await this.slots.writeBackup(n, local); rec.backupAt = new Date(this.timers.now()).toISOString(); }
      // игрок сохранил в слот, пока шли запрос и резерв: не заменяем (replace — неделимо) — конфликт остаётся, свежее сверится
      // следующей сверкой
      if (!(await this.slots.replace(n, local, d.bytes)).ok) { this.saveSync(f); return; }
      rec.base = d.version; rec.hash = h; rec.savedAt = d.updatedAt; rec.tooLarge = null; this.savedAt.delete(n);
      this.saveSync(f);
      this.issues.delete(n);
      this.onDownloaded(n);
    });
  }
}
