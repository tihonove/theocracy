// Этап 61 (спайк роликов): разборщик MPEG PS, декодеры MPEG-1 видео и MP2, упаковщик WebM, ресэмплер — на синтетике
// (fixtures/synth.mpg — ffmpeg testsrc + синус, не данные игры; пересоздание — stages/61-video/src/make-fixture.sh).
// Сверка с ffmpeg — если он есть в системе (иначе пропуск); на роликах игры — скрипты stages/61-video/src/compare-*.ts.
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BitReader, buildVlc, kraft, readVlc } from '../../../src/platform/video/bits.ts';
import * as T from '../../../src/platform/video/mpeg1-tables.ts';
import { PsDemuxer, readTimestamp } from '../../../src/platform/video/mpeg-ps.ts';
import { idct, Mpeg1VideoDecoder, PIC_B, PIC_I, PIC_P, type VideoFrameOut } from '../../../src/platform/video/mpeg1-video.ts';
import { allocTable, Mp2Decoder, parseMp2Header, SCALEFACTORS, toS16 } from '../../../src/platform/video/mp2-audio.ts';
import { SYNTH_WINDOW } from '../../../src/platform/video/mp2-window.ts';
import { ebmlUint, opusHead, parseEbml, readVint, vint, WEBM_IDS as ID, WebmMuxer, type EbmlNode } from '../../../src/platform/video/webm-mux.ts';
import { Resampler } from '../../../src/platform/video/resample.ts';

const FIXTURE = resolve(import.meta.dirname, 'fixtures/synth.mpg');
const data = new Uint8Array(readFileSync(FIXTURE));
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;

function fnv(h: number, b: Uint8Array): number {
  for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619) >>> 0;
  return h;
}
/** Разобрать фикстуру кусками по `step` байт. */
function decodeAll(step = 4096) {
  const dm = new PsDemuxer(), vd = new Mpeg1VideoDecoder(), ad = new Mp2Decoder();
  const frames: VideoFrameOut[] = [];
  const pcm: Float32Array[][] = [];
  const pts: Record<number, number | undefined> = {};
  for (let o = 0; o < data.length; o += step)
    for (const p of dm.push(data.subarray(o, o + step))) {
      if (!(p.stream in pts)) pts[p.stream] = p.pts;
      if (p.stream === 0xe0) frames.push(...vd.push(p.data));
      if (p.stream === 0xc0) for (const c of ad.push(p.data)) pcm.push(c.channels);
    }
  frames.push(...vd.flush());
  return { dm, vd, ad, frames, pcm, pts };
}

describe('таблицы кодов MPEG-1 (11172-2, приложение B)', () => {
  it('префиксные коды без пересечений; суммы Крафта — как у таблиц стандарта (недостающие коды — запрещённые)', () => {
    expect(kraft(T.DCT_CODES)).toBe(1 - 2 ** -12); // свободны только 12 нулей подряд (стартовый код)
    expect(kraft(T.CBP_CODES)).toBe(1 - 2 ** -8); // 0000 0000 x — нет в MPEG-1
    expect(kraft(T.DC_LUMA)).toBe(1 - 2 ** -7);
    expect(kraft(T.DC_CHROMA)).toBe(1 - 2 ** -8);
    expect(kraft(T.MBTYPE_P)).toBe(1 - 2 ** -6);
    expect(kraft(T.MBTYPE_B)).toBe(1 - 2 ** -6);
    for (const c of [T.MBA_CODES, T.MBTYPE_I, T.MOTION_CODES]) expect(() => buildVlc(c)).not.toThrow();
    expect(() => buildVlc([['1', 1], ['10', 2]])).toThrow(/пересекаются/);
    expect(T.DCT_CODES.length).toBe(113); // 111 пар run/level + EOB + escape
    expect(new Set(T.ZIGZAG).size).toBe(64);
  });
  it('битовый читатель и VLC', () => {
    const r = new BitReader(new Uint8Array([0b10110011, 0b01000000]));
    expect(r.read(3)).toBe(0b101);
    expect(readVlc(r, buildVlc(T.MBA_CODES))).toBe(1); // '1'
    expect(readVlc(r, buildVlc(T.MBA_CODES))).toBe(4); // '0011'
    expect(r.pos).toBe(8);
    expect(r.peek(8)).toBe(0b01000000);
    expect(r.peek(32)).toBe(0x40000000); // за концом — нули
    r.skip(1); expect(r.bit()).toBe(1);
    r.align(); expect(r.left()).toBe(0);
    expect(readVlc(new BitReader(new Uint8Array([0, 0])), buildVlc(T.MBTYPE_P))).toBe(-1);
  });
});

describe('ОДКП (11172-2, приложение A)', () => {
  it('совпадает с прямой двумерной формулой и с отсечкой [-256, 255]', () => {
    let seed = 7;
    const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 16) / 65536;
    const C = (u: number) => (u === 0 ? Math.SQRT1_2 : 1);
    for (let t = 0; t < 50; t++) {
      const b = new Int32Array(64);
      for (let k = 0; k < 64; k++) if (rnd() < 0.3) b[k] = Math.round((rnd() - 0.5) * (k === 0 ? 4000 : 600));
      const ref = new Int32Array(64);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        let s = 0;
        for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++)
          s += C(u) * C(v) / 4 * b[v * 8 + u] * Math.cos((2 * x + 1) * u * Math.PI / 16) * Math.cos((2 * y + 1) * v * Math.PI / 16);
        ref[y * 8 + x] = Math.min(255, Math.max(-256, Math.floor(s + 0.5)));
      }
      const got = Int32Array.from(b);
      idct(got);
      for (let k = 0; k < 64; k++) expect(got[k]).toBe(ref[k]);
    }
    const dc = new Int32Array(64); dc[0] = 1024; idct(dc); expect([...new Set(dc)]).toEqual([128]);
    const big = new Int32Array(64); big[0] = 4000; idct(big); expect(big[0]).toBe(255);
  });
});

describe('разборщик MPEG program stream', () => {
  it('метка времени 33 бита', () => {
    // PTS = 0x1_2345_6789: '0010' 3 бита 1 … маркеры
    const v = 0x123456789;
    const b = new Uint8Array([0x21 | ((Math.floor(v / 2 ** 30) & 7) << 1), (v >> 22) & 0xff, (((v >> 15) & 0x7f) << 1) | 1, (v >> 7) & 0xff, ((v & 0x7f) << 1) | 1]);
    expect(readTimestamp(b, 0)).toBe(v);
  });
  it('собранный руками поток: пачка MPEG-1, системный заголовок, PES видео с PTS и аудио без него, набивка, конец', () => {
    const pack = [0, 0, 1, 0xba, 0x21, 0, 1, 0, 1, 0x80, 0, 1];
    const sys = [0, 0, 1, 0xbb, 0, 3, 1, 2, 3];
    const pesV = [0, 0, 1, 0xe0, 0, 9, 0xff, 0x40, 0x10, 0x21, 0, 1, 0, 0xc9, 0xaa]; // набивка, STD, PTS=100, 1 байт данных
    const pesA = [0, 0, 1, 0xc0, 0, 3, 0x0f, 0xbb, 0xcc];
    const pad = [0, 0, 1, 0xbe, 0, 2, 0xff, 0xff];
    const all = new Uint8Array([...pack, ...sys, ...pesV, 9, 9, ...pesA, ...pad, 0, 0, 1, 0xb9]);
    for (const step of [1, 5, all.length]) {
      const dm = new PsDemuxer();
      const got = [];
      for (let o = 0; o < all.length; o += step) got.push(...dm.push(all.subarray(o, o + step)));
      expect(got.map(p => [p.stream, p.pts, [...p.data]])).toEqual([[0xe0, 100, [0xaa]], [0xc0, undefined, [0xbb, 0xcc]]]);
      expect(dm.ended).toBe(true);
      expect(dm.junk).toBe(2);
    }
  });
  it('MPEG-2 PES и пачка MPEG-2', () => {
    const pack2 = [0, 0, 1, 0xba, 0x44, 0, 4, 0, 4, 1, 1, 0x89, 0xc3, 0xf8];
    const pes = [0, 0, 1, 0xe0, 0, 9, 0x80, 0x80, 5, 0x21, 0, 1, 0, 0xc9, 0x77];
    const got = new PsDemuxer().push(new Uint8Array([...pack2, ...pes]));
    expect(got.map(p => [p.stream, p.pts, [...p.data]])).toEqual([[0xe0, 100, [0x77]]]);
  });
  it('фикстура: видео и аудио, PTS начала', () => {
    const { pts, dm } = decodeAll(1000);
    expect(Object.keys(pts).map(Number).sort()).toEqual([0xc0, 0xe0]);
    expect(pts[0xe0]).toBeGreaterThan(0);
    expect(dm.junk).toBe(0);
  });
});

describe('декодер MPEG-1 видео на фикстуре', () => {
  const { frames, vd } = decodeAll();
  it('заголовок последовательности, число и типы кадров в порядке показа', () => {
    expect(vd.seq).toMatchObject({ width: 64, height: 48, rateNum: 24, rateDen: 1 });
    expect(frames.length).toBe(18);
    expect(frames.map(f => f.index)).toEqual([...Array(18).keys()]);
    const types = frames.map(f => ' IPB'[f.type]).join('');
    expect(types).toBe('IBBPBBPBBIBBPBBPBI'); // как ffprobe (pict_type)
    expect([PIC_I, PIC_P, PIC_B]).toEqual([1, 2, 3]);
    for (const f of frames) expect(f.data.length).toBe(64 * 48 * 3 / 2);
  });
  it('не зависит от нарезки входа', () => {
    const a = decodeAll(97).frames, b = decodeAll(65536).frames;
    expect(a.reduce((h, f) => fnv(h, f.data), 2166136261)).toBe(b.reduce((h, f) => fnv(h, f.data), 2166136261));
  });
  it.skipIf(!hasFfmpeg)('против ffmpeg: PSNR каждого кадра ≥ 55 дБ, отклонение ≤ 3', () => {
    const r = spawnSync('ffmpeg', ['-v', 'error', '-i', FIXTURE, '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-'], { maxBuffer: 1 << 26 });
    const ref = new Uint8Array(r.stdout);
    const n = 64 * 48 * 3 / 2;
    expect(ref.length / n).toBe(frames.length);
    for (const f of frames) {
      let se = 0, mx = 0;
      for (let i = 0; i < n; i++) { const d = f.data[i] - ref[f.index * n + i]; se += d * d; mx = Math.max(mx, Math.abs(d)); }
      const psnr = se ? 10 * Math.log10(255 * 255 * n / se) : 99;
      expect(psnr).toBeGreaterThan(55);
      expect(mx).toBeLessThanOrEqual(3);
    }
  });
});

describe('декодер MP2 (11172-3)', () => {
  const { pcm, ad } = decodeAll();
  it('заголовок и таблицы распределения', () => {
    expect(ad.header).toMatchObject({ sampleRate: 44100, bitrate: 128, channels: 2 });
    expect(parseMp2Header(new Uint8Array([0xff, 0xfd, 0x60, 0x44]), 0)).toMatchObject({ bitrate: 96, sampleRate: 44100, mode: 1, crc: false, frameBytes: 313 });
    expect(parseMp2Header(new Uint8Array([0xff, 0xfb, 0x60, 0x44]), 0)).toBeUndefined(); // Layer III
    expect(allocTable(44100, 96, 2).length).toBe(8); // 48 кбит/с на канал — таблица C
    expect(allocTable(44100, 112, 2).length).toBe(27); // 56 — A
    expect(allocTable(44100, 192, 1).length).toBe(30); // B
    expect(allocTable(32000, 64, 2).length).toBe(12); // D
    expect(allocTable(48000, 192, 2).length).toBe(27);
    expect(SCALEFACTORS[0]).toBe(2); expect(SCALEFACTORS[3]).toBeCloseTo(1, 12);
    expect(SYNTH_WINDOW[256] * 65536).toBe(75038); expect(SYNTH_WINDOW[1] * 65536).toBe(-1);
    for (let i = 1; i < 256; i++) if (i % 64 !== 0) expect(SYNTH_WINDOW[512 - i]).toBe(-SYNTH_WINDOW[i]);
  });
  it('1152 отсчёта на кадр, синус 440 Гц', () => {
    const left = pcm.flatMap(c => [...c[0]]);
    expect(left.length).toBe(ad.frames * 1152);
    let zc = 0;
    for (let i = 4410; i < left.length - 1; i++) if (left[i] < 0 && left[i + 1] >= 0) zc++;
    expect(Math.abs(zc / ((left.length - 4411) / 44100) - 440)).toBeLessThan(5);
    expect(toS16(2)).toBe(32767); expect(toS16(-2)).toBe(-32768);
  });
  it.skipIf(!hasFfmpeg)('против ffmpeg s16: отклонение ≤ 1', () => {
    const r = spawnSync('ffmpeg', ['-v', 'error', '-i', FIXTURE, '-map', '0:a', '-f', 's16le', '-'], { maxBuffer: 1 << 26 });
    const ref = new Int16Array(new Uint8Array(r.stdout).buffer);
    let n = 0, mx = 0;
    for (const c of pcm) for (let i = 0; i < c[0].length; i++, n++)
      for (let ch = 0; ch < 2; ch++) mx = Math.max(mx, Math.abs(toS16(c[ch][i]) - ref[n * 2 + ch]));
    expect(n * 2).toBe(ref.length);
    expect(mx).toBeLessThanOrEqual(1);
  });
});

describe('упаковщик WebM', () => {
  const find = (ns: EbmlNode[], id: number) => ns.find(n => n.id === id)!;
  it('vint', () => {
    expect([...vint(1)]).toEqual([0x81]);
    expect([...vint(127)]).toEqual([0x40, 0x7f]); // 127 = «неизвестный» в 1 байте — берём 2
    expect([...vint(5, 8)]).toEqual([1, 0, 0, 0, 0, 0, 0, 5]);
    expect(readVint(vint(300000), 0)).toEqual([300000, 3]);
  });
  it('разбор собственного вывода: структура, размеры, SeekHead, Cues → кластеры, перемежение, Duration', () => {
    const chunks: Uint8Array[] = [];
    const mux = new WebmMuxer({
      video: { codec: 'V_VP8', width: 608, height: 300, frameDurationNs: 1e9 / 24 },
      audio: { codec: 'A_OPUS', sampleRate: 48000, channels: 2, codecPrivate: opusHead(2, 312, 44100), codecDelayNs: 6.5e6, seekPreRollNs: 8e7 },
    }, c => chunks.push(c));
    // видео 24 к/с, ключевой каждые 48; аудио каждые 20 мс, сдвиг видео 83 мс
    for (let i = 0, a = 0; i < 24 * 5; i++) {
      const vt = 83_333 + i * 1e6 / 24;
      while (a * 20_000 <= vt) { mux.addAudio(new Uint8Array([0xfc, a & 0xff]), a * 20_000); a++; }
      mux.addVideo(new Uint8Array([i & 0xff, 1, 2]), Math.round(vt), i % 48 === 0);
    }
    const { head, tail, durationMs } = mux.finish(5083);
    expect(durationMs).toBe(5083);
    const file = new Uint8Array([...head, ...chunks.flatMap(c => [...c]), ...tail]);
    const top = parseEbml(file);
    expect(top.map(n => n.id)).toEqual([ID.EBML, ID.Segment]);
    const seg = top[1];
    expect(seg.data + seg.size).toBe(file.length);
    const kids = seg.children!;
    expect(new TextDecoder().decode(file.subarray(find(top[0].children!, ID.DocType).data, find(top[0].children!, ID.DocType).data + 4))).toBe('webm');
    // SeekHead указывает на Info, Tracks, Cues
    for (const s of find(kids, ID.SeekHead).children!) {
      const sid = s.children!.find(n => n.id === ID.SeekID)!, pos = ebmlUint(file, s.children!.find(n => n.id === ID.SeekPosition)!);
      expect(readVint(file, seg.data + pos, true)[0]).toBe(readVint(file, sid.data, true)[0]);
    }
    const info = find(kids, ID.Info).children!;
    const dur = find(info, ID.Duration);
    expect(new DataView(file.buffer, dur.data, 8).getFloat64(0)).toBe(5083);
    const tracks = find(kids, ID.Tracks).children!;
    expect(tracks.length).toBe(2);
    const clusters = kids.filter(n => n.id === ID.Cluster);
    expect(clusters.length).toBe(chunks.length);
    // Cues → начала кластеров, время Cue = время кластера (кроме первого — 0)
    const cues = find(kids, ID.Cues).children!;
    expect(cues.length).toBe(4); // начало + ключевые на 0, 2, 4 с (первый кластер — аудио до первого кадра)
    for (const c of cues) {
      const pos = ebmlUint(file, find(find(c.children!, ID.CueTrackPositions).children!, ID.CueClusterPosition));
      expect(readVint(file, seg.data + pos, true)[0]).toBe(ID.Cluster);
    }
    // блоки: время не убывает, у каждой дорожки все блоки на месте
    let last = -1, nv = 0, na = 0;
    for (const cl of clusters) {
      const tc = ebmlUint(file, find(cl.children!, ID.Timecode));
      for (const b of cl.children!.filter(n => n.id === ID.SimpleBlock)) {
        const track = file[b.data] & 0x7f, rel = new DataView(file.buffer, b.data + 1, 2).getInt16(0);
        expect(tc + rel).toBeGreaterThanOrEqual(last);
        last = tc + rel;
        if (track === 1) { nv++; if ((file[b.data + 3] & 0x80) !== 0) expect(file[b.data + 4] % 48).toBe(0); } else na++;
      }
    }
    expect(nv).toBe(120);
    expect(na).toBeGreaterThan(240);
  });
  it('только видео', () => {
    const chunks: Uint8Array[] = [];
    const mux = new WebmMuxer({ video: { codec: 'V_VP9', width: 2, height: 2 } }, c => chunks.push(c));
    for (let i = 0; i < 10; i++) mux.addVideo(new Uint8Array([i]), i * 40_000, i === 0);
    const { head, tail } = mux.finish();
    expect(parseEbml(new Uint8Array([...head, ...chunks.flatMap(c => [...c]), ...tail]))[1].children!.filter(n => n.id === ID.Cluster).length).toBe(1);
  });
});

describe('ресэмплер 44100 → 48000', () => {
  it('частота и амплитуда синуса сохраняются; длина — по отношению частот; кусками = целиком', () => {
    const n = 44100, sin = Float32Array.from({ length: n }, (_, i) => Math.sin(2 * Math.PI * 1000 * i / 44100) * 0.5);
    const whole = new Resampler(44100, 48000, 1);
    const a = [...whole.push([sin])[0], ...whole.flush()[0]];
    expect(a.length).toBe(48000);
    const parts = new Resampler(44100, 48000, 1);
    const b: number[] = [];
    for (let o = 0; o < n; o += 1234) b.push(...parts.push([sin.subarray(o, o + 1234)])[0]);
    b.push(...parts.flush()[0]);
    expect(b.length).toBe(a.length);
    for (let i = 0; i < a.length; i += 97) expect(b[i]).toBeCloseTo(a[i], 6);
    let err = 0;
    for (let i = 1000; i < 47000; i++) err = Math.max(err, Math.abs(a[i] - Math.sin(2 * Math.PI * 1000 * i / 48000) * 0.5));
    expect(err).toBeLessThan(0.01);
  });
});
