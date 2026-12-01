// Наблюдение своего ИИ (stages/43-ai2-design/out/design.md §2.5): чистая сводка племени для слоя хозяйства. ИИ видит всё
// состояние, но читает его только здесь — сузить можно в одном месте. Правил игры здесь нет: свойства построек, едоки и
// место в складах — из знания правил (rules.ts, его даёт сборка); запасы — как Province Info (core/query.ts).
// Пока сводка — только по своим провинциям (полей «видит больше игрока» нет; их список ведёт этап 45).

import {
  CASTES, isAlive, provinceStock, RESOURCE_NAMES, storage, storedInStores,
  type Building, type GameState, type Man, type Params,
} from '../core/index.ts';
import { neverLocked, type Locked } from './materialize.ts';
import { CHAINS, noRules, type Chain, type Rules } from './rules.ts';

const SLAVE = CASTES.indexOf('Slave');
const CORN = RESOURCE_NAMES.indexOf('corn'), MEAT = RESOURCE_NAMES.indexOf('meat');
/** Цепочки, где сидят ученики (рабы, назначенные в школу, учатся касте). */
const STUDY: ReadonlySet<Chain> = new Set(['school', 'barrack', 'palace', 'pyramid', 'animal']);

/** Занятость людей: работают (назначены в постройку не-школу), учатся (в школе/казарме/дворце/пирамиде/логове),
 *  в отряде (лидеры и члены групп), без дела (одиночки без назначения). */
export interface Occupation { work: number; study: number; squad: number; idle: number }

export interface ChainObservation {
  /** Готовых неснесённых построек. */
  built: number;
  /** Строится. */
  building: number;
  /** Готовых, где кто-то назначен. */
  staffed: number;
  /** Назначено людей (Σ assignedMen готовых). */
  workers: number;
  /** Мест в готовых (Σ room). */
  room: number;
}

export interface ConstructionObservation { building: number; type: number; chain: Chain; /** Ещё нужно ресурсов (Σ needLeft). */ left: number }

export interface SchoolObservation {
  building: number; type: number; chain: Chain;
  /** Изучаемая каста. */
  caste: number;
  /** Назначено рабов (учеников). */
  students: number;
  /** Свободных мест. */
  free: number;
}

export interface ProvinceObservation {
  index: number;
  /** Живые люди племени (в списках провинции). */
  people: number;
  /** По кастам: номер касты → число (только ненулевые). */
  byCaste: Record<number, number>;
  occupation: Occupation;
  /** Рабов без дела (одиночки без назначения) — запас рук для работ и школ. */
  idleSlaves: number;
  /** По цепочкам — все цепочки, нулевые тоже. */
  chains: Record<Chain, ChainObservation>;
  /** Свободных рабочих мест в готовых добывающих постройках (Σ room − назначенных), по цепочкам ресурса. */
  freeJobs: Partial<Record<Chain, number>>;
  /** Запасы провинции (постройки + груз людей, как Province Info «Stored»: provinceStock) по RESOURCE_NAMES. */
  stock: number[];
  /** В складах и их вместимость (Province Info «Storage capacity»); свободно в складах (правило экономики). */
  stores: { stored: number[]; used: number; total: number; free: number };
  /** Предел хранения для торговли (Storage Limit, setStoreLimit). */
  storageLimit: number[];
  /** Еда: сытость в сутки, которую съедают едоки; запас еды в сытости (corn·CORNSTRENGTH + meat·MEATSTRENGTH); на сколько
   *  суток хватит (нет едоков — null). */
  food: { eatPerDay: number; satiety: number; days: number | null };
  construction: ConstructionObservation[];
  schools: SchoolObservation[];
}

export interface Observation {
  tribe: number;
  day: number;
  /** Казна племени (tribes[t].jewel). */
  treasury: number;
  provinces: ProvinceObservation[];
}

export interface ObserveOptions { rules?: Rules; params?: Params; locked?: Locked }

const live = (m: Man): boolean => isAlive(m) && m.cur[0] > 0;
const isDemolished = (b: Building): boolean => b.unkB9 !== 0;
const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
const emptyChain = (): ChainObservation => ({ built: 0, building: 0, staffed: 0, workers: 0, room: 0 });

/** Сводка провинции `index` для племени `tribe`. */
export function observeProvince(s: Readonly<GameState>, tribe: number, index: number, o: ObserveOptions = {}): ProvinceObservation {
  const rules = o.rules ?? noRules, params = o.params ?? ({} as Params);
  const p = s.save.game.realm.provinces.items[index];
  const rule = (b: Building) => rules.building(b.type, params);
  const byHandle = new Map(p.buildings.map(b => [b.index, b] as const));

  const chains = Object.fromEntries(CHAINS.map(c => [c, emptyChain()])) as Record<Chain, ChainObservation>;
  const freeJobs: Partial<Record<Chain, number>> = {};
  const construction: ConstructionObservation[] = [], schools: SchoolObservation[] = [];
  for (const b of p.buildings) {
    if (b.tribe !== tribe || isDemolished(b)) continue;
    const r = rule(b), ch = chains[r.chain];
    if (b.underConstruction) { ch.building++; construction.push({ building: b.index, type: b.type, chain: r.chain, left: sum(b.needLeft) }); continue; }
    const workers = sum(b.assignedMen);
    ch.built++; ch.room += r.room; ch.workers += workers;
    if (workers > 0) ch.staffed++;
    if (r.resource !== null) freeJobs[r.chain] = (freeJobs[r.chain] ?? 0) + Math.max(0, r.room - workers);
    if (b.school && STUDY.has(r.chain))
      schools.push({ building: b.index, type: b.type, chain: r.chain, caste: b.school.educatedCaste, students: b.assignedMen[SLAVE] ?? 0, free: Math.max(0, r.room - workers) });
  }

  const byCaste: Record<number, number> = {};
  const occupation: Occupation = { work: 0, study: 0, squad: 0, idle: 0 };
  let people = 0, idleSlaves = 0;
  const l = p.men[tribe];
  if (l) {
    for (const g of l.groups) for (const m of [g.leader, ...g.members]) if (live(m)) { people++; occupation.squad++; byCaste[m.caste] = (byCaste[m.caste] ?? 0) + 1; }
    for (const m of l.singles) {
      if (!live(m)) continue;
      people++;
      byCaste[m.caste] = (byCaste[m.caste] ?? 0) + 1;
      const wb = m.workBuilding ? byHandle.get(m.workBuilding) : undefined;
      if (!wb) { occupation.idle++; if (m.caste === SLAVE) idleSlaves++; }
      else if (STUDY.has(rule(wb).chain)) occupation.study++;
      else occupation.work++;
    }
  }

  const stock = provinceStock(p), st = storage(p);
  const eatPerDay = p.owner === tribe ? rules.eatPerDay(p) : 0;
  const satiety = stock[CORN] * (params.CORNSTRENGTH ?? 0) + stock[MEAT] * (params.MEATSTRENGTH ?? 0);
  return {
    index, people, byCaste, occupation, idleSlaves, chains, freeJobs, stock,
    stores: { stored: storedInStores(p), used: st.used, total: st.total, free: rules.storeFree(p, params) },
    storageLimit: [...p.storageLimit],
    food: { eatPerDay, satiety, days: eatPerDay > 0 ? Math.floor(satiety / eatPerDay) : null },
    construction, schools,
  };
}

/** Сводка племени: свои провинции, не запертые миссией (их свой ИИ не трогает, design.md §2.9), по порядку номеров. */
export function observe(s: Readonly<GameState>, tribe: number, o: ObserveOptions = {}): Observation {
  const locked = o.locked ?? neverLocked, g = s.save.game;
  const provinces: ProvinceObservation[] = [];
  g.realm.provinces.items.forEach((p, i) => { if (p.owner === tribe && !locked(s, i)) provinces.push(observeProvince(s, tribe, i, o)); });
  return { tribe, day: g.realm.day, treasury: g.tribes[tribe]?.jewel ?? 0, provinces };
}
