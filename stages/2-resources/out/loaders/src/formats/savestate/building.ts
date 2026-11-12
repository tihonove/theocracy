// Постройки провинции: FUN_081afef0 — u8 тип, загрузка прототипом типа (таблица 0x84c9de0, 58 записей, прототипы
// cBldReg_<имя> в .bss), затем FUN_081b0670 (без чтения). База — cBuilding::cBuilding(stream) 0x81b5110,
// затем добавка подкласса (📖 по коду).

import { FormatError } from '../../reader.ts';
import { SaveReader } from './sreader.ts';

export const BUILDING_TYPES = [
  'Farm1', 'Store1', 'RoadStone_N', 'Quarry', 'Goldsmith1', 'Blacksmith', 'Armourer', 'Boathouse', 'Jaguarlair', 'Barrack1',
  'Hosp1', 'Ranch', 'Lamal', 'PyramidA1', 'JadeMine', 'GoldMine', 'Hosp2', 'Hut', 'Mstore', 'School1',
  'Barrackb2', 'Farm2', 'Farm3', 'School2', 'School3', 'Schoolb1', 'Schoolb2', 'Schoolb3', 'Barrackb1', 'Barrackb3',
  'Barracka1', 'Barracka2', 'Store2', 'Store3', 'Pyrama2', 'Pyramb1', 'Pyramb2', 'Hosp3', 'Bossbld', 'Pyramc2',
  'Pyramc1', 'Pyramd2', 'Pyramd1', 'Pyrame1', 'Pyrame2', 'Monsta', 'Scroll', 'Mhut1', 'Mhut2', 'Mhut3',
  'Mhut4', 'Vampire', 'Tent', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E', 'Oracle', 'Ring',
];

/** Группа подкласса → что читается после базы. */
type Kind = 'base' | 'prod' | 'mine' | 'armoury' | 'school' | 'boss' | 'lair' | 'pyramid';
const KIND: Record<number, Kind> = {};
const set = (k: Kind, ...t: number[]) => { for (const i of t) KIND[i] = k; };
set('prod', 0, 21, 22, 4, 7, 11, 17);                       // cProdBuilding: u32 +0x185
set('mine', 3, 14, 15);                                     // cMineBuilding: u32 +0x18c, u32 +0x188
set('armoury', 6);                                          // cArmouryBuilding: 4×u32 +0x184..
set('school', 19, 23, 24, 25, 26, 27, 9, 28, 20, 29, 30, 31); // cSchoolBuilding: 3×u32 +0x220..
set('boss', 38);                                            // School + u8 +0x230
set('lair', 8, 12);                                         // Jaguarlair, Lamal: School + u32 +0x230
set('pyramid', 13, 34, 35, 36, 39, 40, 41, 42, 43, 44);     // cPyramidBuilding: School + u8 + 42×(u32,u32) + 3×u32

export interface BuildingBase {
  id: number;              // u16 +0x17 — индекс в BuildingIndexArray (0x864a120)
  unknown3c: number;
  rect: number[];          // 4×u32 +0x98 ❓
  unknownA8: number; unknownC: number; flag19: number;
  pairs7: number[];        // 7×(u32 +0x1a, u32 +0x140)
  values42: number[];      // 42×u16 +0xbe ❓ по кастам
  unknownAe: number; unknown138: number; unknown13c: number; unknownAc: number;
  manIds: number[];        // u32 N × u16 — люди внутри ❓
  flagB8: number; flagB9: number;
}

export interface Building { type: number; cls: string; base: BuildingBase; extra: number[] }

function readBase(s: SaveReader): BuildingBase {
  const id = s.u16(); const unknown3c = s.x16();
  const rect = s.x32s(4);
  const unknownA8 = s.x16(); const unknownC = s.x32(); const flag19 = s.x8();
  const pairs7: number[] = []; for (let i = 0; i < 7; i++) pairs7.push(s.x32(), s.x32());
  const values42: number[] = []; for (let i = 0; i < 42; i++) values42.push(s.x16());
  const unknownAe = s.x32(), unknown138 = s.x32(), unknown13c = s.x8(), unknownAc = s.x16();
  const n = s.u32();
  s.check(n < 1000, `постройка: людей ${n}`);
  const manIds: number[] = []; for (let i = 0; i < n; i++) manIds.push(s.u16());
  return { id, unknown3c, rect, unknownA8, unknownC, flag19, pairs7, values42, unknownAe, unknown138, unknown13c, unknownAc, manIds, flagB8: s.x8(), flagB9: s.x8() };
}

/** FUN_081afef0. */
export function readBuilding(s: SaveReader): Building {
  const at = s.pos;
  const type = s.u8();
  const cls = BUILDING_TYPES[type];
  if (!cls) throw new FormatError(`savestate: неизвестный тип постройки ${type}`, at);
  const base = readBase(s);
  const extra: number[] = [];
  const kind = KIND[type] ?? 'base';
  const school = () => extra.push(...s.x32s(3));
  switch (kind) {
    case 'prod': extra.push(s.x32()); break;
    case 'mine': extra.push(...s.x32s(2)); break;
    case 'armoury': extra.push(...s.x32s(4)); break;
    case 'school': school(); break;
    case 'boss': school(); extra.push(s.x8()); break;
    case 'lair': school(); extra.push(s.x32()); break;
    case 'pyramid': school(); extra.push(s.x8(), ...s.x32s(84), ...s.x32s(3)); break;
  }
  return { type, cls, base, extra };
}
