// Этап 61: ролики из того, что принёс пользователь (тот же импорт, что файлы игры, ../import-any.ts). Нужные Prophecy
// `movie/<имя>.mpg` (manifest.ts) ищутся на любом уровне цепочки источника: в образе CD2 они — файлы самой iso9660 рядом с
// setup.exe (не внутри Wise), в папке/zip установки — `movie/`, если есть. Исходники копируются в хранилище как есть
// (по ролику: читается кусками, в памяти — один ролик, образ целиком не грузится), со сверкой sha256 (мягкой). Тот же
// исходник уже есть (готов или ждёт) — не копируется. Чистый код.

import { sha256Hex } from '../files.ts';
import { entryAccess, type SourceEntry } from '../source.ts';
import { ensureSpace, isQuotaError, type StorageProbe } from '../quota.ts';
import { yieldThread } from '../upload.ts';
import { clipSpec, orderOf, TUTORIAL_CLIPS, VIDEO_CLIPS, videoMatch, videoNameOf } from './manifest.ts';
import type { VideoStore } from './store.ts';

/** Найденный исходник ролика. */
export interface VideoSource {
  readonly name: string;
  readonly path: string;
  readonly size: number;
  readonly entry: SourceEntry;
  /** Откуда (цепочка источника до уровня, где лежит movie/). */
  readonly origin: string;
}

/**
 * Нужные ролики среди записей уровней (каждый уровень — записи и его происхождение). Один ролик — одна запись: первая
 * найденная (уровни — в порядке обхода). Порядок результата — порядок показа.
 */
export function findVideoSources(levels: readonly { entries: readonly SourceEntry[]; origin: string }[]): VideoSource[] {
  const out = new Map<string, VideoSource>();
  for (const l of levels) for (const e of l.entries) {
    const name = videoNameOf(e.path);
    if (!name || out.has(name)) continue;
    out.set(name, { name, path: e.path, size: e.size ?? clipSpec(name)!.size, entry: e, origin: l.origin });
  }
  return [...out.values()].sort((a, b) => orderOf(a.name) - orderOf(b.name));
}

export interface VideoCopyProgress { done: number; total: number; name: string }

export interface VideoCopyReport {
  /** Скопированы (ждут перекодирования). */
  copied: string[];
  /** Тот же исходник уже был (готов или ждёт). */
  kept: string[];
  /** Совпали с манифестом (среди скопированных и оставленных). */
  same: string[];
  /** Не прочитались / не записались. */
  errors: string[];
  /** Не хватило места — сообщение (остальные не копировались). */
  quota?: string;
}

export interface VideoCopyOptions {
  storage?: StorageProbe;
  onProgress?: (p: VideoCopyProgress) => void;
  /** Ролик лёг в хранилище — можно ставить в очередь. */
  onCopied?: (name: string) => void;
  /** Кусок чтения, байт. */
  chunk?: number;
  /** Прервать (ролики забыты во время копирования). */
  signal?: AbortSignal;
}

const CHUNK = 4 << 20; // число: 4 МБ на одно чтение из образа

/** Прочитать запись целиком кусками (без промежуточных копий больше куска). */
async function readAll(e: SourceEntry, size: number, chunk: number): Promise<Uint8Array> {
  const a = await entryAccess(e);
  const n = Math.min(size, a.size), buf = new Uint8Array(n);
  for (let o = 0; o < n; o += chunk) {
    const part = await a.read(o, Math.min(chunk, n - o));
    if (part.length !== Math.min(chunk, n - o)) throw new Error(`read ${o + part.length} of ${n} bytes`);
    buf.set(part, o);
    await yieldThread();
  }
  return buf;
}

/** Скопировать исходники в хранилище (по одному, в порядке показа). Не бросает: ошибки — в отчёте. */
export async function copyVideoSources(files: readonly VideoSource[], store: VideoStore, opts: VideoCopyOptions = {}): Promise<VideoCopyReport> {
  const rep: VideoCopyReport = { copied: [], kept: [], same: [], errors: [] };
  try {
    await ensureSpace(opts.storage, `the movies (${files.length})`, files.reduce((a, f) => a + f.size, 0));
  } catch (e) {
    rep.quota = e instanceof Error ? e.message : String(e);
    return rep;
  }
  for (const [i, f] of files.entries()) {
    if (opts.signal?.aborted) break;
    opts.onProgress?.({ done: i, total: files.length, name: f.name });
    try {
      const bytes = await readAll(f.entry, f.size, opts.chunk ?? CHUNK);
      const sha = await sha256Hex(bytes);
      const match = videoMatch(f.name, bytes.length, sha);
      const old = await store.get(f.name);
      if (old && old.sourceSha === sha && old.state !== 'error') { rep.kept.push(f.name); if (match === 'same') rep.same.push(f.name); continue; }
      if (opts.signal?.aborted) break;
      await store.putSource({ name: f.name, state: 'source', origin: f.origin, sourceBytes: bytes.length, sourceSha: sha, match,
        date: new Date().toISOString() }, new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'video/mpeg' }));
      rep.copied.push(f.name);
      if (match === 'same') rep.same.push(f.name);
      opts.onCopied?.(f.name);
    } catch (e) {
      if (isQuotaError(e)) { rep.quota = `not enough browser storage for the movie ${f.name}`; break; }
      rep.errors.push(`${f.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  opts.onProgress?.({ done: files.length, total: files.length, name: '' });
  return rep;
}

/** Сколько найдено: «найдено P из 10» роликов Prophecy, и (этап 97) «уроков туториала: T из 7», если они есть. */
export function videoFoundText(sources: readonly { name: string }[]): string {
  const t = sources.filter(s => TUTORIAL_CLIPS.some(c => c.name === s.name)).length;
  return `${sources.length - t} of ${VIDEO_CLIPS.length} found${t ? `; tutorial lessons: ${t} of ${TUTORIAL_CLIPS.length}` : ''}`;
}

/** Строка итога копирования. `found` — найденные ролики (или их число — только Prophecy). */
export function videoCopyLine(r: VideoCopyReport, found: number | readonly { name: string }[]): string {
  const parts = [`movies: ${typeof found === 'number' ? `${found} of ${VIDEO_CLIPS.length} found` : videoFoundText(found)}`];
  if (r.copied.length) parts.push(`${r.copied.length} copied — being converted in the background, no need to wait`);
  if (r.kept.length) parts.push(`${r.kept.length} already here`);
  const other = r.copied.length + r.kept.length - r.same.length;
  if (other > 0) parts.push(`${other} from another version`);
  if (r.errors.length) parts.push(`errors: ${r.errors.join('; ')}`);
  if (r.quota) parts.push(r.quota);
  return parts.join('; ');
}
