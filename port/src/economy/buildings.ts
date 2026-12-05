// Свойства типов построек, которых нет в сохранении: класс (что умеет), ресурс и каста мастера добывающих, мест, вместимость,
// цена стройки, сроки обучения. Всё — ключи selap.txt (модуль параметров), как их читают конструкторы оригинала:
//   cBldReg_<тип>::CreateAt (мест *_ROOM_FOR_PEOPLE, needLeft = цена), <Тип>_InitCommon (capacity, cost, transportPercent),
//   ProdBuilding_SetProduction 0x81bde70 / MineBuilding_SetProduction 0x81bd8e0 (ресурс, мастер, *_HOURS),
//   <Школа>_InitCommon (learnTime[каста] = *_LEARN_IN_DAYS_* · сутки) 📖. Числа — stages/4-balance/out/balance/construction.md,
//   production.md, education.md; сверка таблицы — tests/economy-buildings.test.ts (с таблицей construction.md).
// Тип постройки — индекс в BUILDING_TYPES (порядок прототипов загрузчика сейва).

import { BUILDING_TYPES, type Building, type ParamKey, type Params } from '../core/index.ts';
import { C, R } from './ids.ts';

/** Класс постройки оригинала (что делает Building_Emulate: vslot12..15) 📖 (базы cBld_* — readable/cBld_*.c). */
export type BuildingKind =
  | 'prod'     // cProdBuilding: Farm1/2/3, Ranch, Boathouse, Hut
  | 'jewelry'  // cJewelryBuilding (от cProdBuilding): Goldsmith1
  | 'mine'     // cMineBuilding: Quarry, GoldMine, JadeMine
  | 'store'    // cStoreBuilding: Store1/2/3, Mstore (vslot40 «склад» = 1)
  | 'school'   // cSchoolBuilding: школы, казармы, дворец (Bossbld)
  | 'animal'   // cAnimalBuilding (от cSchoolBuilding): Jaguarlair, Lamal
  | 'pyramid'  // cPyramidBuilding (от cSchoolBuilding): 10 пирамид
  | 'armoury'  // cArmouryBuilding: Armourer (Hall of Wonders)
  | 'heal'     // cHealBuilding: Hosp1/2/3
  | 'plain';   // cBuilding без своих слотов

export interface BuildingSpec {
  kind: BuildingKind;
  /** Ключ *_ROOM_FOR_PEOPLE (cBuilding::cBuilding(…, room)); нет — 0 мест. */
  room?: ParamKey;
  /** Мест — число в коде конструктора, не из selap (cBld_Tent, cBld_RoadStone; этап 39). */
  roomFixed?: number;
  /** Ключ *_STORING_CAPACITY (InitCommon: capacity +0xae). */
  capacity?: ParamKey;
  /** Цена стройки по ресурсам (CreateAt: needLeft, InitCommon: cost +0x15c). */
  cost?: Partial<Record<number, ParamKey>>;
  /** Добывающие: ресурс (+0x178), каста мастера (+0x17c), часы раба и мастера на единицу (×3600 → +0x17d/+0x181). */
  prod?: { resource: number; master: number; slaveHours: ParamKey; masterHours: ParamKey };
  /** Шахты: начальный запас месторождения (*_STARTRESOURCE → +0x184 максимум). */
  deposit?: ParamKey;
  /** Школы: срок обучения касты в сутках (learnTime[каста] = ключ · DAY_SECONDS). */
  learn?: Partial<Record<number, ParamKey>>;
  /** Логова: период рождения животного (сутки), каста хозяина, каста животного, его еда. */
  animal?: { birthDays: ParamKey; master: number; animal: number; food: number };
}

const school = (size: 'SMALL' | 'MIDDLE' | 'BIG'): Partial<Record<number, ParamKey>> => ({
  [C.Kezmuves]: `KEZMUVES_LEARN_IN_DAYS_IN_${size}`, [C.Woodc]: `FAVAGO_LEARN_IN_DAYS_IN_${size}`,
  [C.Farmer]: `FARMER_LEARN_IN_DAYS_IN_${size}`, [C.Miner]: `BANYASZ_LEARN_IN_DAYS_IN_${size}`,
  [C.Builder]: `EPITO_LEARN_IN_DAYS_IN_${size}`,
}); // cBld_School1.c: learnTime[14], [19], [15], [20], [8]
const barrack = (size: 'SMALL' | 'MIDDLE' | 'BIG'): Partial<Record<number, ParamKey>> => ({
  [C.Swordsman]: `KARDOS_LEARN_IN_DAYS_IN_${size}`, [C.Archer]: `IJASZ_LEARN_IN_DAYS_IN_${size}`,
  [C.Spearman]: `DARDAS_LEARN_IN_DAYS_IN_${size}`,
}); // cBld_Barrack1.c: learnTime[26], [6], [1]
const wood = (k: ParamKey) => ({ [R.wood]: k });
const ws = (w: ParamKey, s: ParamKey) => ({ [R.wood]: w, [R.stone]: s });
const wsj = (w: ParamKey, s: ParamKey, j: ParamKey) => ({ [R.wood]: w, [R.stone]: s, [R.jewel]: j });
const pyr = (n: string, caste: number, learn: ParamKey): BuildingSpec => ({
  kind: 'pyramid', room: `${n}_ROOM_FOR_PEOPLE` as ParamKey,
  cost: wsj(`${n}_WOOD` as ParamKey, `${n}_STONE` as ParamKey, `${n}_JEWEL` as ParamKey), learn: { [caste]: learn },
});

/** Таблица по имени типа (BUILDING_TYPES). Ключи — как в коде оригинала, в т. ч. его странности (Barrackb* — места
 *  BARRACKA*, Barracka1 — ключи BARRACKA3, Pyrame1 — срок PAP5) 📖 construction.md, education.md. */
const TENT_ROOM = 500, ROADSTONE_ROOM = 50000; // число: мест палатки и дорожного камня — литералы конструкторов (0x827af40, cBld_RoadStone)
const SPECS: Record<string, BuildingSpec> = {
  Farm1: { kind: 'prod', room: 'FARM1_ROOM_FOR_PEOPLE', capacity: 'FARM1_STORING_CAPACITY', cost: wood('FARM1_WOOD'),
    prod: { resource: R.corn, master: C.Farmer, slaveHours: 'SLAVE_CORN_HOURS', masterHours: 'FARMER_CORN_HOURS' } },
  Farm2: { kind: 'prod', room: 'FARM2_ROOM_FOR_PEOPLE', capacity: 'FARM2_STORING_CAPACITY', cost: wood('FARM2_WOOD'),
    prod: { resource: R.corn, master: C.Farmer, slaveHours: 'SLAVE_CORN_HOURS', masterHours: 'FARMER_CORN_HOURS' } },
  Farm3: { kind: 'prod', room: 'FARM3_ROOM_FOR_PEOPLE', capacity: 'FARM3_STORING_CAPACITY', cost: wood('FARM3_WOOD'),
    prod: { resource: R.corn, master: C.Farmer, slaveHours: 'SLAVE_CORN_HOURS', masterHours: 'FARMER_CORN_HOURS' } },
  Ranch: { kind: 'prod', room: 'RANCH_ROOM_FOR_PEOPLE', capacity: 'RANCH_STORING_CAPACITY', cost: wood('RANCH_WOOD'),
    prod: { resource: R.meat, master: C.Farmer, slaveHours: 'SLAVE_MEAT_HOURS', masterHours: 'FARMER_MEAT_HOURS' } },
  Boathouse: { kind: 'prod', room: 'BOATHOUSE_ROOM_FOR_PEOPLE', capacity: 'BOATHOUSE_STORING_CAPACITY', cost: wood('BOATHOUSE_WOOD'),
    prod: { resource: R.meat, master: C.Farmer, slaveHours: 'SLAVE_MEAT_HOURS', masterHours: 'FARMER_MEAT_HOURS' } },
  Hut: { kind: 'prod', room: 'HUT_ROOM_FOR_PEOPLE', capacity: 'HUT_STORING_CAPACITY', cost: wood('HUT_WOOD'),
    prod: { resource: R.wood, master: C.Woodc, slaveHours: 'SLAVE_WOOD_HOURS', masterHours: 'LAMBERJACK_WOOD_HOURS' } },
  Goldsmith1: { kind: 'jewelry', room: 'GOLDSMITH_ROOM_FOR_PEOPLE', capacity: 'GOLDSMITH_STORING_CAPACITY',
    cost: ws('GOLDSMITH_WOOD', 'GOLDSMITH_STONE'),
    prod: { resource: R.jewel, master: C.Kezmuves, slaveHours: 'SLAVE_JEWEL_HOURS', masterHours: 'CRAFTSMAN_JEWEL_HOURS' } },
  Quarry: { kind: 'mine', room: 'QUARRY_ROOM_FOR_PEOPLE', capacity: 'QUARRY_STORING_CAPACITY', deposit: 'QUARRY_STARTRESOURCE',
    prod: { resource: R.stone, master: C.Miner, slaveHours: 'SLAVE_STONE_HOURS', masterHours: 'MINER_STONE_HOURS' } },
  GoldMine: { kind: 'mine', room: 'GOLDMINE_ROOM_FOR_PEOPLE', capacity: 'GOLDMINE_STORING_CAPACITY', deposit: 'GOLDMINE_STARTRESOURCE',
    prod: { resource: R.gold, master: C.Miner, slaveHours: 'SLAVE_GOLD_HOURS', masterHours: 'MINER_GOLD_HOURS' } },
  JadeMine: { kind: 'mine', room: 'JADEMINE_ROOM_FOR_PEOPLE', capacity: 'JADEMINE_STORING_CAPACITY', deposit: 'JADEMINE_STARTRESOURCE',
    prod: { resource: R.jade, master: C.Miner, slaveHours: 'SLAVE_JADE_HOURS', masterHours: 'MINER_JADE_HOURS' } },
  Store1: { kind: 'store', room: 'STORE1_ROOM_FOR_PEOPLE', capacity: 'STORE1_STORING_CAPACITY', cost: ws('STORE1_WOOD', 'STORE1_STONE') },
  Store2: { kind: 'store', room: 'STORE2_ROOM_FOR_PEOPLE', capacity: 'STORE2_STORING_CAPACITY', cost: ws('STORE2_WOOD', 'STORE2_STONE') },
  Store3: { kind: 'store', room: 'STORE3_ROOM_FOR_PEOPLE', capacity: 'STORE3_STORING_CAPACITY',
    cost: wsj('STORE3_WOOD', 'STORE3_STONE', 'STORE3_JEWEL') },
  Mstore: { kind: 'store', room: 'MSTORE_ROOM_FOR_PEOPLE', capacity: 'MSTORE_STORING_CAPACITY', cost: wood('MSTORE_WOOD') },
  Blacksmith: { kind: 'plain', room: 'BLACKSMITH_ROOM_FOR_PEOPLE', cost: wsj('BLACKSMITH_WOOD', 'BLACKSMITH_STONE', 'BLACKSMITH_JEWEL') },
  Armourer: { kind: 'armoury', room: 'H_ARMOURER_ROOM_FOR_PEOPLE', capacity: 'H_ARMOURER_STORING_CAPACITY',
    cost: wsj('H_ARMOURER_WOOD', 'H_ARMOURER_STONE', 'H_ARMOURER_JEWEL') },
  Jaguarlair: { kind: 'animal', room: 'JLAIR_ROOM_FOR_PEOPLE', cost: wsj('JLAIR_WOOD', 'JLAIR_STONE', 'JLAIR_JEWEL'),
    learn: { [C.MoJaguar]: 'MOJAGUAR_LEARN_IN_DAYS' },
    animal: { birthDays: 'JLAIR_JAGUAR_BIRTH', master: C.MoJaguar, animal: C.Jaguar, food: R.meat } },
  Lamal: { kind: 'animal', room: 'LLAIR_ROOM_FOR_PEOPLE', cost: wsj('LLAIR_WOOD', 'LLAIR_STONE', 'LLAIR_JEWEL'),
    learn: { [C.LamaDriver]: 'LAMADRIVER_LEARN_IN_DAYS' },
    animal: { birthDays: 'LLAIR_LAMA_BIRTH', master: C.LamaDriver, animal: C.Lama, food: R.corn } },
  Hosp1: { kind: 'heal', room: 'HOSPITAL1_ROOM_FOR_PEOPLE', cost: ws('HOSPITAL1_WOOD', 'HOSPITAL1_STONE') },
  Hosp2: { kind: 'heal', room: 'HOSPITAL2_ROOM_FOR_PEOPLE', cost: ws('HOSPITAL2_WOOD', 'HOSPITAL2_STONE') },
  Hosp3: { kind: 'heal', room: 'HOSPITAL3_ROOM_FOR_PEOPLE', cost: wsj('HOSPITAL3_WOOD', 'HOSPITAL3_STONE', 'HOSPITAL3_JEWEL') },
  School1: { kind: 'school', room: 'SCHOOLA1_ROOM_FOR_PEOPLE', cost: ws('SCHOOLA1_WOOD', 'SCHOOLA1_STONE'), learn: school('SMALL') },
  School2: { kind: 'school', room: 'SCHOOLA2_ROOM_FOR_PEOPLE', cost: ws('SCHOOLA2_WOOD', 'SCHOOLA2_STONE'), learn: school('MIDDLE') },
  School3: { kind: 'school', room: 'SCHOOLA3_ROOM_FOR_PEOPLE', cost: wsj('SCHOOLA3_WOOD', 'SCHOOLA3_STONE', 'SCHOOLA3_JEWEL'), learn: school('BIG') },
  Schoolb1: { kind: 'school', room: 'SCHOOLB1_ROOM_FOR_PEOPLE', cost: ws('SCHOOLB1_WOOD', 'SCHOOLB1_STONE'), learn: school('SMALL') },
  Schoolb2: { kind: 'school', room: 'SCHOOLB2_ROOM_FOR_PEOPLE', cost: ws('SCHOOLB2_WOOD', 'SCHOOLB2_STONE'), learn: school('MIDDLE') },
  Schoolb3: { kind: 'school', room: 'SCHOOLB3_ROOM_FOR_PEOPLE', cost: wsj('SCHOOLB3_WOOD', 'SCHOOLB3_STONE', 'SCHOOLB3_JEWEL'), learn: school('BIG') },
  Barrack1: { kind: 'school', room: 'BARRACKA1_ROOM_FOR_PEOPLE', cost: ws('BARRACKA1_WOOD', 'BARRACKA1_STONE'), learn: barrack('SMALL') },
  Barracka2: { kind: 'school', room: 'BARRACKA2_ROOM_FOR_PEOPLE', cost: ws('BARRACKA2_WOOD', 'BARRACKA2_STONE'), learn: barrack('MIDDLE') },
  Barracka1: { kind: 'school', room: 'BARRACKA3_ROOM_FOR_PEOPLE', cost: wsj('BARRACKA3_WOOD', 'BARRACKA3_STONE', 'BARRACKA3_JEWEL'), learn: barrack('BIG') },
  Barrackb1: { kind: 'school', room: 'BARRACKA1_ROOM_FOR_PEOPLE', cost: ws('BARRACKB1_WOOD', 'BARRACKB1_STONE'), learn: barrack('SMALL') },
  Barrackb2: { kind: 'school', room: 'BARRACKA2_ROOM_FOR_PEOPLE', cost: ws('BARRACKB2_WOOD', 'BARRACKB2_STONE'), learn: barrack('MIDDLE') },
  Barrackb3: { kind: 'school', room: 'BARRACKA3_ROOM_FOR_PEOPLE', cost: wsj('BARRACKB3_WOOD', 'BARRACKB3_STONE', 'BARRACKB3_JEWEL'), learn: barrack('BIG') },
  Bossbld: { kind: 'school', room: 'PALACE_ROOM_FOR_PEOPLE', cost: wsj('PALACE_WOOD', 'PALACE_STONE', 'PALACE_JEWEL'),
    learn: { [C.Spy]: 'SPY_LEARN_IN_DAYS', [C.Trader]: 'TRADER_LEARN_IN_DAYS' } },
  PyramidA1: pyr('PYRAMIDA1', C.JudasPriest5, 'PAP5_LEARN_IN_DAYS_IN_SMALL'),
  Pyrama2: pyr('PYRAMIDA2', C.JudasPriest5, 'PAP5_LEARN_IN_DAYS_IN_BIG'),
  Pyramb1: pyr('PYRAMIDB1', C.JudasPriest4, 'PAP4_LEARN_IN_DAYS_IN_SMALL'),
  Pyramb2: pyr('PYRAMIDB2', C.JudasPriest4, 'PAP4_LEARN_IN_DAYS_IN_BIG'),
  Pyramc1: pyr('PYRAMIDC1', C.JudasPriest, 'PAP1_LEARN_IN_DAYS_IN_SMALL'),
  Pyramc2: pyr('PYRAMIDC2', C.JudasPriest, 'PAP1_LEARN_IN_DAYS_IN_BIG'),
  Pyramd1: pyr('PYRAMIDD1', C.JudasPriest2, 'PAP2_LEARN_IN_DAYS_IN_SMALL'),
  Pyramd2: pyr('PYRAMIDD2', C.JudasPriest2, 'PAP2_LEARN_IN_DAYS_IN_BIG'),
  Pyrame1: pyr('PYRAMIDE1', C.JudasPriest3, 'PAP5_LEARN_IN_DAYS_IN_SMALL'), // ошибка игры: PAP5, не PAP3 (education.md) 📖
  Pyrame2: pyr('PYRAMIDE2', C.JudasPriest3, 'PAP3_LEARN_IN_DAYS_IN_BIG'),
  Monsta: { kind: 'plain', room: 'MONSTA_ROOM_FOR_PEOPLE' },
  Scroll: { kind: 'plain', room: 'SCROLLHOUSE_ROOM_FOR_PEOPLE' },
  Mhut1: { kind: 'plain', room: 'MHUT1_ROOM_FOR_PEOPLE' }, Mhut2: { kind: 'plain', room: 'MHUT2_ROOM_FOR_PEOPLE' },
  Mhut3: { kind: 'plain', room: 'MHUT3_ROOM_FOR_PEOPLE' }, Mhut4: { kind: 'plain', room: 'MHUT4_ROOM_FOR_PEOPLE' },
  Vampire: { kind: 'plain', room: 'VAMPIREHOUSE_ROOM_FOR_PEOPLE' },
  Oracle: { kind: 'plain', room: 'ORACLE_ROOM_FOR_PEOPLE' },
  Ring: { kind: 'plain', room: 'RINGBLD_ROOM_FOR_PEOPLE' },
  // мест — число конструктора: cBld_Tent::cBld_Tent 0x827af40 — cBuilding::cBuilding(this, …, 500), cBld_RoadStone — 50000 📖
  Tent: { kind: 'plain', roomFixed: TENT_ROOM }, RoadStone_N: { kind: 'plain', roomFixed: ROADSTONE_ROOM },
  RoadStone_S: { kind: 'plain', roomFixed: ROADSTONE_ROOM }, RoadStone_W: { kind: 'plain', roomFixed: ROADSTONE_ROOM },
  RoadStone_E: { kind: 'plain', roomFixed: ROADSTONE_ROOM },
};

const BY_TYPE: readonly BuildingSpec[] = BUILDING_TYPES.map(n => SPECS[n]);

/** Свойства типа постройки. */
export function specOf(type: number): BuildingSpec {
  const s = BY_TYPE[type];
  if (!s) throw new Error(`экономика: нет типа постройки ${type}`);
  return s;
}

export const typeOf = (name: string): number => BUILDING_TYPES.indexOf(name);

/** Тип постройки по имени (BUILDING_TYPES). */
export const T = {
  Hosp1: typeOf('Hosp1'), Hosp2: typeOf('Hosp2'), Hosp3: typeOf('Hosp3'), Bossbld: typeOf('Bossbld'),
  Hut: typeOf('Hut'), Store1: typeOf('Store1'), Farm1: typeOf('Farm1'), Barrack1: typeOf('Barrack1'),
} as const;

const val = (p: Params, k: ParamKey | undefined): number => (k ? p[k] : 0);

/** Мест `*_ROOM_FOR_PEOPLE` (+0xaa) 📖. */
export const roomOf = (type: number, p: Params): number => specOf(type).roomFixed ?? val(p, specOf(type).room);
/** Вместимость `*_STORING_CAPACITY` (+0xae; после загрузки — из selap, Store1_InitCommon 0x82dc480) 📖 ✅ B2. */
export const capacityOf = (type: number, p: Params): number => val(p, specOf(type).capacity);

/** Цена стройки cost[7] (+0x15c) 📖 ✅ C1, C4, B9. */
export function costOf(type: number, p: Params): number[] {
  const c = new Array<number>(R.count).fill(0);
  const s = specOf(type).cost ?? {};
  for (const [r, k] of Object.entries(s)) c[Number(r)] = val(p, k);
  return c;
}

/** Срок обучения касты в секундах (learnTime[каста] = дни · DAY_SECONDS); 0 — здесь не учат 📖. */
export function learnTimeOf(type: number, caste: number, p: Params, daySeconds: number): number {
  return val(p, specOf(type).learn?.[caste]) * daySeconds;
}

/** Каста мастера (vslot20 «+0x58»): добывающие — masterCaste (+0x17c), шахты — шахтёр (20), пирамиды — изучаемая каста,
 *  логова — погонщик (cBld_Lamal::vslot20 0x82841d0 → 0x1e) / хозяин ягуаров (cBld_Jaguarlair::vslot20 0x8281d80 → 0x1d),
 *  остальные — 42 ('*', нет) 📖 (cProdBuilding/cMineBuilding/cPyramidBuilding::vslot20). У логова по ней AssignMan
 *  (cBuilding::vslot9 0x81b5ca0) назначает обученного погонщика (School vslot13 → cProvince::vslot60) и готового («+» панели):
 *  этап 47, замечание 21 ✅ запись x21a (раб 1279 → погонщик, AssignedMen {30: 1}). */
export function masterCasteOf(b: Building): number {
  const s = specOf(b.type);
  if (s.prod) return s.prod.master;
  if (s.kind === 'pyramid') return b.school?.educatedCaste ?? C.none;
  if (s.animal) return s.animal.master;
  return C.none;
}

/** Производимый ресурс (vslot4 «+0x18»): добывающие и шахты — свой, остальные — 7 (нет) 📖. */
export const producedOf = (b: Building): number => specOf(b.type).prod?.resource ?? R.none;
/** Здание производит ресурс r (vslot19 «+0x54») 📖. */
export const produces = (b: Building, r: number): boolean => producedOf(b) === r && r !== R.none;
/** Здание потребляет ресурс r (vslot18 «+0x50»): ювелирка — золото и нефрит, Hall of Wonders — дерево 📖. */
export function consumes(b: Building, r: number): boolean {
  const k = specOf(b.type).kind;
  if (k === 'jewelry') return r === R.gold || r === R.jade;
  if (k === 'armoury') return r === R.wood;
  return false;
}
/** Склад провинции (vslot40) 📖. */
export const isStoreType = (b: Building): boolean => specOf(b.type).kind === 'store';
/** Снесено (+0xb9, Building_Demolish 0x81b8800) 📖 — в модели сохранения поле unkB9. */
export const isDemolished = (b: Building): boolean => b.unkB9 !== 0;
/** Типы, которые снести нельзя (пустой cBuilding::vslot60): шахты, Tent, RoadStone, Monsta, Oracle, Ring, Mhut1–4, Vampire 📖 repair.md. */
const NO_DEMOLISH = new Set(['Quarry', 'GoldMine', 'JadeMine', 'Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E',
  'Monsta', 'Oracle', 'Ring', 'Mhut1', 'Mhut2', 'Mhut3', 'Mhut4', 'Vampire'].map(typeOf));
/** Можно ли снести (кнопка сноса есть) 📖. */
export const canDemolish = (b: Building): boolean => !NO_DEMOLISH.has(b.type);

/** Размер фундамента в клетках (w, h): cBldReg_<тип>::CreateAt / cBld_<тип>::ctorAt пишут +0xa0/+0xa4 📖. */
const SIZE: Record<string, readonly [number, number]> = {
  Farm1: [4, 3], Farm2: [4, 5], Farm3: [4, 3], Ranch: [2, 2], Boathouse: [3, 2], Hut: [2, 2], Goldsmith1: [2, 2], // число: клетки (CreateAt)
  Store1: [3, 2], Store2: [6, 4], Store3: [6, 6], Mstore: [2, 2], Blacksmith: [3, 2], Armourer: [4, 3], // число: клетки (CreateAt)
  Jaguarlair: [2, 2], Lamal: [3, 2], Hosp1: [2, 2], Hosp2: [3, 2], Hosp3: [4, 3], // число: клетки (CreateAt)
  School1: [3, 2], School2: [3, 3], School3: [5, 3], Schoolb1: [3, 2], Schoolb2: [4, 2], Schoolb3: [6, 3], // число: клетки (CreateAt)
  Barrack1: [2, 3], Barracka1: [5, 3], Barracka2: [4, 3], Barrackb1: [3, 3], Barrackb2: [5, 3], Barrackb3: [6, 4], // число: клетки (CreateAt)
  Bossbld: [6, 6], PyramidA1: [5, 5], Pyrama2: [7, 7], Pyramb1: [5, 5], Pyramb2: [5, 5], Pyramc1: [6, 6], // число: клетки (CreateAt)
  Pyramc2: [8, 9], Pyramd1: [5, 5], Pyramd2: [7, 7], Pyrame1: [6, 6], Pyrame2: [8, 8], // число: клетки (CreateAt)
};

/** Размер фундамента или null — тип игрок не строит (нет цены: шахты, хижины, Monsta, Tent…). */
export function sizeOf(type: number): readonly [number, number] | null {
  return specOf(type).cost ? SIZE[BUILDING_TYPES[type]] ?? null : null;
}
