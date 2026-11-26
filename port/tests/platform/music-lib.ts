// Синтетика для тестов музыки (этап 22): маленький «диск» из дорожек 2–4, WAV/FLAC/Ogg-заголовки, образ .mdf+.mds и .bin+.cue.
import { createHash } from 'node:crypto';
import { existsSync, openAsBlob } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { wavHeader } from '../../src/platform/music-formats.ts';
import { parseMusicManifest, type MusicManifest, type MusicManifestJson } from '../../src/platform/music.ts';
import type { MusicFile } from '../../src/platform/music-import.ts';

export const SECTOR = 2352;
/** Дорожка 1 — данные (4 сектора), 2–4 — аудио разной длины. */
export const DATA_SECTORS = 4;
export const AUDIO: Record<number, number> = { 2: 3, 3: 5, 4: 7 };

const rnd = (n: number, seed: number) => { const b = new Uint8Array(n); let x = seed; for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) >>> 0; b[i] = x >>> 24; } return b; };
export const pcm = (t: number) => rnd(AUDIO[t] * SECTOR, t);
export const hex = (alg: string, b: Uint8Array) => createHash(alg).update(b).digest('hex');

/** Образ: данные, затем аудио подряд (как .mdf). */
export function image(): { bytes: Uint8Array; offsets: Record<number, number> } {
  const parts = [rnd(DATA_SECTORS * SECTOR, 99)];
  const offsets: Record<number, number> = {};
  let pos = DATA_SECTORS * SECTOR;
  for (const t of [2, 3, 4]) { offsets[t] = pos; parts.push(pcm(t)); pos += AUDIO[t] * SECTOR; }
  return { bytes: cat(...parts), offsets };
}

export const cat = (...bs: Uint8Array[]) => { const o = new Uint8Array(bs.reduce((a, b) => a + b.length, 0)); let p = 0; for (const b of bs) { o.set(b, p); p += b.length; } return o; };

export function manifestJson(extra: Partial<MusicManifestJson> = {}): MusicManifestJson {
  const img = image();
  return {
    format: 1, source: 'тест', codec: { name: 'opus', container: 'ogg', bitrateKbps: 96, encoder: 'тест' }, pcm: { rate: 44100, channels: 2, bits: 16 },
    image: { name: 'disc.mdf', size: img.bytes.length, sectorSize: SECTOR },
    tracks: [2, 3, 4].map(t => ({ track: t, samples: AUDIO[t] * SECTOR / 4, sectors: AUDIO[t], pcmSha256: hex('sha256', pcm(t)), pcmMd5: hex('md5', pcm(t)),
      lba: 150 + img.offsets[t] / SECTOR, imageOffset: img.offsets[t], file: `track0${t}.opus`, size: 100 + t, sha256: 'ab'.repeat(32) })),
    ...extra,
  };
}
export const manifest = (extra: Partial<MusicManifestJson> = {}): Promise<MusicManifest> => parseMusicManifest(JSON.stringify(manifestJson(extra)));

export const file = (name: string, ...bs: Uint8Array[]): MusicFile => ({ name, blob: new Blob(bs as Uint8Array<ArrayBuffer>[]) });
export const wav = (t: number, name = `track0${t}.wav`) => file(name, wavHeader(AUDIO[t] * SECTOR), pcm(t));

export function flacHead(o: { rate?: number; ch?: number; bits?: number; samples: number; md5: string; id3?: boolean }): Uint8Array {
  const { rate = 44100, ch = 2, bits = 16, samples } = o;
  const s = new Uint8Array(34);
  s[10] = rate >> 12; s[11] = (rate >> 4) & 0xff; s[12] = ((rate & 0xf) << 4) | ((ch - 1) << 1) | ((bits - 1) >> 4);
  s[13] = (((bits - 1) & 0xf) << 4) | (Math.floor(samples / 2 ** 32) & 0xf);
  new DataView(s.buffer).setUint32(14, samples >>> 0);
  for (let i = 0; i < 16; i++) s[18 + i] = parseInt(o.md5.slice(2 * i, 2 * i + 2), 16);
  const flac = cat(new TextEncoder().encode('fLaC'), Uint8Array.of(0x80, 0, 0, 34), s, rnd(100, 5));
  return o.id3 ? cat(new TextEncoder().encode('ID3'), Uint8Array.of(4, 0, 0, 0, 0, 0, 20), new Uint8Array(20), flac) : flac;
}
export const flac = (t: number, name = `0${t} - x.flac`, md5 = hex('md5', pcm(t))) => file(name, flacHead({ samples: AUDIO[t] * SECTOR / 4, md5 }));

function oggPage(granule: number, packet: Uint8Array): Uint8Array {
  const h = new Uint8Array(28 + packet.length), v = new DataView(h.buffer);
  h.set(new TextEncoder().encode('OggS'), 0);
  v.setUint32(6, granule % 2 ** 32, true); v.setUint32(10, Math.floor(granule / 2 ** 32), true);
  h[26] = 1; h[27] = packet.length; h.set(packet, 28);
  return h;
}
/** Ogg Opus длительностью `seconds` (гранула 48 кГц, pre-skip 312). */
export function opus(seconds: number, filler = 0): Uint8Array {
  const head = new Uint8Array(19);
  head.set(new TextEncoder().encode('OpusHead'), 0); head[8] = 1; head[9] = 2;
  new DataView(head.buffer).setUint16(10, 312, true); new DataView(head.buffer).setUint32(12, 44100, true);
  return cat(oggPage(0, head), rnd(filler, 7), oggPage(Math.round(seconds * 48000) + 312, rnd(50, 8)));
}
export function vorbis(seconds: number, rate = 44100): Uint8Array {
  const id = new Uint8Array(30);
  id[0] = 1; id.set(new TextEncoder().encode('vorbis'), 1); id[11] = 2; new DataView(id.buffer).setUint32(12, rate, true);
  return cat(oggPage(0, id), oggPage(Math.round(seconds * rate), rnd(10, 9)));
}
export const seconds = (t: number) => AUDIO[t] * SECTOR / 4 / 44100;

/** Alcohol .mds для image(): сессия 1, блоки дорожек (+ служебная точка A0), доп. блоки (pregap, длина). */
export function mds(o: { sectorSize?: number; noExtraFor?: number } = {}): Uint8Array {
  const img = image(), ss = o.sectorSize ?? SECTOR;
  const tracks = [{ t: 1, audio: false, off: 0, len: DATA_SECTORS }, ...[2, 3, 4].map(t => ({ t, audio: true, off: img.offsets[t] / SECTOR * ss, len: AUDIO[t] }))];
  const blocks = [{ t: 0xa0, audio: false, off: 0, len: 0 }, ...tracks];
  const toff = 0x58 + 24, ext = toff + 80 * blocks.length;
  const b = new Uint8Array(ext + 8 * blocks.length), v = new DataView(b.buffer);
  b.set(new TextEncoder().encode('MEDIA DESCRIPTOR'), 0);
  v.setUint16(0x14, 1, true); v.setUint32(0x50, 0x58, true);
  b[0x58 + 10] = blocks.length; v.setUint32(0x58 + 0x14, toff, true);
  blocks.forEach((k, i) => {
    const p = toff + 80 * i;
    b[p] = k.audio ? 0xa9 : 0xaa; b[p + 4] = k.t;
    v.setUint32(p + 0x0c, k.t === o.noExtraFor || k.t === 0xa0 ? 0 : ext + 8 * i, true);
    v.setUint16(p + 0x10, ss, true); v.setInt32(p + 0x24, 150 * (k.t > 1 && k.t < 99 ? 1 : 0) + k.off / ss, true);
    v.setBigUint64(p + 0x28, BigInt(k.off), true);
    v.setUint32(ext + 8 * i + 4, k.len, true);
  });
  return b;
}

/** Образ с сектором `ss` > 2352 (субканалы): каждый сектор образа дополнен хвостом. */
export function widen(img: Uint8Array, ss: number): Uint8Array {
  const n = img.length / SECTOR, o = new Uint8Array(n * ss);
  for (let i = 0; i < n; i++) o.set(img.subarray(i * SECTOR, (i + 1) * SECTOR), i * ss);
  return o;
}

// ---------------------------------------------------------------- настоящие данные (пропуск, если нет)

const ws = join(homedir(), 'workspace/theocracy');
export const REAL = {
  mds: join(ws, 'raw/images/THEOCRACY_DISC2.mds'),
  mdf: join(ws, 'raw/images/THEOCRACY_DISC2.mdf'),
  audio: join(ws, 'raw/audio'),
  music: join(ws, 'work/22-music'),
};
export const has = (p: string) => existsSync(p);
export const realFile = async (p: string, name = p.split('/').pop()!): Promise<MusicFile> => ({ name, blob: await openAsBlob(p) });
