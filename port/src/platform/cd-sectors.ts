// Дорожка данных образа CD → логические секторы по 2048 байт (этап 59). Образ не читается целиком: на каждый запрос —
// срезы нужных секторов пачками (RandomAccess поверх Blob.slice), из каждого сырого сектора берутся 2048 байт данных.
//   Сырой сектор 2352 (+96 байт субканалов у .mdf — 2448): синхрогруппа 00 FF×10 00, адрес (3 байта), режим (байт 15);
//   Mode 1 — данные с 16; Mode 2 Form 1 (XA) — с 24 (за 8 байтами подзаголовка). Сектор 2048 — данные как есть
//   (.iso, MODE1/2048 у CUE); 2336 — Mode 2 без синхрогруппы и заголовка, данные с 8.
// Разметка — из .mds (parseMds) / .cue (cueLayout) этапа 22 (music-image.ts); без разметки — по синхрогруппе.

import { ImageError, type ImageTrack } from './music-image.ts';
import type { RandomAccess } from './zip.ts';
import { count } from './count.ts';

export const LOGICAL = 2048;
const SYNC = [0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00];

/** Где в файле образа лежит дорожка данных и как из сырого сектора достать 2048 байт. */
export interface DataTrack {
  /** Смещение первого сектора в файле. */
  offset: number;
  sectors: number;
  /** Длина сектора в файле: 2048, 2336, 2352, 2448. */
  sectorSize: number;
  /** Смещение данных в секторе: 0, 8, 16, 24. */
  dataOffset: number;
  /** Режим (для отчёта): 1, 2 или 0 — неизвестно (сектор 2048). */
  mode: number;
}

const hasSync = (b: Uint8Array, at = 0) => b.length >= at + 16 && SYNC.every((x, i) => b[at + i] === x);

/** Смещение данных по заголовку сырого сектора (с синхрогруппой): Mode 1 → 16, Mode 2 Form 1 → 24. */
function rawDataOffset(sec: Uint8Array, where: string): { dataOffset: number; mode: number } {
  if (!hasSync(sec)) throw new ImageError(`${where}: no sync pattern at the start of the sector — not a data track`);
  const mode = sec[15];
  if (mode === 1) return { dataOffset: 16, mode };
  if (mode === 2) {
    if (sec[18] & 0x20) throw new ImageError(`${where}: Mode 2 Form 2 (XA video/audio) — not a file system`);
    return { dataOffset: 24, mode };
  }
  throw new ImageError(`${where}: sector mode ${mode} — not a data track`);
}

/** Дорожка данных по разметке (.mds/.cue): смещение данных — по заголовку первого сектора. */
export async function dataTrackFrom(raw: RandomAccess, t: ImageTrack, where: string): Promise<DataTrack> {
  if (t.audio) throw new ImageError(`${where}: track ${t.track} is audio, not data`);
  const ss = t.sectorSize;
  if (ss === LOGICAL) return { offset: t.offset, sectors: t.sectors, sectorSize: ss, dataOffset: 0, mode: 0 };
  if (ss === 2336) return { offset: t.offset, sectors: t.sectors, sectorSize: ss, dataOffset: 8, mode: 2 };
  if (ss !== 2352 && ss !== 2448) throw new ImageError(`${where}: sector length ${ss} is not supported`);
  const sec = await raw.read(t.offset, 16 + 8);
  if (sec.length < 24) throw new ImageError(`${where}: the image is truncated — the first sector of track ${t.track} is missing`);
  return { offset: t.offset, sectors: t.sectors, sectorSize: ss, ...rawDataOffset(sec, where) };
}

/**
 * Дорожка данных без разметки: синхрогруппа в начале → сырые секторы (длина — 2352 или 2448, по синхрогруппе
 * второго сектора), иначе — секторы 2048 (ISO). Длина дорожки — до конца файла (лишние секторы в конце — звук — файловой
 * системе не мешают: она читает только свои).
 */
export async function detectDataTrack(raw: RandomAccess, where: string): Promise<DataTrack> {
  const head = await raw.read(0, 2448 + 16);
  if (!hasSync(head)) {
    if (raw.size < 17 * LOGICAL) throw new ImageError(`${where}: too short for a disc image (${count(raw.size, 'byte')})`);
    return { offset: 0, sectors: Math.floor(raw.size / LOGICAL), sectorSize: LOGICAL, dataOffset: 0, mode: 0 };
  }
  const ss = hasSync(head, 2352) ? 2352 : hasSync(head, 2448) ? 2448 : raw.size % 2448 === 0 && raw.size % 2352 !== 0 ? 2448 : 2352;
  return { offset: 0, sectors: Math.floor(raw.size / ss), sectorSize: ss, ...rawDataOffset(head, where) };
}

/** Секторов в одном чтении сырого образа (≈ 1,2 МБ при 2448). */
export const SECTOR_BATCH = 512;

/** Логические байты дорожки данных (секторы по 2048 подряд) поверх файла образа; последняя пачка кэшируется. */
export function logicalSource(raw: RandomAccess, t: DataTrack, batch = SECTOR_BATCH): RandomAccess {
  const size = t.sectors * LOGICAL;
  if (t.sectorSize === LOGICAL) return sliceSource(raw, t.offset, size);
  let cacheFirst = -1, cacheBuf: Uint8Array = new Uint8Array(0);
  const rawSectors = async (first: number, n: number): Promise<Uint8Array> => {
    if (first >= cacheFirst && first + n <= cacheFirst + cacheBuf.length / t.sectorSize)
      return cacheBuf.subarray((first - cacheFirst) * t.sectorSize, (first - cacheFirst + n) * t.sectorSize);
    // читаем с запасом до целой пачки: файлы инсталлятора идут подряд, следующий запрос попадёт в кэш
    const ahead = Math.max(n, Math.min(batch, t.sectors - first));
    const b = await raw.read(t.offset + first * t.sectorSize, ahead * t.sectorSize);
    if (b.length < n * t.sectorSize) throw new ImageError(`the image is truncated: sector ${first + Math.floor(b.length / t.sectorSize)} is missing (the file has ${count(raw.size, 'byte')})`);
    cacheFirst = first; cacheBuf = b.subarray(0, Math.floor(b.length / t.sectorSize) * t.sectorSize);
    return b.subarray(0, n * t.sectorSize);
  };
  return {
    size,
    async read(o, n) {
      const end = Math.min(size, o + n);
      if (o >= end) return new Uint8Array(0);
      const out = new Uint8Array(end - o);
      const last = Math.floor((end - 1) / LOGICAL);
      for (let s = Math.floor(o / LOGICAL); s <= last;) {
        const cnt = Math.min(batch, last - s + 1);
        const b = await rawSectors(s, cnt);
        for (let k = 0; k < cnt; k++, s++) {
          const lo = Math.max(o, s * LOGICAL), hi = Math.min(end, (s + 1) * LOGICAL);
          const at = k * t.sectorSize + t.dataOffset + (lo - s * LOGICAL);
          out.set(b.subarray(at, at + hi - lo), lo - o);
        }
      }
      return out;
    },
  };
}

/** Окно [offset, offset + size) другого источника; чтение за концом источника — как есть (короче). */
export function sliceSource(src: RandomAccess, offset: number, size: number): RandomAccess {
  return {
    size,
    read: (o, n) => {
      const end = Math.min(size, o + n);
      return o >= end ? Promise.resolve(new Uint8Array(0)) : src.read(offset + o, end - o);
    },
  };
}

/** Склейка кусков (многоэкстентные файлы ISO). */
export function concatSource(parts: readonly RandomAccess[]): RandomAccess {
  const starts: number[] = [];
  let size = 0;
  for (const p of parts) { starts.push(size); size += p.size; }
  return {
    size,
    async read(o, n) {
      const end = Math.min(size, o + n);
      if (o >= end) return new Uint8Array(0);
      const out = new Uint8Array(end - o);
      for (let i = 0; i < parts.length; i++) {
        const lo = Math.max(o, starts[i]), hi = Math.min(end, starts[i] + parts[i].size);
        if (lo >= hi) continue;
        const b = await parts[i].read(lo - starts[i], hi - lo);
        if (b.length < hi - lo) throw new ImageError('the image is truncated: part of a file lies past its end');
        out.set(b, lo - o);
      }
      return out;
    },
  };
}
