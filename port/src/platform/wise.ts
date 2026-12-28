// Инсталлятор Wise Installation System (setup.EXE) в браузере (этап 59): добыча файлов установки без запуска.
// Формат (корневой README.md, «Инсталлятор»; образец — stages/0-oracle/src/extract/unwise_named.py):
//   - PE-заглушка; за концом последней секции — архив («оверлей»).
//   - В архиве подряд потоки raw deflate, за каждым — CRC32 (4 байта). Первый — недалеко от начала оверлея (ищется
//     перебором смещения: поток должен распаковаться и сойтись с CRC32 за ним), второй, сразу за ним, — сценарий установки.
//   - В сценарии запись «установить файл»: 00 | flags u16 | start u32 | end u32 | dostime u32 | size u32 | 20 байт |
//     crc32 u32 | путь\0, путь вида «%MAINDIR%\data\…». start/end — смещения сжатых данных (вместе с CRC32 за потоком)
//     от базы; база — начало потока, который распаковывается в первый (по start) файл с его размером и CRC32: потоки
//     за сценарием обходятся по порядку.
// Ничего не зашито под конкретный setup.EXE: оверлей, потоки, сценарий и база находятся разбором.
// Файл распаковывается по требованию (read): чтение его сжатого куска + свой inflate — в памяти один файл.

import { crc32, type RandomAccess } from './zip.ts';
import { InflateError, inflateRawSync } from './inflate.ts';

export class WiseError extends Error {
  constructor(msg: string) { super(msg); this.name = 'WiseError'; }
}

export interface WiseFile {
  /** Путь установки относительно каталога игры (%MAINDIR%), через «/»; другие каталоги — «_<ПЕРЕМЕННАЯ>/…». */
  readonly path: string;
  /** Как в сценарии: «%MAINDIR%\data\…». */
  readonly target: string;
  readonly size: number;
  readonly crc32: number;
  /** Сжатый кусок в оверлее (для отчёта). */
  readonly compressed: number;
  /** Распаковать и сверить размер и CRC32 (не совпало — WiseError по этому файлу). */
  read(): Promise<Uint8Array>;
}

export interface WiseArchive {
  /** Начало оверлея в файле. */
  overlay: number;
  /** Первый поток (смещение в оверлее), сценарий (смещение, длина распакованного). */
  first: number;
  script: { offset: number; size: number };
  /** База смещений файлов в оверлее. */
  base: number;
  files: WiseFile[];
}

export interface WiseLimits {
  /** Где в начале оверлея искать первый поток. */
  firstSearch?: number;
  /** Сколько потоков за сценарием перебирать в поисках базы. */
  maxStreams?: number;
  /** Предел распакованного потока (сценарий и служебные) и окна чтения. */
  maxStream?: number;
}
const DEFAULTS: Required<WiseLimits> = { firstSearch: 4096, maxStreams: 256, maxStream: 64 << 20 };

const dv = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const u32 = (b: Uint8Array, o: number) => dv(b).getUint32(o, true);

/** Начало оверлея: конец самой дальней секции PE. Не PE — WiseError. */
export async function peOverlay(src: RandomAccess): Promise<number> {
  const h = await src.read(0, 4096);
  if (h.length < 64 || h[0] !== 0x4d || h[1] !== 0x5a) throw new WiseError('not a Windows program (no “MZ”)');
  const pe = u32(h, 0x3c);
  if (pe + 24 > h.length || u32(h, pe) !== 0x00004550) throw new WiseError('not a Windows program (no PE header)');
  const v = dv(h);
  const nsec = v.getUint16(pe + 6, true), sec0 = pe + 24 + v.getUint16(pe + 20, true);
  if (sec0 + 40 * nsec > h.length) throw new WiseError('damaged PE header: section table out of range');
  let end = 0;
  for (let i = 0; i < nsec; i++) {
    const s = sec0 + 40 * i;
    end = Math.max(end, v.getUint32(s + 20, true) + v.getUint32(s + 16, true));
  }
  return end;
}

/**
 * Поток deflate + CRC32 со смещения `at` (окно чтения растёт, пока поток не кончится): распакованное и сколько занял
 * поток с CRC32. Не распаковался или CRC32 не тот — null (`strict` — исключение с причиной).
 */
async function streamAt(src: RandomAccess, at: number, max: number, strict: boolean, firstWindow = 1 << 16):
  Promise<{ out: Uint8Array; next: number } | null> {
  for (let win = firstWindow; ; win *= 2) {
    const b = await src.read(at, Math.min(win, max + 8));
    try {
      const r = inflateRawSync(b, { maxSize: max });
      if (r.used + 4 > b.length) throw new InflateError('no CRC32 after the stream', true);
      if (crc32(r.out) !== u32(b, r.used)) { if (strict) throw new WiseError(`stream @${at}: CRC32 mismatch`); return null; }
      return { out: r.out, next: at + r.used + 4 };
    } catch (e) {
      const more = e instanceof InflateError && e.truncated && b.length === Math.min(win, max + 8) && win < max + 8;
      if (more) continue;
      if (strict) throw e instanceof WiseError ? e : new WiseError(`stream @${at}: ${(e as Error).message}`);
      return null;
    }
  }
}

interface Rec { target: string; start: number; end: number; size: number; crc: number }

/** Записи «установить файл» в сценарии. */
export function scriptRecords(s: Uint8Array): Rec[] {
  const text = new TextDecoder('latin1').decode(s); // байт → символ 1:1, для поиска
  const out: Rec[] = [];
  const v = dv(s);
  for (const m of text.matchAll(/%[A-Z0-9_]+%\\[^\0-\x1f\x7f]+\0/g)) {
    const h = m.index - 43;
    if (h < 0 || s[h] !== 0) continue;
    const start = v.getUint32(h + 3, true), end = v.getUint32(h + 7, true), size = v.getUint32(h + 15, true);
    if (!(end > start && end - start < 1 << 30)) continue; // не запись файла (совпало по виду)
    const target = new TextDecoder('windows-1252').decode(s.subarray(m.index, m.index + m[0].length - 1));
    out.push({ target, start, end, size, crc: v.getUint32(h + 39, true) });
  }
  return out;
}

/** «%MAINDIR%\data\a.raw» → «data/a.raw»; другая переменная — «_TEMP/…» (как unwise_named.py). */
export function installPath(target: string): string {
  const i = target.indexOf('\\');
  const v = target.slice(0, i).replace(/%/g, ''), rel = target.slice(i + 1).replace(/\\/g, '/').replace(/^\/+/, '');
  return v === 'MAINDIR' ? rel : `_${v}/${rel}`;
}

/** Разобрать инсталлятор: оверлей, сценарий, база, список файлов. Не Wise / вариант не распознан — WiseError. */
export async function readWise(src: RandomAccess, limits: WiseLimits = {}): Promise<WiseArchive> {
  const lim = { ...DEFAULTS, ...limits };
  const overlay = await peOverlay(src);
  if (overlay + 64 > src.size) throw new WiseError('nothing follows the program — not a Wise installer');
  const data: RandomAccess = { size: src.size - overlay, read: (o, n) => src.read(overlay + o, n) };

  // первый поток: перебор смещения в начале оверлея
  const head = await data.read(0, lim.firstSearch + (1 << 16));
  let first = -1, afterFirst = 0;
  for (let p = 0; p < Math.min(lim.firstSearch, head.length); p++) {
    let r: { out: Uint8Array; next: number } | null = null;
    try {
      const x = inflateRawSync(head.subarray(p), { maxSize: lim.maxStream });
      if (x.out.length > 16 && p + x.used + 4 <= head.length && crc32(x.out) === u32(head, p + x.used)) r = { out: x.out, next: p + x.used + 4 };
    } catch (e) {
      if (e instanceof InflateError && e.truncated) r = await streamAt(data, p, lim.maxStream, false, 1 << 18);
    }
    if (r && r.out.length > 16) { first = p; afterFirst = r.next; break; }
  }
  if (first < 0) throw new WiseError(`no deflate stream with a CRC32 at the start of the archive (${lim.firstSearch} bytes) — not a Wise installer, or an unknown variant`);

  const sc = (await streamAt(data, afterFirst, lim.maxStream, true))!;
  const script = sc.out;
  const recs = scriptRecords(script);
  if (!recs.length) throw new WiseError('no file records in the installation script — unknown Wise variant');

  // база: поток за сценарием, который распаковывается в первый по смещению файл
  const r0 = recs.reduce((a, r) => (r.start < a.start ? r : a));
  let base = -1;
  for (let at = sc.next, k = 0; k < lim.maxStreams && at < data.size; k++) {
    const s = await streamAt(data, at, lim.maxStream, false);
    if (!s) break;
    if (s.out.length === r0.size && crc32(s.out) === r0.crc) { base = at - r0.start; break; }
    at = s.next;
  }
  if (base < 0) throw new WiseError(`could not find the start of the file data (a stream of size ${r0.size} with CRC32 ${r0.crc.toString(16)}) — unknown Wise variant`);

  const seen = new Map<string, number>();
  const files: WiseFile[] = [];
  for (const r of recs) {
    if (base + r.end > data.size) continue; // данные за концом архива — не запись файла (совпала по виду)
    // путь повторился: тот же CRC32 — тот же файл (берётся первый), другой — «.dup<crc>» (как unwise_named.py)
    let path = installPath(r.target);
    const was = seen.get(path);
    if (was === r.crc) continue;
    if (was !== undefined) path += `.dup${r.crc.toString(16).padStart(8, '0')}`;
    seen.set(path, r.crc);
    const at = base + r.start, n = r.end - r.start;
    files.push({
      path, target: r.target, size: r.size, crc32: r.crc, compressed: n,
      async read() {
        if (at + n > data.size) throw new WiseError(`“${path}”: data past the end of the installer — the file is truncated`);
        const b = await data.read(at, n);
        if (b.length < n) throw new WiseError(`“${path}”: data past the end of the installer — the file is truncated`);
        let out: Uint8Array;
        try { out = inflateRawSync(b, { size: r.size }).out; } catch (e) { throw new WiseError(`“${path}”: could not unpack (${(e as Error).message})`); }
        if (crc32(out) !== r.crc) throw new WiseError(`“${path}”: CRC32 mismatch — the installer file is damaged`);
        return out;
      },
    });
  }
  return { overlay, first, script: { offset: afterFirst, size: script.length }, base, files };
}
