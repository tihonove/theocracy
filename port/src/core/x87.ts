// Точная арифметика x87 «extended» (80 бит, мантисса 64 бита, округление к ближайшему чётному) — для выражений
// оригинала вида `(int)(Rnd() * n + a)`: игра (gcc 2.x, i386) считает их в регистрах FPU с точностью 64 бита и
// приводит к целому отсечением (fldcw с RC=11 перед fistp). Двойная точность JS на границах целых даёт другой ответ
// (тест random.test.ts, «точки на границе»), поэтому здесь — точная эмуляция на BigInt.
// Источник: дизассемблер libmvos.so.0.9, Rnd__7cRandomll @0x80810 (fimull, fiaddl, fldcw c RC=11, fistpl) 📖;
// сверено нативным x87 (scripts/rng-x87.c → tests/data/rng-x87.json).
// Денормалы, бесконечности и NaN не нужны (значения — частные и произведения 32-битных целых) и не поддержаны.

/** Число x87 extended: (−1)^neg · m · 2^e, где m = 0 или 2^63 ≤ m < 2^64. Простые данные. */
export interface Ext { neg: boolean; m: bigint; e: number }

const MANT_BITS = 64; // число: ширина мантиссы x87 extended
const TOP = 1n << 64n; // число: 2^64 — предел мантиссы x87 extended
const INT32_MIN = -0x80000000; // число: предел int32 (fistpl)
const INT32_MAX = 0x7fffffff; // число: предел int32 (fistpl)
const INT64_MIN = -(1n << 63n); // число: предел int64 (fistpll)
const INT64_MAX = (1n << 63n) - 1n; // число: предел int64 (fistpll)

export const EXT_ZERO: Ext = { neg: false, m: 0n, e: 0 };

function bitlen(x: bigint): number { return x === 0n ? 0 : x.toString(2).length; } // число: основание 2

/** Округлить (−1)^neg · p/q (p ≥ 0, q > 0) до мантиссы 64 бита, к ближайшему чётному (RC=00, по умолчанию). */
export function extFromRational(neg: boolean, p: bigint, q: bigint): Ext {
  if (p === 0n) return EXT_ZERO;
  let e = bitlen(p) - bitlen(q) - MANT_BITS;
  for (;;) {
    const num = e >= 0 ? p : p << BigInt(-e);
    const den = e >= 0 ? q << BigInt(e) : q;
    let m = num / den;
    if (m >= TOP) { e++; continue; }
    if (m < TOP >> 1n) { e--; continue; }
    const r2 = (num - m * den) * 2n; // число: удвоенный остаток — сравнение с половиной
    if (r2 > den || (r2 === den && (m & 1n))) m++;
    if (m === TOP) { m = TOP >> 1n; e++; }
    return { neg, m, e };
  }
}

function dyadic(neg: boolean, m: bigint, e: number): Ext {
  return e >= 0 ? extFromRational(neg, m << BigInt(e), 1n) : extFromRational(neg, m, 1n << BigInt(-e));
}

/** fild: целое (до 64 бит) — точно. */
export function extFromInt(n: number | bigint): Ext {
  const b = BigInt(n);
  return b < 0n ? extFromRational(true, -b, 1n) : extFromRational(false, b, 1n);
}

/** fld из double — точно (double ⊂ extended). */
export function extFromDouble(d: number): Ext {
  if (!Number.isFinite(d)) throw new RangeError(`x87: ${d} is not finite`);
  if (d === 0) return EXT_ZERO;
  const neg = d < 0;
  let a = Math.abs(d), e = 0;
  while (!Number.isInteger(a)) { a *= 2; e--; } // число: двоичное представление double, сдвиг на 1 разряд
  return dyadic(neg, BigInt(a), e);
}

export function extMul(a: Ext, b: Ext): Ext {
  if (!a.m || !b.m) return EXT_ZERO;
  return dyadic(a.neg !== b.neg, a.m * b.m, a.e + b.e);
}

export function extDiv(a: Ext, b: Ext): Ext {
  if (!b.m) throw new RangeError('x87: division by 0');
  if (!a.m) return EXT_ZERO;
  const e = a.e - b.e;
  return e >= 0
    ? extFromRational(a.neg !== b.neg, a.m << BigInt(e), b.m)
    : extFromRational(a.neg !== b.neg, a.m, b.m << BigInt(-e));
}

export function extAdd(a: Ext, b: Ext): Ext {
  if (!a.m) return b;
  if (!b.m) return a;
  const e = Math.min(a.e, b.e);
  const x = (a.neg ? -a.m : a.m) << BigInt(a.e - e);
  const y = (b.neg ? -b.m : b.m) << BigInt(b.e - e);
  const s = x + y;
  return s < 0n ? dyadic(true, -s, e) : dyadic(false, s, e);
}

export function extSub(a: Ext, b: Ext): Ext { return extAdd(a, { ...b, neg: !b.neg }); }

/** Отсечение к нулю (RC=11) — точное целое BigInt. */
export function extTrunc(a: Ext): bigint {
  const v = a.e >= 0 ? a.m << BigInt(a.e) : a.m >> BigInt(-a.e);
  return a.neg ? -v : v;
}

/** fistpl с RC=11: отсечение к int32; вне диапазона — «integer indefinite» 0x80000000 (исключение замаскировано). */
export function extToInt32(a: Ext): number {
  const t = extTrunc(a);
  return t < BigInt(INT32_MIN) || t > BigInt(INT32_MAX) ? INT32_MIN : Number(t);
}

/** fistpll с RC=11: отсечение к int64; вне диапазона — 0x8000000000000000. */
export function extToInt64(a: Ext): bigint {
  const t = extTrunc(a);
  return t < INT64_MIN || t > INT64_MAX ? INT64_MIN : t;
}

/** Приближение double (для показа и некритичных сравнений). */
export function extToNumber(a: Ext): number {
  const v = Number(a.m) * Math.pow(2, a.e); // число: основание двоичной экспоненты
  return a.neg ? -v : v;
}
