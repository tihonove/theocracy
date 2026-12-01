// Этап 44, порог Г-1: «неизбежен ли голод в провинции» — нижняя граница смертей от голода при ЛУЧШЕЙ возможной игре
// (stages/44-ai2-economy/out/scenarios.md, «Г-1 строго»). Не правило ИИ, а проверка: если даже идеальная выработка
// (верхняя оценка ниже) не спасает людей, смерти неизбежны; если спасает, а свой ИИ людей потерял, — это промах ИИ.
//
// Как считается (всё — правилами экономики, src/economy; щедрые допущения — только в пользу выживания):
//   - едят по правилам Province_EatHealBirth (food.ts): обход по порядку списков (члены отряда, лидер; потом одиночки),
//     сытость −1 в сутки, при 0 — −STARVINGHPPERDAY здоровья, есть хочет при food < FOOD_MAX − max(C, M), лечение — только
//     сытым; работник постройки еды от голода не умирает;
//   - выработка — сверху: каждый раб — как лучший раб на лучшей разрешённой постройке еды (Rules.rate: мясо 4/сут),
//     каждый земледелец — как лучший земледелец (8/сут), с первых суток, без мест-ограничений и без носильщиков, и ВСЕ рабы
//     и земледельцы — работники еды (бессмертны от голода); ученики учатся, не переставая работать;
//   - земледельцы прибывают из школ провинции: каждая школа (готовая или та, на которую хватает запасов дерева и камня, — как
//     будто построена в сутки 0) выпускает земледельца каждые learnDays суток (сроки — *_LEARN_IN_DAYS_IN_*);
//   - больница — лучшая из той, что есть, и тех, на которые хватает запасов провинции (и казны — драгоценности), с сутки 0:
//     лечение HOSPITAL*_Heals, рождение FUCK_PER_BIRTH_HOSP2 при Hosp2/Hosp3 (birthStep); новорождённый — раб с полной
//     сытостью, сразу на еде;
//   - места в постройках еды: готовые места + места, которые успели бы встроить все рабы и строители провинции (строители —
//     и выпускники школ), работая на стройке еды в то же время, что и на еде (BUILDINTIME_*, лучшее «мест на дерево»; дерево
//     не ограничено); место типа даёт выработку лучшего работника в нём, дерево — лучшего по «выработка мест / цена» типа.
// Запас — вся еда провинции (provinceStock) в сытости; новый человек — раб; кормят мясом/кукурузой без потерь на округление.

import { BUILDING_TYPES, CASTES, DAYS_PER_YEAR, provinceStock, RESOURCE_NAMES, SECONDS_PER_DAY, type GameState, type Man, type Params } from '../src/core/index.ts';
import {
  addFood, birthStep, dietOf, FOOD_MAX, healAmount, hospitalLevel, starvationDelta, TICKS_PER_DAY, TICKS_PER_HOUR, wantsToEat,
} from '../src/economy/index.ts';
import { AI2_RULES } from '../src/registry.ts';
import { foodPerDay } from '../src/ai2/index.ts';

const caste = (n: string) => CASTES.indexOf(n as (typeof CASTES)[number]);
const SLAVE = caste('Slave'), FARMER = caste('Farmer'), BUILDER = caste('Builder');
const MITEM = caste('MitemObj');
const CORN = RESOURCE_NAMES.indexOf('corn'), MEAT = RESOURCE_NAMES.indexOf('meat'), WOOD = RESOURCE_NAMES.indexOf('wood');
const HOSPITALS = ['Hosp1', 'Hosp2', 'Hosp3'].map(n => BUILDING_TYPES.indexOf(n as (typeof BUILDING_TYPES)[number])); // уровни 1…3

export interface BoundResult {
  province: number;
  /** Смертей от голода при лучшей игре по годам (нижняя граница для любой игры). */
  deaths: number[];
  /** Людей в конце (верхняя граница). */
  peopleEnd: number;
  /** Запас еды (сытость) на конец каждого года. */
  stockYears: number[];
  /** Старт: едоков, сытость запаса, выработка лучшей игры в сутки на старте и в конце (сытость/сут), школ-земледельцев. */
  eat0: number; stock0: number; prod0: number; prodEnd: number; schools: number;
}

interface Person { food: number; hp: number; diet: 0 | 1 | 2; immune: boolean; alive: boolean }

/** Лучшая игра в провинции `index` с состояния `s` на `years` лет. `rooms` — ограничить места построек еды (см. выше). */
export function idealFamine(s: Readonly<GameState>, index: number, params: Params, years: number): BoundResult {
  const p = s.save.game.realm.provinces.items[index], tribe = p.owner, R = AI2_RULES;
  const enabled = p.globalTable.flatMap((v, t) => (v ? [t] : []));
  const foodTypes = enabled.filter(t => R.building(t, params).chain === 'food');
  const per = (t: number, nS: number, nM: number) => foodPerDay({ type: t, resource: R.building(t, params).resource }, nS, nM, R, params);
  const slaveBest = Math.max(0, ...foodTypes.map(t => per(t, 1, 0)));
  const farmerBest = Math.max(0, ...foodTypes.map(t => per(t, 1, 1) - per(t, 1, 0)));
  // выработка места типа — лучший работник в нём (земледелец; сытость/сут); на единицу дерева стройки — места × она / цена
  const roomYield = (t: number) => Math.max(per(t, 1, 0), per(t, 1, 1) - per(t, 1, 0));
  const perWood = Math.max(0, ...foodTypes.map(t => R.building(t, params).room * roomYield(t) / Math.max(1, R.building(t, params).cost[WOOD] ?? 0)));
  const slaveDaysPerWood = params.BUILDINTIME_SLAVE_WOOD * TICKS_PER_HOUR / TICKS_PER_DAY;
  const builderDaysPerWood = params.BUILDINTIME_BUILDER_WOOD * TICKS_PER_HOUR / TICKS_PER_DAY;

  // люди в порядке еды (menInOrder): члены отряда, лидер; потом одиночки
  const men: Person[] = [];
  const add = (m: Man, single: boolean) => {
    if (m.cur[0] <= 0 || m.casteField === MITEM) return;
    men.push({ food: m.food, hp: m.cur[0], diet: dietOf(m), immune: single && (m.caste === SLAVE || m.caste === FARMER), alive: true });
  };
  const l = p.men[tribe];
  for (const g of l?.groups ?? []) { for (const m of g.members) add(m, false); add(g.leader, false); }
  for (const m of l?.singles ?? []) add(m, true);
  const count = (c: number) => (l?.singles ?? []).filter(m => m.cur[0] > 0 && m.caste === c).length;
  let slaves = count(SLAVE), farmers = count(FARMER);
  const builders0 = count(BUILDER);

  // школы, выпускающие земледельцев: готовые + те, на которые хватает запасов (как будто построены в сутки 0)
  const stock = provinceStock(p);
  const learn = (t: number) => R.building(t, params).learnDays[FARMER] ?? 0;
  const schoolDays = p.buildings.filter(b => b.tribe === tribe && !b.unkB9 && !b.underConstruction && learn(b.type) > 0).map(b => learn(b.type));
  const buildable = enabled.filter(t => learn(t) > 0 && !(R.building(t, params).cost.some((n, r) => r > WOOD + 1 && n > 0)));
  if (buildable.length) {
    const best = buildable.sort((a, b) => learn(a) - learn(b))[0], cost = R.building(best, params).cost;
    const k = Math.min(...cost.map((n, r) => (n > 0 ? Math.floor(stock[r] / n) : Infinity)));
    for (let i = 0; i < (Number.isFinite(k) ? k : 0); i++) schoolDays.push(learn(best));
  }
  const builtCap = p.buildings.filter(b => b.tribe === tribe && !b.unkB9 && !b.underConstruction && R.building(b.type, params).chain === 'food')
    .reduce((a, b) => a + R.building(b.type, params).room * roomYield(b.type), 0);

  const stock0 = stock[CORN] * params.CORNSTRENGTH + stock[MEAT] * params.MEATSTRENGTH;
  let sat = stock0;
  // больница: есть в провинции или по карману из запасов (разрешённая, драгоценности — из казны) — лучшая из них
  const jewels = s.save.game.tribes[tribe]?.jewel ?? 0;
  const hosp = Math.max(hospitalLevel(p), ...HOSPITALS.map((t, k) => enabled.includes(t)
    && R.building(t, params).cost.every((n, r) => n <= (r === RESOURCE_NAMES.indexOf('jewel') ? jewels : stock[r])) ? k + 1 : 0));
  const heal = healAmount(hosp, params);
  const starve = starvationDelta(SECONDS_PER_DAY, params);
  let acc = p.birthAccumulator, wood = 0;
  const days = years * DAYS_PER_YEAR, deaths = new Array<number>(years).fill(0), stockYears: number[] = [];
  const prod = () => {
    const hands = slaves * slaveBest + farmers * farmerBest;
    return Math.min(hands, builtCap + wood * perWood);
  };
  const prod0 = prod(), eat0 = men.length;
  for (let d = 1; d <= days; d++) {
    for (const sd of schoolDays) if (d % sd === 0 && slaves > 0) { slaves--; farmers++; }
    wood += slaves / slaveDaysPerWood + (builders0 + Math.floor(d / Math.min(...schoolDays, Infinity))) / builderDaysPerWood;
    sat += prod();
    let adults = 0;
    for (const m of men) {
      if (!m.alive) continue;
      let delta = 0;
      if (m.food === 0) delta = starve; else m.food = addFood(m.food, -1);
      if (wantsToEat(m.food, params) && sat > 0) {
        const v = Math.min(sat, m.diet === 0 ? params.CORNSTRENGTH : params.MEATSTRENGTH);
        sat -= v; m.food = addFood(m.food, v);
      }
      if (delta === 0) delta = heal;
      if (m.immune && delta + m.hp < 1) delta = 0;
      m.hp = Math.max(0, m.hp + delta);
      if (m.hp === 0) { m.alive = false; deaths[Math.min(years, Math.ceil(d / DAYS_PER_YEAR)) - 1]++; }
      else if (m.diet === 2) adults++;
    }
    const b = birthStep(acc, adults, SECONDS_PER_DAY, hosp, params);
    acc = b.acc;
    for (let i = 0; i < b.births; i++) { men.push({ food: FOOD_MAX, hp: 1, diet: 2, immune: true, alive: true }); slaves++; }
    if (d % DAYS_PER_YEAR === 0) stockYears.push(Math.round(sat));
  }
  return {
    province: index, deaths, peopleEnd: men.filter(m => m.alive).length, stockYears, eat0, stock0,
    prod0: Math.round(prod0), prodEnd: Math.round(prod()), schools: schoolDays.length,
  };
}
