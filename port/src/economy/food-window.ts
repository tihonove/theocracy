// Окно еды Province Info (cVOFoodWindow3): баланс еды людей, лам и ягуаров — FoodWindow_RecalcBalance 0x808a560 📖.
// Вызывается из конструктора окна (0x808a140) и при пересчёте Info (FUN_0807b7e0). Этап 24, кусок А.
//
// Код (readable/_other/08080000-0808ffff.c, FoodWindow_RecalcBalance):
//  1. Едоки — живые люди владельца в провинции (hp +0x60 > 0, doing +0x11c ≠ 2, ≠ 10): лидеры отрядов (члены отряда — только
//     у живого лидера) и одиночки; по касте в объекте (+0xb3): 2 — ягуары, 0x1c — ламы, прочие — люди.
//  2. Потребность за месяц: n · (MONTH_SECONDS / DAY_SECONDS) = n · 20 «сытости» (−1 food в сутки) на голову.
//  3. Выработка за месяц в «сытости»: Province_RatePerPeriod(кукуруза, MONTH)·CORNSTRENGTH, (мясо)·MEATSTRENGTH (дробные).
//  4. Делёж: ламы едят только кукурузу, ягуары — только мясо, люди — что осталось от обоих; доля, отданная людям,
//     выравнивает сытость (формулы ниже — по веткам кода). Строка без едоков — −1 (окно прячет строку).
// Число строки — отношение «выработка / потребность» (1 — ровно хватает; полоса cVOFoodLine зелёная при ≥ 1).

import { SECONDS_PER_DAY, SECONDS_PER_MONTH, type Man, type Params, type Province } from '../core/index.ts';
import { provinceRateExact } from './emulate.ts';
import { C, DOING, R } from './ids.ts';
import type { Ledger } from './stock.ts';

/** Строка окна без едоков: −1 (0xbff0000000000000 в коде) — окно убирает cVOFoodEntry. */
export const FOOD_ROW_HIDDEN = -1;

/** Жив для окна еды: hp > 0, не умирает, не призрак (условие цикла FoodWindow_RecalcBalance) 📖. */
const eats = (m: Man): boolean => (m.cur[0] ?? 0) > 0 && m.doing !== DOING.dying && m.doing !== DOING.ghost;

/** Едоки окна еды [люди, ламы, ягуары] (FoodWindow_RecalcBalance 0x808a560, первая часть) 📖: члены отряда считаются,
 *  только если жив его лидер; каста — поле объекта +0xb3 (casteField). */
export function foodEaters(p: Province): [number, number, number] {
  const n: [number, number, number] = [0, 0, 0];
  const l = p.men[p.owner];
  if (!l) return n;
  const add = (m: Man) => { n[m.casteField === C.Jaguar ? 2 : m.casteField === C.Lama ? 1 : 0]++; }; // число: индексы строк окна
  for (const g of l.groups) {
    if (!eats(g.leader)) continue;
    for (const m of g.members) if (eats(m)) add(m);
    add(g.leader);
  }
  for (const m of l.singles) if (eats(m)) add(m);
  return n;
}

/** Баланс по числам (чистая формула FoodWindow_RecalcBalance 0x808a560) 📖: P, L, J — потребность людей, лам, ягуаров
 *  за месяц (едоки · сутки месяца), corn, meat — выработка за месяц в «сытости». Возврат [люди, ламы, ягуары]; −1 — нет едоков. */
export function foodBalanceOf(P: number, L: number, J: number, corn: number, meat: number): [number, number, number] {
  const H = FOOD_ROW_HIDDEN;
  if (P === 0) return [H, L ? corn / L : H, J ? meat / J : H];
  if (L === 0 && J === 0) return [(corn + meat) / P, H, H];
  if (L === 0) {
    // ягуары и люди делят мясо: людям — x = (P·meat − J·corn)/(P + J) в [0, meat]
    const x = Math.min(Math.max((P * meat - J * corn) / (P + J), 0), meat);
    return [(corn + x) / P, H, (meat - x) / J];
  }
  if (J === 0) {
    // ламы и люди делят кукурузу: людям — x = (P·corn − L·meat)/(P + L) в [0, corn]
    const x = Math.min(Math.max((P * corn - L * meat) / (P + L), 0), corn);
    return [(meat + x) / P, (corn - x) / L, H];
  }
  // все трое: людям кукурузы a, мяса b; b считается от a до её ограничения (порядок кода)
  const a0 = (P * corn + J * corn - L * meat) / (P + L + J);
  const b0 = (J * a0 + L * meat - J * corn) / L;
  const a = Math.min(Math.max(a0, 0), corn), b = Math.min(Math.max(b0, 0), meat);
  return [(a + b) / P, (corn - a) / L, (meat - b) / J];
}

/** Окно еды провинции: [люди, ламы, ягуары] — «выработка / потребность» за месяц, −1 — строки нет (FoodWindow_RecalcBalance
 *  0x808a560) 📖. Ld — запасы провинции (для provinceRateExact; на кукурузу и мясо не влияют). */
export function foodBalance(p: Province, params: Params, Ld?: Ledger): [number, number, number] {
  const days = Math.trunc(SECONDS_PER_MONTH / SECONDS_PER_DAY);
  const [nP, nL, nJ] = foodEaters(p);
  const corn = provinceRateExact(p, R.corn, params, Ld) * params.CORNSTRENGTH;
  const meat = provinceRateExact(p, R.meat, params, Ld) * params.MEATSTRENGTH;
  return foodBalanceOf(nP * days, nL * days, nJ * days, corn, meat);
}
