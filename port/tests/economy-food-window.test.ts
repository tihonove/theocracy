// Окно еды Province Info (этап 24, кусок А): FoodWindow_RecalcBalance 0x808a560 (src/economy/food-window.ts) и полоса
// cVOFoodLine::Paint 0x80893d0 (foodBarSpan, src/view/panels/province/info-windows.ts). Источник — псевдокод
// work/4-balance/readable/theocracy.real/_other/08080000-0808ffff.c (FoodWindow_RecalcBalance), cVOFoodLine.c;
// параметры CORNSTRENGTH / MEATSTRENGTH — params.tsv (стр. 20–21), stages/4-balance/out/balance/food.md.
// Кадры эталона — tests/economy-panels-frames.test.ts (e7-*, panels-*) и tests/food-window-frames.test.ts (f24-green, f24-cap).
import { describe, expect, it } from 'vitest';
import type { Man, Province } from '../src/core/index.ts';
import { C, FOOD_ROW_HIDDEN, foodBalance, foodBalanceOf, foodEaters, provinceRateExact, R } from '../src/economy/index.ts';
import { foodBarSpan } from '../src/view/panels/index.ts';
import { consoleMan, hall, selap, start, withParams } from './lib/economy.ts';

const H = FOOD_ROW_HIDDEN;
const close = (a: number[], b: number[]) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i]!, 12));

describe('foodBalanceOf — ветви FoodWindow_RecalcBalance 0x808a560', () => {
  it('людей нет: ламы — кукуруза/L, ягуары — мясо/J, люди — −1', () => {
    close(foodBalanceOf(0, 40, 20, 100, 60), [H, 2.5, 3]);
    close(foodBalanceOf(0, 0, 0, 100, 60), [H, H, H]);
  });
  it('только люди: (кукуруза + мясо)/P', () => { close(foodBalanceOf(200, 0, 0, 240, 60), [1.5, H, H]); });
  it('люди и ягуары делят мясо: x = (P·meat − J·corn)/(P + J) в [0, meat]', () => {
    // x = (100·300 − 50·100)/150 = 166,67 → люди (100 + 166,67)/100, ягуары (300 − 166,67)/50
    close(foodBalanceOf(100, 0, 50, 100, 300), [(100 + 25000 / 150) / 100, H, (300 - 25000 / 150) / 50]);
    close(foodBalanceOf(100, 0, 50, 300, 0), [3, H, 0]); // x < 0 → 0: мяса нет — ягуарам 0
    close(foodBalanceOf(100, 0, 50, 0, 90), [0.6, H, 0.6]); // x = 9000/150 = 60 ≤ 90
  });
  it('люди и ламы делят кукурузу: x = (P·corn − L·meat)/(P + L) в [0, corn]', () => {
    close(foodBalanceOf(100, 20, 0, 240, 0), [2, 2, H]); // x = 24000/120 = 200
    close(foodBalanceOf(100, 20, 0, 0, 500), [5, 0, H]); // x < 0 → 0
  });
  it('все трое: a = (P·corn + J·corn − L·meat)/(P + L + J), b = (J·a + L·meat − J·corn)/L до ограничения a', () => {
    const [P, L, J, corn, meat] = [100, 20, 40, 160, 80];
    const a0 = (P * corn + J * corn - L * meat) / (P + L + J), b0 = (J * a0 + L * meat - J * corn) / L;
    const a = Math.min(Math.max(a0, 0), corn), b = Math.min(Math.max(b0, 0), meat);
    close(foodBalanceOf(P, L, J, corn, meat), [(a + b) / P, (corn - a) / L, (meat - b) / J]);
    // мяса нет: b < 0 → 0, ягуарам 0; кукуруза — людям и ламам
    close(foodBalanceOf(60, 20, 20, 100, 0), [(8000 / 100) / 60, (100 - 80) / 20, 0]);
  });
});

describe('foodEaters — едоки окна еды (FoodWindow_RecalcBalance, первая часть)', () => {
  /** Провинция только с людьми теста (консольные копии человека сохранения). */
  const base = (): { p: Province; add: (c: string) => Man } => {
    const s = start(), p = hall(s), l = p.men[p.owner]!, mine: Man[] = [];
    const keep = l.singles;
    return { p, add: c => { l.singles = keep; const m = consoleMan(s, p, c); l.singles = mine; l.groups = []; mine.push(m); return m; } };
  };
  it('каста объекта +0xb3: Jaguar (2) — ягуары, Lama (0x1c) — ламы, прочие — люди', () => {
    const { p, add } = base();
    add('Slave'); add('Slave'); add('Lama'); add('Jaguar'); add('Farmer');
    expect(foodEaters(p)).toEqual([3, 1, 1]);
    expect([C.Jaguar, C.Lama]).toEqual([2, 0x1c]); // число: касты по коду
  });
  it('мёртвые (hp 0), умирающие (doing 2), призраки (10) — не едят', () => {
    const { p, add } = base();
    add('Slave').cur[0] = 0; add('Slave').doing = 2; add('Slave').doing = 10; add('Slave'); // число: коды doing
    expect(foodEaters(p)).toEqual([1, 0, 0]);
  });
  it('члены отряда — только у живого лидера', () => {
    const { p, add } = base();
    const [l1, m1, l2, m2] = [add('Slave'), add('Jaguar'), add('Slave'), add('Lama')];
    p.men[p.owner]!.singles = [];
    l2.cur[0] = 0;
    p.men[p.owner]!.groups = [{ leader: l1, members: [m1] }, { leader: l2, members: [m2] }];
    expect(foodEaters(p)).toEqual([1, 0, 1]);
  });
});

describe('foodBalance — месяц 20 суток, выработка · CORNSTRENGTH / MEATSTRENGTH', () => {
  it('новая партия: люди, без выработки — 0; параметры — из selap', () => {
    const s = start(), p = hall(s), P = selap();
    const [n] = foodEaters(p);
    const corn = provinceRateExact(p, R.corn, P), meat = provinceRateExact(p, R.meat, P);
    const want = n ? (corn * P.CORNSTRENGTH + meat * P.MEATSTRENGTH) / (n * 20) : H; // число: сутки месяца
    expect(foodBalance(p, P)[0]).toBeCloseTo(want, 12);
    const P2 = withParams({ CORNSTRENGTH: P.CORNSTRENGTH * 10 }); // число: ×10 — проверка, что берётся параметр
    if (corn > 0) expect(foodBalance(p, P2)[0]).toBeGreaterThan(foodBalance(p, P)[0]);
  });
});

/** Длины полосы, сверенные с эталоном (кадры Province Info: этап 7 e7-*, этап 14 panels-*; tests/economy-panels-frames.test.ts) ✅. */
const VERIFIED: [string, number, { x0: number; w: number }][] = [
  ['panels-s6-year/info (выработки нет)', 0, { x0: -1, w: 2 }], // число: Frame нулевой ширины — точки x − 1 и x
  ['e7-famine/info-t1', 0.048582995951417005, { x0: 0, w: 2 }], // число: длины полосы с кадра
  ['e7-heal/info-t2', 0.0736196319018405, { x0: 0, w: 3 }], // число: то же
  ['e7-jewel/info-t1 (и ламы e7-lama/info-t1)', 0.10810810810810811, { x0: 0, w: 4 }], // число: то же
  ['e7-build/info-before', 0.21428571428571427, { x0: 0, w: 9 }], // число: то же
  ['e7-selap/info-t2', 0.32432432432432434, { x0: 0, w: 14 }], // число: то же
  ['e7-famine/info-t6', 0.48, { x0: 0, w: 22 }], // число: то же
  ['e7-famine/info-t7', 0.75, { x0: 0, w: 34 }], // число: то же
  ['f24-green (CORNSTRENGTH 600; люди и ламы, зелёная)', 1.0810810810810811, { x0: 0, w: 49 }], // число: то же
  ['f24-cap (CORNSTRENGTH 6000; потолок 0x5c)', 10.81081081081081, { x0: 0, w: 0x5c }], // число: то же
];

describe('полоса cVOFoodLine::Paint 0x80893d0 — длина trunc(v·46) ≤ 0x5c, cGD::Frame (libmvos 0x88390)', () => {
  it.each(VERIFIED)('%s: v = %d', (_k, v, want) => { expect(foodBarSpan(v)).toEqual(want); });
  it('строка без едоков (−1) — полосы нет; потолок 0x5c', () => {
    expect(foodBarSpan(-1)).toBeNull();
    expect(foodBarSpan(2)).toEqual({ x0: 0, w: 0x5c });
    expect(foodBarSpan(92 / 46)).toEqual({ x0: 0, w: 0x5c });
    expect(foodBarSpan(91.99 / 46)).toEqual({ x0: 0, w: 91 }); // число: trunc
  });
});
