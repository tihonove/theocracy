// Числа экономики для панелей — один адаптер «состояние, провинция, здание → число/строка панели» (слой app).
// Имена — места PanelValueMap этапа 14 (view/panels/values.ts черновика: bld.monthlyProduction, bld.inStores,
// bld.buildPercent, bld.finishIn, bld.need, bld.daysLeft, province.jewels, info.birthsPerYear), чтобы подключение к
// панелям после слияния было строкой. Числа — функциями модуля экономики (те же, что проверены тестами формул); здесь
// ничего не считается заново и состояние не меняется (School_DaysLeft оригинала сбрасывает таймер — здесь только чтение).
// Тот же адаптер берёт вид лаборатории `economy` (app/economy-lab.ts).

import { BUILDING_TYPES, CASTES, isAlive, menOf, RESOURCE_NAMES, storedInStores, SECONDS_PER_DAY, type Building, type GameState, type Params, type Province } from '../core/index.ts';
import {
  armouryDaysLeftOf, birthPeriod, birthsPerYear, buildPercent, C, costOf, countAdults, depositMaxOf, depositPercent, educatedCaste, educationLevel,
  finishInOf, foodBalance, hasGovernor, hospitalLevel, isDemolished, isHungry, jewelRecipe, learning, masterCasteOf, monthlyOf, producedOf, provinceRate, R,
  recount, roomOf, schoolDaysLeft, schoolSlavesNeeded, specOf, teachesForever, storageOf, termOf, workersPanel, type Ledger,
} from '../economy/index.ts';

/** Запрос числа: состояние, провинция (индекс), здание (хэндл Building.index) и параметры selap. */
export interface EconQuery { state: GameState; province: number; building?: number | null; params: Params }

export const provinceOfQuery = (q: EconQuery): Province | undefined => q.state.save.game.realm.provinces.items[q.province];
export const buildingOfQuery = (q: EconQuery): Building | undefined => {
  const p = provinceOfQuery(q);
  return q.building === null || q.building === undefined || !p ? undefined : p.buildings.find(b => b.index === q.building);
};
/** Ledger провинции (Province_RecountResources 0x81d2f50): поля resTotal/resInStores оригинал держит пересчитанными. */
export const ledgerOf = (q: EconQuery, p: Province): Ledger => recount(q.state.save.game, p, q.params);

/** Province_RatePerPeriod 0x81d6a10 ресурса r — «Monthly» Province Info и панели склада: функция экономики provinceRate
 *  (целая часть дробной суммы; рецепт ювелирки — по запасам провинции) 📖 ✅; провинции нет — null. */
const rateOf = (r: number) => (q: EconQuery): number | null => {
  const p = provinceOfQuery(q);
  return p ? provinceRate(p, r, q.params, ledgerOf(q, p)) : null;
};

/** Строка i окна еды (0 люди, 1 ламы, 2 ягуары) — foodBalance; провинции нет — null. */
const foodOf = (i: number) => (q: EconQuery): number | null => {
  const p = provinceOfQuery(q);
  return p ? foodBalance(p, q.params, ledgerOf(q, p))[i]! : null;
};

/** Рецепт ювелирки (JewelRecipe 0x81bb5b0 из cVOBldProcessor::vslot2 0x80e6610) — функция экономики jewelRecipe по запасам
 *  провинции, как monthlyOf ювелирки ❓ (что берёт JewelRecipe здания — запас провинции или свой — не разобрано); не ювелирка — null. */
const recipeOf = (k: 'gold' | 'jade' | 'jewels') => (q: EconQuery): number | null => {
  const p = provinceOfQuery(q), b = buildingOfQuery(q);
  if (!p || !b || specOf(b.type).kind !== 'jewelry') return null;
  const L = ledgerOf(q, p);
  return jewelRecipe(L.total[R.jade], L.total[R.gold], q.params)[k];
};

const FULL = 100; // число: готовность готовой постройки, % (cBuilding::vslot21)
const resName = (r: number): string => RESOURCE_NAMES[r] ?? '—';

/** Источники чисел панелей — по именам мест PanelValueMap. null — у этого здания места нет. */
export const ECONOMY_VALUES = {
  /** «Monthly Production» (cVOBldProducer::Update 0x80e4df0: RatePerPeriod(MONTH)) 📖 production.md. */
  'bld.monthlyProduction': (q: EconQuery): number | null => {
    const p = provinceOfQuery(q), b = buildingOfQuery(q);
    if (!p || !b || !specOf(b.type).prod || b.underConstruction || isDemolished(b)) return null;
    return monthlyOf(b, q.params, ledgerOf(q, p));
  },
  /** «In province stores» — запас ресурса здания только в складах (cProvince::vslot67 0x81d3300: resInStores[r]) 📖. */
  'bld.inStores': (q: EconQuery): number | null => {
    const p = provinceOfQuery(q), b = buildingOfQuery(q);
    if (!p || !b || producedOf(b) === R.none) return null;
    return ledgerOf(q, p).inStores[producedOf(b)];
  },
  /** Готовность, %: стройка — по Need и цене (Building_ConstructStep/vslot21) 📖 ✅ C-сценарии; готовая — 100. */
  'bld.buildPercent': (q: EconQuery): number | null => {
    const b = buildingOfQuery(q);
    if (!b) return null;
    return b.underConstruction ? buildPercent(b.needLeft, costOf(b.type, q.params)) : FULL;
  },
  /** «Finish in N days» (Building_FinishInDays) 📖 ✅ C1–C5, B8; не стройка — null. */
  'bld.finishIn': (q: EconQuery): number | null => {
    const b = buildingOfQuery(q);
    return b?.underConstruction ? finishInOf(b, q.params) : null;
  },
  /** «Need» стройки: сколько ещё встроить по ресурсам (needLeft +0x22 📖), строкой «wood 50, stone 0». */
  'bld.need': (q: EconQuery): string | null => {
    const b = buildingOfQuery(q);
    if (!b?.underConstruction) return null;
    const cost = costOf(b.type, q.params);
    return b.needLeft.map((n, r) => (cost[r] ? `${resName(r)} ${n}` : '')).filter(Boolean).join(', ');
  },
  /** «Days left» оружейной (vslot64, armouryDaysLeftOf) и школы (School_DaysLeft 0x81b90d0: при обучении — round(таймер/сутки), иначе −1) 📖 ✅ E1–E3. Без сброса
   *  таймера, который делает функция оригинала (вид не меняет состояние). */
  'bld.daysLeft': (q: EconQuery): number | null => {
    const b = buildingOfQuery(q), p = provinceOfQuery(q);
    // оружейная (Hall of Wonders): cBld_Armourer::vslot64 0x827f830 — дни до Wonderbow, «----» без рабов или без дерева
    // в провинции (vslot68 resTotal[2] — Ledger.total) 📖 (этап 23, armoury.ts)
    if (b?.armoury && p && !b.underConstruction) return armouryDaysLeftOf(b, q.params, ledgerOf(q, p).total[R.wood]);
    if (!b?.school) return null;
    return learning(b) ? schoolDaysLeft(b.school.learnTimer, true) : -1;
  },
  /** Драгоценности провинции (FUN_081d45c0(провинция, 6, 1) — казна владельца, resTotal[6]) 📖. */
  'province.jewels': (q: EconQuery): number | null => {
    const p = provinceOfQuery(q);
    return p ? ledgerOf(q, p).total[R.jewel] : null;
  },
  /** «Births per year» (Province_UpdateBirthRate 0x81db530) 📖 ✅ P1 (200 взрослых → 10). */
  'info.birthsPerYear': (q: EconQuery): number | null => {
    const p = provinceOfQuery(q);
    return p ? birthsPerYear(countAdults(p).adults, hospitalLevel(p), q.params) : null;
  },
  /** Province Info, таблица работ: «Monthly» строки j = ресурс j (Province_RatePerPeriod — provinceRate) 📖. */
  'info.monthly.0': rateOf(R.corn), 'info.monthly.1': rateOf(R.meat), 'info.monthly.2': rateOf(R.wood), 'info.monthly.3': rateOf(R.stone),
  'info.monthly.4': rateOf(R.gold), 'info.monthly.5': rateOf(R.jade), 'info.monthly.6': rateOf(R.jewel),
  /** Province Info, окно еды (cVOFoodWindow3): «выработка / потребность» людей, лам, ягуаров за месяц, −1 — строки нет
   *  (FoodWindow_RecalcBalance 0x808a560 — foodBalance) 📖; этап 24. */
  'info.food.people': foodOf(0), 'info.food.lama': foodOf(1), 'info.food.jaguar': foodOf(2), // число: строки окна еды
  /** Склад (cVOBldStore FUN_080e7e20): выработка провинции за месяц по ресурсу r (Province_RatePerPeriod — provinceRate) 📖 ✅. */
  'bld.storeMonthly.0': rateOf(R.corn), 'bld.storeMonthly.1': rateOf(R.meat), 'bld.storeMonthly.2': rateOf(R.wood),
  'bld.storeMonthly.3': rateOf(R.stone), 'bld.storeMonthly.4': rateOf(R.gold), 'bld.storeMonthly.5': rateOf(R.jade),
  /** Ювелирка (cVOBldProcessor): рецепт — сколько золота, нефрита берёт и сколько драгоценностей даёт (jewelRecipe) 📖 ❓. */
  'bld.recipe.gold': recipeOf('gold'), 'bld.recipe.jade': recipeOf('jade'), 'bld.recipe.jewel': recipeOf('jewels'),
  /** Пирамида: число рабов, которых учить (cVOAdjustableNumber, cVOBldPyramid::vslot2 0x80f1320 → School_SlavesNeeded
   *  0x81b9420): функция экономики schoolSlavesNeeded без записи min в здание (вид не меняет состояние). Этап 16. */
  'bld.pyramid.slaves': (q: EconQuery): number | null => {
    const b = buildingOfQuery(q);
    if (!b?.school || specOf(b.type).kind !== 'pyramid') return null;
    return schoolSlavesNeeded(b.school.educateCount >>> 0, b.assignedMen[C.Slave], teachesForever(b));
  },
} as const;

export type EconValueName = keyof typeof ECONOMY_VALUES;
export const ECON_VALUE_NAMES = Object.keys(ECONOMY_VALUES) as EconValueName[];

/** Число места для запроса. */
export function econValue(name: EconValueName, q: EconQuery): number | string | null {
  return ECONOMY_VALUES[name](q);
}

// ---------------------------------------------------------------- строки таблиц вида (те же функции модуля)

export const casteLabel = (c: number): string => (c === C.none ? '—' : CASTES[c] ?? `caste${c}`);
export const typeLabel = (t: number): string => BUILDING_TYPES[t] ?? `bld${t}`;

/** Здание для таблицы: работники «n(m)» (workersPanel), выработка, запас, стройка, месторождение. */
export interface BuildingRow {
  index: number; type: string; state: 'готово' | 'стройка' | 'снесено';
  slaves: string; masterCaste: string; masters: string; room: number;
  monthly: number | null; inStores: number | null; stock: string;
  need: string | null; percent: number | null; finishIn: number | null; deposit: string | null;
}
/** «n(m)»: n — внутри, m — назначено; скобки, пока n < m (production.md) 📖 ✅. */
const nm = (w: { inside: number; assigned: number }): string => (w.inside < w.assigned ? `${w.inside}(${w.assigned})` : String(w.assigned));
export const stockLabel = (xs: readonly number[]): string => xs.map((n, r) => (n ? `${resName(r)} ${n}` : '')).filter(Boolean).join(', ');

export function buildingRows(q: EconQuery): BuildingRow[] {
  const p = provinceOfQuery(q);
  if (!p) return [];
  return p.buildings.map(b => {
    const bq = { ...q, building: b.index };
    const master = masterCasteOf(b);
    const max = depositMaxOf(b, q.params);
    return {
      index: b.index, type: typeLabel(b.type), state: isDemolished(b) ? 'снесено' : b.underConstruction ? 'стройка' : 'готово',
      slaves: nm(workersPanel(p, b, C.Slave)), masterCaste: casteLabel(master), masters: master === C.none ? '' : nm(workersPanel(p, b, master)),
      room: roomOf(b.type, q.params),
      monthly: ECONOMY_VALUES['bld.monthlyProduction'](bq), inStores: ECONOMY_VALUES['bld.inStores'](bq), stock: stockLabel(b.stock),
      need: ECONOMY_VALUES['bld.need'](bq), percent: b.underConstruction ? ECONOMY_VALUES['bld.buildPercent'](bq) : null,
      finishIn: ECONOMY_VALUES['bld.finishIn'](bq),
      deposit: max ? `${b.deposit ?? 0}/${max} (${depositPercent(b.deposit ?? 0, max)} %)` : null,
    };
  });
}

/** Склад провинции: Stored (запас готовых складов, Province Info ✅ query.ts storedInStores), в складах (Ledger.inStores), занято/вместимость
 *  (storageOf — вместимость из selap, как у оригинала после загрузки ✅ B2), склады по одному. */
export function storeTable(q: EconQuery): { stored: number[]; inStores: number[]; used: number; total: number; stores: { index: number; type: string; stock: string; used: number; capacity: number }[] } | null {
  const p = provinceOfQuery(q);
  if (!p) return null;
  const L = ledgerOf(q, p), st = storageOf(p, q.params);
  const stores = p.buildings.filter(b => specOf(b.type).kind === 'store').map(b => ({
    index: b.index, type: `${typeLabel(b.type)}${b.underConstruction ? ' (стройка)' : isDemolished(b) ? ' (снесён)' : ''}`,
    stock: stockLabel(b.stock), used: b.stock.slice(0, R.jewel).reduce((a, x) => a + x, 0),
    capacity: b.underConstruction ? costOf(b.type, q.params).reduce((a, x) => a + x, 0) : b.capacity,
  }));
  return { stored: storedInStores(p), inStores: L.inStores, used: st.used, total: st.total, stores };
}

/** Школы, казармы, дворец, логова, пирамиды: каста, ученики, Days left, уровень. */
export function schoolRows(q: EconQuery): { index: number; type: string; caste: string; students: string; daysLeft: number | null; level: number; term: number; count: number }[] {
  const p = provinceOfQuery(q);
  if (!p) return [];
  return p.buildings.filter(b => b.school && !isDemolished(b)).map(b => ({
    index: b.index, type: typeLabel(b.type) + (b.underConstruction ? ' (стройка)' : ''), caste: casteLabel(educatedCaste(b)),
    students: nm(workersPanel(p, b, C.Slave)), daysLeft: ECONOMY_VALUES['bld.daysLeft']({ ...q, building: b.index }),
    level: learning(b) ? educationLevel(termOf(b, q.params), b.school!.learnTimer) : 0,
    term: Math.trunc(termOf(b, q.params) / DAY_S), count: b.school!.educateCount,
  }));
}
const DAY_S = SECONDS_PER_DAY;

/** Население: по кастам (живые), взрослые, рождаемость, накопитель, голодные, раненые, сытость, пустые сутки. */
export function peopleTable(q: EconQuery): {
  byCaste: [string, number][]; alive: number; adults: number; birthsPerYear: number; birthAcc: number; birthUnit: number;
  hungry: number; wounded: number; avgFood: number; ghosts: number; emptyDays: number; hospital: number;
} | null {
  const p = provinceOfQuery(q);
  if (!p) return null;
  const men = menOf(p.men[p.owner] ?? { groups: [], singles: [] });
  const live = men.filter(isAlive);
  const by = new Map<number, number>();
  for (const m of live) by.set(m.caste, (by.get(m.caste) ?? 0) + 1);
  const hosp = hospitalLevel(p);
  return {
    byCaste: [...by].sort((a, b) => a[0] - b[0]).map(([c, n]) => [casteLabel(c), n]),
    alive: live.length, adults: countAdults(p).adults, birthsPerYear: ECONOMY_VALUES['info.birthsPerYear'](q)!,
    birthAcc: p.birthAccumulator, birthUnit: birthPeriod(hosp, q.params) * DAY_S,
    hungry: live.filter(m => isHungry(m.food, q.params)).length, wounded: live.filter(m => m.cur[0] < m.max[0]).length,
    avgFood: live.length ? Math.trunc(live.reduce((a, m) => a + m.food, 0) / live.length) : 0,
    ghosts: men.length - live.length, emptyDays: p.emptyDays, hospital: hosp,
  };
}

/** Наместник: есть/включён, веса работ (cJob), квоты обучения. */
export function governorTable(q: EconQuery): { has: boolean; on: boolean; jobs: { type: number; name: string; value: number; enabled: number; locked: boolean; slaves: number; masters: number }[]; quotas: [string, number][] } | null {
  const p = provinceOfQuery(q);
  if (!p) return null;
  return {
    has: hasGovernor(p), on: !!p.governorOn,
    jobs: p.jobs.map(j => ({ type: j.type, name: JOB_NAMES[j.type] ?? String(j.type), value: j.value, enabled: j.unk10, locked: j.flag, slaves: j.unk18, masters: j.unk14 })),
    quotas: p.eduQuota.map((n, c) => [casteLabel(c), n] as [string, number]).filter(([, n]) => n !== 0),
  };
}
/** Имена работ cJob 0…8: ресурсы 0…6, 7 — стройка, 8 — rest (governor-jobs.md) 📖. */
export const JOB_NAMES: readonly string[] = [...RESOURCE_NAMES, 'build', 'rest'];
