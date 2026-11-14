// Запросы к состоянию для лаборатории и тестов: дата, казна, склады, люди по кастам, постройки.
// Только чтение; правила игры здесь не считаются.
//
// Числа «как на экране эталона» (Province Info) — одна реализация на порт; ✅ сверено на 25 наборах
// «состояние × кадр» (stages/5-core/out/scenarios.md, С8; tests/oracle-fields.test.ts):
//   «Stored»           = Σ stock всех построек провинции (в т. ч. строящихся) + Σ cargo её людей (Province_RecountResources 📖);
//   «Storage capacity» = Σ ресурсов в складах / Σ capacity складов (Store1/2/3, Mstore — vslot40 «склад» 📖);
//   люди               — только живые (doing ≠ 10, призраки не считаются);
//   постройки          — без строящихся (underConstruction ≠ 0).
// «Сырые» суммы (все постройки, все люди списков) — отдельные функции с префиксом raw/all, только для отладки.

import { CASTES } from '@loaders/formats/savestate/man.ts';
import { BUILDING_TYPES } from '@loaders/formats/savestate/building.ts';
import { RESOURCES, type Building, type Man, type ManList, type Province, type SaveData } from './save/index.ts';
import { formatDay } from './calendar.ts';

export { CASTES, BUILDING_TYPES };

/** Ресурсы по индексу (structs.md, cBuilding+0x1a) 📖; 4, 5 = золото, нефрит ❓ (assumptions.md). */
export const RESOURCE_NAMES = ['corn', 'meat', 'wood', 'stone', 'gold', 'jade', 'jewel'] as const;
/** Сколько ресурсов (с начала массива) показывает Province Info — «Stored» ×6 ✅ (кадры эталона, scenarios.md). */
export const SHOWN_RESOURCES = 6; // число: ресурсов на экране Province Info ✅
/** cMan.doing призрака (умерший, ещё в списке) 📖 structs.md; Province Info их не считает ✅ (s6-year). */
export const DOING_GHOST = 10; // число: код действия «призрак» (structs.md)
/** Типы построек-складов (vslot40 «это склад» 📖 balance/production.md §3). */
export const STORE_TYPE_NAMES = ['Store1', 'Store2', 'Store3', 'Mstore'] as const;
const STORE_TYPES = new Set<number>(STORE_TYPE_NAMES.map(n => BUILDING_TYPES.indexOf(n)));

export const casteName = (c: number): string => CASTES[c] ?? `caste${c}`;
export const buildingName = (t: number): string => BUILDING_TYPES[t] ?? `bld${t}`;
export const isStore = (b: Building): boolean => STORE_TYPES.has(b.type);
export const isAlive = (m: Man): boolean => m.doing !== DOING_GHOST;
export const isBuilt = (b: Building): boolean => !b.underConstruction;

/** Все люди списка: лидеры, члены отрядов, одиночки (включая призраков). */
export function menOf(l: ManList): Man[] {
  const a: Man[] = [];
  for (const g of l.groups) a.push(g.leader, ...g.members);
  a.push(...l.singles);
  return a;
}

/** Провинция, которую Province Info показывает игроку: первая с owner = племя (Halls of Freedom во всех образцах ✅). */
export function homeProvince(s: SaveData, tribe = s.game.playerTribe): Province {
  const p = s.game.realm.provinces.items.find(x => x.owner === tribe);
  if (!p) throw new Error(`нет провинции племени ${tribe}`);
  return p;
}

const zeros = () => new Array<number>(RESOURCES).fill(0);

/** Сырые запасы: Σ stock всех построек провинции (без груза людей). */
export function rawBuildingStock(p: Province): number[] {
  const s = zeros();
  for (const b of p.buildings) for (let i = 0; i < RESOURCES; i++) s[i] += b.stock[i];
  return s;
}

/** Σ cargo всех людей провинции (все племена, все люди списков) 📖. */
export function cargoStock(p: Province): number[] {
  const s = zeros();
  for (const l of p.men) for (const m of menOf(l)) for (let i = 0; i < RESOURCES; i++) s[i] += m.cargo[i];
  return s;
}

/** Ресурсы провинции всего: постройки + груз людей (resTotal +0x4099c без казны, Province_RecountResources 📖) — по
 *  ресурсам, длина RESOURCES. Не «Stored» Province Info: тот — только склады (`storedInStores`) ✅ e7-full, e7-lama этапа 7. */
export function provinceStock(p: Province): number[] {
  const b = rawBuildingStock(p), c = cargoStock(p);
  return b.map((x, i) => x + c[i]);
}

/** «Stored» Province Info: Σ stock готовых неснесённых складов (resInStores +0x409b8) ✅ — запас прочих построек (лесопилка
 *  с деревом, e7-full) и груз людей (лама, e7-lama) в «Stored» не входят (сценарии этапа 7, кусок В3). */
export function storedInStores(p: Province): number[] {
  const s = zeros();
  for (const b of p.buildings) if (isStore(b) && !b.underConstruction && !b.unkB9) for (let i = 0; i < RESOURCES; i++) s[i] += b.stock[i];
  return s;
}

/** «Storage capacity» Province Info: used = Σ показываемых ресурсов в складах, total = Σ capacity складов ✅; только готовые
 *  неснесённые склады (как storedInStores и storageOf экономики): склад в стройке не в счёт ✅ кадры Province Info этапа 7
 *  e7-build (Small Store 714 строится: эталон 2300, не 3700), e7-demolish (900, не 2300). */
export function storage(p: Province): { used: number; total: number } {
  let used = 0, total = 0;
  for (const b of p.buildings) if (isStore(b) && !b.underConstruction && !b.unkB9) {
    total += b.capacity;
    for (let i = 0; i < SHOWN_RESOURCES; i++) used += b.stock[i];
  }
  return { used, total };
}

function countBy<T>(xs: T[], key: (x: T) => number): Map<number, number> {
  const m = new Map<number, number>();
  for (const x of xs) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return m;
}

/** Люди племени в провинции по кастам — живые, как Province Info ✅. */
export function peopleByCaste(p: Province, tribe: number): Map<number, number> {
  return countBy(menOf(p.men[tribe]).filter(isAlive), m => m.caste);
}
/** Все люди списка племени по кастам, включая призраков (сырое). */
export function allPeopleByCaste(p: Province, tribe: number): Map<number, number> {
  return countBy(menOf(p.men[tribe]), m => m.caste);
}

/** Постройки по типам — без строящихся, как Province Info ✅. */
export function buildingsByType(p: Province): Map<number, number> {
  return countBy(p.buildings.filter(isBuilt), b => b.type);
}
/** Все постройки по типам, включая строящиеся (сырое). */
export function allBuildingsByType(p: Province): Map<number, number> {
  return countBy(p.buildings, b => b.type);
}

export interface ProvinceSummary {
  index: number; map: string; owner: number;
  /** «Stored» (постройки + груз людей) ✅. */
  stock: number[];
  /** «Storage capacity»: ресурсы в складах / вместимость складов ✅. */
  storage: { used: number; total: number };
  /** Готовые постройки ✅; строятся — отдельно. */
  buildings: number; underConstruction: number;
  /** Живые люди всех племён ✅; призраки (doing = 10) — отдельно. */
  people: number; ghosts: number;
  /** Сырое (отладка): Σ stock всех построек без груза; Σ capacity всех построек. */
  raw: { buildingStock: number[]; cargo: number[]; capacityAll: number };
}

export function provinceSummary(p: Province, index: number): ProvinceSummary {
  const all = p.men.flatMap(menOf);
  const people = all.filter(isAlive).length;
  const built = p.buildings.filter(isBuilt).length;
  return {
    index, map: p.mapFile, owner: p.owner,
    stock: provinceStock(p),
    storage: storage(p),
    buildings: built, underConstruction: p.buildings.length - built,
    people, ghosts: all.length - people,
    raw: { buildingStock: rawBuildingStock(p), cargo: cargoStock(p), capacityAll: p.buildings.reduce((a, b) => a + b.capacity, 0) },
  };
}

export interface StateSummary {
  date: string; day: number; playerTribe: number; treasury: number; mana: number[];
  provinces: ProvinceSummary[];
}

/** Сводка для вида «состояние таблицами». Казна и мана — у племени игрока. */
export function summary(s: SaveData, playerTribe = s.game.playerTribe): StateSummary {
  const t = s.game.tribes[playerTribe];
  return {
    date: formatDay(s.game.realm.day), day: s.game.realm.day, playerTribe,
    treasury: t.jewel, mana: [...t.mana],
    provinces: s.game.realm.provinces.items.map(provinceSummary),
  };
}

/** Числа Province Info провинции игрока (то, что показывает экран эталона; сверяет tests/oracle-fields.test.ts). */
export interface ProvinceInfo {
  date: string; treasury: number;
  stored: number[]; storage: { used: number; total: number };
  /** Число людей каждой касты (по возрастанию касты) и построек каждого типа — живые / готовые. */
  people: Map<number, number>; buildings: Map<number, number>;
}
export function provinceInfo(s: SaveData, tribe = s.game.playerTribe): ProvinceInfo {
  const p = homeProvince(s, tribe);
  return {
    date: formatDay(s.game.realm.day), treasury: s.game.tribes[tribe].jewel,
    stored: storedInStores(p).slice(0, SHOWN_RESOURCES), storage: storage(p),
    people: peopleByCaste(p, tribe), buildings: buildingsByType(p),
  };
}
