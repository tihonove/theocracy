// Этап 61, разбор: заголовки роликов MPEG-1 своим разбором (без ffprobe) — system stream (паки, PES), видео
// (sequence header: размер, aspect_ratio_code, frame_rate_code, битрейт, VBV; GOP; картинки I/P/B), аудио (заголовки
// кадров MPEG-1 Layer I/II/III: слой, битрейт, частота, режим каналов; число кадров). Выход — JSON на stdout.
// Запуск: node stages/61-video/src/probe.ts ~/workspace/theocracy/raw/video [> work/61-video/probe.json]
// Ролики только читаются; в git — только этот скрипт и сводка в out/research.md.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const FRAME_RATES: Record<number, [number, number]> = { // frame_rate_code → (num, den), ISO 11172-2 табл. 2.4.3.2
  1: [24000, 1001], 2: [24, 1], 3: [25, 1], 4: [30000, 1001], 5: [30, 1], 6: [50, 1], 7: [60000, 1001], 8: [60, 1],
};
const PEL_ASPECT: Record<number, number> = { // aspect_ratio_code → высота/ширина пикселя, ISO 11172-2 табл. 2.4.3.2
  1: 1.0, 2: 0.6735, 3: 0.7031, 4: 0.7615, 5: 0.8055, 6: 0.8437, 7: 0.8935, 8: 0.9157, 9: 0.9815, 10: 1.0255,
  11: 1.0695, 12: 1.0950, 13: 1.1575, 14: 1.2015,
};
const BR_L2 = [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384]; // кбит/с, MPEG-1 Layer II
const BR_L1 = [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448];
const BR_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const SR = [44100, 48000, 32000];
const MODES = ['stereo', 'joint_stereo', 'dual_channel', 'mono'];

function readPts(b: Uint8Array, i: number): number {
  return ((b[i] >> 1) & 7) * 2 ** 30 + ((b[i + 1] << 7) | (b[i + 2] >> 1)) * 2 ** 15 + ((b[i + 3] << 7) | (b[i + 4] >> 1));
}

interface Pes { id: number; pts: number | null; data: Uint8Array }

/** Демультиплексор MPEG-1 system stream: PES-пакеты по порядку. */
function demux(b: Uint8Array): { pes: Pes[]; packs: number; sysHeaders: number; muxRate: number | null; endCode: boolean } {
  const pes: Pes[] = [];
  let i = 0, packs = 0, sysHeaders = 0, muxRate: number | null = null, endCode = false;
  while (i + 4 <= b.length) {
    if (b[i] !== 0 || b[i + 1] !== 0 || b[i + 2] !== 1) { i++; continue; }
    const code = b[i + 3];
    if (code === 0xba) { // pack: MPEG-1 — '0010' SCR(33) mux_rate(22)
      if ((b[i + 4] >> 4) !== 2) throw new Error(`не MPEG-1 pack @${i}`);
      muxRate = (((b[i + 9] & 0x7f) << 15) | (b[i + 10] << 7) | (b[i + 11] >> 1)) * 50 * 8; // бит/с
      packs++; i += 12; continue;
    }
    if (code === 0xb9) { endCode = true; i += 4; continue; }
    if (code === 0xbb) { sysHeaders++; i += 6 + ((b[i + 4] << 8) | b[i + 5]); continue; }
    if (code >= 0xbc) {
      const len = (b[i + 4] << 8) | b[i + 5];
      const end = i + 6 + len;
      let j = i + 6, pts: number | null = null;
      if (code !== 0xbf && code !== 0xbe) {
        while (b[j] === 0xff) j++;
        if ((b[j] & 0xc0) === 0x40) j += 2; // STD buffer
        if ((b[j] & 0xf0) === 0x20) { pts = readPts(b, j); j += 5; }
        else if ((b[j] & 0xf0) === 0x30) { pts = readPts(b, j); j += 10; }
        else if (b[j] === 0x0f) j += 1;
        else throw new Error(`плохой заголовок PES @${i}`);
      }
      pes.push({ id: code, pts, data: b.subarray(j, end) });
      i = end; continue;
    }
    i++;
  }
  return { pes, packs, sysHeaders, muxRate, endCode };
}

function concat(parts: Uint8Array[]): Uint8Array {
  const n = parts.reduce((a, p) => a + p.length, 0), out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

function video(es: Uint8Array) {
  let seq: Record<string, unknown> | null = null, seqCount = 0, gops = 0, closedGops = 0, brokenLinks = 0;
  const types = { I: 0, P: 0, B: 0, D: 0 };
  const gopLens: number[] = [];
  let cur = -1, pattern = '', firstGopPattern = '';
  let gopTimecodes: string[] = [];
  for (let i = 0; i + 4 <= es.length; i++) {
    if (es[i] !== 0 || es[i + 1] !== 0 || es[i + 2] !== 1) continue;
    const c = es[i + 3];
    if (c === 0xb3) {
      seqCount++;
      if (!seq) {
        const w = (es[i + 4] << 4) | (es[i + 5] >> 4), h = ((es[i + 5] & 15) << 8) | es[i + 6];
        const ar = es[i + 7] >> 4, fr = es[i + 7] & 15;
        const br = (es[i + 8] << 10) | (es[i + 9] << 2) | (es[i + 10] >> 6);
        const vbv = ((es[i + 10] & 0x1f) << 5) | (es[i + 11] >> 3);
        const constrained = (es[i + 11] >> 2) & 1;
        seq = { width: w, height: h, aspect_ratio_code: ar, pel_aspect_h_over_w: PEL_ASPECT[ar] ?? null, frame_rate_code: fr,
          frame_rate: FRAME_RATES[fr] ? FRAME_RATES[fr][0] / FRAME_RATES[fr][1] : null, bit_rate_field: br,
          bit_rate_bps: br === 0x3ffff ? 'VBR' : br * 400, vbv_buffer_size_bytes: vbv * 2048, constrained_parameters: constrained };
      }
    } else if (c === 0xb8) {
      if (cur >= 0) gopLens.push(cur);
      if (gops === 1) firstGopPattern = pattern;
      cur = 0; pattern = ''; gops++;
      const tc = (es[i + 4] << 17) | (es[i + 5] << 9) | (es[i + 6] << 1) | (es[i + 7] >> 7);
      if (gopTimecodes.length < 3) gopTimecodes.push(`${(tc >> 19) & 31}:${(tc >> 13) & 63}:${(tc >> 6) & 63}.${tc & 63}`);
      if ((es[i + 7] >> 6) & 1) closedGops++;
      if ((es[i + 7] >> 5) & 1) brokenLinks++;
    } else if (c === 0x00) {
      const t = (es[i + 5] >> 3) & 7;
      const k = t === 1 ? 'I' : t === 2 ? 'P' : t === 3 ? 'B' : 'D';
      types[k as keyof typeof types]++;
      if (cur >= 0) { cur++; pattern += k; }
    }
  }
  if (cur >= 0) gopLens.push(cur);
  if (gops === 1) firstGopPattern = pattern;
  const frames = types.I + types.P + types.B + types.D;
  const lenHist: Record<number, number> = {};
  for (const l of gopLens) lenHist[l] = (lenHist[l] ?? 0) + 1;
  return { ...seq, sequence_headers: seqCount, gops, closed_gops: closedGops, broken_links: brokenLinks, gop_len_hist: lenHist,
    first_gop_pattern: firstGopPattern, gop_timecodes: gopTimecodes, pictures: types, frames,
    duration_s: seq && seq.frame_rate ? frames / (seq.frame_rate as number) : null };
}

function audio(es: Uint8Array) {
  let frames = 0, first: Record<string, unknown> | null = null, i = 0, junk = 0, crc = 0;
  const brSet = new Set<number>();
  while (i + 4 <= es.length) {
    if (es[i] !== 0xff || (es[i + 1] & 0xe0) !== 0xe0) { i++; junk++; continue; }
    const id = (es[i + 1] >> 3) & 1, layerBits = (es[i + 1] >> 1) & 3, prot = es[i + 1] & 1;
    const bri = es[i + 2] >> 4, sri = (es[i + 2] >> 2) & 3, pad = (es[i + 2] >> 1) & 1, mode = es[i + 3] >> 6;
    const layer = 4 - layerBits;
    if (!id || layerBits === 0 || bri === 0 || bri === 15 || sri === 3) { i++; junk++; continue; }
    const kbps = (layer === 1 ? BR_L1 : layer === 2 ? BR_L2 : BR_L3)[bri], sr = SR[sri];
    const size = layer === 1 ? (Math.floor(12 * kbps * 1000 / sr) + pad) * 4 : Math.floor(144 * kbps * 1000 / sr) + pad;
    if (!first) first = { mpeg_version: 1, layer, bitrate_kbps: kbps, sample_rate: sr, mode: MODES[mode],
      channels: mode === 3 ? 1 : 2, crc_protected: prot === 0, emphasis: es[i + 3] & 3 };
    if (prot === 0) crc++;
    brSet.add(kbps);
    frames++; i += size;
  }
  const spf = first && first.layer === 1 ? 384 : 1152;
  return { ...first, frames, samples_per_frame: spf, duration_s: first ? frames * spf / (first.sample_rate as number) : null,
    bitrates_seen: [...brSet], junk_bytes: junk, frames_with_crc: crc };
}

function probe(path: string) {
  const b = new Uint8Array(readFileSync(path));
  const d = demux(b);
  const vid = d.pes.filter(p => p.id >= 0xe0 && p.id <= 0xef), aud = d.pes.filter(p => p.id >= 0xc0 && p.id <= 0xdf);
  const streams = [...new Set(d.pes.map(p => p.id.toString(16)))];
  const pts = (ps: Pes[]) => { const v = ps.map(p => p.pts).filter((x): x is number => x !== null); return v.length ? { first: v[0] / 90000, last: Math.max(...v) / 90000 } : null; };
  return {
    file: path, bytes: b.length, signature: [...b.subarray(0, 5)].map(x => x.toString(16).padStart(2, '0')).join(' '),
    container: { type: 'MPEG-1 system stream', packs: d.packs, system_headers: d.sysHeaders, mux_rate_bps: d.muxRate, end_code: d.endCode,
      pes_streams: streams, video_pes: vid.length, audio_pes: aud.length, video_pts_s: pts(vid), audio_pts_s: pts(aud) },
    video: video(concat(vid.map(p => p.data))),
    audio: audio(concat(aud.map(p => p.data))),
  };
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.mpg') ? [p] : []; }).sort();
}

const root = process.argv[2];
if (!root) { console.error('usage: node probe.ts <каталог роликов>'); process.exit(2); }
const out = walk(root).map(f => ({ ...probe(f), file: relative(root, f) }));
console.log(JSON.stringify(out, null, 1));
