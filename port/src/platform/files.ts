// Шов «источник файлов игры»: код порта знает только «список путей + чтение файла по пути».
// Пути — относительно каталога игры, через «/», как в манифесте этапа 0 (`data/selap.txt`, `data/campaign/init.dat`).
// Реализации: память (тесты), диск (node — ./node/disk.ts), сервер по адресу и манифесту (здесь);
// загруженные пользователем (папка / zip, хранение в IndexedDB) — ./upload.ts, ./store.ts, ./idb.ts, тем же интерфейсом.
// Чистый код для браузера: без fs; fetch и crypto.subtle — стандартные (есть и в node).

import type { LocalCopy } from './cache.ts';

export interface GameFiles {
  /** Откуда файлы: для отчётов и лаборатории. */
  readonly origin: string;
  /** Все пути источника (отсортированы). */
  list(): readonly string[];
  has(path: string): boolean;
  /** Прочитать файл; нет — GameFileMissing. */
  read(path: string): Promise<Uint8Array>;
}

export class GameFileMissing extends Error {
  readonly path: string;
  constructor(path: string, origin: string) {
    super(`Game file “${path}” is missing (${origin})`);
    this.name = 'GameFileMissing';
    this.path = path;
  }
}

/** Привести путь к виду манифеста: без ведущих «./» и «/», разделитель «/». */
export function normPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^(\.\/|\/)+/, '');
}

// ---------------------------------------------------------------- манифест

export interface ManifestEntry { path: string; sha256: string }

/** Манифест в формате sha256sum: «<64 hex>  <путь>» построчно (stages/0-oracle/out/manifest-install.sha256). */
export function parseManifest(text: string): ManifestEntry[] {
  const out: ManifestEntry[] = [];
  for (const line of text.split('\n')) {
    const m = /^([0-9a-f]{64}) [ *](.+)$/.exec(line.replace(/\r$/, ''));
    if (m) out.push({ sha256: m[1], path: normPath(m[2]) });
  }
  return out;
}

export function formatManifest(entries: readonly ManifestEntry[]): string {
  return entries.map(e => `${e.sha256}  ${e.path}\n`).join('');
}

/** sha256 в hex (crypto.subtle — браузер и node). */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>));
  let s = '';
  for (const b of d) s += b.toString(16).padStart(2, '0');
  return s;
}

/** Сверка источника с манифестом: каких файлов нет и у каких другой sha256 (читает все файлы манифеста из `only`). */
export async function verifyAgainstManifest(files: GameFiles, manifest: readonly ManifestEntry[], only?: (p: string) => boolean):
  Promise<{ missing: string[]; mismatched: string[]; ok: number }> {
  const missing: string[] = [], mismatched: string[] = [];
  let ok = 0;
  for (const e of manifest) {
    if (only && !only(e.path)) continue;
    if (!files.has(e.path)) { missing.push(e.path); continue; }
    if (await sha256Hex(await files.read(e.path)) === e.sha256) ok++; else mismatched.push(e.path);
  }
  return { missing, mismatched, ok };
}

// ---------------------------------------------------------------- память

export function memoryFiles(entries: Record<string, Uint8Array>, origin = 'memory'): GameFiles {
  const map = new Map(Object.entries(entries).map(([k, v]) => [normPath(k), v]));
  const paths = [...map.keys()].sort();
  return {
    origin,
    list: () => paths,
    has: p => map.has(normPath(p)),
    async read(p) {
      const b = map.get(normPath(p));
      if (!b) throw new GameFileMissing(normPath(p), origin);
      return b;
    },
  };
}

// ---------------------------------------------------------------- сервер

export interface ServerOptions {
  /** Адрес каталога игры на сервере, с «/» в конце (дев-сервер: `/game/`). */
  base: string;
  /** Имя манифеста относительно base. */
  manifest?: string;
  /** Сверять sha256 каждого прочитанного файла с манифестом. */
  verify?: boolean;
  fetch?: typeof fetch;
  /** Этап 56: локальная копия (./cache.ts): файл с тем же sha256, что в манифесте, читается из неё, без сети. */
  cache?: LocalCopy;
}

export const SERVER_MANIFEST = 'manifest.sha256';

/** Файлы с сервера: список — из манифеста, чтение — GET base + путь. */
export async function serverFiles(opts: ServerOptions): Promise<GameFiles> {
  const f = opts.fetch ?? fetch;
  const base = opts.base.endsWith('/') ? opts.base : opts.base + '/';
  // манифест — всегда с сервера, мимо HTTP-кэша: он и есть проверка актуальности локальной копии (этап 56)
  const mres = await f(base + (opts.manifest ?? SERVER_MANIFEST), opts.cache ? { cache: 'no-cache' } : undefined);
  if (!mres.ok) throw new Error(`No game file list: ${base}${opts.manifest ?? SERVER_MANIFEST} (${mres.status})`);
  const manifest = parseManifest(await mres.text());
  const sums = new Map(manifest.map(e => [e.path, e.sha256]));
  const paths = [...sums.keys()].sort();
  const origin = `server ${base}`;
  const cache = opts.cache;
  cache?.prune(base, sums);
  return {
    origin,
    list: () => paths,
    has: p => sums.has(normPath(p)),
    async read(p) {
      const path = normPath(p);
      const sum = sums.get(path);
      if (sum === undefined) throw new GameFileMissing(path, origin);
      const kept = await cache?.get(base + path, sum);
      if (kept) return kept;
      const res = await f(base + path.split('/').map(encodeURIComponent).join('/'));
      if (!res.ok) throw new GameFileMissing(path, `${origin}, HTTP ${res.status}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (opts.verify && await sha256Hex(bytes) !== sum) throw new Error(`sha256 of “${path}” does not match the file list (${origin})`);
      cache?.put(base + path, sum, bytes);
      return bytes;
    },
  };
}
