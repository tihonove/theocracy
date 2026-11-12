// Запросы к состоянию для лаборатории и тестов: дата, казна, склады, люди по кастам, постройки.
// Только чтение; правила игры здесь не считаются.

import { CASTES } from '@loaders/formats/savestate/man.ts';
import { BUILDING_TYPES } from '@loaders/formats/savestate/building.ts';
import { RESOURCES, type Man, type ManList, type Province, type SaveData } from './save/index.ts';
import { formatDay } from './calendar.ts';

export { CASTES, BUILDING_TYPES };

/** Ресурсы по индексу (structs.md, cBuilding+0x1a) 📖. */
export const RESOURCE_NAMES = ['corn', 'meat', 'wood', 'stone', 'gold', 'jade', 'jewel'] as const;

export const casteName = (c: number): string => CASTES[c] ?? `caste${c}`;
export const buildingName = (t: number): string => BUILDING_TYPES[t] ?? `bld${t}`;

/** Все люди списка: лидеры, члены отрядов, одиночки. */
export function menOf(l: ManList): Man[] {
  const a: Man[] = [];
  for (const g of l.groups) a.push(g.leader, ...g.members);
  a.push(...l.singles);
  return a;
}

/** Запас провинции по ресурсам: сумма stock всех построек 📖 (✅ 310/180/780/680 у игрока в init.dat). */
export function provinceStock(p: Province): number[] {
  const s = new Array<number>(RESOURCES).fill(0);
  for (const b of p.buildings) for (let i = 0; i < RESOURCES; i++) s[i] += b.stock[i];
  return s;
}

/** Люди провинции по кастам для племени (список cManList с номером племени). */
export function peopleByCaste(p: Province, tribe: number): Map<number, number> {
  const m = new Map<number, number>();
  for (const x of menOf(p.men[tribe])) m.set(x.caste, (m.get(x.caste) ?? 0) + 1);
  return m;
}

export interface ProvinceSummary {
  index: number; map: string; owner: number;
  stock: number[]; capacity: number; buildings: number; people: number;
}

export function provinceSummary(p: Province, index: number): ProvinceSummary {
  return {
    index, map: p.mapFile, owner: p.owner,
    stock: provinceStock(p),
    capacity: p.buildings.reduce((a, b) => a + b.capacity, 0),
    buildings: p.buildings.length,
    people: p.men.reduce((a, l) => a + menOf(l).length, 0),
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
