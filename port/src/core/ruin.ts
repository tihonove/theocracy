// «Разрушить» постройку — bld vslot +0xf4 (vslot59) оригинала. Общее для Realm (переход провинции к испанцам,
// Province_ChangeOwner) и миссий (cMissionTimer_Dragon1::Fire) — поэтому в ядре.
//
// База cBuilding::vslot59 0x81b8600 📖: стройка заново (underConstruction 1, снос 0, стадия 3), запасы 0, needLeft :=
// min(needLeft, 70 % полной цены +0x15c) — полной цены в .tsg нет, needLeft не трогается ❓ (out/assumptions.md этапа 92); люди
// внутри выходят. У 13 классов vslot59 пустой — `{ return; }` 📖 (декомпилят work/1-code-map/decomp/theocracy.real/<класс>.c):
// cBld_Tent, cBld_RoadStone (типы RoadStone_N/S/W/E), cBld_Mhut1…4, cBld_Oracle, cBld_Ring, cBld_Monsta, cBld_Vampire,
// cBld_JadeMine, cBld_GoldMine, cBld_Quarry — они остаются как были ✅ (сцена lose-spain этапа 28: Quarry в 25 после перехода к
// испанцам — стадия 0, стройки нет). Картинки этих типов есть только для стадий 0 (шахты — 0…2): стадия 3 дала бы постройку без
// картинки — чёрный след (замечание 59, этап 92).
import { BUILDING_TYPES } from '@loaders/formats/savestate/building.ts';
import type { Building, Province } from './save/index.ts';

/** Стадия картинки «развалины» (cBuilding::vslot59 ставит 3). */
export const RUIN_STAGE = 3; // число: cBuilding::vslot59 0x81b8600

/** Типы, у которых vslot59 пустой (классы выше; RoadStone — четыре типа одного класса). */
export const NO_RUIN_TYPE_NAMES = ['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E', 'Mhut1', 'Mhut2', 'Mhut3', 'Mhut4',
  'Oracle', 'Ring', 'Monsta', 'Vampire', 'JadeMine', 'GoldMine', 'Quarry'] as const;
const NO_RUIN = new Set<number>(NO_RUIN_TYPE_NAMES.map(n => BUILDING_TYPES.indexOf(n)));

/** У типа свой пустой vslot59 — «разрушить» ничего не делает. */
export const ruinsNothing = (type: number): boolean => NO_RUIN.has(type);

/** bld vslot +0xf4 (vslot59) постройки `b` провинции `p`; true — постройка разрушена (у типов с пустым vslot59 — false, ничего). */
export function ruinBuilding(p: Province, b: Building): boolean {
  if (ruinsNothing(b.type)) return false;
  b.underConstruction = 1;
  b.unkB9 = 0;
  b.stage = RUIN_STAGE;
  b.stock = b.stock.map(() => 0);
  for (const l of p.men) for (const m of [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]) if (m.building === b.index) m.building = 0;
  b.workers = []; b.menInside = 0;
  return true;
}
