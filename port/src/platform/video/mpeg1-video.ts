// Этап 61: декодер MPEG-1 видео (ISO/IEC 11172-2): последовательность, GOP, кадры I/P/B, срезы, макроблоки,
// векторы движения с полупикселем, обратное квантование intra/не-intra (матрицы из потока), ОДКП 8×8.
// Потоковый: push(байты элементарного потока) → кадры в порядке показа (I420, обрезанные до размера кадра).
// Без DOM и Node — работает в тестах, в браузере и в воркере. D-кадры (тип 4) не поддержаны (в роликах их нет).
import { BitReader, buildVlc, readVlc } from './bits.ts';
import {
  CBP_CODES, DC_CHROMA, DC_LUMA, DCT_CODES, DCT_EOB, DCT_ESCAPE, DEFAULT_INTRA, MB_BWD, MB_FWD, MB_INTRA, MB_PATTERN,
  MB_QUANT, MBA_CODES, MBA_ESCAPE, MBA_STUFFING, MBTYPE_B, MBTYPE_I, MBTYPE_P, MOTION_CODES, PICTURE_RATES, ZIGZAG,
} from './mpeg1-tables.ts';
import { concat } from './mpeg-ps.ts';

const VLC_MBA = buildVlc(MBA_CODES), VLC_CBP = buildVlc(CBP_CODES), VLC_MOTION = buildVlc(MOTION_CODES);
const VLC_MBTYPE = [buildVlc(MBTYPE_I), buildVlc(MBTYPE_P), buildVlc(MBTYPE_B)];
const VLC_DC_LUMA = buildVlc(DC_LUMA), VLC_DC_CHROMA = buildVlc(DC_CHROMA), VLC_DCT = buildVlc(DCT_CODES);

export const PIC_I = 1, PIC_P = 2, PIC_B = 3;

export interface SequenceInfo {
  width: number; height: number;
  /** Кадров в секунду дробью. */
  rateNum: number; rateDen: number;
  bitRate: number; // бит/с (0x3FFFF — переменный)
  aspect: number;
}

/** Кадр в порядке показа: I420 без отступов (Y width×height, затем Cb и Cr по (width/2)×(height/2), округление вверх). */
export interface VideoFrameOut {
  index: number; // номер в порядке показа с начала потока
  type: number; // PIC_I / PIC_P / PIC_B
  width: number; height: number;
  data: Uint8Array;
}

/** Внутренний кадр: плоскости размером, кратным макроблоку. */
interface Planes { y: Uint8Array; cb: Uint8Array; cr: Uint8Array; type: number }

// ---------- ОДКП ----------
/** c[u*8+x] = C(u)/2 · cos((2x+1)uπ/16) — точная формула обратного ДКП (2.4.4.3, 11172-2 приложение A). */
const COS = new Float64Array(64);
for (let u = 0; u < 8; u++) for (let x = 0; x < 8; x++)
  COS[u * 8 + x] = (u === 0 ? Math.SQRT1_2 : 1) / 2 * Math.cos((2 * x + 1) * u * Math.PI / 16);
const TMP = new Float64Array(64);

/** Обратное ДКП на месте: коэффициенты (естественный порядок) → отсчёты, округление floor(x+0.5), отсечка [-256, 255]. */
export function idct(block: Int32Array): void {
  const t = TMP;
  let dcOnly = true;
  for (let k = 1; k < 64; k++) if (block[k] !== 0) { dcOnly = false; break; }
  if (dcOnly) { // все отсчёты равны: F[0]·C(0)²/4 = F[0]/8 (та же формула, без 64 умножений)
    let o = Math.floor(COS[0] * COS[0] * block[0] + 0.5);
    if (o < -256) o = -256; else if (o > 255) o = 255;
    block.fill(o);
    return;
  }
  for (let v = 0; v < 8; v++) {
    const r = v * 8;
    let nz = false;
    for (let u = 0; u < 8; u++) if (block[r + u] !== 0) { nz = true; break; }
    if (!nz) { for (let x = 0; x < 8; x++) t[r + x] = 0; continue; }
    for (let x = 0; x < 8; x++) {
      let s = 0;
      for (let u = 0; u < 8; u++) s += COS[u * 8 + x] * block[r + u];
      t[r + x] = s;
    }
  }
  for (let x = 0; x < 8; x++)
    for (let y = 0; y < 8; y++) {
      let s = 0;
      for (let v = 0; v < 8; v++) s += COS[v * 8 + y] * t[v * 8 + x];
      let o = Math.floor(s + 0.5);
      if (o < -256) o = -256; else if (o > 255) o = 255;
      block[y * 8 + x] = o;
    }
}

// ---------- декодер ----------
export class Mpeg1VideoDecoder {
  seq?: SequenceInfo;
  private buf: Uint8Array = new Uint8Array(0);
  private mbw = 0; private mbh = 0;
  private intraQ = new Uint8Array(DEFAULT_INTRA);
  private nonIntraQ = new Uint8Array(64).fill(16);
  private fwd?: Planes; // прошлый опорный (для P — единственный)
  private bwd?: Planes; // последний опорный (ещё не показан)
  private bwdShown = true;
  private pool: Planes[] = [];
  private out: VideoFrameOut[] = [];
  private shown = 0;
  /** Сколько B-кадров пропущено (нет двух опорных в начале открытого GOP). */
  skippedB = 0;
  pictures = 0;

  // состояние текущего кадра
  private cur!: Planes;
  private picType = 0;
  private fullFwd = 0; private fCodeFwd = 1;
  private fullBwd = 0; private fCodeBwd = 1;
  private q = 1;
  private dcY = 0; private dcCb = 0; private dcCr = 0;
  private mvFx = 0; private mvFy = 0; private mvBx = 0; private mvBy = 0; // предсказатели (в единицах кода)
  private lastType = 0; // тип прошлого макроблока (для пропуска в B)
  private blk = new Int32Array(64);
  private predF = new Uint8Array(384); private predB = new Uint8Array(384); // 16×16 Y + 8×8 Cb + 8×8 Cr

  /** Добавить байты элементарного потока; вернуть кадры, готовые к показу. */
  push(chunk: Uint8Array): VideoFrameOut[] {
    this.buf = this.buf.length ? concat(this.buf, chunk) : chunk;
    this.drain(false);
    return this.take();
  }
  /** Конец потока: досказать последний кадр. */
  flush(): VideoFrameOut[] {
    this.drain(true);
    if (this.bwd && !this.bwdShown) { this.emit(this.bwd); this.bwdShown = true; }
    return this.take();
  }
  private take(): VideoFrameOut[] { const o = this.out; this.out = []; return o; }

  /** Нарезать буфер на единицы (последовательность / GOP / кадр со срезами) по стартовым кодам и разобрать готовые. */
  private scanPos = 0; // докуда буфер уже просмотрен в поисках конца текущей единицы
  private drain(final: boolean): void {
    const b = this.buf;
    let start = findStart(b, 0);
    if (start < 0) { if (b.length > 3) this.buf = b.slice(b.length - 3); this.scanPos = 0; return; }
    for (;;) {
      // следующий «старший» стартовый код (не срез)
      let next = Math.max(start + 4, this.scanPos);
      this.scanPos = 0;
      for (;;) {
        next = findStart(b, next);
        if (next < 0) break;
        const c = b[next + 3];
        if (c === 0x00 || c === 0xb3 || c === 0xb7 || c === 0xb8) break;
        next += 4;
      }
      if (next < 0 && !final) { this.scanPos = Math.max(start + 4, b.length - 3); break; }
      const end = next < 0 ? b.length : next;
      this.unit(b, start, end);
      if (next < 0) { start = b.length; break; }
      start = next;
    }
    this.scanPos = Math.max(0, this.scanPos - start);
    this.buf = start < b.length ? b.slice(start) : new Uint8Array(0);
  }

  private unit(b: Uint8Array, s: number, e: number): void {
    const code = b[s + 3];
    const r = new BitReader(b, s + 4, e);
    if (code === 0xb3) this.sequenceHeader(r);
    else if (code === 0x00) this.picture(b, s + 4, e);
    // 0xB8 GOP и 0xB7 конец последовательности ничего не меняют для декодирования (closed_gop/broken_link учтены ниже)
  }

  private sequenceHeader(r: BitReader): void {
    const width = r.read(12), height = r.read(12), aspect = r.read(4), rate = r.read(4);
    const bitRate = r.read(18); r.skip(1); r.skip(10); r.skip(1);
    if (r.bit()) for (let i = 0; i < 64; i++) this.intraQ[ZIGZAG[i]] = r.read(8);
    else this.intraQ.set(DEFAULT_INTRA);
    if (r.bit()) for (let i = 0; i < 64; i++) this.nonIntraQ[ZIGZAG[i]] = r.read(8);
    else this.nonIntraQ.fill(16);
    const [rateNum, rateDen] = PICTURE_RATES[rate] ?? [0, 1];
    if (!this.seq || this.seq.width !== width || this.seq.height !== height) {
      this.mbw = (width + 15) >> 4; this.mbh = (height + 15) >> 4;
      this.pool = [];
      this.fwd = this.bwd = undefined; this.bwdShown = true;
    }
    this.seq = { width, height, rateNum, rateDen, bitRate: bitRate * 400, aspect };
  }

  private alloc(): Planes {
    const keep = new Set([this.fwd, this.bwd]);
    const free = this.pool.find(p => !keep.has(p));
    if (free) return free;
    const n = this.mbw * this.mbh * 256;
    const p = { y: new Uint8Array(n), cb: new Uint8Array(n >> 2), cr: new Uint8Array(n >> 2), type: 0 };
    this.pool.push(p);
    return p;
  }

  private picture(b: Uint8Array, s: number, e: number): void {
    if (!this.seq) return;
    const r = new BitReader(b, s, e);
    r.skip(10); // temporal_reference
    const type = r.read(3);
    r.skip(16); // vbv_delay
    if (type === PIC_P || type === PIC_B) { this.fullFwd = r.bit(); this.fCodeFwd = r.read(3); }
    if (type === PIC_B) { this.fullBwd = r.bit(); this.fCodeBwd = r.read(3); }
    if (type < PIC_I || type > PIC_B) return;
    // B без двух опорных и P без опорного не декодируем
    if (type === PIC_B && !(this.fwd && this.bwd)) { this.skippedB++; return; }
    if (type === PIC_P && !this.bwd) return;
    this.pictures++;
    this.picType = type;
    if (type !== PIC_B) {
      // новый опорный: прошлый «задний» становится «передним» и показывается
      if (this.bwd && !this.bwdShown) { this.emit(this.bwd); this.bwdShown = true; }
      this.fwd = this.bwd;
      this.cur = this.alloc();
    } else this.cur = this.alloc();
    this.cur.type = type;
    // срезы
    let i = findStart(b, s);
    while (i >= 0 && i < e) {
      const c = b[i + 3];
      const nx = findStart(b, i + 4);
      const se = nx < 0 || nx > e ? e : nx;
      if (c >= 0x01 && c <= 0xaf) this.slice(b, i + 4, se, c);
      i = nx;
    }
    if (type === PIC_B) this.emit(this.cur);
    else { this.bwd = this.cur; this.bwdShown = false; }
  }

  private emit(p: Planes): void {
    const { width: w, height: h } = this.seq!;
    const W = this.mbw * 16, cw = (w + 1) >> 1, ch = (h + 1) >> 1, CW = W >> 1;
    const data = new Uint8Array(w * h + 2 * cw * ch);
    for (let y = 0; y < h; y++) data.set(p.y.subarray(y * W, y * W + w), y * w);
    let o = w * h;
    for (let y = 0; y < ch; y++) data.set(p.cb.subarray(y * CW, y * CW + cw), o + y * cw);
    o += cw * ch;
    for (let y = 0; y < ch; y++) data.set(p.cr.subarray(y * CW, y * CW + cw), o + y * cw);
    this.out.push({ index: this.shown++, type: p.type, width: w, height: h, data });
  }

  private slice(b: Uint8Array, s: number, e: number, vpos: number): void {
    const r = new BitReader(b, s, e);
    this.q = r.read(5);
    while (r.bit()) r.skip(8); // extra_information_slice
    this.resetDc();
    this.mvFx = this.mvFy = this.mvBx = this.mvBy = 0;
    let addr = (vpos - 1) * this.mbw - 1;
    const total = this.mbw * this.mbh;
    let first = true;
    while (r.left() > 0 && r.peek(23) !== 0) {
      // адрес
      let inc = 0;
      for (;;) {
        const v = readVlc(r, VLC_MBA);
        if (v < 0) return; // испорчено — бросаем срез
        if (v === MBA_STUFFING) continue;
        if (v === MBA_ESCAPE) { inc += 33; continue; }
        inc += v; break;
      }
      if (!first && inc > 1) this.skipped(addr + 1, addr + inc);
      addr += inc;
      first = false;
      if (addr >= total) return;
      if (!this.macroblock(r, addr)) return;
    }
  }

  private resetDc(): void { this.dcY = this.dcCb = this.dcCr = 128; }

  /** Пропущенные макроблоки [a, b): P — копия опорного без сдвига; B — те же векторы и направление, что у прошлого. */
  private skipped(a: number, b: number): void {
    for (let m = a; m < b; m++) {
      const mx = m % this.mbw, my = (m / this.mbw) | 0;
      if (this.picType === PIC_P) {
        this.mvFx = this.mvFy = 0;
        this.predict(mx, my, MB_FWD, 0, 0, 0, 0);
      } else this.predict(mx, my, this.lastType, this.mvF(0), this.mvF(1), this.mvB(0), this.mvB(1));
      this.storePred(mx, my);
    }
    this.resetDc();
  }

  /** Вектор в полупикселях из предсказателя (полный пиксель — удвоить). */
  private mvF(c: 0 | 1): number { const v = c ? this.mvFy : this.mvFx; return this.fullFwd ? v << 1 : v; }
  private mvB(c: 0 | 1): number { const v = c ? this.mvBy : this.mvBx; return this.fullBwd ? v << 1 : v; }

  private macroblock(r: BitReader, addr: number): boolean {
    const mx = addr % this.mbw, my = (addr / this.mbw) | 0;
    const t = readVlc(r, VLC_MBTYPE[this.picType - 1]);
    if (t < 0) return false;
    if (t & MB_QUANT) this.q = r.read(5);
    if (t & MB_INTRA) {
      this.mvFx = this.mvFy = this.mvBx = this.mvBy = 0;
      if (this.picType === PIC_B) { /* в B после intra предсказатели сброшены */ }
      for (let i = 0; i < 6; i++) if (!this.intraBlock(r, i)) return false;
      this.lastType = t;
      this.putIntra(mx, my);
      return true;
    }
    this.resetDc();
    if (t & MB_FWD) {
      this.mvFx = this.motion(r, this.fCodeFwd, this.mvFx);
      this.mvFy = this.motion(r, this.fCodeFwd, this.mvFy);
    } else if (this.picType === PIC_P) this.mvFx = this.mvFy = 0;
    if (t & MB_BWD) {
      this.mvBx = this.motion(r, this.fCodeBwd, this.mvBx);
      this.mvBy = this.motion(r, this.fCodeBwd, this.mvBy);
    }
    const dir = this.picType === PIC_P ? MB_FWD : t & (MB_FWD | MB_BWD);
    this.predict(mx, my, dir, this.mvF(0), this.mvF(1), this.mvB(0), this.mvB(1));
    this.lastType = dir;
    if (t & MB_PATTERN) {
      const cbp = readVlc(r, VLC_CBP);
      if (cbp < 0) return false;
      for (let i = 0; i < 6; i++) {
        if (cbp & (32 >> i)) {
          if (!this.interBlock(r)) return false;
          this.addResidual(i);
        }
      }
    }
    this.storePred(mx, my);
    return true;
  }

  /** motion_code + motion_r → новый предсказатель (2.4.4.2), с переносом по модулю 32·f. */
  private motion(r: BitReader, fCode: number, pred: number): number {
    let code = readVlc(r, VLC_MOTION);
    if (code < 0) code = 0;
    if (code !== 0 && r.bit()) code = -code;
    const rSize = fCode - 1, f = 1 << rSize;
    if (code === 0) return pred;
    let delta: number;
    if (f === 1) delta = code;
    else {
      const rr = r.read(rSize);
      delta = (Math.abs(code) - 1) * f + rr + 1;
      if (code < 0) delta = -delta;
    }
    let v = pred + delta;
    if (v > 16 * f - 1) v -= 32 * f;
    else if (v < -16 * f) v += 32 * f;
    return v;
  }

  // ---- блоки ----
  private intraBlock(r: BitReader, i: number): boolean {
    const blk = this.blk;
    blk.fill(0);
    const size = readVlc(r, i < 4 ? VLC_DC_LUMA : VLC_DC_CHROMA);
    if (size < 0) return false;
    let diff = 0;
    if (size > 0) {
      diff = r.read(size);
      if (!(diff & (1 << (size - 1)))) diff -= (1 << size) - 1;
    }
    let dc: number;
    if (i < 4) dc = this.dcY += diff;
    else if (i === 4) dc = this.dcCb += diff;
    else dc = this.dcCr += diff;
    blk[0] = dc * 8;
    const q = this.q, W = this.intraQ;
    let n = 0;
    for (;;) {
      const v = readVlc(r, VLC_DCT);
      if (v < 0) return false;
      if (v === DCT_EOB) break;
      let run: number, level: number;
      if (v === DCT_ESCAPE) [run, level] = escape(r);
      else { run = v >> 6; level = v & 63; if (r.bit()) level = -level; }
      n += run + 1;
      if (n > 63) return false;
      const p = ZIGZAG[n];
      let x = ((level * q * W[p]) / 8) | 0; // 2·level·q·W/16, к нулю
      if ((x & 1) === 0 && x !== 0) x -= x > 0 ? 1 : -1;
      blk[p] = x > 2047 ? 2047 : x < -2048 ? -2048 : x;
    }
    idct(blk);
    this.blocks.set(blk, i * 64);
    return true;
  }

  private interBlock(r: BitReader): boolean {
    const blk = this.blk;
    blk.fill(0);
    const q = this.q, W = this.nonIntraQ;
    let n = -1, firstCoef = true;
    for (;;) {
      let run: number, level: number;
      if (firstCoef && r.peek(1) === 1) { // dct_coeff_first: «1s» — run 0, level 1
        r.skip(1); run = 0; level = r.bit() ? -1 : 1;
      } else {
        const v = readVlc(r, VLC_DCT);
        if (v < 0) return false;
        if (v === DCT_EOB) break;
        if (v === DCT_ESCAPE) [run, level] = escape(r);
        else { run = v >> 6; level = v & 63; if (r.bit()) level = -level; }
      }
      firstCoef = false;
      n += run + 1;
      if (n > 63) return false;
      const p = ZIGZAG[n];
      const sgn = level > 0 ? 1 : -1;
      let x = (((2 * level + sgn) * q * W[p]) / 16) | 0;
      if ((x & 1) === 0 && x !== 0) x -= x > 0 ? 1 : -1;
      blk[p] = x > 2047 ? 2047 : x < -2048 ? -2048 : x;
    }
    idct(blk);
    return true;
  }

  // ---- восстановление ----
  private blocks = new Int32Array(6 * 64);

  /** Intra: блоки → кадр с отсечкой 0..255. */
  private putIntra(mx: number, my: number): void {
    const W = this.mbw * 16, CW = W >> 1, bl = this.blocks, c = this.cur;
    for (let i = 0; i < 4; i++) {
      const ox = mx * 16 + (i & 1) * 8, oy = my * 16 + (i >> 1) * 8;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) c.y[(oy + y) * W + ox + x] = clamp(bl[i * 64 + y * 8 + x]);
    }
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const o = (my * 8 + y) * CW + mx * 8 + x;
      c.cb[o] = clamp(bl[256 + y * 8 + x]);
      c.cr[o] = clamp(bl[320 + y * 8 + x]);
    }
  }

  /** Предсказание макроблока в predF (с учётом направления: вперёд, назад или среднее). */
  private predict(mx: number, my: number, dir: number, fx: number, fy: number, bx: number, by: number): void {
    const fw = dir & MB_FWD, bw = dir & MB_BWD;
    if (fw && bw) {
      this.mc(this.fwd!, mx, my, fx, fy, this.predF);
      this.mc(this.bwd!, mx, my, bx, by, this.predB);
      const a = this.predF, b = this.predB;
      for (let i = 0; i < 384; i++) a[i] = (a[i] + b[i] + 1) >> 1;
    } else if (bw) this.mc(this.bwd!, mx, my, bx, by, this.predF);
    else this.mc(this.picType === PIC_B ? this.fwd! : this.bwd!, mx, my, fx, fy, this.predF);
    // в P «опорный» — последний декодированный I/P (this.bwd до замены); в B вперёд — this.fwd
    this.residualReset();
  }

  private res = new Int32Array(384);
  private hasRes = false;
  private residualReset(): void { if (this.hasRes) { this.res.fill(0); this.hasRes = false; } }

  private addResidual(i: number): void {
    const blk = this.blk, res = this.res;
    this.hasRes = true;
    if (i < 4) {
      const ox = (i & 1) * 8, oy = (i >> 1) * 8;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) res[(oy + y) * 16 + ox + x] = blk[y * 8 + x];
    } else {
      const o = i === 4 ? 256 : 320;
      for (let k = 0; k < 64; k++) res[o + k] = blk[k];
    }
  }

  private storePred(mx: number, my: number): void {
    const W = this.mbw * 16, CW = W >> 1, p = this.predF, res = this.res, c = this.cur, h = this.hasRes;
    for (let y = 0; y < 16; y++) {
      const o = (my * 16 + y) * W + mx * 16;
      for (let x = 0; x < 16; x++) c.y[o + x] = h ? clamp(p[y * 16 + x] + res[y * 16 + x]) : p[y * 16 + x];
    }
    for (let y = 0; y < 8; y++) {
      const o = (my * 8 + y) * CW + mx * 8;
      for (let x = 0; x < 8; x++) {
        const k = y * 8 + x;
        c.cb[o + x] = h ? clamp(p[256 + k] + res[256 + k]) : p[256 + k];
        c.cr[o + x] = h ? clamp(p[320 + k] + res[320 + k]) : p[320 + k];
      }
    }
    this.residualReset();
  }

  /** Компенсация движения макроблока из ref: вектор (vx, vy) в полупикселях яркости. */
  private mc(ref: Planes, mx: number, my: number, vx: number, vy: number, dst: Uint8Array): void {
    const W = this.mbw * 16, H = this.mbh * 16;
    block(ref.y, W, H, mx * 16, my * 16, vx, vy, 16, dst, 0);
    // цветность: вектор/2 к нулю (2.4.4.2)
    const cx = (vx / 2) | 0, cy = (vy / 2) | 0;
    block(ref.cb, W >> 1, H >> 1, mx * 8, my * 8, cx, cy, 8, dst, 256);
    block(ref.cr, W >> 1, H >> 1, mx * 8, my * 8, cx, cy, 8, dst, 320);
  }
}

/** Блок n×n из плоскости со сдвигом в полупикселях; за краем — повтор края (через временный блок 17×17). */
const EDGE = new Uint8Array(17 * 17);
function block(src: Uint8Array, W: number, H: number, x0: number, y0: number, vx: number, vy: number, n: number,
  dst: Uint8Array, o: number): void {
  let ix = x0 + (vx >> 1), iy = y0 + (vy >> 1);
  const hx = vx & 1, hy = vy & 1;
  let s = src, stride = W;
  if (!(ix >= 0 && iy >= 0 && ix + n + hx <= W && iy + n + hy <= H)) {
    for (let y = 0; y <= n; y++) {
      const sy = iy + y < 0 ? 0 : iy + y >= H ? H - 1 : iy + y;
      for (let x = 0; x <= n; x++) { const sx = ix + x < 0 ? 0 : ix + x >= W ? W - 1 : ix + x; EDGE[y * 17 + x] = src[sy * W + sx]; }
    }
    s = EDGE; stride = 17; ix = 0; iy = 0;
  }
  let p = iy * stride + ix;
  if (!hx && !hy) for (let y = 0; y < n; y++, p += stride, o += n) for (let x = 0; x < n; x++) dst[o + x] = s[p + x];
  else if (hx && !hy) for (let y = 0; y < n; y++, p += stride, o += n) for (let x = 0; x < n; x++) dst[o + x] = (s[p + x] + s[p + x + 1] + 1) >> 1;
  else if (!hx && hy) for (let y = 0; y < n; y++, p += stride, o += n) for (let x = 0; x < n; x++) dst[o + x] = (s[p + x] + s[p + x + stride] + 1) >> 1;
  else for (let y = 0; y < n; y++, p += stride, o += n) for (let x = 0; x < n; x++)
    dst[o + x] = (s[p + x] + s[p + x + 1] + s[p + x + stride] + s[p + x + stride + 1] + 2) >> 2;
}

/** Escape (MPEG-1): 6 бит run, уровень 8 бит со знаком; −128 и 0 — расширение ещё 8 битами. */
function escape(r: BitReader): [number, number] {
  const run = r.read(6);
  let level = r.read(8);
  if (level === 0x80) level = r.read(8) - 256;
  else if (level === 0) level = r.read(8);
  else if (level > 127) level -= 256;
  return [run, level];
}

function clamp(v: number): number { return v < 0 ? 0 : v > 255 ? 255 : v; }

/** Позиция следующего 00 00 01 начиная с i (или -1). */
export function findStart(b: Uint8Array, i: number): number {
  const n = b.length - 3;
  for (; i < n; i++) if (b[i + 2] <= 1 && b[i] === 0 && b[i + 1] === 0 && b[i + 2] === 1) return i;
  return -1;
}
