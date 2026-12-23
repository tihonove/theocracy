// Полная цена стройки по типу — cBuilding +0x15c (7 × u32). В .tsg её нет: конструктор из потока (cBuilding::cBuilding 0x81b5110)
// обнуляет поле (FUN_081b5000), а <Тип>_InitCommon заполняет из selap.txt и при создании, и после загрузки 📖; значения всех
// типов сцен этапа 93 в памяти игры = этой таблице ✅ (tests/ruin-93-oracle.test.ts). Читают: экономика (стройка, груз), панели,
// «разрушить» vslot59 (ruin.ts — 70 % цены). Ключи — как в коде оригинала (stages/4-balance/out/balance/construction.md).
import { BUILDING_TYPES } from '@loaders/formats/savestate/building.ts';
import type { ParamKey, Params } from './params/index.ts';
import { RESOURCE_NAMES } from './query.ts';

type Cost = Partial<Record<number, ParamKey>>;
const WOOD = RESOURCE_NAMES.indexOf('wood'), STONE = RESOURCE_NAMES.indexOf('stone'), JEWEL = RESOURCE_NAMES.indexOf('jewel');
const wood = (w: ParamKey): Cost => ({ [WOOD]: w });
const ws = (w: ParamKey, s: ParamKey): Cost => ({ [WOOD]: w, [STONE]: s });
const wsj = (w: ParamKey, s: ParamKey, j: ParamKey): Cost => ({ [WOOD]: w, [STONE]: s, [JEWEL]: j });

/** Ключи цены по имени типа; нет строки — цены нет (шахты, хижины миссий, палатка, дорожные камни…). */
const BUILD_COST: Readonly<Record<string, Cost>> = {
  Farm1: wood('FARM1_WOOD'), Farm2: wood('FARM2_WOOD'), Farm3: wood('FARM3_WOOD'), Ranch: wood('RANCH_WOOD'), Boathouse: wood('BOATHOUSE_WOOD'),
  Hut: wood('HUT_WOOD'), Goldsmith1: ws('GOLDSMITH_WOOD', 'GOLDSMITH_STONE'), Store1: ws('STORE1_WOOD', 'STORE1_STONE'),
  Store2: ws('STORE2_WOOD', 'STORE2_STONE'), Store3: wsj('STORE3_WOOD', 'STORE3_STONE', 'STORE3_JEWEL'), Mstore: wood('MSTORE_WOOD'),
  Blacksmith: wsj('BLACKSMITH_WOOD', 'BLACKSMITH_STONE', 'BLACKSMITH_JEWEL'),
  Armourer: wsj('H_ARMOURER_WOOD', 'H_ARMOURER_STONE', 'H_ARMOURER_JEWEL'), Jaguarlair: wsj('JLAIR_WOOD', 'JLAIR_STONE', 'JLAIR_JEWEL'),
  Lamal: wsj('LLAIR_WOOD', 'LLAIR_STONE', 'LLAIR_JEWEL'), Hosp1: ws('HOSPITAL1_WOOD', 'HOSPITAL1_STONE'),
  Hosp2: ws('HOSPITAL2_WOOD', 'HOSPITAL2_STONE'), Hosp3: wsj('HOSPITAL3_WOOD', 'HOSPITAL3_STONE', 'HOSPITAL3_JEWEL'),
  School1: ws('SCHOOLA1_WOOD', 'SCHOOLA1_STONE'), School2: ws('SCHOOLA2_WOOD', 'SCHOOLA2_STONE'),
  School3: wsj('SCHOOLA3_WOOD', 'SCHOOLA3_STONE', 'SCHOOLA3_JEWEL'), Schoolb1: ws('SCHOOLB1_WOOD', 'SCHOOLB1_STONE'),
  Schoolb2: ws('SCHOOLB2_WOOD', 'SCHOOLB2_STONE'), Schoolb3: wsj('SCHOOLB3_WOOD', 'SCHOOLB3_STONE', 'SCHOOLB3_JEWEL'),
  Barrack1: ws('BARRACKA1_WOOD', 'BARRACKA1_STONE'), Barracka2: ws('BARRACKA2_WOOD', 'BARRACKA2_STONE'),
  Barracka1: wsj('BARRACKA3_WOOD', 'BARRACKA3_STONE', 'BARRACKA3_JEWEL'), Barrackb1: ws('BARRACKB1_WOOD', 'BARRACKB1_STONE'),
  Barrackb2: ws('BARRACKB2_WOOD', 'BARRACKB2_STONE'), Barrackb3: wsj('BARRACKB3_WOOD', 'BARRACKB3_STONE', 'BARRACKB3_JEWEL'),
  Bossbld: wsj('PALACE_WOOD', 'PALACE_STONE', 'PALACE_JEWEL'), PyramidA1: wsj('PYRAMIDA1_WOOD', 'PYRAMIDA1_STONE', 'PYRAMIDA1_JEWEL'),
  Pyrama2: wsj('PYRAMIDA2_WOOD', 'PYRAMIDA2_STONE', 'PYRAMIDA2_JEWEL'), Pyramb1: wsj('PYRAMIDB1_WOOD', 'PYRAMIDB1_STONE', 'PYRAMIDB1_JEWEL'),
  Pyramb2: wsj('PYRAMIDB2_WOOD', 'PYRAMIDB2_STONE', 'PYRAMIDB2_JEWEL'), Pyramc1: wsj('PYRAMIDC1_WOOD', 'PYRAMIDC1_STONE', 'PYRAMIDC1_JEWEL'),
  Pyramc2: wsj('PYRAMIDC2_WOOD', 'PYRAMIDC2_STONE', 'PYRAMIDC2_JEWEL'), Pyramd1: wsj('PYRAMIDD1_WOOD', 'PYRAMIDD1_STONE', 'PYRAMIDD1_JEWEL'),
  Pyramd2: wsj('PYRAMIDD2_WOOD', 'PYRAMIDD2_STONE', 'PYRAMIDD2_JEWEL'), Pyrame1: wsj('PYRAMIDE1_WOOD', 'PYRAMIDE1_STONE', 'PYRAMIDE1_JEWEL'),
  Pyrame2: wsj('PYRAMIDE2_WOOD', 'PYRAMIDE2_STONE', 'PYRAMIDE2_JEWEL'),
};
const BY_TYPE: readonly (Cost | undefined)[] = BUILDING_TYPES.map(n => BUILD_COST[n]);

/** У типа есть цена стройки (его можно строить). */
export const hasCost = (type: number): boolean => !!BY_TYPE[type];

/** Цена стройки cost[7] (+0x15c) 📖 ✅ C1, C4, B9. */
export function costOf(type: number, p: Params): number[] {
  const c = new Array<number>(RESOURCE_NAMES.length).fill(0);
  for (const [r, k] of Object.entries(BY_TYPE[type] ?? {})) if (k) c[Number(r)] = p[k];
  return c;
}
