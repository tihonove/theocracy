// Свой inflate (raw deflate, RFC 1951) для разбора инсталлятора Wise (этап 59). Встроенный DecompressionStream не говорит,
// где кончился поток, а в Wise потоки идут подряд (поток, CRC32, следующий поток) — нужен отчёт «сколько входа съедено».
// Блоки: stored (0), фиксированный Хаффман (1), динамический (2). Таблицы декодирования — полные (2^макс.длина кода),
// код читается младшими битами вперёд. Битый поток — InflateError; вход кончился раньше потока — InflateError.truncated.

import { count } from './count.ts';

export class InflateError extends Error {
  /** Вход кончился раньше конца потока (можно дочитать и повторить). */
  readonly truncated: boolean;
  constructor(msg: string, truncated = false) { super(msg); this.name = 'InflateError'; this.truncated = truncated; }
}

export interface InflateResult {
  out: Uint8Array;
  /** Сколько байт входа занял поток (последний неполный байт — целиком). */
  used: number;
}

export interface InflateOptions {
  /** Точный размер результата, если известен: буфер один, без роста; иначе — ошибка. */
  size?: number;
  /** Предел результата без известного размера (защита от мусора). По умолчанию 256 МБ. */
  maxSize?: number;
}

const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145,
  8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
/** Сколько нулевых байт можно «подсмотреть» за концом входа (код короче окна просмотра). */
const PAD = 4;

/** Таблица декодирования: элемент = символ << 4 | длина кода; 0 — нет такого кода. */
interface Huff { t: Int32Array; bits: number; mask: number }

function buildHuff(lens: ArrayLike<number>, n: number, what: string): Huff {
  const count = new Int32Array(16);
  let max = 0;
  for (let i = 0; i < n; i++) { const l = lens[i]; count[l]++; if (l > max) max = l; }
  count[0] = 0;
  let left = 1;
  for (let l = 1; l <= 15; l++) { left = (left << 1) - count[l]; if (left < 0) throw new InflateError(`damaged deflate stream: over-subscribed ${what} code`); }
  const bits = Math.max(max, 1);
  const t = new Int32Array(1 << bits);
  const next = new Int32Array(16);
  for (let l = 1, code = 0; l <= 15; l++) { code = (code + count[l - 1]) << 1; next[l] = code; }
  for (let s = 0; s < n; s++) {
    const l = lens[s];
    if (!l) continue;
    let code = next[l]++, rev = 0;
    for (let k = 0; k < l; k++) { rev = (rev << 1) | (code & 1); code >>= 1; }
    const e = (s << 4) | l;
    for (let i = rev; i < t.length; i += 1 << l) t[i] = e;
  }
  return { t, bits, mask: (1 << bits) - 1 };
}

let fixedLit: Huff | undefined, fixedDist: Huff | undefined;
function fixed(): [Huff, Huff] {
  if (!fixedLit || !fixedDist) {
    const l = new Uint8Array(288);
    l.fill(8, 0, 144); l.fill(9, 144, 256); l.fill(7, 256, 280); l.fill(8, 280, 288);
    fixedLit = buildHuff(l, 288, 'literal');
    fixedDist = buildHuff(new Uint8Array(32).fill(5), 32, 'distance');
  }
  return [fixedLit, fixedDist];
}

/** Распаковать один поток raw deflate с начала `input`; за концом потока могут лежать любые байты. */
export function inflateRawSync(input: Uint8Array, opts: InflateOptions = {}): InflateResult {
  const len = input.length;
  const exact = opts.size;
  const limit = exact ?? opts.maxSize ?? 256 << 20;
  let out = new Uint8Array(exact ?? Math.min(limit, Math.max(1024, len * 4)));
  let op = 0;
  let pos = 0, buf = 0, cnt = 0; // pos может уйти за len на PAD: там «нули»

  const need = (n: number) => {
    while (cnt < n) {
      if (pos < len) buf |= input[pos] << cnt;
      else if (pos >= len + PAD) throw new InflateError('the deflate stream is cut off: unexpected end of input', true);
      pos++;
      cnt += 8;
    }
  };
  const bits = (n: number) => {
    if (!n) return 0;
    need(n);
    const v = buf & ((1 << n) - 1);
    buf >>>= n; cnt -= n;
    return v;
  };
  const sym = (h: Huff) => {
    need(h.bits);
    const e = h.t[buf & h.mask], l = e & 15;
    if (!l) throw new InflateError('damaged deflate stream: unknown code');
    buf >>>= l; cnt -= l;
    return e >>> 4;
  };
  const room = (n: number) => {
    if (op + n <= out.length) return;
    if (exact !== undefined || op + n > limit) throw new InflateError(`the deflate stream is longer than ${exact !== undefined ? 'expected' : 'the limit'} (${count(limit, 'byte')})`);
    let m = out.length * 2;
    while (m < op + n) m *= 2;
    const o = new Uint8Array(Math.min(m, limit));
    o.set(out.subarray(0, op));
    out = o;
  };

  try {
    return run();
  } catch (e) {
    // дочитали за конец входа («нули» добивки) — значит, поток оборван, а не испорчен
    if (e instanceof InflateError && !e.truncated && pos > len) throw new InflateError('the deflate stream is cut off: unexpected end of input', true);
    throw e;
  }

  function run(): InflateResult {
    let last = 0;
    do {
      last = bits(1);
      const type = bits(2);
      if (type === 0) {
        buf >>>= cnt & 7; cnt -= cnt & 7; // до границы байта; дальше в буфере — целые байты (0 или 2 после LEN/NLEN)
        const n = bits(16), nn = bits(16);
        if ((n ^ 0xffff) !== nn) throw new InflateError('damaged deflate stream: stored block length mismatch');
        if (pos + n > len) throw new InflateError('the deflate stream is cut off: unexpected end of input', true);
        room(n);
        out.set(input.subarray(pos, pos + n), op);
        op += n; pos += n;
        continue;
      }
      let lit: Huff, dist: Huff;
      if (type === 1) [lit, dist] = fixed();
      else if (type === 2) {
        const hlit = bits(5) + 257, hdist = bits(5) + 1, hclen = bits(4) + 4;
        if (hlit > 286 || hdist > 30) throw new InflateError('damaged deflate stream: too many codes');
        const cl = new Uint8Array(19);
        for (let i = 0; i < hclen; i++) cl[CL_ORDER[i]] = bits(3);
        const clh = buildHuff(cl, 19, 'length');
        const lens = new Uint8Array(hlit + hdist);
        for (let i = 0; i < lens.length;) {
          const s = sym(clh);
          if (s < 16) { lens[i++] = s; continue; }
          let v = 0, r: number;
          if (s === 16) {
            if (!i) throw new InflateError('damaged deflate stream: length repeat with no previous length');
            v = lens[i - 1]; r = 3 + bits(2);
          } else r = s === 17 ? 3 + bits(3) : 11 + bits(7);
          if (i + r > lens.length) throw new InflateError('damaged deflate stream: code lengths out of range');
          lens.fill(v, i, i + r); i += r;
        }
        if (!lens[256]) throw new InflateError('damaged deflate stream: no end-of-block code');
        lit = buildHuff(lens, hlit, 'literal');
        dist = buildHuff(lens.subarray(hlit), hdist, 'distance');
      } else throw new InflateError('damaged deflate stream: unknown block type 3');

      for (;;) {
        const s = sym(lit);
        if (s < 256) { if (op >= out.length) room(1); out[op++] = s; continue; }
        if (s === 256) break;
        const li = s - 257;
        if (li >= 29) throw new InflateError('damaged deflate stream: invalid length code');
        const n = LEN_BASE[li] + bits(LEN_EXTRA[li]);
        const di = sym(dist);
        if (di >= 30) throw new InflateError('damaged deflate stream: invalid distance code');
        const d = DIST_BASE[di] + bits(DIST_EXTRA[di]);
        if (d > op) throw new InflateError('damaged deflate stream: distance before the start of the data');
        room(n);
        if (d >= n) { out.copyWithin(op, op - d, op - d + n); op += n; }
        else for (let k = 0; k < n; k++, op++) out[op] = out[op - d];
      }
    } while (!last);

    const used = pos - (cnt >> 3);
    if (used > len) throw new InflateError('the deflate stream is cut off: unexpected end of input', true);
    if (exact !== undefined && op !== exact) throw new InflateError(`the deflate stream is shorter than expected: ${op} of ${count(exact, 'byte')}`);
    return { out: op === out.length ? out : out.subarray(0, op), used };
  }
}
