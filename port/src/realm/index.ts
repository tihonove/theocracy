// Модуль Realm (этап 10): заменяет заглушку шва `realm` ядра (RealmModule, src/core/seams.ts). Реализация «original» —
// поведение оригинала: отряды на дорогах и в городах, еда в пути, караваны, дипломатия, автобой Prophecy (вариант A).
// Документы: stages/4-balance/out/balance/{caravans,trade,diplomacy,autobattle}.md; формулы — stages/10-realm/out/formulas.md.

import type { RealmModule } from '../core/index.ts';
import { realmCommand } from './commands.ts';
import { realmDay, unitsAdvance } from './daily.ts';
import { provinceLeave } from './leave.ts';
import './events.ts';

/** Realm оригинала. */
export function originalRealm(): RealmModule {
  return { impl: 'original', unitsAdvance, day: realmDay, command: realmCommand, provinceLeave };
}

export * from './model.ts';
export * from './castes.ts';
export * from './route.ts';
export * from './diplomacy.ts';
export * from './province.ts';
export * from './units.ts';
export * from './enter.ts';
export * from './trade.ts';
export * from './autobattle.ts';
export * from './daily.ts';
export * from './commands.ts';
export * from './leave.ts';
export * from './events.ts';
