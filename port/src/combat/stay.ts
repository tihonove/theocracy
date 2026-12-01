// Пускает ли постройка человека (этап 50, п. 10 и 11; stages/50-province-enter-2/out/feedback-10.md, feedback-11.md):
// cBuilding::vslot11 (cBld_*::vslot11), FUN_081b4140 «может ли остаться» (cMan::Process — человек в постройке) и
// cBuilding::vslot34 «постройка-выход» (cProvince::vslot35 EnterBuilding — отказ при врагах). Чистые функции над типами ядра.
// Пометки: ✅ эталон / 📖 код / ❓ предположение.

import { BUILDING_TYPES, type Building, type Man } from '../core/index.ts';

const SLAVE = 25, FARMER = 15, MINER = 20, WOODC = 19, KEZMUVES = 14, LAMA = 28, LAMADRIVER = 30, MOJAGUAR = 29, JAGUAR = 2; // число: касты
const BUILDER = 8; // число: каста 8 — строитель (FUN_081b4140: стройку держит раб 0x19 или строитель 8)
/** cBuilding::vslot11 0x81be720 (= 1) и переопределения (cBld_*::vslot11, stages/17-ai-tactics/out/notes-battleai.md §3.3) 📖:
 *  0 — не пускает; иначе касты, которым нужно место работы = это здание («work»), или «любой» из списка. */
const NEVER = new Set(['Monsta', 'Oracle', 'Ring', 'Blacksmith', 'Hosp1', 'Hosp2', 'Hosp3', 'Scroll', 'Mhut1', 'Mhut2', 'Mhut3', 'Mhut4', 'Vampire']);
const WORK: ReadonlyMap<string, readonly number[]> = new Map([
  ['Farm1', [SLAVE, FARMER]], ['Farm2', [SLAVE, FARMER]], ['Farm3', [SLAVE, FARMER]], ['Boathouse', [SLAVE, FARMER]], ['Ranch', [SLAVE, FARMER]],
  ['Quarry', [SLAVE, MINER]], ['JadeMine', [SLAVE, MINER]], ['GoldMine', [SLAVE, MINER]], ['Hut', [SLAVE, WOODC]], ['Goldsmith1', [SLAVE, KEZMUVES]],
  ['Armourer', [SLAVE]], ['Bossbld', [SLAVE]], ['Barrack1', [SLAVE]], ['Barrackb1', [SLAVE]], ['Barrackb2', [SLAVE]], ['Barrackb3', [SLAVE]],
  ['Barracka1', [SLAVE]], ['Barracka2', [SLAVE]], ['School1', [SLAVE]], ['School2', [SLAVE]], ['School3', [SLAVE]], ['Schoolb1', [SLAVE]],
  ['Schoolb2', [SLAVE]], ['Schoolb3', [SLAVE]], ['Store1', [SLAVE]], ['Store2', [SLAVE]], ['Store3', [SLAVE]], ['Mstore', [SLAVE]],
]);
const ANY: ReadonlyMap<string, readonly number[]> = new Map([
  ['Jaguarlair', [SLAVE, MOJAGUAR, JAGUAR]], ['Lamal', [SLAVE, LAMADRIVER, LAMA]], ['Store1', [LAMA]], ['Store2', [LAMA]], ['Store3', [LAMA]], ['Mstore', [LAMA]],
]);

/** cBuilding::vslot11 — пускает ли постройка `b` человека `m` (место работы — vslot 0xf0 ❓ = workBuilding). */
export function buildingAccepts(b: Building, m: Man): boolean {
  const name = BUILDING_TYPES[b.type] ?? '';
  if (NEVER.has(name)) return false;
  if (ANY.get(name)?.includes(m.caste)) return true;
  const w = WORK.get(name);
  if (w) return w.includes(m.caste) && (m.workBuilding ?? 0) === b.index && b.index !== 0;
  return !ANY.has(name);
}

/** FUN_081b4140 0x81b4140 (cBuilding.c) «может ли человек оставаться в постройке» 📖: племя постройки ≠ племени человека —
 *  только боец (man vslot 0x10); своё: не боец, враги в провинции (prov vtbl+0xb4) и vslot11 — да; иначе (не боец или нет
 *  врагов) и не снесена (+0xb9): не стройка — vslot11; стройка — раб (0x19) или строитель (8) с местом работы (vslot 0xf0) =
 *  эта постройка; прочее — нет. `fighter` — man vslot 0x10, `hostiles` — hostilesPresent. */
export function mayStay(b: Building, m: Man, fighter: boolean, hostiles: boolean): boolean {
  if (b.tribe !== m.tribe) return fighter;
  if (!fighter && hostiles && buildingAccepts(b, m)) return true;
  if ((fighter && hostiles) || b.unkB9 !== 0) return false; // +0xb9 — снесена (модель сохранения: unkB9)
  if (!b.underConstruction) return buildingAccepts(b, m);
  return (m.caste === SLAVE || m.caste === BUILDER) && (m.workBuilding ?? 0) === b.index;
}

const EXIT_TYPES = new Set(['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E']);
/** cBuilding::vslot34 (+0x90) = 1 — постройка-выход: cBld_Tent, cBld_RoadStone 📖. */
export const isExitBuilding = (b: Building): boolean => EXIT_TYPES.has(BUILDING_TYPES[b.type] ?? '');
