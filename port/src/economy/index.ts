// Модуль экономики провинции (этап 7): заменяет заглушку шва `economy` ядра (EconomyModule, src/core/seams.ts).
// Реализация «original» — поведение оригинала: суточный проход провинций (FUN_081faba0, pass.ts) и команды (commands.ts).
// Формулы — formulas.ts; здания — buildings.ts; склад — stock.ts; еда и рождение — food.ts; обучение — school.ts.
// Документы: stages/4-balance/out/balance/{production,food,population,education,construction,repair,governor*,start}.md.

import type { EconomyModule } from '../core/index.ts';
import { afterLoad, provincesPass } from './pass.ts';
import { economyCommand } from './commands.ts';
import { enterProvinceEconomy, leaveProvinceEconomy, provinceFrame } from './frame.ts';
import './events.ts';

/** Экономика оригинала. */
export function originalEconomy(): EconomyModule {
  return { impl: 'original', provincesPass, command: economyCommand, provinceEnter: enterProvinceEconomy, provinceLeave: leaveProvinceEconomy, provinceFrame, loaded: afterLoad };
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
export { C, R, DOING, STORED_RESOURCES } from './ids.ts';
