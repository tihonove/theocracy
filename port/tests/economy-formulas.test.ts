// Юнит-тесты формул экономики (src/economy/formulas.ts). У каждой — документ stages/4-balance/out/balance/<файл>.md и
// функция оригинала; числа, сверенные в эталоне (verified.md), — таблицами (✅), остальные — из документа (📖).
import { describe, expect, it } from 'vitest';
import {
  addFood, birthStep, birthsPerYear, buildPercent, buildUnitTicks, chooseFood, depositPercent, educationLevel, effectiveAdults,
  finishInDays, foodValue, governorJewelsMissing, healAmount, hoursToTicks, isHungry, jewelRecipe, jewelryMonthlyProduction,
  mineMonthlyProduction, monthlyProduction, needLeftForPercent, schoolDaysLeft, schoolSlavesNeeded, starvationDelta, ticksOf,
  unitTicks, wantsToEat, FOOD_MAX, TICKS_PER_DAY, TICKS_PER_HOUR, birthPeriod,
} from '../src/economy/index.ts';
import { selap, withParams } from './lib/economy.ts';

const P = selap();
const h = (x: number) => hoursToTicks(x);

describe('production.md §1 — ProdBuilding_Produce 0x81ba390 / RatePerPeriod 0x81ba5a0', () => {
  it('тик 10 игровых минут: 6 в часе, 144 в сутках (Building_FinishInDays)', () => {
    expect([TICKS_PER_HOUR, TICKS_PER_DAY, ticksOf(86400), ticksOf(599), hoursToTicks(1080)]).toEqual([6, 144, 144, 0, 6480]);
  });
  it('время единицы: рабы tS/nS, мастера tM/nM, вместе tS·tM/(tS·nM + tM·nS)', () => {
    expect(unitTicks(6480, 2160, 8, 0)).toBe(810);
    expect(unitTicks(6480, 2160, 0, 2)).toBe(1080);
    expect(unitTicks(6480, 2160, 6, 2)).toBe(540); // 6480·2160/(6480·2+2160·6)
    expect(unitTicks(6480, 2160, 0, 0)).toBe(0);
  });
  // ✅ verified.md: лесопилка L4/L6/L8/L12, ферма F1/F2, без рабов L11, SLAVE_WOOD_HOURS=540 B4/B5
  it.each([
    ['L4', 1080, 360, 4, 0, 1], ['L6', 1080, 360, 6, 0, 2], ['L8', 1080, 360, 8, 0, 3], ['L12', 1080, 360, 6, 2, 5],
    ['L11', 1080, 360, 0, 2, 0], ['F1', 480, 240, 4, 0, 4], ['F2', 480, 240, 2, 2, 6], ['B4', 540, 360, 4, 0, 3], ['B5', 540, 360, 8, 0, 7],
  ])('Monthly ✅ %s: ⌊480·(nS/S + nM/M)⌋', (_id, s, m, nS, nM, want) => {
    expect(monthlyProduction(h(s), h(m), nS, nM)).toBe(want);
  });
  it('шахта: не больше запаса и 0 при пустом (MineBuilding_RatePerPeriod 0x81baf00)', () => {
    expect(mineMonthlyProduction(h(1440), h(480), 8, 0, 6000)).toBe(2);
    expect(mineMonthlyProduction(h(1440), h(480), 8, 0, 1)).toBe(1);
    expect(mineMonthlyProduction(h(1440), h(480), 8, 0, 0)).toBe(0);
    expect(mineMonthlyProduction(h(1440), h(480), 0, 3, 100)).toBe(0);
  });
  it('ювелирка: 1 ювелир + 1 раб, 2+2 сырья: ⌊0,5 + 6·480/540⌋ = 5 (production.md «Что проверить» 4)', () => {
    expect(jewelryMonthlyProduction(h(2160), h(720), 1, 1, 6)).toBe(5);
    expect(jewelryMonthlyProduction(h(2160), h(720), 0, 1, 6)).toBe(0);
  });
  it('рецепт ювелирки (JewelRecipe 0x81bb5b0)', () => {
    expect(jewelRecipe(2, 2, P)).toEqual({ jade: 2, gold: 2, jewels: 6 });
    expect(jewelRecipe(5, 1, P)).toEqual({ jade: 1, gold: 0, jewels: 1 });
    expect(jewelRecipe(0, 1, P)).toEqual({ jade: 0, gold: 1, jewels: 1 });
    expect(jewelRecipe(0, 0, P)).toEqual({ jade: 0, gold: 0, jewels: 0 });
  });
  it('остаток месторождения: 6000/12000 = 50 % (MineBuilding_DepositPercent 0x81bd780; start.md п. 3)', () => {
    expect([depositPercent(6000, 12000), depositPercent(13000, 12000)]).toEqual([50, 100]);
  });
});

describe('construction.md — Building_FinishInDays 0x81b6ad0, BuildPercent 0x81b6c70', () => {
  const hut = [0, 0, 100, 0, 0, 0, 0], store = [0, 0, 280, 40, 0, 0, 0];
  // ✅ verified.md C1–C5, B8
  it.each([
    ['C2', hut, hut, 4, 0, P, 281], ['C3', hut, hut, 4, 1, P, 160], ['8 рабов (этап 3)', hut, hut, 8, 0, P, 140],
    ['этап 1: Need 58', [0, 0, 58, 0, 0, 0, 0], hut, 8, 0, P, 81], ['C5', store, store, 8, 0, P, 504],
    ['B8', hut, hut, 8, 0, withParams({ BUILDINTIME_SLAVE_WOOD: 135 }), 70],
  ])('Finish in ✅ %s', (_id, need, cost, nS, nB, params, want) => {
    expect(finishInDays(need as number[], cost as number[], nS as number, nB as number, params as typeof P)).toBe(want);
  });
  it('−1: без рабов; с драгоценностями в цене — без строителя', () => {
    expect(finishInDays(hut, hut, 0, 3, P)).toBe(-1);
    const jewel = [0, 0, 280, 360, 0, 0, 180];
    expect(finishInDays(jewel, jewel, 8, 0, P)).toBe(-1);
    expect(finishInDays(jewel, jewel, 8, 1, P)).toBeGreaterThan(0);
  });
  it('время единицы стройки: 4 раба + 1 строитель — 231 тик (C3)', () => { expect(buildUnitTicks(270, 90, 4, 1)).toBe(231); });
  it('готовность %, needLeft по готовности (cBuilding::vslot22)', () => {
    expect([buildPercent([0, 0, 58, 0, 0, 0, 0], hut), buildPercent(hut, hut), buildPercent([0, 0, 0, 0, 0, 0, 0], hut)]).toEqual([42, 0, 100]);
    expect(buildPercent([0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0])).toBe(100);
    expect(needLeftForPercent(store, 50)).toEqual([0, 0, 140, 20, 0, 0, 0]);
  });
});

describe('population.md — Province_UpdateBirthRate 0x81db530, EatHealBirth 0x81db7e0', () => {
  // ✅ старт 110 → 6; P1 200 → 10; B3 FUCK_PER_BIRTH = 3560 → 11
  it.each([[110, 0, P, 6], [200, 0, P, 10], [110, 0, withParams({ FUCK_PER_BIRTH: 3560 }), 11]])('Births per year ✅ %i взрослых', (n, hosp, params, want) => {
    expect(birthsPerYear(n, hosp, params)).toBe(want);
  });
  it('📖 Hosp2: (2738 + 73000)/5476 = 13; 400…500 → 21 (27 с Hosp2+), 501 → 0', () => {
    expect(birthsPerYear(200, 2, P)).toBe(13);
    expect([birthsPerYear(400, 0, P), birthsPerYear(500, 0, P), birthsPerYear(500, 3, P), birthsPerYear(501, 0, P)]).toEqual([21, 21, 27, 0]);
    expect([birthPeriod(1, P), birthPeriod(2, P)]).toEqual([7120, 5476]);
    expect([effectiveAdults(450, P), effectiveAdults(501, P)]).toEqual([400, 0]);
  });
  it('накопитель: 110 взрослых · 365 суток → 5 рождений (5,6), остаток копится', () => {
    let acc = 0, births = 0;
    for (let d = 0; d < 365; d++) { const r = birthStep(acc, 110, 86400, 0, P); acc = r.acc; births += r.births; }
    expect(births).toBe(5);
    expect(birthStep(7120 * 86400 - 1, 1, 1, 0, P)).toEqual({ acc: 0, births: 1 });
  });
});

describe('food.md — Man_WantsToEat/IsHungry/Eat/AddFood/DailyHpDelta, EatHealBirth', () => {
  it('пороги: ест при < 130, «голоден» при < 100; FOOD_MAX 250', () => {
    expect(FOOD_MAX).toBe(250);
    expect([wantsToEat(129, P), wantsToEat(130, P), isHungry(99, P), isHungry(100, P)]).toEqual([true, false, true, false]);
  });
  it('выбор еды: люди — мясо при corn·60 < meat·120; лама — только кукуруза; ягуар — только мясо', () => {
    expect([chooseFood(2, 310, 180, P), chooseFood(2, 400, 180, P), chooseFood(2, 0, 5, P), chooseFood(2, 0, 0, P)]).toEqual([1, 0, 1, null]);
    expect([chooseFood(0, 0, 100, P), chooseFood(0, 3, 100, P), chooseFood(1, 100, 0, P), chooseFood(1, 0, 2, P)]).toEqual([null, 0, null, 1]);
  });
  it('сытость: +60 кукуруза, +120 мясо, в [0, 250]; голод −6 HP в сутки (знаковое деление)', () => {
    expect([foodValue(0, P), foodValue(1, P), addFood(200, 120), addFood(1, -5)]).toEqual([60, 120, 250, 0]);
    expect([starvationDelta(86400, P), starvationDelta(3 * 86400, P), starvationDelta(43200, P)]).toEqual([-6, -18, -3]);
  });
  it('лечение: без больницы 1, Hosp1 2, Hosp2 4, Hosp3 4', () => {
    expect([0, 1, 2, 3].map(x => healAmount(x, P))).toEqual([1, 2, 4, 4]);
  });
});

describe('education.md — School_DaysLeft 0x81b90d0, EducationLevel 0x81b9170, SlavesNeeded 0x81b9420', () => {
  // ✅ E1 120, E2 240, E3 200, B6 60
  it.each([[120], [240], [200], [60]])('Days left ✅ %i суток', d => { expect(schoolDaysLeft(d * 86400, true)).toBe(d); });
  it('округление к ближайшему, −1 без обучения', () => {
    expect([schoolDaysLeft(43199, true), schoolDaysLeft(43200, true), schoolDaysLeft(5, false)]).toEqual([0, 1, -1]);
  });
  it('уровень и нужные рабы', () => {
    expect([educationLevel(100, 25), educationLevel(0, 0)]).toEqual([75, 0]);
    expect([schoolSlavesNeeded(3, 5, false), schoolSlavesNeeded(3, 5, true), schoolSlavesNeeded(3, 0, true)]).toEqual([3, 1, 0]);
  });
});

describe('governor.md — Palace_GovernorJewelsMissing 0x82909b0', () => {
  it('недостача 150 − казна, не меньше 0', () => {
    expect([governorJewelsMissing(450, P), governorJewelsMissing(100, P), governorJewelsMissing(100, withParams({ EGY_DB_GOVERNOR_ARA: 100 }))]).toEqual([0, 50, 0]);
  });
});
