// ГСЧ оригинала cRandom (libmvos.so.0.9; decomp/libmvos.so.0.9/cRandom.c; objdump -d 0x806d0…0x80910).
// Эталонные числа — tests/data/rng-x87.json: те же инструкции x87 на настоящем FPU (scripts/rng-x87.c) —
// «по дизассемблеру + нативный x87» 📖; с живой игрой (эталоном) последовательность не сверялась.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RNG_A, RNG_C, RNG_SEED, RND_DIVISOR, extAdd, extDiv, extFromDouble, extFromInt, extMul, extSub, extToInt32,
  extToInt64, extToNumber, extTrunc, extFromRational, newGameRng, randomU16, rnd, rndRange, rndScaled, rndUnit,
  rngCount, rngInit, rngNext, type RngState,
} from '../src/core/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const fx = JSON.parse(readFileSync(resolve(here, 'data/rng-x87.json'), 'utf8')) as {
  seq42: number[]; seeds: number[][]; rndab: [number, number, number][];
  edges: [number, number, number, number][]; u16: [number, number][]; count: number;
};

/** Состояние, у которого следующий шаг даёт x: обратный шаг x' = (x − C)·A⁻¹ mod 2^32 (A нечётно). */
function stateBefore(x: number): RngState {
  let inv = 1; // A⁻¹ по модулю 2^32 (Ньютон)
  for (let i = 0; i < 5; i++) inv = Math.imul(inv, 2 - Math.imul(RNG_A, inv)); // число: 5 итераций Ньютона для 2^32
  return { count: 0, x: Math.imul((x - RNG_C) >>> 0, inv) >>> 0 };
}

describe('cRandom: константы и шаг (Next @0x808f0)', () => {
  it('A = 0xfffffff1 (−15), C = 0x7fffffff, зерно 0x2a, делитель 4294967295.0 (.rodata 0xa7238…0xa7248)', () => {
    expect(RNG_A | 0).toBe(-15);
    expect(RNG_C).toBe(0x7fffffff);
    expect(RNG_SEED).toBe(42);
    expect(RND_DIVISOR).toBe(2 ** 32 - 1);
  });

  it('первые 64 значения от зерна 42 — как нативный прогон', () => {
    const r = rngInit();
    expect(fx.seq42.map(() => rngNext(r))).toEqual(fx.seq42);
    expect(rngCount(r)).toBe(64);
  });

  it('таблица первых значений (для журнала): 2147483017, 9464, 2147341687, 2129414', () => {
    const r = rngInit();
    expect([rngNext(r), rngNext(r), rngNext(r), rngNext(r)]).toEqual([2147483017, 9464, 2147341687, 2129414]);
    // ручная проверка шага: 42·(−15) + 0x7fffffff = 2147483017
    expect((42 * -15 + 0x7fffffff) >>> 0).toBe(2147483017);
  });

  it('Init(u16) @0x80880: x = s·0xffff; последовательности от зёрен 1, 7, 1000, 65535', () => {
    for (const [seed, x0, ...rest] of fx.seeds) {
      const r = rngInit(seed);
      expect(r).toEqual({ count: 0, x: x0 });
      expect(rest.map(() => rngNext(r))).toEqual(rest);
    }
  });

  it('счётчик — int32 с переносом', () => {
    const r: RngState = { count: 0x7fffffff, x: 1 };
    rngNext(r);
    expect(r.count).toBe(-0x80000000);
  });

  it('новая партия/загрузка: оба потока с зерна 0x2a (cApplication.c:4409/4459, cCDPlayer.c:431)', () => {
    expect(newGameRng()).toEqual({ main: { count: 0, x: 42 }, sound: { count: 0, x: 42 } });
  });
});

describe('Rnd(a,b) @0x80810 / Random(a,b) @0x80770: (int)(Rnd·(b−a+1)+a), отсечение (RC=11)', () => {
  it('480 значений подряд на 12 диапазонах — как нативный x87', () => {
    const r = rngInit();
    const got = fx.rndab.map(([a, b]) => rndRange(r, a, b));
    expect(got).toEqual(fx.rndab.map(t => t[2]));
  });

  it('точки на границе целых (x = C·k/n): 792 случая — как нативный x87', () => {
    const bad: string[] = [];
    for (const [x, a, b, want] of fx.edges) {
      const got = rndRange(stateBefore(x), a, b);
      if (got !== want) bad.push(`x=${x} [${a},${b}] → ${got}, нужно ${want}`);
    }
    expect(bad).toEqual([]);
  });

  it('быстрая ветка (double) = точная x87 на 20 000 случайных (x, a, b) и Random(u16)', () => {
    const g = rngInit(12345); // число: зерно выборки
    const C = extFromInt(4294967295);
    for (let i = 0; i < 20000; i++) {
      const x = rngNext(g), a = (rngNext(g) | 0) >> (rngNext(g) % 32), b = a + (rngNext(g) >>> (rngNext(g) % 32));
      const n = ((b - a) | 0) + 1 | 0;
      const exact = extToInt32(extAdd(extMul(extDiv(extFromInt(x), C), extFromInt(n)), extFromInt(a | 0)));
      expect(rndRange(stateBefore(x), a, b), `x=${x} a=${a} b=${b}`).toBe(exact);
      const u = rngNext(g) & 0xffff, nu = u || 0x10000;
      expect(randomU16(stateBefore(x), u)).toBe(Number(extToInt64(extMul(extDiv(extFromInt(x), C), extFromInt(nu))) & 0xffffn));
    }
  });

  it('отрицательные — к нулю, не вниз: Rnd(−5,5) даёт 0 там, где floor дал бы −1', () => {
    const r = rngInit();
    for (let i = 0; i < 200; i++) {
      const v = rndRange(r, -5, 5);
      expect(v).toBeGreaterThanOrEqual(-5);
      expect(v).toBeLessThanOrEqual(5);
    }
  });

  it('b−a+1 в int32 с переносом: Rnd(−2^31+1, 2^31−1) ⇒ n = −1', () => {
    const want = fx.rndab.filter(t => t[0] === -2147483647).map(t => t[2]);
    expect(new Set(want)).toEqual(new Set([-2147483647]));
  });

  it('rndScaled(n, k) = шаблон игры (int)(k + Rnd·n)', () => {
    const a = rngInit(), b = rngInit();
    for (let i = 0; i < 100; i++) expect(rndScaled(a, 31, 20)).toBe(rndRange(b, 20, 50));
    expect(rndScaled(rngInit(), 10)).toBe(rndRange(rngInit(), 0, 9));
  });
});

describe('Random(u16) @0x806d0', () => {
  it('180 значений (n = 0 → 0x10000, & 0xffff) — как нативный x87; счётчик шагов', () => {
    const r = rngInit();
    expect(fx.u16.map(([n]) => randomU16(r, n))).toEqual(fx.u16.map(t => t[1]));
    expect(r.count).toBe(fx.count);
  });
  it('точная ветка: x = 0xffffffff, n = 0 → 0x10000 & 0xffff = 0', () => {
    expect(randomU16(stateBefore(0xffffffff), 0)).toBe(0);
    expect(randomU16(stateBefore(0x80000000), 2)).toBe(1);
  });
});

describe('Rnd() @0x807d0 и арифметика x87 extended', () => {
  it('Rnd() = x/4294967295 с мантиссой 64 бита; rndUnit ≈ то же', () => {
    const a = rngInit(), b = rngInit();
    const e = rnd(a);
    expect(extToNumber(e)).toBeCloseTo(2147483017 / 4294967295, 15);
    expect(rndUnit(b)).toBeCloseTo(2147483017 / 4294967295, 15);
    expect(e.m >= 1n << 63n && e.m < 1n << 64n).toBe(true);
  });
  it('округление к ближайшему чётному на 65-м бите', () => {
    expect(extFromInt(2n ** 64n + 1n)).toEqual({ neg: false, m: 1n << 63n, e: 1 }); // ровно половина → чётное
    expect(extFromInt(2n ** 64n + 3n)).toEqual({ neg: false, m: (1n << 63n) + 2n, e: 1 });
    expect(extFromInt(2n ** 65n - 1n)).toEqual({ neg: false, m: 1n << 63n, e: 2 }); // перенос в порядок
  });
  it('операции: 1/3·3, сложение со знаком, double → ext, отсечение, переполнение fistp', () => {
    const third = extDiv(extFromInt(1), extFromInt(3));
    expect(extTrunc(extMul(third, extFromInt(3)))).toBe(1n); // 1/3 вниз на 1/3 ulp, ×3 — снова к 1
    expect(extToNumber(extSub(extFromInt(5), extFromInt(7)))).toBe(-2);
    expect(extToNumber(extAdd(extFromInt(-5), extFromInt(0)))).toBe(-5);
    expect(extToNumber(extAdd(extFromInt(0), extFromInt(3)))).toBe(3);
    expect(extToNumber(extFromDouble(-0.375))).toBe(-0.375);
    expect(extFromDouble(0)).toEqual(extFromInt(0));
    expect(extToInt32(extFromDouble(-2.9))).toBe(-2);
    expect(extToInt32(extFromInt(2 ** 31))).toBe(-0x80000000);
    expect(extToInt64(extFromInt(2n ** 63n))).toBe(-(2n ** 63n));
    expect(extToInt64(extFromDouble(-7.5))).toBe(-7n);
    expect(extMul(extFromInt(0), third)).toEqual(extFromInt(0));
    expect(extDiv(extFromInt(0), third)).toEqual(extFromInt(0));
    expect(extToNumber(extDiv(extFromInt(-6), extFromDouble(0.25)))).toBe(-24);
    expect(extFromRational(true, 0n, 5n)).toEqual(extFromInt(0));
    expect(() => extDiv(third, extFromInt(0))).toThrow();
    expect(() => extFromDouble(Infinity)).toThrow();
  });
});
