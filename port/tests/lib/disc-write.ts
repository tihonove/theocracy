// Тесты этапа 59: собрать в памяти мини-ISO 9660 (+ Joliet), обернуть его в сырые секторы (2352/2448, Mode 1/2) с
// разметкой .mds или .cue, собрать мини-инсталлятор Wise (PE-заглушка + потоки deflate с CRC32 + сценарий).
// Только для тестов (node:zlib). Формат — как описан в src/platform/{iso9660,cd-sectors,wise}.ts.
import { deflateRawSync } from 'node:zlib';
import { crc32 } from '../../src/platform/zip.ts';

export const cat = (...bs: Uint8Array[]) => {
  const o = new Uint8Array(bs.reduce((a, b) => a + b.length, 0));
  let p = 0;
  for (const b of bs) { o.set(b, p); p += b.length; }
  return o;
};
export const enc = (s: string) => new TextEncoder().encode(s);
export const rnd = (n: number, seed: number) => {
  const b = new Uint8Array(n);
  let x = seed;
  for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) >>> 0; b[i] = x >>> 24; }
  return b;
};
const u8 = (b: Buffer) => new Uint8Array(b.buffer, b.byteOffset, b.byteLength);

// ---------------------------------------------------------------- ISO 9660

const SEC = 2048;
export interface IsoInput { path: string; data: Uint8Array; /** разбить на экстенты по столько байт (многоэкстентный файл) */ split?: number }
export interface IsoOptions { joliet?: boolean; label?: string; /** записей-пустышек в корне — каталог на несколько секторов */ padRoot?: number }

interface Dir { name: string; dirs: Map<string, Dir>; files: IsoInput[]; lba?: number; size?: number; jlba?: number; jsize?: number }

function record(name: Uint8Array, lba: number, size: number, flags: number): Uint8Array {
  const len = 33 + name.length + (name.length % 2 ? 0 : 1);
  const r = Buffer.alloc(len);
  r[0] = len;
  r.writeUInt32LE(lba, 2); r.writeUInt32BE(lba, 6); r.writeUInt32LE(size, 10); r.writeUInt32BE(size, 14);
  r[25] = flags; r.writeUInt16LE(1, 28); r.writeUInt16BE(1, 30); r[32] = name.length;
  Buffer.from(name).copy(r, 33);
  return u8(r);
}
const ucs2 = (s: string) => { const b = Buffer.alloc(s.length * 2); for (let i = 0; i < s.length; i++) b.writeUInt16BE(s.charCodeAt(i), 2 * i); return u8(b); };

/** Записи каталога в секторы: запись не пересекает границу сектора. */
function packDir(recs: Uint8Array[]): Uint8Array {
  const out: number[] = [];
  for (const r of recs) {
    const room = SEC - (out.length % SEC);
    if (r.length > room) for (let i = 0; i < room; i++) out.push(0);
    out.push(...r);
  }
  while (out.length % SEC) out.push(0);
  return Uint8Array.from(out);
}

/** Мини-ISO: системная область, первичный описатель (и Joliet), каталоги, данные файлов. */
export function makeIso(files: IsoInput[], opts: IsoOptions = {}): Uint8Array {
  const root: Dir = { name: '', dirs: new Map(), files: [] };
  for (const f of files) {
    const parts = f.path.split('/');
    let d = root;
    for (const p of parts.slice(0, -1)) { if (!d.dirs.has(p)) d.dirs.set(p, { name: p, dirs: new Map(), files: [] }); d = d.dirs.get(p)!; }
    d.files.push({ ...f, path: parts[parts.length - 1] });
  }
  const all: Dir[] = [];
  const collect = (d: Dir) => { all.push(d); for (const s of d.dirs.values()) collect(s); };
  collect(root);
  const joliet = !!opts.joliet;
  const nd = joliet ? 3 : 2; // описатели: первичный, [Joliet], конец
  // размеры каталогов: считаем по записям (LBA ещё неизвестны — на длину не влияют)
  const isoName = (n: string, dir: boolean) => enc(dir ? n.toUpperCase() : n.toUpperCase() + ';1');
  const recsOf = (d: Dir, j: boolean, lbaOf: (x: Dir) => [number, number], fileLba: (f: IsoInput) => number[]): Uint8Array[] => {
    const self = lbaOf(d);
    const r = [record(Uint8Array.of(0), self[0], self[1], 2), record(Uint8Array.of(1), self[0], self[1], 2)];
    if (d === root) for (let i = 0; i < (opts.padRoot ?? 0); i++) r.push(record(j ? ucs2(`PAD${i}.TXT`) : isoName(`PAD${i}.TXT`, false), 0, 0, 0));
    for (const s of d.dirs.values()) { const x = lbaOf(s); r.push(record(j ? ucs2(s.name) : isoName(s.name, true), x[0], x[1], 2)); }
    for (const f of d.files) {
      const lbas = fileLba(f), chunk = f.split ?? Math.max(f.data.length, 1);
      const n = j ? ucs2(f.path) : isoName(f.path, false);
      lbas.forEach((l, k) => {
        const size = Math.min(chunk, f.data.length - k * chunk);
        r.push(record(n, l, size, k < lbas.length - 1 ? 0x80 : 0));
      });
    }
    return r;
  };
  const dummy = (f: IsoInput) => Array.from({ length: Math.max(1, Math.ceil(f.data.length / (f.split ?? Math.max(f.data.length, 1)))) }, () => 0);
  let lba = 16 + nd;
  for (const d of all) { d.size = packDir(recsOf(d, false, () => [0, 0], dummy)).length; d.lba = lba; lba += d.size / SEC; }
  if (joliet) for (const d of all) { d.jsize = packDir(recsOf(d, true, () => [0, 0], dummy)).length; d.jlba = lba; lba += d.jsize / SEC; }
  const fileLbas = new Map<IsoInput, number[]>();
  const dataParts: Uint8Array[] = [];
  for (const d of all) for (const f of d.files) {
    const chunk = f.split ?? Math.max(f.data.length, 1), ls: number[] = [];
    for (let o = 0; o < Math.max(f.data.length, 1); o += chunk) {
      const part = f.data.subarray(o, o + chunk);
      ls.push(lba);
      const pad = new Uint8Array(Math.ceil(Math.max(part.length, 1) / SEC) * SEC);
      pad.set(part);
      dataParts.push(pad);
      lba += pad.length / SEC;
    }
    fileLbas.set(f, ls);
  }
  const total = lba;
  const out = new Uint8Array(total * SEC);
  const vd = (type: number, j: boolean) => {
    const b = Buffer.alloc(SEC);
    b[0] = type; b.write('CD001', 1, 'latin1'); b[6] = 1;
    const label = (opts.label ?? 'TEST_DISC').slice(0, 16);
    if (j) { b.write('%/E', 88, 'latin1'); Buffer.from(ucs2(label.padEnd(16, ' '))).copy(b, 40); } else b.write(label.padEnd(32, ' '), 40, 'latin1');
    b.writeUInt32LE(total, 80); b.writeUInt32BE(total, 84); b.writeUInt16LE(SEC, 128); b.writeUInt16BE(SEC, 130);
    Buffer.from(record(Uint8Array.of(0), j ? root.jlba! : root.lba!, j ? root.jsize! : root.size!, 2)).copy(b, 156);
    return u8(b);
  };
  out.set(vd(1, false), 16 * SEC);
  if (joliet) out.set(vd(2, true), 17 * SEC);
  const term = new Uint8Array(SEC); term[0] = 255; term.set(enc('CD001'), 1); term[6] = 1;
  out.set(term, (16 + nd - 1) * SEC);
  for (const d of all) out.set(packDir(recsOf(d, false, x => [x.lba!, x.size!], f => fileLbas.get(f)!)), d.lba! * SEC);
  if (joliet) for (const d of all) out.set(packDir(recsOf(d, true, x => [x.jlba!, x.jsize!], f => fileLbas.get(f)!)), d.jlba! * SEC);
  let p = Number(all.reduce((a, d) => Math.max(a, (joliet ? d.jlba! + d.jsize! / SEC : d.lba! + d.size! / SEC)), 0)) * SEC;
  for (const part of dataParts) { out.set(part, p); p += part.length; }
  return out;
}

// ---------------------------------------------------------------- сырые секторы, .mds, .cue

const SYNC = Uint8Array.of(0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0);

/** Логические секторы 2048 → сырые (синхрогруппа, адрес, режим; Mode 2 — подзаголовок Form 1; EDC/ECC — нули). */
export function rawData(iso: Uint8Array, o: { sectorSize?: 2352 | 2448; mode?: 1 | 2 } = {}): Uint8Array {
  const ss = o.sectorSize ?? 2352, mode = o.mode ?? 1, n = iso.length / SEC;
  const out = new Uint8Array(n * ss);
  for (let i = 0; i < n; i++) {
    const s = i * ss;
    out.set(SYNC, s);
    out[s + 15] = mode;
    out.set(iso.subarray(i * SEC, (i + 1) * SEC), s + (mode === 1 ? 16 : 24));
    if (ss === 2448) out.fill(0x5a, s + 2352, s + 2448); // субканалы
  }
  return out;
}

/** Звуковые дорожки: случайный PCM, сектор 2352 (+ хвост субканалов до ss). */
export function audioTracks(sectors: number[], ss = 2352): { bytes: Uint8Array; pcm: Uint8Array[] } {
  const pcm = sectors.map((n, i) => rnd(n * 2352, 1000 + i));
  const parts = pcm.map(p => {
    const o = new Uint8Array(p.length / 2352 * ss);
    for (let k = 0; k < p.length / 2352; k++) o.set(p.subarray(k * 2352, (k + 1) * 2352), k * ss);
    return o;
  });
  return { bytes: cat(...parts), pcm };
}

/** Alcohol .mds: одна сессия, дорожки подряд в .mdf (данные — первая), доп. блоки (pregap, длина). */
export function makeMds(tracks: { audio: boolean; sectors: number }[], ss = 2352): Uint8Array {
  const toff = 0x58 + 24, ext = toff + 80 * tracks.length;
  const b = new Uint8Array(ext + 8 * tracks.length), v = new DataView(b.buffer);
  b.set(enc('MEDIA DESCRIPTOR'), 0);
  v.setUint16(0x14, 1, true); v.setUint32(0x50, 0x58, true);
  b[0x58 + 10] = tracks.length; v.setUint32(0x58 + 0x14, toff, true);
  let off = 0, lba = 0;
  tracks.forEach((t, i) => {
    const p = toff + 80 * i;
    b[p] = t.audio ? 0xa9 : 0xaa; b[p + 4] = i + 1;
    v.setUint32(p + 0x0c, ext + 8 * i, true);
    v.setUint16(p + 0x10, ss, true); v.setInt32(p + 0x24, lba, true);
    v.setBigUint64(p + 0x28, BigInt(off), true);
    v.setUint32(ext + 8 * i + 4, t.sectors, true);
    off += t.sectors * ss; lba += t.sectors;
  });
  return b;
}

/** CUE: один файл, дорожка 1 — данные (`type`), дальше звуковые. */
export function makeCue(file: string, type: string, dataSectors: number, audio: number[]): string {
  const msf = (s: number) => `${String(Math.floor(s / 75 / 60)).padStart(2, '0')}:${String(Math.floor(s / 75) % 60).padStart(2, '0')}:${String(s % 75).padStart(2, '0')}`;
  let s = `FILE "${file}" BINARY\n  TRACK 01 ${type}\n    INDEX 01 00:00:00\n`, pos = dataSectors;
  audio.forEach((n, i) => { s += `  TRACK ${String(i + 2).padStart(2, '0')} AUDIO\n    INDEX 01 ${msf(pos)}\n`; pos += n; });
  return s;
}

// ---------------------------------------------------------------- Wise

export interface WiseInput { target: string; data: Uint8Array; /** записать в сценарий неверный CRC32 */ badCrc?: boolean }
export interface WiseOptions { header?: number; extraStreams?: number; /** испортить сжатые данные файла с этим номером */ corrupt?: number; level?: number }

const stream = (data: Uint8Array, level = 6) => {
  const c = u8(deflateRawSync(data, { level }));
  const t = Buffer.alloc(4); t.writeUInt32LE(crc32(data));
  return cat(c, u8(t));
};

/** PE-заглушка с одной секцией; оверлей начинается с 0x400. */
export function peStub(): Uint8Array {
  const b = Buffer.alloc(0x400);
  b.write('MZ', 0, 'latin1'); b.writeUInt32LE(0x80, 0x3c);
  b.write('PE\0\0', 0x80, 'latin1'); b.writeUInt16LE(0x14c, 0x84); b.writeUInt16LE(1, 0x86); b.writeUInt16LE(0xe0, 0x94);
  const s = 0x80 + 24 + 0xe0;
  b.write('.text', s, 'latin1'); b.writeUInt32LE(0x200, s + 16); b.writeUInt32LE(0x200, s + 20);
  return u8(b);
}

/** Мини-инсталлятор: заглушка, заголовок-мусор, заставка, сценарий, служебные потоки, потоки файлов. */
export function makeWise(files: WiseInput[], o: WiseOptions = {}): Uint8Array {
  const fileStreams = files.map((f, i) => {
    const s = stream(f.data, o.level);
    if (o.corrupt === i) s[Math.floor(s.length / 2)] ^= 0xff;
    return s;
  });
  const recs: Uint8Array[] = [enc('\x04\x00 сценарий: шрифт MS Sans Serif\0Theocracy Installation\0')];
  let off = 0;
  // запись-пустышка вида «%INST%\…» с мусором (как CUSTDATA.INI в настоящем сценарии) и запись с end < start
  const junk = Buffer.alloc(43); junk.writeUInt32LE(50, 3); junk.writeUInt32LE(10, 7);
  recs.push(u8(junk), enc('%MAINDIR%\\INSTALL.LOG\0'));
  files.forEach((f, i) => {
    const h = Buffer.alloc(43);
    h[0] = 0; h.writeUInt16LE(0x20, 1); h.writeUInt32LE(off, 3); h.writeUInt32LE(off + fileStreams[i].length, 7);
    h.writeUInt32LE(0x2a5c3e10, 11); h.writeUInt32LE(f.data.length, 15); h.writeUInt32LE((crc32(f.data) ^ (f.badCrc ? 1 : 0)) >>> 0, 39);
    recs.push(enc('\x05\x01мусор между записями\0'), u8(h), u8(Buffer.from(f.target + '\0', 'latin1'))); // имена — cp1252
    off += fileStreams[i].length;
  });
  const script = cat(...recs);
  const header = rnd(o.header ?? 170, 7);
  const service = Array.from({ length: o.extraStreams ?? 2 }, (_, i) => stream(rnd(300 + 100 * i, 50 + i)));
  return cat(peStub(), header, stream(rnd(4000, 3).map(x => x & 7)), stream(script), ...service, ...fileStreams);
}
