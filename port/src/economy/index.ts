// Модуль экономики провинции (этап 7): заменяет заглушку шва `economy` ядра (EconomyModule, src/core/seams.ts).
// Реализация «original» — поведение оригинала: суточный проход провинций (FUN_081faba0, pass.ts) и команды (commands.ts).
// Формулы — formulas.ts; здания — buildings.ts; склад — stock.ts; еда и рождение — food.ts; обучение — school.ts.
// Документы: stages/4-balance/out/balance/{production,food,population,education,construction,repair,governor*,start}.md.

import type { EconomyModule } from '../core/index.ts';
import { afterLoad, provincesPass } from './pass.ts';
import { economyCommand } from './commands.ts';
import { economyMenFrame, enterProvinceEconomy, leaveProvinceEconomy, provinceFrame } from './frame.ts';
import { playerOnly, type EconomyRuns } from './runs.ts';
import { placeBuildingsOnEnter } from './place.ts';
import { addMan, goToWork, leavingCell, takeWorker } from './work.ts';
import './events.ts';
import { lamaUnload as unload } from './cargo.ts';
import { FOOTPRINTS } from './footprints.gen.ts';

const enterAddMan: NonNullable<EconomyModule['addMan']> = (_s, _p, b, m, ctx) => addMan(b, m, ctx);
/** Маска следа постройки (+0x5c) по типу — шов живого тумана (SimContext.buildingMask, этап 51). */
const buildingMask: NonNullable<EconomyModule['buildingMask']> = t => FOOTPRINTS[t]?.mask ?? null;
/** Лама в постройке сдаёт груз (cMan_Lama::vslot52, SimContext.lamaUnload) — этап 48. */
const lamaUnload: NonNullable<EconomyModule['lamaUnload']> = (m, b, ctx) => unload(m, b, ctx.params);
/** Man_GoToWork работнику в начале боя — поход экономики снят (SimContext.workerToWork) — этап 73. */
const workerToWork: NonNullable<EconomyModule['workerToWork']> = (s, p, m) => { if (m.work) goToWork(s, p, m); };
const leavingPos: NonNullable<EconomyModule['leavingPos']> = (s, p, b, m, ctx, push) => leavingCell(s, p, b, m, ctx, push); // этап 50: FUN_081b4360 для боя

/** Параметры реализации: `runs` — чьи провинции ведёт экономика (runs.ts); умолчание — как в оригинале, только игрок. */
export interface EconomyOptions { runs?: EconomyRuns; impl?: string }

/** Экономика оригинала (с умолчаниями — побитово оригинал). */
export function originalEconomy(o: EconomyOptions = {}): EconomyModule {
  const runs = o.runs ?? playerOnly;
  if (runs === playerOnly) return { impl: o.impl ?? 'original', provincesPass, command: economyCommand, provinceEnter: enterProvinceEconomy, provinceLeave: leaveProvinceEconomy, provinceFrame, loaded: afterLoad, placeBuildings: placeBuildingsOnEnter, takeWorker, addMan: enterAddMan, leavingPos, buildingMask, lamaUnload, workerToWork, menFrame: economyMenFrame };
  return {
    impl: o.impl ?? 'original', command: economyCommand, provinceLeave: leaveProvinceEconomy, provinceFrame, loaded: afterLoad, placeBuildings: placeBuildingsOnEnter, takeWorker, addMan: enterAddMan, leavingPos, buildingMask, lamaUnload, workerToWork, menFrame: economyMenFrame,
    provincesPass: (s, ctx) => provincesPass(s, ctx, runs),
    provinceEnter: (s, i, ctx) => enterProvinceEconomy(s, i, ctx, runs),
  };
}

export * from './formulas.ts';
export * from './buildings.ts';
export * from './stock.ts';
export * from './men.ts';
export * from './emulate.ts';
export * from './food.ts';
export * from './school.ts';
export * from './governor.ts';
export * from './commands.ts';
export * from './pass.ts';
export * from './frame.ts';
export * from './work.ts';
export * from './place.ts';
export { FOOTPRINTS, STANDABLE, type Footprint } from './footprints.gen.ts';
export * from './events.ts';
export * from './runs.ts';
export * from './armoury.ts';
export * from './cargo.ts';
export * from './food-window.ts';
export { C, R, DOING, STORED_RESOURCES } from './ids.ts';
