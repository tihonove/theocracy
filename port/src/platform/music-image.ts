// Музыка (этап 22): образ диска → где лежат дорожки. Alcohol .mds (+ .mdf), CUE (+ .bin), а без разметки — известная
// таблица из манифеста музыки (тот самый диск). Дорожки не копируются: Blob.slice по образу (700 МБ в память не грузятся).
// Сектор образа: первые 2352 байта — CD-DA (PCM 16 LE стерео); у .mdf с субканалами сектор длиннее (2448), хвост отбрасывается.

import { CDDA } from './music-formats.ts';

/** Дорожка в файле образа. */
export interface ImageTrack {
  track: number;
  audio: boolean;
  /** Имя файла образа, где лежат данные дорожки (у CUE их может быть несколько). */
  file: string;
  /** Смещение первого сектора (индекс 01) в файле, байт. */
  offset: number;
  sectors: number;
  /** Длина сектора в файле (2352; 2448 — с субканалами; 2048/2336 — у дорожек данных CUE). */
  sectorSize: number;
  /** Адрес на диске (LBA индекса 01) — у .mds. */
  lba?: number;
}

export class ImageError extends Error {
  constructor(msg: string) { super(msg); this.name = 'ImageError'; }
}

const dv = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const MDS_SIG = 'MEDIA DESCRIPTOR';
const MDS_AUDIO = 0xa9; // режим дорожки «аудио» в блоке .mds (stages/0-oracle/src/extract/mds2tracks.py)
const MDS_TRACK = 80; // длина блока дорожки .mds

/**
 * Разметка Alcohol 120% (.mds, формат 1.x): сессии (смещение — u32 @0x50, блок 24 байта), в сессии — блоки дорожек
 * по 80 байт: режим @0, номер (point) @4, доп. блок @0x0c, длина сектора @0x10, LBA @0x24, смещение в .mdf @0x28 (u64);
 * доп. блок — pregap, длина (u32, u32). Точки вне 1–99 (A0–A2 — служебные записи TOC) пропускаются. Длина без доп. блока —
 * по смещению следующей дорожки или концу .mdf (`mdfSize`).
 */
export function parseMds(b: Uint8Array, mdf: string, mdfSize?: number): ImageTrack[] {
  if (b.length < 0x58 || String.fromCharCode(...b.subarray(0, 16)) !== MDS_SIG) throw new ImageError('.mds: нет сигнатуры MEDIA DESCRIPTOR');
  const v = dv(b);
  const nsess = v.getUint16(0x14, true), soff0 = v.getUint32(0x50, true);
  const raw: (ImageTrack & { len: number })[] = [];
  for (let s = 0; s < nsess; s++) {
    const so = soff0 + 24 * s; // блок сессии — 24 байта
    if (so + 24 > b.length) throw new ImageError('.mds: обрезан блок сессии');
    const nblk = b[so + 10], toff = v.getUint32(so + 0x14, true);
    for (let i = 0; i < nblk; i++) {
      const t = toff + MDS_TRACK * i;
      if (t + MDS_TRACK > b.length) throw new ImageError('.mds: обрезан блок дорожки');
      const point = b[t + 4];
      if (point < 1 || point > 99) continue;
      const ext = v.getUint32(t + 0x0c, true);
      raw.push({ track: point, audio: b[t] === MDS_AUDIO, file: mdf, sectorSize: v.getUint16(t + 0x10, true), lba: v.getInt32(t + 0x24, true),
        offset: Number(v.getBigUint64(t + 0x28, true)), sectors: 0, len: ext && ext + 8 <= b.length ? v.getUint32(ext + 4, true) : -1 });
    }
  }
  raw.sort((a, b2) => a.offset - b2.offset);
  return raw.map((t, j) => {
    const end = j + 1 < raw.length ? raw[j + 1].offset : mdfSize;
    const sectors = t.len >= 0 ? t.len : end !== undefined ? Math.floor((end - t.offset) / t.sectorSize) : 0;
    return { track: t.track, audio: t.audio, file: t.file, offset: t.offset, sectors, sectorSize: t.sectorSize, lba: t.lba };
  }).sort((a, b2) => a.track - b2.track);
}

// ---------------------------------------------------------------- CUE

const CUE_SIZES: Record<string, number> = { // длина сектора по типу дорожки CUE (спецификация CDRWIN)
  'AUDIO': 2352, 'CDG': 2448, 'MODE1/2048': 2048, 'MODE1/2352': 2352, 'MODE2/2048': 2048, 'MODE2/2324': 2324,
  'MODE2/2336': 2336, 'MODE2/2352': 2352, 'CDI/2336': 2336, 'CDI/2352': 2352,
};
const FPS = 75; // кадров (секторов) в секунде CD

export interface CueTrack { track: number; type: string; file: string; /** INDEX 00, 01 — в секторах от начала файла */ index0?: number; index1: number }

const msf = (s: string) => {
  const m = /^(\d+):(\d+):(\d+)$/.exec(s);
  if (!m) throw new ImageError(`.cue: неверное время ${s}`);
  return (Number(m[1]) * 60 + Number(m[2])) * FPS + Number(m[3]);
};

/** Разбор CUE: FILE, TRACK, INDEX 00/01 (остальные команды — пропуск; PREGAP/POSTGAP в файле не лежат). */
export function parseCue(text: string): CueTrack[] {
  const out: CueTrack[] = [];
  let file: string | null = null;
  let cur: Partial<CueTrack> & { track?: number } | null = null;
  const close = () => {
    if (!cur) return;
    if (cur.index1 === undefined) throw new ImageError(`.cue: у дорожки ${cur.track} нет INDEX 01`);
    out.push(cur as CueTrack);
    cur = null;
  };
  for (const raw of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const line = raw.trim();
    const m = /^(\S+)\s*(.*)$/.exec(line);
    if (!m) continue;
    const cmd = m[1].toUpperCase(), rest = m[2];
    if (cmd === 'FILE') {
      close();
      const f = /^"([^"]*)"|^(\S+)/.exec(rest);
      file = f ? (f[1] ?? f[2]) : '';
    } else if (cmd === 'TRACK') {
      close();
      const t = /^(\d+)\s+(\S+)/.exec(rest);
      if (!t || file === null) throw new ImageError(`.cue: неверная строка «${line}»`);
      cur = { track: Number(t[1]), type: t[2].toUpperCase(), file };
    } else if (cmd === 'INDEX' && cur) {
      const t = /^(\d+)\s+(\S+)/.exec(rest);
      if (!t) throw new ImageError(`.cue: неверная строка «${line}»`);
      const n = Number(t[1]);
      if (n === 0) cur.index0 = msf(t[2]); else if (n === 1) cur.index1 = msf(t[2]);
    }
  }
  close();
  if (!out.length) throw new ImageError('.cue: нет дорожек');
  return out;
}

/**
 * Дорожки CUE в байтах файлов. В пределах файла дорожка занимает [начало, начало следующей), где начало — INDEX 00
 * (если есть) или INDEX 01; данные дорожки — от INDEX 01 (pregap INDEX 00 не входит — как у .mdf и raw/audio).
 * Последняя дорожка файла — до конца файла (`sizes`). Длина сектора — по типу дорожки.
 */
export function cueLayout(tracks: readonly CueTrack[], sizes: ReadonlyMap<string, number>): ImageTrack[] {
  const out: ImageTrack[] = [];
  const byFile = new Map<string, CueTrack[]>();
  for (const t of tracks) byFile.set(t.file, [...byFile.get(t.file) ?? [], t]);
  for (const [file, ts] of byFile) {
    const size = sizes.get(file);
    if (size === undefined) throw new ImageError(`.cue: нет файла «${file}»`);
    let pos = 0; // байт начала текущей дорожки в файле
    for (let j = 0; j < ts.length; j++) {
      const t = ts[j], ss = CUE_SIZES[t.type];
      if (!ss) throw new ImageError(`.cue: неизвестный тип дорожки ${t.type}`);
      const first = t.index0 ?? t.index1;
      const offset = pos + (t.index1 - first) * ss;
      const nx = ts[j + 1];
      const end = nx ? pos + ((nx.index0 ?? nx.index1) - first) * ss : size;
      out.push({ track: t.track, audio: t.type === 'AUDIO', file, offset, sectors: Math.max(0, Math.floor((end - offset) / ss)), sectorSize: ss });
      pos = end;
    }
  }
  return out.sort((a, b) => a.track - b.track);
}

// ---------------------------------------------------------------- данные дорожки

/** PCM дорожки как Blob: срез образа (сектор 2352) или склейка первых 2352 байт каждого сектора (сектор длиннее). */
export function trackPcm(image: Blob, t: ImageTrack): Blob {
  if (t.sectorSize === CDDA.sector) return image.slice(t.offset, t.offset + t.sectors * CDDA.sector);
  if (t.sectorSize < CDDA.sector) throw new ImageError(`дорожка ${t.track}: сектор ${t.sectorSize} — не CD-DA`);
  const parts: Blob[] = [];
  for (let i = 0; i < t.sectors; i++) { const o = t.offset + i * t.sectorSize; parts.push(image.slice(o, o + CDDA.sector)); }
  return new Blob(parts);
}
