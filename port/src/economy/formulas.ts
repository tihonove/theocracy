// Формулы экономики — чистые функции над числами (целые, порядок операций и отсечения — как в коде оригинала).
// Источник каждой — в комментарии: документ stages/4-balance/out/balance/<файл>.md и функция оригинала (читаемый
// псевдокод work/4-balance/readable/theocracy.real). Пометки: ✅ эталон (verified.md), 📖 код, ❓ предположение.
// Числа баланса приходят аргументами (из модуля параметров); здесь — только единицы времени и форматные константы.

import { SECONDS_PER_DAY, SECONDS_PER_HOUR, SECONDS_PER_MINUTE, SECONDS_PER_MONTH, SECONDS_PER_YEAR, type Params } from '../core/index.ts';

/** Тик производства и стройки — 10 игровых минут: «/ MINUTE_SECONDS / 10» (ProdBuilding_Produce 0x81ba390) 📖. */
export const TICK_MINUTES = 10; // число: тик 10 игровых минут (ProdBuilding_Produce, Building_ConstructStep)
export const TICK_SECONDS = SECONDS_PER_MINUTE * TICK_MINUTES;
/** Тиков в часе ((HOUR/MINUTE)/10 = 6) и в сутках (6·DAY/HOUR = 144) 📖 Building_FinishInDays 0x81b6ad0. */
export const TICKS_PER_HOUR = Math.trunc(SECONDS_PER_HOUR / SECONDS_PER_MINUTE / TICK_MINUTES);
export const TICKS_PER_DAY = Math.trunc(TICKS_PER_HOUR * SECONDS_PER_DAY / SECONDS_PER_HOUR);
export const DAYS_PER_YEAR = Math.trunc(SECONDS_PER_YEAR / SECONDS_PER_DAY);
export const DAYS_PER_MONTH = Math.trunc(SECONDS_PER_MONTH / SECONDS_PER_DAY);
/** Сытость: максимум FOOD_MAX — глобальная 0x84c862d в .data, в selap.txt её нет (food.md) 📖. */
export const FOOD_MAX = 250; // число: FOOD_MAX, глобальная .data 0x84c862d (не selap; food.md)

const div = (a: number, b: number): number => Math.trunc(a / b);

// ------------------------------------------------------------------ выработка (production.md §1)

/** Прирост «прогресса» добывающего здания за `sec` игровых секунд: (sec/60)/10 тиков (целые) — ProdBuilding_Produce 📖. */
export const ticksOf = (sec: number): number => div(div(sec, SECONDS_PER_MINUTE), TICK_MINUTES);

/** Время единицы в тиках из часов на единицу: H·3600 → /60/10 = H·6 (SetProduction + Produce) 📖. */
export const hoursToTicks = (hours: number): number => div(div(hours * SECONDS_PER_HOUR, SECONDS_PER_MINUTE), TICK_MINUTES);

/** Время одной единицы T (тики) при nS рабах и nM мастерах — скорости складываются, деление целое:
 *  только рабы tS/nS; только мастера tM/nM; вместе tS·tM/(tS·nM + tM·nS). production.md §1, ProdBuilding_Produce 0x81ba390 📖.
 *  Ноль работников — 0 (выработки нет). */
export function unitTicks(tS: number, tM: number, nS: number, nM: number): number {
  if (nS === 0 && nM === 0) return 0;
  if (nM === 0) return div(tS, nS);
  if (nS === 0) return div(tM, nM);
  return div(tM * tS, tS * nM + tM * nS);
}

/** Выработка за период на панели («Monthly Production» — период MONTH_SECONDS): period/T/60/10, на панели — отбрасывая
 *  дробь (fistp «к нулю», cVOBldProducer::Update 0x80e4df0); **без рабов — 0**, хотя мастера работают (0x81ba5f8).
 *  production.md §1, ProdBuilding_RatePerPeriod 0x81ba5a0 📖 ✅ L4/L6/L8/L10–L12, F1/F2, B4/B5. */
export function monthlyProduction(tS: number, tM: number, nS: number, nM: number, period = SECONDS_PER_MONTH): number {
  if (nS === 0) return 0;
  return div(period, unitTicks(tS, tM, nS, nM) * TICK_SECONDS);
}

/** То же у шахты: не больше остатка месторождения (MineBuilding_RatePerPeriod 0x81baf00); 0 без рабов или при пустом запасе 📖. */
export function mineMonthlyProduction(tS: number, tM: number, nS: number, nM: number, deposit: number, period = SECONDS_PER_MONTH): number {
  if (nS === 0 || deposit === 0) return 0;
  return Math.min(monthlyProduction(tS, tM, nS, nM, period), deposit);
}

/** Ювелирка: 0,5 + выход_цикла·period/T/600, на панели — с отбрасыванием дроби (JewelryBuilding_RatePerPeriod 0x81bb3b0) 📖.
 *  Выход цикла — по рецепту из запасов провинции (jewelRecipe). */
export function jewelryMonthlyProduction(tS: number, tM: number, nS: number, nM: number, jewelsPerCycle: number, period = SECONDS_PER_MONTH): number {
  if (nS === 0) return 0;
  const t = unitTicks(tS, tM, nS, nM) * TICK_SECONDS; // 0,5 + j·p/t  →  ⌊(t + 2·j·p) / (2t)⌋ (точно, без плавающей точки)
  return div(t + 2 * jewelsPerCycle * period, 2 * t); // число: «0,5 +» — удвоение числителя и знаменателя
}

/** Выработка здания за период — **дробная**, как её возвращает виртуальный RatePerPeriod (vslot23, long double):
 *  cProdBuilding 0x81ba5a0 — period/T/60/10 без отбрасывания дроби (дробь отбрасывает тот, кто показывает); без рабов — 0.
 *  Province_RatePerPeriod 0x81d6a10 складывает именно эти дробные числа (сумма — double) 📖 ✅ Province Info e7-build t3
 *  (две лесопилки по 8 рабов: 3,56 + 3,56 → «7», а не 3 + 3). */
export function monthlyRate(tS: number, tM: number, nS: number, nM: number, period = SECONDS_PER_MONTH): number {
  if (nS === 0) return 0;
  return period / (unitTicks(tS, tM, nS, nM) * TICK_SECONDS);
}

/** То же у шахты: min(дробная выработка, остаток месторождения) — cMineBuilding::vslot23 0x81baf00 📖. */
export function mineMonthlyRate(tS: number, tM: number, nS: number, nM: number, deposit: number, period = SECONDS_PER_MONTH): number {
  if (nS === 0 || deposit === 0) return 0;
  return Math.min(monthlyRate(tS, tM, nS, nM, period), deposit);
}

const HALF = 0.5; // число: «0,5 +» cJewelryBuilding::vslot23 0x81bb3b0 (форматное округление, не баланс)
/** Ювелирка: 0,5 + выход_цикла·period/T/600 — cJewelryBuilding::vslot23 0x81bb3b0 (дробное) 📖 ✅ Province Info e7-jewel
 *  (1 ювелир + 5 рабов, рецепт 2+2 → 6: «11»). */
export function jewelryMonthlyRate(tS: number, tM: number, nS: number, nM: number, jewelsPerCycle: number, period = SECONDS_PER_MONTH): number {
  if (nS === 0) return 0;
  return HALF + jewelsPerCycle * monthlyRate(tS, tM, nS, nM, period);
}

/** Рецепт ювелирки по запасам нефрита и золота (JewelRecipe 0x81bb5b0, JewelryBuilding_Produce 0x81bb0a0) 📖 production.md:
 *  ≥JADETOJEWEL нефрита и ≥GOLDTOJEWEL золота → JEWEL_FROM_JADEANDGOLD; иначе ≥ONLYJADETOJEWEL нефрита → JEWEL_FROM_ONLYJADE;
 *  иначе ≥ONLYGOLDTOJEWEL золота → JEWEL_FROM_ONLYGOLD; иначе ничего. */
export function jewelRecipe(jade: number, gold: number, p: Params): { jade: number; gold: number; jewels: number } {
  if (jade >= p.JADETOJEWEL && gold >= p.GOLDTOJEWEL) return { jade: p.JADETOJEWEL, gold: p.GOLDTOJEWEL, jewels: p.JEWEL_FROM_JADEANDGOLD };
  if (jade >= p.ONLYJADETOJEWEL) return { jade: p.ONLYJADETOJEWEL, gold: 0, jewels: p.JEWEL_FROM_ONLYJADE };
  if (gold >= p.ONLYGOLDTOJEWEL) return { jade: 0, gold: p.ONLYGOLDTOJEWEL, jewels: p.JEWEL_FROM_ONLYGOLD };
  return { jade: 0, gold: 0, jewels: 0 };
}

/** Остаток месторождения на панели, %: deposit·100/max (MineBuilding_DepositPercent 0x81bd780) 📖 production.md. */
export const depositPercent = (deposit: number, max: number): number => div(Math.min(deposit, max) * 100, max); // число: проценты

// ------------------------------------------------------------------ стройка (construction.md)

/** Время встраивания единицы ресурса (тики): BUILDINTIME_SLAVE_r·6 / nS, BUILDINTIME_BUILDER_r·6 / nB или сумма скоростей
 *  (Building_ConstructStep 0x81b65f0, Building_FinishInDays 0x81b6ad0) 📖. */
export function buildUnitTicks(slaveHours: number, builderHours: number, nS: number, nB: number): number {
  return unitTicks(slaveHours * TICKS_PER_HOUR, builderHours * TICKS_PER_HOUR, nS, nB);
}

/** Часы на единицу ресурса стройки по ресурсу: дерево, камень, драгоценности; остальные — не строятся (null). */
export function buildHours(r: number, p: Params): { slave: number; builder: number } | null {
  if (r === RES_WOOD) return { slave: p.BUILDINTIME_SLAVE_WOOD, builder: p.BUILDINTIME_BUILDER_WOOD };
  if (r === RES_STONE) return { slave: p.BUILDINTIME_SLAVE_STONE, builder: p.BUILDINTIME_BUILDER_STONE };
  if (r === RES_JEWEL) return { slave: p.BUILDINTIME_SLAVE_JEWEL, builder: p.BUILDINTIME_BUILDER_JEWEL };
  return null;
}
const RES_WOOD = 2, RES_STONE = 3, RES_JEWEL = 6; // число: индексы ресурсов дерево/камень/драгоценности (structs.md, «Csak fat, kovet es jewelt»)

/** «Finish in N days» = Σ_r ⌊T_r·needLeft[r]/144⌋ (деление внутри суммы); −1 без рабов или без строителя при цене
 *  в драгоценностях. construction.md, Building_FinishInDays 0x81b6ad0 📖 ✅ C1–C5, B8. */
export function finishInDays(needLeft: readonly number[], cost: readonly number[], nS: number, nB: number, p: Params): number {
  if (nS === 0 || (cost[RES_JEWEL] !== 0 && nB === 0)) return -1;
  let d = 0;
  for (let r = 0; r < needLeft.length; r++) {
    const h = buildHours(r, p);
    if (!h) continue;
    d += div(buildUnitTicks(h.slave, h.builder, nS, nB) * needLeft[r], TICKS_PER_DAY);
  }
  return d;
}

/** Готовность стройки, %: (Σcost − ΣneedLeft)·100/Σcost, needLeft не больше cost (cBuilding::BuildPercent 0x81b6c70) 📖. */
export function buildPercent(needLeft: readonly number[], cost: readonly number[]): number {
  let n = 0, c = 0;
  for (let r = 0; r < cost.length; r++) { n += Math.min(needLeft[r], cost[r]); c += cost[r]; }
  return c === 0 ? 100 : div((c - n) * 100, c) & 0xff; // число: проценты; & 0xff — результат u8 (BuildPercent)
}

/** needLeft по готовности p %: cost·(100−p)/100 (cBuilding::vslot22 0x81b6d00 — так задают готовность сейв/миссии) 📖. */
export const needLeftForPercent = (cost: readonly number[], pct: number): number[] => cost.map(c => div((100 - pct) * c, 100)); // число: проценты

// ------------------------------------------------------------------ население (population.md)

/** Взрослые для рождаемости: больше MAX_FUCKER — 0; иначе не больше MAX_EFFECTIVE_FUCKER (Province_EatHealBirth 0x81db7e0) 📖. */
export function effectiveAdults(n: number, p: Params): number {
  if (n > p.MAX_FUCKER) return 0;
  return Math.min(n, p.MAX_EFFECTIVE_FUCKER);
}

/** Чел.·суток на одно рождение: FUCK_PER_BIRTH; с Hosp2/Hosp3 — FUCK_PER_BIRTH_HOSP2 (уровень больницы ≥ 2) 📖. */
export const birthPeriod = (hospital: number, p: Params): number => (hospital >= HOSP2 ? p.FUCK_PER_BIRTH_HOSP2 : p.FUCK_PER_BIRTH);
const HOSP2 = 2; // число: уровень больницы Hosp2 (local_7e в Province_EatHealBirth: Hosp1 1, Hosp2 2, Hosp3 3)

/** «Births per year» = (P/2 + 365·N)/P, P без знака (Province_UpdateBirthRate 0x81db530) 📖 ✅ P1, B3; старт 110 → 6 ✅. */
export function birthsPerYear(adults: number, hospital: number, p: Params): number {
  const P = birthPeriod(hospital, p);
  return div((P >>> 1) + DAYS_PER_YEAR * effectiveAdults(adults, p), P);
}

/** Накопитель рождений: acc += N·sec; пока acc ≥ P·86400 — родить раба, acc −= P·86400 (Province_EatHealBirth) 📖.
 *  Арифметика — u32, как у оригинала (`uVar9 = local_a0 * uVar9 + birthAccumulator`, сравнение без знака, cProvince.c
 *  Province_EatHealBirth 0x81db7e0): после прыжка консолью `date` на годы N·sec переполняется — рождений почти нет ✅ этап 28
 *  (сцены m4, m6, m10: ГСЧ первых суток после прыжка на 10 лет = эталону). */
export function birthStep(acc: number, adults: number, sec: number, hospital: number, p: Params): { acc: number; births: number } {
  const unit = (birthPeriod(hospital, p) * SECONDS_PER_DAY) >>> 0;
  let a = (Math.imul(effectiveAdults(adults, p), sec >>> 0) + acc) >>> 0, births = 0;
  while (a >= unit) { a = (a - unit) >>> 0; births++; }
  return { acc: a, births };
}

// ------------------------------------------------------------------ еда, лечение (food.md)

/** Хочет есть: food < FOOD_MAX − max(CORNSTRENGTH, MEATSTRENGTH) (= 130) — Man_WantsToEat 0x80ac490 📖. */
export const wantsToEat = (food: number, p: Params): boolean => food < FOOD_MAX - Math.max(p.CORNSTRENGTH, p.MEATSTRENGTH);

/** Голоден для сообщения: food < FOOD_MAX − max(C, M) − (MONTH/DAY·3)/2 (= 100) — Man_IsHungry 0x80ac410 📖. */
export const isHungry = (food: number, p: Params): boolean =>
  food < FOOD_MAX - Math.max(p.CORNSTRENGTH, p.MEATSTRENGTH) - div(DAYS_PER_MONTH * HUNGRY_MONTHS_X2, 2); // число: «·3/2» Man_IsHungry
const HUNGRY_MONTHS_X2 = 3; // число: множитель «·3/2» месяца в Man_IsHungry 0x80ac410

/** Что ест человек (cMan vslot 0x100): 0 только кукуруза (лама), 1 только мясо (ягуар), 2 оба (люди) 📖 food.md. */
export type Diet = 0 | 1 | 2; // число: коды vslot 0x100 cMan (0 кукуруза, 1 мясо, 2 оба)
/** Выбор еды: только мясо — мясо, если есть; только кукуруза — кукуруза, если есть; «оба» — мясо, если corn·C < meat·M,
 *  иначе кукуруза (если есть). Province_EatHealBirth 0x81db7e0 📖. null — не ест. */
export function chooseFood(diet: Diet, corn: number, meat: number, p: Params): 0 | 1 | null {
  if (diet === 1) return meat !== 0 ? 1 : null;
  if (diet === 2 && corn * p.CORNSTRENGTH < meat * p.MEATSTRENGTH) return 1; // число: diet 2 — «оба»
  return corn !== 0 ? 0 : null;
}

/** Сытость за единицу еды: кукуруза CORNSTRENGTH, мясо MEATSTRENGTH (Man_Eat 0x80ac390) 📖. */
export const foodValue = (r: 0 | 1, p: Params): number => (r === 0 ? p.CORNSTRENGTH : p.MEATSTRENGTH);

/** Новая сытость: food + d в [0, FOOD_MAX], short (Man_AddFood 0x8098ec0) 📖. */
export const addFood = (food: number, d: number): number => Math.min(FOOD_MAX, Math.max(0, food + d));

/** Голод за `sec` секунд при пустом желудке: −STARVINGHPPERDAY·sec/86400 (знаковое деление, к нулю) — Man_DailyHpDelta 📖. */
export const starvationDelta = (sec: number, p: Params): number => div(-p.STARVINGHPPERDAY * sec, SECONDS_PER_DAY);

/** Лечение за вызов по лучшей больнице провинции: 0 нет — NO_HOSPITAL_HEAL, 1 Hosp1 — HOSPITAL1_Heals, 2 — HOSPITAL2_Heals,
 *  3 — HOSPITAL3_Heals (Province_EatHealBirth) 📖 food.md. Лечение не умножается на сутки ❓ (так в коде: один раз за вызов) 📖. */
export function healAmount(hospital: number, p: Params): number {
  return [p.NO_HOSPITAL_HEAL, p.HOSPITAL1_Heals, p.HOSPITAL2_Heals, p.HOSPITAL3_Heals][hospital];
}

// ------------------------------------------------------------------ обучение (education.md)

/** «Days left» школы: (86400/2 + таймер)/86400 при обучении, иначе −1 (School_DaysLeft 0x81b90d0) 📖 ✅ E1–E3, B6. */
export function schoolDaysLeft(timer: number, active: boolean): number {
  return active ? div(div(SECONDS_PER_DAY, 2) + timer, SECONDS_PER_DAY) : -1; // число: «DAY/2» — округление (School_DaysLeft)
}

/** Уровень обучения, %: (срок − таймер)·100/срок (School_EducationLevel 0x81b9170) 📖. */
export const educationLevel = (term: number, timer: number): number => (term === 0 ? 0 : div((term - timer) * 100, term)); // число: проценты

/** Сколько рабов нужно школе: min(осталось выучить, назначено) или 1/0 при «без конца» (School_SlavesNeeded 0x81b9420) 📖. */
export const schoolSlavesNeeded = (count: number, slaves: number, forever: boolean): number =>
  forever ? (slaves !== 0 ? 1 : 0) : Math.min(count, slaves);

// ------------------------------------------------------------------ наместник (governor.md)

/** Не хватает драгоценностей на наместника: max(0, EGY_DB_GOVERNOR_ARA − казна) — Palace_GovernorJewelsMissing 0x82909b0 📖. */
export const governorJewelsMissing = (treasury: number, p: Params): number => Math.max(0, p.EGY_DB_GOVERNOR_ARA - treasury);
