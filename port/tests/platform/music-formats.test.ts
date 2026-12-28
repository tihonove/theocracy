// Музыка (этап 22): заголовки WAV/FLAC/Ogg, номер дорожки из имени, разметка образа (.mds, .cue) и вырезание PCM.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CDDA, isPcm16, parseFlac, parseOgg, parseWav, trackFromName, wavHeader } from '../../src/platform/music-formats.ts';
import { cueLayout, ImageError, parseCue, parseMds, trackPcm } from '../../src/platform/music-image.ts';
import { cat, DATA_SECTORS, flacHead, has, hex, image, mds, opus, pcm, REAL, SECTOR, vorbis, widen } from './music-lib.ts';
import type { MusicManifestJson } from '../../src/platform/music.ts';

const enc = (s: string) => new TextEncoder().encode(s);
const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

describe('WAV', () => {
  it('заголовок 44 байта ↔ разбор; data обрезается по файлу', () => {
    const h = wavHeader(1000);
    expect(parseWav(h)).toEqual({ format: 1, channels: 2, rate: 44100, bits: 16, dataOffset: 44, dataSize: 1000 });
    expect(parseWav(h, 544)!.dataSize).toBe(500);
    expect(isPcm16(parseWav(wavHeader(4, 22050, 1, 8))!)).toBe(false);
  });
  it('чанки до data (LIST нечётной длины — выравнивание), extensible; не RIFF / нет fmt / нет data — null', () => {
    const h = wavHeader(8);
    const list = cat(enc('LIST'), Uint8Array.of(3, 0, 0, 0), enc('abc'), Uint8Array.of(0));
    const w = cat(h.subarray(0, 36), list, h.subarray(36));
    expect(parseWav(w)).toMatchObject({ dataOffset: 56, dataSize: 8 });
    const ext = Uint8Array.from(h); new DataView(ext.buffer).setUint16(20, 0xfffe, true);
    expect(isPcm16(parseWav(ext)!)).toBe(true);
    expect(parseWav(enc('RIFX....WAVE'))).toBeNull();
    expect(parseWav(cat(h.subarray(0, 12), h.subarray(36)))).toBeNull(); // data без fmt
    expect(parseWav(h.subarray(0, 36))).toBeNull();
  });
});

describe('FLAC STREAMINFO', () => {
  it('частота, каналы, биты, число отсчётов (36 бит), MD5; ID3 перед fLaC пропускается', () => {
    const md5 = hex('md5', enc('x'));
    expect(parseFlac(flacHead({ samples: 10930332, md5 }))).toEqual({ rate: 44100, channels: 2, bits: 16, samples: 10930332, md5 });
    expect(parseFlac(flacHead({ samples: 2 ** 33 + 5, md5, rate: 96000, ch: 6, bits: 24, id3: true }))).toEqual({ rate: 96000, channels: 6, bits: 24, samples: 2 ** 33 + 5, md5 });
    expect(parseFlac(enc('OggS'.padEnd(60)))).toBeNull();
    const h = flacHead({ samples: 1, md5 }); h[4] = 0x84; // первый блок не STREAMINFO
    expect(parseFlac(h)).toBeNull();
  });
});

describe('Ogg', () => {
  it('Opus: (гранула − pre-skip) / 48000; Vorbis: гранула / частота; не Ogg / чужой кодек — null', () => {
    const o = opus(12.5, 300);
    expect(parseOgg(o, o.subarray(o.length - 100))).toEqual({ codec: 'opus', channels: 2, rate: 44100, seconds: 12.5 });
    const v = vorbis(3, 48000);
    expect(parseOgg(v, v)).toEqual({ codec: 'vorbis', channels: 2, rate: 48000, seconds: 3 });
    expect(parseOgg(enc('RIFF'.padEnd(60)), new Uint8Array(0))).toBeNull();
    const x = Uint8Array.from(o); x.set(enc('Speex   '), 28);
    expect(parseOgg(x, x)).toBeNull();
    expect(parseOgg(o, new Uint8Array(40))).toBeNull(); // в хвосте нет страницы
    expect(parseOgg(o.subarray(0, 30), o)).toBeNull();
  });
  it.skipIf(!has(REAL.music))('сжатые дорожки work/22-music: длительность Ogg = длине PCM из манифеста (± 1 мс)', () => {
    const m = JSON.parse(readFileSync(join(import.meta.dirname, '../../../stages/22-music/out/music-manifest.json'), 'utf8')) as MusicManifestJson;
    for (const t of m.tracks) {
      const b = new Uint8Array(readFileSync(join(REAL.music, t.file)));
      const o = parseOgg(b.subarray(0, 4096), b.subarray(b.length - 65536))!;
      expect(o.codec).toBe('opus');
      expect(Math.abs(o.seconds - t.samples / 44100)).toBeLessThan(0.001);
    }
  });
});

describe('номер дорожки из имени', () => {
  it.each([
    ['track02.wav', 2], ['Track 2.ogg', 2], ['02 - Theocracy.flac', 2], ['music/CD/track08.WAV', 8], ['Theocracy - 05 - Untitled.flac', 5],
    ['c:\\rip\\07.flac', 7], ['song.flac', null], ['1999.wav', null], ['t123.wav', null],
  ])('%s → %s', (n, t) => expect(trackFromName(n)).toBe(t));
});

describe('.mds', () => {
  it('синтетика: дорожки, секторы из доп. блока, LBA; A0 пропущена; без доп. блока — по следующей дорожке / концу .mdf', () => {
    const img = image();
    const t = parseMds(mds(), 'd.mdf', img.bytes.length);
    expect(t.map(x => [x.track, x.audio, x.offset, x.sectors, x.sectorSize])).toEqual([
      [1, false, 0, DATA_SECTORS, SECTOR], [2, true, img.offsets[2], 3, SECTOR], [3, true, img.offsets[3], 5, SECTOR], [4, true, img.offsets[4], 7, SECTOR]]);
    expect(t[1].lba).toBe(150 + DATA_SECTORS);
    expect(parseMds(mds({ noExtraFor: 3 }), 'd.mdf').find(x => x.track === 3)!.sectors).toBe(5);
    expect(parseMds(mds({ noExtraFor: 4 }), 'd.mdf', img.bytes.length).find(x => x.track === 4)!.sectors).toBe(7);
    expect(parseMds(mds({ noExtraFor: 4 }), 'd.mdf').find(x => x.track === 4)!.sectors).toBe(0);
    expect(() => parseMds(enc('MEDIA'.padEnd(100)), 'x')).toThrow(ImageError);
    expect(() => parseMds(mds().subarray(0, 0x60), 'x')).toThrow(/session/);
    expect(() => parseMds(mds().subarray(0, 0x58 + 24 + 100), 'x')).toThrow(/track block/);
  });
  it('вырезание: сектор 2352 — срез; 2448 (субканалы) — первые 2352 байта сектора; < 2352 — ошибка', async () => {
    const img = image();
    for (const ss of [SECTOR, 2448]) {
      const blob = new Blob([widen(img.bytes, ss) as Uint8Array<ArrayBuffer>]);
      const t = parseMds(mds({ sectorSize: ss }), 'd.mdf', blob.size);
      for (const n of [2, 3, 4]) expect(await bytes(trackPcm(blob, t.find(x => x.track === n)!))).toEqual(pcm(n));
    }
    expect(() => trackPcm(new Blob([]), { track: 1, audio: false, file: 'x', offset: 0, sectors: 1, sectorSize: 2048 })).toThrow(/not CD-DA/);
  });
  it.skipIf(!has(REAL.mds))('настоящий THEOCRACY_DISC2.mds = таблица этапа 0 (mds2tracks.py → cdtracks.txt)', () => {
    const t = parseMds(new Uint8Array(readFileSync(REAL.mds)), 'm', 765053856);
    expect(t.map(x => `${x.track} ${x.audio ? 'audio' : 'data'} ${x.lba} ${x.offset} ${x.sectors}`)).toEqual([
      '1 data 0 0 226817', '2 audio 226967 533473584 18589', '3 audio 245556 577194912 9558', '4 audio 255114 599675328 12623',
      '5 audio 267737 629364624 21584', '6 audio 289321 680130192 9458', '7 audio 298779 702375408 8120', '8 audio 306899 721473648 18529']);
  });
});

describe('.cue', () => {
  const CUE = `\uFEFFREM ripped
FILE "Disc (1).bin" BINARY
  TRACK 01 MODE1/2352
    INDEX 01 00:00:00
  TRACK 02 AUDIO
    PREGAP 00:02:00
    INDEX 00 00:00:04
    INDEX 01 00:00:06
  TRACK 03 AUDIO
    INDEX 01 00:00:09
FILE track04.bin BINARY
  TRACK 04 AUDIO
    INDEX 01 00:00:00
`;
  it('разбор: файлы в кавычках и без, INDEX 00/01 в секторах, PREGAP не в файле', () => {
    expect(parseCue(CUE)).toEqual([
      { track: 1, type: 'MODE1/2352', file: 'Disc (1).bin', index1: 0 },
      { track: 2, type: 'AUDIO', file: 'Disc (1).bin', index0: 4, index1: 6 },
      { track: 3, type: 'AUDIO', file: 'Disc (1).bin', index1: 9 },
      { track: 4, type: 'AUDIO', file: 'track04.bin', index1: 0 }]);
    expect(parseCue('FILE a BINARY\n TRACK 01 AUDIO\n INDEX 01 01:02:03\n')[0].index1).toBe((62) * 75 + 3);
  });
  it('раскладка: дорожка — от INDEX 01 до начала (INDEX 00) следующей; последняя — до конца файла; разные длины секторов', () => {
    const sizes = new Map([['Disc (1).bin', 14 * SECTOR], ['track04.bin', 7 * SECTOR]]);
    expect(cueLayout(parseCue(CUE), sizes).map(t => [t.track, t.audio, t.file, t.offset / SECTOR, t.sectors])).toEqual([
      [1, false, 'Disc (1).bin', 0, 4], [2, true, 'Disc (1).bin', 6, 3], [3, true, 'Disc (1).bin', 9, 5], [4, true, 'track04.bin', 0, 7]]);
    const mixed = cueLayout(parseCue('FILE a BINARY\nTRACK 01 MODE1/2048\nINDEX 01 00:00:00\nTRACK 02 AUDIO\nINDEX 01 00:00:02\n'), new Map([['a', 2 * 2048 + 3 * SECTOR]]));
    expect(mixed.map(t => [t.offset, t.sectors, t.sectorSize])).toEqual([[0, 2, 2048], [4096, 3, SECTOR]]);
  });
  it('ошибки: нет INDEX 01, TRACK до FILE, неверное время, неизвестный тип, нет файла, пусто', () => {
    expect(() => parseCue('FILE a BINARY\nTRACK 01 AUDIO\nINDEX 00 00:00:00\n')).toThrow(/INDEX 01/);
    expect(() => parseCue('TRACK 01 AUDIO\n')).toThrow(/invalid line/);
    expect(() => parseCue('FILE a BINARY\nTRACK 01 AUDIO\nINDEX 01 0:0\n')).toThrow(/invalid time/);
    expect(() => parseCue('FILE a BINARY\nTRACK 01 AUDIO\nINDEX x\n')).toThrow(/invalid line/);
    expect(() => parseCue('REM nothing\n\n')).toThrow(/no tracks/);
    expect(() => cueLayout(parseCue('FILE a BINARY\nTRACK 01 WEIRD\nINDEX 01 00:00:00\n'), new Map([['a', 1]]))).toThrow(/track type/);
    expect(() => cueLayout(parseCue('FILE a BINARY\nTRACK 01 AUDIO\nINDEX 01 00:00:00\n'), new Map())).toThrow(/is missing/);
  });
  it('CD-DA константы', () => expect(CDDA.sector / 4).toBe(588));
});


