// Файлы игры, загруженные пользователем: папка установленной игры или zip → поиск корня игры → сверка sha256
// с манифестом сборки → хранилище (store.ts) → GameFiles. Отчёт: сколько совпало, каких не хватает, какие отличаются;
// «обязательные» (нужны режиму, флаг в манифесте) отдельно от остальных; лишние файлы игнорируются.
// Пути сопоставляются с манифестом без учёта регистра (копии под Windows), в хранилище — путь в написании манифеста.
// Этап 59 — мягкая сверка: не совпал sha256 — «другая версия», файл принят, игра не блокируется (предупреждение в отчёте);
// игру блокирует только отсутствие обязательного файла. Запись — порциями; между файлами поток уступается (страница
// не замирает); нехватка места — QuotaError (заранее по estimate(), если размеры известны, и при записи), в мете — только
// то, что действительно записано.

import { GameFileMissing, normPath, sha256Hex, type GameFiles, type ManifestEntry } from './files.ts';
import { blobSource, readZip } from './zip.ts';
import { PORT_REQUIRED } from './required.gen.ts';
import type { FileStore, StoreMeta } from './store.ts';
import { ensureSpace, freeSpace as freeSpaceOf, isQuotaError, QuotaError, type StorageProbe } from './quota.ts';

// ---------------------------------------------------------------- манифест сборки «принеси свои»

/** Файл манифеста, вшитый в сборку: `files` — [путь, sha256, 1 — обязательный / 0 — нет]. */
export interface GameManifestJson {
  format: 1;
  /** Версия манифеста в сборке (node/site-manifest.ts); нет — sha256 текста. */
  id?: string;
  /** Откуда собран (для людей; в сборку не идёт). */
  source?: string;
  files: [string, string, 0 | 1][];
}

export const GAME_MANIFEST_FILE = 'game-manifest.json';

export interface GameManifest {
  /** Версия (sha256 исходного текста манифеста); хранилище с другой версией считается пустым. */
  readonly id: string;
  readonly entries: readonly ManifestEntry[];
  readonly required: ReadonlySet<string>;
  /** Путь в нижнем регистре → путь манифеста. */
  readonly byLower: ReadonlyMap<string, string>;
  readonly sums: ReadonlyMap<string, string>;
}

export async function parseGameManifest(text: string): Promise<GameManifest> {
  const j = JSON.parse(text) as GameManifestJson;
  if (j.format !== 1 || !Array.isArray(j.files)) throw new Error('game file list: unknown format');
  const entries: ManifestEntry[] = [], required = new Set<string>(), byLower = new Map<string, string>(), sums = new Map<string, string>();
  for (const [p, sha, req] of j.files) {
    const path = normPath(p);
    if (byLower.has(path.toLowerCase())) throw new Error(`game file list: paths differ only in letter case: ${path}`);
    entries.push({ path, sha256: sha });
    byLower.set(path.toLowerCase(), path);
    sums.set(path, sha);
    if (req) required.add(path);
  }
  // этап 106: обязательные сверх флагов манифеста — не в его тексте, чтобы не менять id (загруженное игроком остаётся в силе)
  for (const p of PORT_REQUIRED) if (sums.has(p)) required.add(p);
  return { id: j.id ?? await sha256Hex(new TextEncoder().encode(text)), entries, required, byLower, sums };
}

// ---------------------------------------------------------------- что отдал пользователь

/** Файл из загрузки: путь как в папке/архиве (с любым корнем), чтение по требованию. */
export interface UploadEntry {
  readonly path: string;
  read(): Promise<Uint8Array>;
}

/** Файлы из <input type=file> (webkitRelativePath — для папки) или drag&drop; zip раскрывается в записи «<путь zip>/<запись>». */
export async function entriesFromFiles(files: Iterable<File>, onZip?: (name: string) => void): Promise<UploadEntry[]> {
  const out: UploadEntry[] = [];
  for (const f of files) {
    const path = normPath((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name);
    if (/\.zip$/i.test(path)) {
      onZip?.(path);
      out.push(...await entriesFromZip(f, path));
    } else out.push({ path, read: async () => new Uint8Array(await f.arrayBuffer()) });
  }
  return out;
}

export async function entriesFromZip(zip: Blob, prefix = ''): Promise<UploadEntry[]> {
  const entries = await readZip(blobSource(zip));
  return entries.map(e => ({ path: normPath((prefix ? prefix + '/' : '') + e.path), read: () => e.read() }));
}

/**
 * Корень игры в загрузке: префикс (каталоги), после отбрасывания которого больше всего путей совпадает с манифестом
 * (без учёта регистра); при равенстве — более короткий. Не нашлось ни одного совпадения — null.
 */
export function findRoot(paths: readonly string[], m: GameManifest): string | null {
  const votes = new Map<string, number>();
  for (const p of paths) {
    const parts = normPath(p).split('/');
    for (let k = 0; k < parts.length; k++)
      if (m.byLower.has(parts.slice(k).join('/').toLowerCase())) {
        const pre = parts.slice(0, k).join('/');
        votes.set(pre, (votes.get(pre) ?? 0) + 1);
      }
  }
  let best: string | null = null, n = 0;
  for (const [pre, c] of votes) if (c > n || (c === n && best !== null && pre.length < best.length)) { best = pre; n = c; }
  return best;
}

// ---------------------------------------------------------------- отчёт

export interface GroupReport {
  total: number;
  ok: number;
  missing: string[];
  mismatched: string[];
}

export interface UploadReport {
  /** Корень игры в загрузке ('' — сам выбранный каталог/архив; null — не найден). */
  root: string | null;
  /** Последняя загрузка: файлов всего; совпавших по пути с манифестом; с исправленным регистром; лишних. */
  uploaded: number;
  matched: number;
  caseFixed: number;
  ignored: number;
  /** Ошибки чтения отдельных файлов (битый архив и т. п.). */
  errors: string[];
  /** Итог по хранилищу (всё загруженное до сих пор). */
  required: GroupReport;
  other: GroupReport;
  /** Все обязательные на месте (совпали или «другая версия») — игра стартует. Этап 59: раньше требовалось и совпадение. */
  complete: boolean;
  /** Все обязательные на месте и все загруженные совпали с эталоном. */
  exact: boolean;
  /** «Другая версия»: файлы (обязательные первыми), sha256 которых не совпал с манифестом. */
  differs: string[];
  /** Откуда последняя загрузка (цепочка источника; '' — не сказано). */
  origin: string;
}

/** Отчёт по статусам хранилища. */
export function groupReports(m: GameManifest, status: StoreMeta['status']): { required: GroupReport; other: GroupReport } {
  const g = (): GroupReport => ({ total: 0, ok: 0, missing: [], mismatched: [] });
  const required = g(), other = g();
  for (const e of m.entries) {
    const r = m.required.has(e.path) ? required : other;
    r.total++;
    const s = status[e.path];
    if (s === 'ok') r.ok++; else if (s === 'bad') r.mismatched.push(e.path); else r.missing.push(e.path);
  }
  return { required, other };
}

/** Итог мягкой сверки по группам: complete — нет только «нет файла» среди обязательных. */
export function softVerdict(g: { required: GroupReport; other: GroupReport }): Pick<UploadReport, 'complete' | 'exact' | 'differs'> {
  const differs = [...g.required.mismatched, ...g.other.mismatched];
  const complete = g.required.missing.length === 0;
  return { complete, exact: complete && differs.length === 0, differs };
}

export function emptyReport(m: GameManifest, meta?: StoreMeta): UploadReport {
  const status = meta && meta.manifestId === m.id ? meta.status : {};
  const g = groupReports(m, status);
  return { root: meta?.root ?? null, uploaded: 0, matched: 0, caseFixed: 0, ignored: 0, errors: [], ...g, ...softVerdict(g),
    origin: meta && meta.manifestId === m.id ? meta.origin ?? '' : '' };
}

export interface ImportProgress { done: number; total: number; path: string }

export interface ImportOptions {
  /** Место в хранилище: проверка заранее (если размеры файлов известны). */
  storage?: StorageProbe;
  /** Откуда загрузка (цепочка источника) — в мету и отчёт. */
  origin?: string;
  /** Уступать поток не реже, чем раз в столько мс (0 — после каждого файла). По умолчанию 30. */
  yieldMs?: number;
}

/** Уступить поток: отрисовка, события (setTimeout — есть и в node). */
export const yieldThread = (): Promise<void> => new Promise(r => setTimeout(r, 0));
const nowMs = () => (globalThis.performance ?? Date).now();
const YIELD_MS = 30; // число: дольше — страница заметно «подвисает» между кадрами хода
const BATCH_FILES = 64, BATCH_BYTES = 16 << 20; // число: порция записи — до 64 файлов или 16 МБ в одной транзакции

/**
 * Принять загрузку: найти корень, сверить sha256 каждого файла манифеста, сложить в хранилище (и совпавшие,
 * и отличающиеся — последние помечены «bad», «другая версия»). Загрузки копятся: вторая дополняет первую.
 * Нехватка места — QuotaError: заранее (estimate, если размеры известны) — ничего не записано; во время записи — мета
 * сохраняется только с записанными порциями (недописанное не считается загруженным).
 */
export async function importUpload(entries: readonly UploadEntry[], m: GameManifest, store: FileStore,
  onProgress?: (p: ImportProgress) => void, opts: ImportOptions = {}): Promise<UploadReport> {
  const old = await store.getMeta();
  const same = !!old && old.manifestId === m.id;
  const root = findRoot(entries.map(e => e.path), m);
  const pre = root ? root.toLowerCase() + '/' : '';
  const todo: [UploadEntry, string][] = [];
  let caseFixed = 0, ignored = 0;
  for (const e of entries) {
    const lower = normPath(e.path).toLowerCase();
    const canon = root === null || !lower.startsWith(pre) ? undefined : m.byLower.get(lower.slice(pre.length));
    if (!canon) { ignored++; continue; }
    if (normPath(e.path).slice(pre.length) !== canon) caseFixed++;
    todo.push([e, canon]);
  }
  // место — заранее, если размеры известны (файлы пользователя, образ, инсталлятор); заменяемые файлы не считаются
  const sizeOf = (e: UploadEntry) => (e as { size?: number }).size;
  if (todo.length && todo.every(([e]) => typeof sizeOf(e) === 'number')) {
    const oldSizes = same ? old.sizes ?? {} : {};
    const need = todo.reduce((a, [e, c]) => a + Math.max(0, sizeOf(e)! - (oldSizes[c] ?? 0)), 0);
    await ensureSpace(opts.storage, `the game files (${todo.length})`, need);
  }
  if (old && !same) await store.clear();
  const status: StoreMeta['status'] = same ? { ...old.status } : {};
  const sizes: Record<string, number> = same ? { ...old.sizes ?? {} } : {};
  const errors: string[] = [];
  let batch: [string, Uint8Array][] = [], batchBytes = 0, done = 0;
  const written = new Set<string>(), readSizes = new Map<string, number>();
  let pend: [string, 'ok' | 'bad', number][] = [];
  const flush = async () => {
    if (batch.length) await store.putMany(batch);
    for (const [p, st, n] of pend) { status[p] = st; sizes[p] = n; written.add(p); }
    batch = []; batchBytes = 0; pend = [];
  };
  const meta = (): StoreMeta => ({ manifestId: m.id, status, root: root ?? '', accepted: same ? old.accepted : false, sizes,
    origin: opts.origin ?? (same ? old.origin : undefined) });
  const yieldMs = opts.yieldMs ?? YIELD_MS;
  let last = nowMs();
  try {
    for (const [e, canon] of todo) {
      onProgress?.({ done, total: todo.length, path: canon });
      try {
        const bytes = await e.read();
        pend.push([canon, await sha256Hex(bytes) === m.sums.get(canon) ? 'ok' : 'bad', bytes.length]);
        batch.push([canon, bytes]);
        batchBytes += bytes.length;
        if (batch.length >= BATCH_FILES || batchBytes >= BATCH_BYTES) await flush();
      } catch (err) {
        if (isQuotaError(err)) throw err;
        errors.push(`${e.path}: ${err instanceof Error ? err.message : String(err)}`);
      }
      done++;
      if (nowMs() - last >= yieldMs) { await yieldThread(); last = nowMs(); }
    }
    await flush();
  } catch (err) {
    if (!isQuotaError(err)) throw err;
    // порция, на которой кончилось место, не записана (транзакция откатилась) — в мету не идёт
    for (const [p, , n] of pend) readSizes.set(p, n);
    batch = []; pend = [];
    try { await store.setMeta(meta()); } catch { /* и мета не влезла — остаётся прежняя: она описывает записанное раньше */ }
    // сколько ещё нужно: размеры прочитанных, но не записанных, и известные размеры непрочитанных
    const rest = todo.filter(([, c]) => !written.has(c));
    const known = rest.map(([x, c]) => sizeOf(x) ?? readSizes.get(c));
    const need = known.reduce<number>((a, n) => a + (n ?? 0), 0);
    throw err instanceof QuotaError ? err : new QuotaError(`the game files (${written.size} of ${todo.length} saved)`, need,
      await freeSpaceOf(opts.storage), known.some(n => n === undefined));
  }
  onProgress?.({ done, total: todo.length, path: '' });
  const mt = meta();
  await store.setMeta(mt);
  const g = groupReports(m, status);
  return { root, uploaded: entries.length, matched: todo.length, caseFixed, ignored, errors, ...g, ...softVerdict(g), origin: mt.origin ?? '' };
}

/** Файлы из хранилища как GameFiles: список — что загружено (совпавшие и отличающиеся), чтение — из хранилища. */
export function storedFiles(store: FileStore, meta: StoreMeta): GameFiles {
  const paths = Object.keys(meta.status).sort();
  const set = new Set(paths);
  const origin = `your files (${store.kind})`;
  return {
    origin,
    list: () => paths,
    has: p => set.has(normPath(p)),
    async read(p) {
      const path = normPath(p);
      const b = set.has(path) ? await store.get(path) : undefined;
      if (!b) throw new GameFileMissing(path, origin);
      return b;
    },
  };
}
