// Этап 61: декодер MPEG-1 Audio Layer II (ISO/IEC 11172-3): заголовок, распределение битов (таблицы 3-B.2a–d),
// scfsi и множители (3-B.1), группировка и деквантование (3-B.4), синтезирующий банк фильтров (3-A.2, окно 3-B.3).
// Потоковый: push(байты элементарного потока) → PCM float32 по каналам. Без DOM и Node.
import { BitReader } from './bits.ts';
import { concat } from './mpeg-ps.ts';
import { SYNTH_WINDOW } from './mp2-window.ts';

const BITRATES = [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384];
const RATES = [44100, 48000, 32000];

export interface Mp2Header {
  bitrate: number; // кбит/с
  sampleRate: number;
  channels: number;
  mode: number; // 0 стерео, 1 joint, 2 два канала, 3 моно
  modeExt: number;
  crc: boolean;
  frameBytes: number;
}

/** Заголовок кадра Layer II по байтам b[i..i+3]; undefined — не кадр (или не Layer II / свободный битрейт). */
export function parseMp2Header(b: Uint8Array, i: number): Mp2Header | undefined {
  if (b[i] !== 0xff || (b[i + 1] & 0xf0) !== 0xf0) return undefined;
  const id = (b[i + 1] >> 3) & 1, layer = (b[i + 1] >> 1) & 3;
  if (id !== 1 || layer !== 2) return undefined; // MPEG-1, Layer II («10»)
  const crc = (b[i + 1] & 1) === 0;
  const bi = b[i + 2] >> 4, si = (b[i + 2] >> 2) & 3, pad = (b[i + 2] >> 1) & 1;
  if (bi === 0 || bi === 15 || si === 3) return undefined;
  const mode = b[i + 3] >> 6, modeExt = (b[i + 3] >> 4) & 3;
  const bitrate = BITRATES[bi], sampleRate = RATES[si];
  return { bitrate, sampleRate, channels: mode === 3 ? 1 : 2, mode, modeExt, crc, frameBytes: ((144000 * bitrate / sampleRate) | 0) + pad };
}

// ---- таблицы распределения (3-B.2): для каждой полосы — nbal и список классов квантования по индексу ----
// класс = число уровней; 3, 5, 9 — сгруппированные
const Q1 = [3, 7, 15, 31, 63, 127, 255, 511, 1023, 2047, 4095, 8191, 16383, 32767, 65535];
const Q2 = [3, 5, 7, 9, 15, 31, 63, 127, 255, 511, 1023, 2047, 4095, 8191, 65535];
const Q3 = [3, 5, 7, 9, 15, 31, 65535];
const Q4 = [3, 5, 65535];
const QC1 = [3, 5, 9, 15, 31, 63, 127, 255, 511, 1023, 2047, 4095, 8191, 16383, 32767];
const QC2 = [3, 5, 9, 15, 31, 63, 127];
type Alloc = { nbal: number; q: number[] }[];
const rep = (n: number, nbal: number, q: number[]) => Array.from({ length: n }, () => ({ nbal, q }));
const TABLE_A: Alloc = [...rep(3, 4, Q1), ...rep(8, 4, Q2), ...rep(12, 3, Q3), ...rep(4, 2, Q4)]; // 27 полос
const TABLE_B: Alloc = [...TABLE_A, ...rep(3, 2, Q4)]; // 30
const TABLE_C: Alloc = [...rep(2, 4, QC1), ...rep(6, 3, QC2)]; // 8
const TABLE_D: Alloc = [...rep(2, 4, QC1), ...rep(10, 3, QC2)]; // 12

/** Выбор таблицы по частоте и битрейту на канал (3-B.2). */
export function allocTable(sampleRate: number, bitrate: number, channels: number): Alloc {
  const perCh = bitrate / channels;
  if ((sampleRate === 48000 && perCh >= 56) || (perCh >= 56 && perCh <= 80)) return TABLE_A;
  if (sampleRate !== 48000 && perCh >= 96) return TABLE_B;
  if (sampleRate !== 32000 && perCh <= 48) return TABLE_C;
  return TABLE_D;
}

/** Класс квантования (3-B.4): бит на кодовое слово, группировка, C и D. */
interface QClass { levels: number; bits: number; grouped: boolean; nb: number; c: number; d: number }
const QCLASS = new Map<number, QClass>();
for (const levels of [3, 5, 7, 9, 15, 31, 63, 127, 255, 511, 1023, 2047, 4095, 8191, 16383, 32767, 65535]) {
  const grouped = levels === 3 || levels === 5 || levels === 9;
  const nb = Math.ceil(Math.log2(levels + 1)); // бит на одно значение без группировки
  const bits = grouped ? { 3: 5, 5: 7, 9: 10 }[levels]! : nb;
  // C = 2^nb / levels; D = 0.5 для сгруппированных, иначе 2^-(nb-1) (значения таблицы 3-B.4)
  QCLASS.set(levels, { levels, bits, grouped, nb, c: 2 ** nb / levels, d: grouped ? 0.5 : 2 ** -(nb - 1) });
}
/** Множители масштаба 3-B.1: 2^(1 − i/3). */
export const SCALEFACTORS = Float64Array.from({ length: 64 }, (_, i) => (i < 63 ? 2 ** (1 - i / 3) : 0));

/** Деквантование одного значения v класса qc (без множителя). */
export function requant(v: number, qc: QClass): number {
  const half = 2 ** (qc.nb - 1);
  return qc.c * ((v - half) / half + qc.d);
}

/** Матрица синтеза N[i][k] = cos((16 + i)(2k + 1)π/64), i 0..63, k 0..31. */
const NMAT = new Float64Array(64 * 32);
for (let i = 0; i < 64; i++) for (let k = 0; k < 32; k++) NMAT[i * 32 + k] = Math.cos((16 + i) * (2 * k + 1) * Math.PI / 64);

/** Синтезирующий банк фильтров одного канала (3-A.2). */
export class Synth {
  v = new Float64Array(1024);
  off = 0;
  /** 32 отсчёта подполос → 32 отсчёта PCM в out[o..o+31]. */
  run(s: Float64Array, so: number, out: Float32Array, o: number): void {
    this.matrix(s, so);
    const v = this.v, off = this.off, D = SYNTH_WINDOW;
    for (let j = 0; j < 32; j++) {
      let sum = 0;
      for (let m = 0; m < 8; m++) {
        sum += D[j + 64 * m] * v[(off + m * 128 + j) & 1023];
        sum += D[j + 64 * m + 32] * v[(off + m * 128 + 96 + j) & 1023];
      }
      out[o + j] = sum;
    }
  }
  /** Сдвиг V на 64 и матрицирование: V[i] = Σ N[i][k]·S[k]. */
  matrix(s: Float64Array, so: number): void {
    this.off = (this.off - 64) & 1023;
    const v = this.v, off = this.off;
    for (let i = 0; i < 64; i++) {
      let sum = 0;
      const r = i * 32;
      for (let k = 0; k < 32; k++) sum += NMAT[r + k] * s[so + k];
      v[(off + i) & 1023] = sum;
    }
  }
  /** U[j + 32·i] (i 0..15) для текущего V — для проверки окна. */
  u(j: number, i: number): number {
    const m = i >> 1;
    return this.v[(this.off + m * 128 + (i & 1 ? 96 : 0) + j) & 1023];
  }
}

export interface PcmChunk { sampleRate: number; channels: Float32Array[] }

export class Mp2Decoder {
  private buf: Uint8Array = new Uint8Array(0);
  private synth: Synth[] = [new Synth(), new Synth()];
  header?: Mp2Header;
  frames = 0;
  /** Отсчёты подполос последнего кадра: [канал][36·32] — для проверок. */
  sb = [new Float64Array(36 * 32), new Float64Array(36 * 32)];
  /** Колбэк после каждых 32 отсчётов канала (для вывода окна по образцу) — только проверки. */
  onBlock?: (ch: number, synth: Synth) => void;

  push(chunk: Uint8Array): PcmChunk[] {
    const b = this.buf.length ? concat(this.buf, chunk) : chunk;
    const out: PcmChunk[] = [];
    let i = 0;
    while (i + 4 <= b.length) {
      const h = parseMp2Header(b, i);
      if (!h) { i++; continue; }
      if (i + h.frameBytes > b.length) break;
      out.push(this.frame(b, i, h));
      i += h.frameBytes;
    }
    this.buf = b.slice(i);
    return out;
  }

  private frame(b: Uint8Array, s: number, h: Mp2Header): PcmChunk {
    this.header = h;
    this.frames++;
    const r = new BitReader(b, s + 4, s + h.frameBytes);
    if (h.crc) r.skip(16);
    const nch = h.channels;
    const table = allocTable(h.sampleRate, h.bitrate, nch);
    const sblimit = table.length;
    const bound = h.mode === 1 ? (h.modeExt + 1) * 4 : sblimit;
    const alloc = [new Int32Array(32), new Int32Array(32)];
    for (let sb = 0; sb < sblimit; sb++) {
      const nb = table[sb].nbal;
      if (sb < bound) for (let ch = 0; ch < nch; ch++) alloc[ch][sb] = r.read(nb);
      else alloc[0][sb] = alloc[1][sb] = r.read(nb);
    }
    const scfsi = [new Int32Array(32), new Int32Array(32)];
    for (let sb = 0; sb < sblimit; sb++) for (let ch = 0; ch < nch; ch++) if (alloc[ch][sb]) scfsi[ch][sb] = r.read(2);
    const sf = [new Int32Array(96), new Int32Array(96)]; // [sb*3 + part]
    for (let sb = 0; sb < sblimit; sb++) for (let ch = 0; ch < nch; ch++) {
      if (!alloc[ch][sb]) continue;
      const o = sb * 3, f = sf[ch];
      switch (scfsi[ch][sb]) {
        case 0: f[o] = r.read(6); f[o + 1] = r.read(6); f[o + 2] = r.read(6); break;
        case 1: f[o] = f[o + 1] = r.read(6); f[o + 2] = r.read(6); break;
        case 2: f[o] = f[o + 1] = f[o + 2] = r.read(6); break;
        default: f[o] = r.read(6); f[o + 1] = f[o + 2] = r.read(6); break;
      }
    }
    const S = this.sb;
    S[0].fill(0); S[1].fill(0);
    const vals = [0, 0, 0];
    for (let gr = 0; gr < 12; gr++) {
      const part = gr >> 2;
      for (let sb = 0; sb < sblimit; sb++) {
        for (let ch = 0; ch < (sb < bound ? nch : 1); ch++) {
          const a = alloc[ch][sb];
          if (!a) continue;
          const qc = QCLASS.get(table[sb].q[a - 1])!;
          if (qc.grouped) {
            let c = r.read(qc.bits);
            for (let k = 0; k < 3; k++) { vals[k] = c % qc.levels; c = (c / qc.levels) | 0; }
          } else for (let k = 0; k < 3; k++) vals[k] = r.read(qc.bits);
          const targets = sb < bound ? [ch] : nch === 2 ? [0, 1] : [0];
          for (const t of targets) {
            const scale = SCALEFACTORS[sf[t][sb * 3 + part]];
            for (let k = 0; k < 3; k++) S[t][(gr * 3 + k) * 32 + sb] = requant(vals[k], qc) * scale;
          }
        }
      }
    }
    const pcm = Array.from({ length: nch }, () => new Float32Array(1152));
    for (let ch = 0; ch < nch; ch++)
      for (let t = 0; t < 36; t++) {
        this.synth[ch].run(S[ch], t * 32, pcm[ch], t * 32);
        this.onBlock?.(ch, this.synth[ch]);
      }
    return { sampleRate: h.sampleRate, channels: pcm };
  }
}

/** float → int16 с округлением и отсечкой (для сверки с ffmpeg s16). */
export function toS16(x: number): number {
  const v = Math.round(x * 32768);
  return v > 32767 ? 32767 : v < -32768 ? -32768 : v;
}
