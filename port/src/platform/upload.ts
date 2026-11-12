// Файлы игры, загруженные пользователем: папка установленной игры или zip → поиск корня игры → сверка sha256
// с манифестом сборки → хранилище (store.ts) → GameFiles. Отчёт: сколько совпало, каких не хватает, какие отличаются;
// «обязательные» (нужны режиму, флаг в манифесте) отдельно от остальных; лишние файлы игнорируются.
// Пути сопоставляются с манифестом без учёта регистра (копии под Windows), в хранилище — путь в написании манифеста.

import { GameFileMissing, normPath, sha256Hex, type GameFiles, type ManifestEntry } from './files.ts';
import { blobSource, readZip } from './zip.ts';
import type { FileStore, StoreMeta } from './store.ts';

// ---------------------------------------------------------------- манифест сборки «принеси свои»

/** Файл манифеста, вшитый в сборку: `files` — [путь, sha256, 1 — обязательный / 0 — нет]. */
export interface GameManifestJson {
  format: 1;
  /** Откуда собран (для людей). */
  source: string;
  files: [string, string, 0 | 1][];
}

export const GAME_MANIFEST_FILE = 'game-manifest.json';

export interface GameManifest {
  /** sha256 текста манифеста — версия; хранилище с другой версией считается пустым. */
  readonly id: string;
  readonly entries: readonly ManifestEntry[];
  readonly required: ReadonlySet<string>;
  /** Путь в нижнем регистре → путь манифеста. */
  readonly byLower: ReadonlyMap<string, string>;
  readonly sums: ReadonlyMap<string, string>;
}

export async function parseGameManifest(text: string): Promise<GameManifest> {
  const j = JSON.parse(text) as GameManifestJson;
  if (j.format !== 1 || !Array.isArray(j.files)) throw new Error('манифест файлов игры: неизвестный формат');
  const entries: ManifestEntry[] = [], required = new Set<string>(), byLower = new Map<string, string>(), sums = new Map<string, string>();
  for (const [p, sha, req] of j.files) {
    const path = normPath(p);
    if (byLower.has(path.toLowerCase())) throw new Error(`манифест файлов игры: пути различаются только регистром: ${path}`);
    entries.push({ path, sha256: sha });
    byLower.set(path.toLowerCase(), path);
    sums.set(path, sha);
    if (req) required.add(path);
  }
  return { id: await sha256Hex(new TextEncoder().encode(text)), entries, required, byLower, sums };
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
  /** Все обязательные на месте и совпали. */
  complete: boolean;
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

export function emptyReport(m: GameManifest, meta?: StoreMeta): UploadReport {
  const status = meta && meta.manifestId === m.id ? meta.status : {};
  const g = groupReports(m, status);
  return { root: meta?.root ?? null, uploaded: 0, matched: 0, caseFixed: 0, ignored: 0, errors: [], ...g,
    complete: g.required.missing.length === 0 && g.required.mismatched.length === 0 };
}

export interface ImportProgress { done: number; total: number; path: string }

/**
 * Принять загрузку: найти корень, сверить sha256 каждого файла манифеста, сложить в хранилище (и совпавшие,
 * и отличающиеся — последние помечены «bad»). Загрузки копятся: вторая дополняет первую.
 */
export async function importUpload(entries: readonly UploadEntry[], m: GameManifest, store: FileStore,
  onProgress?: (p: ImportProgress) => void): Promise<UploadReport> {
  const old = await store.getMeta();
  const status: StoreMeta['status'] = old && old.manifestId === m.id ? { ...old.status } : {};
  if (old && old.manifestId !== m.id) await store.clear();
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
  const errors: string[] = [];
  let batch: [string, Uint8Array][] = [], batchBytes = 0, done = 0;
  const flush = async () => { if (batch.length) await store.putMany(batch); batch = []; batchBytes = 0; };
  for (const [e, canon] of todo) {
    onProgress?.({ done, total: todo.length, path: canon });
    try {
      const bytes = await e.read();
      status[canon] = await sha256Hex(bytes) === m.sums.get(canon) ? 'ok' : 'bad';
      batch.push([canon, bytes]);
      batchBytes += bytes.length;
      if (batch.length >= 64 || batchBytes >= 16 << 20) await flush();
    } catch (err) {
      errors.push(`${e.path}: ${err instanceof Error ? err.message : String(err)}`);
    }
    done++;
  }
  await flush();
  onProgress?.({ done, total: todo.length, path: '' });
  const meta: StoreMeta = { manifestId: m.id, status, root: root ?? '', accepted: old?.manifestId === m.id ? old.accepted : false };
  await store.setMeta(meta);
  const g = groupReports(m, status);
  return { root, uploaded: entries.length, matched: todo.length, caseFixed, ignored, errors, ...g,
    complete: g.required.missing.length === 0 && g.required.mismatched.length === 0 };
}

/** Файлы из хранилища как GameFiles: список — что загружено (совпавшие и отличающиеся), чтение — из хранилища. */
export function storedFiles(store: FileStore, meta: StoreMeta): GameFiles {
  const paths = Object.keys(meta.status).sort();
  const set = new Set(paths);
  const origin = `загруженные пользователем (${store.kind})`;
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
