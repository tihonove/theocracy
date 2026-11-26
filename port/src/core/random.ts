// Генератор случайных чисел оригинала — класс cRandom из libmvos.so.0.9 (decomp/libmvos.so.0.9/cRandom.c),
// побитово по дизассемблеру (objdump -d, 0x806d0…0x80910) 📖; сверено нативным x87 (scripts/rng-x87.c,
// tests/data/rng-x87.json) — тот же код FPU на настоящем процессоре.
//
// Состояние {count, x}: Next @0x808f0 — x = x·A + C по модулю 2^32, A = cRandom::A = 0xfffffff1 (−15) @0xa7238,
// C = cRandom::C = 0x7fffffff @0xa723c (релокации R_386_32 на imul/add), count += 1.
// Зерно: cRandom() / Init() — x = 0x2a, count = 0; cRandom(u16 s) / Init(u16 s) — x = s·0xffff (shl 16; sub).
// Rnd() @0x807d0 — x87: (u64)x / 4294967295.0 (fildll; fdivrp; double из .rodata 0xa7248), результат long double.
// Rnd(a,b) @0x80810 и глобальная Random(a,b) @0x80770 (по RandomServer) — (int)(Rnd()·(b−a+1) + a):
//   fimull/fiaddl (int32 со знаком; b−a+1 считается в int32 с переносом), затем fldcw с RC=11 — ОТСЕЧЕНИЕ к нулю
//   (не к ближайшему: Ghidra пишет ROUND, но mov $0xc,%dh ставит RC=11), fistpl.
// Random(u16 n) @0x806d0 — n=0 → 0x10000; (int64)(n · (x/4294967295.0)) отсечением, & 0xffff.
//
// В игре два потока 📖: RandomServer (libmvos .bss 0xc5e20; 127 вызовов Rnd(&RandomServer) в theocracy.real) и
// звуковой DAT_0864826c (фоновые звуки, FUN_081a3280/FUN_081a34a0; зерно 0x2a при старте, cCDPlayer.c:431).
// RandomServer сбрасывается в 0x2a при «Single Player», «Load Game» и «Demo» (cApplication.c:4409/4459/4476) 📖 —
// в .tsg состояние ГСЧ не пишется. Поэтому в порте оно живёт в GameState.rng (не в SaveData) и после загрузки = зерно.
//
// Функции изменяют переданный RngState (как метод объекта); чистоту такта обеспечивает step(), работающий на копии.

import { extDiv, extFromInt, extToInt32, extToInt64, extMul, extAdd, extToNumber, type Ext } from './x87.ts';

export interface RngState { count: number; x: number }

export const RNG_A = 0xfffffff1; // число: cRandom::A @0xa7238 (= −15)
export const RNG_C = 0x7fffffff; // число: cRandom::C @0xa723c
export const RNG_SEED = 0x2a; // число: зерно cRandom() @0x808a0, RandomServer @0x80750
export const RND_DIVISOR = 4294967295; // число: double 4294967295.0 из .rodata 0xa7240/0xa7248
const U16_ZERO_AS = 0x10000; // число: Random(u16) @0x806fc — n = 0 означает 0x10000
const SEED16_MUL = 0xffff; // число: Init(u16) @0x80880 — x = s·0xffff
const U16_MASK = 0xffff; // число: Random(u16) @0x80744 and $0xffff
const INT32_SAFE = 0x7ffffffe; // число: |v| меньше — fistpl точно в int32; иначе точная ветка
const DIVISOR_EXT = extFromInt(RND_DIVISOR);

/** cRandom() / Init(): {0, 0x2a}; cRandom(u16 s) / Init(u16 s): {0, s·0xffff}. */
export function rngInit(seed16?: number): RngState {
  return seed16 === undefined ? { count: 0, x: RNG_SEED } : { count: 0, x: ((seed16 & U16_MASK) * SEED16_MUL) >>> 0 };
}

/** Next @0x808f0: шаг, возвращает новое x (u32). */
export function rngNext(r: RngState): number {
  r.x = (Math.imul(r.x, RNG_A) + RNG_C) >>> 0;
  r.count = (r.count + 1) | 0;
  return r.x;
}

/** GetCount @0x807c0: сколько шагов сделано с зерна. */
export function rngCount(r: RngState): number { return r.count; }

/** Rnd() @0x807d0 — точное значение x87 extended (x / 4294967295.0, мантисса 64 бита). */
export function rnd(r: RngState): Ext { return extDiv(extFromInt(rngNext(r)), DIVISOR_EXT); }

/** Rnd() приближённо (double) — для показа; в правилах игры — rnd()/rndRange(). */
export function rndUnit(r: RngState): number { return extToNumber(rnd(r)); }

/** (int)(q·n + a) с отсечением, где q = x/4294967295 в extended; быстрая ветка — double, на границе — точно. */
function scaleTrunc(x: number, n: number, a: number): number {
  const qn = (x / RND_DIVISOR) * n, v = qn + a;
  const t = Math.trunc(v);
  const f = Math.abs(v - t), slack = (Math.abs(qn) + Math.abs(a) + 1) * 1e-9; // число: запас погрешности double (≪1e-9 отн.)
  if (f > slack && 1 - f > slack && Math.abs(v) < INT32_SAFE) return t | 0; // | 0: без −0
  return extToInt32(extAdd(extMul(extDiv(extFromInt(x), DIVISOR_EXT), extFromInt(n)), extFromInt(a)));
}

/** Rnd(a,b) @0x80810 и Random(a,b) @0x80770: (int)(Rnd()·(b−a+1) + a), отсечение к нулю; b−a+1 — int32. */
export function rndRange(r: RngState, a: number, b: number): number {
  const n = ((b - a) | 0) + 1 | 0;
  return scaleTrunc(rngNext(r), n, a | 0);
}

/** Шаблон игры `(int)ROUND((long double)k + Rnd()·n)` с целыми k, n: то же, что rndRange(k, k+n−1), без переноса. */
export function rndScaled(r: RngState, n: number, k = 0): number {
  return scaleTrunc(rngNext(r), n | 0, k | 0);
}

/** То же, что rndScaled, по уже снятому значению x генератора (rngNext): (int)(x/4294967295·n + k) с отсечением. Нужен виду,
 *  которому событие отдаёт значения ГСЧ симуляции (звук человека FUN_0809fec0 — этап 21), без доступа к самому ГСЧ. */
export function rndScaledOf(x: number, n: number, k = 0): number {
  return scaleTrunc(x >>> 0, n | 0, k | 0);
}

/** Random(u16 n) @0x806d0: (int64)(n·Rnd()) & 0xffff; n = 0 → 0x10000. */
export function randomU16(r: RngState, n: number): number {
  const nn = (n & U16_MASK) || U16_ZERO_AS;
  const x = rngNext(r);
  const v = (x / RND_DIVISOR) * nn;
  const t = Math.trunc(v);
  if (v - t > 1e-9 * (v + 1) && t + 1 - v > 1e-9 * (v + 1)) return t & U16_MASK; // число: запас погрешности double
  return Number(extToInt64(extMul(extDiv(extFromInt(x), DIVISOR_EXT), extFromInt(nn))) & BigInt(U16_MASK));
}

/** Потоки ГСЧ игры. Простые данные, часть GameState. */
export interface GameRng {
  /** RandomServer — все правила игры. */
  main: RngState;
  /** DAT_0864826c — фоновые звуки (не влияет на правила). */
  sound: RngState;
}

/** После «Load Game»/«Single Player» оба потока — с зерна 0x2a 📖. */
export function newGameRng(): GameRng { return { main: rngInit(), sound: rngInit() }; }
