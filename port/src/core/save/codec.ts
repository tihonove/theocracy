// Кодек потока сохранения: одно описание раскладки на чтение и запись (см. io.ts).
// Раскладка повторяет загрузчик этапа 2 (savestate, уровень 2 ✅), адреса родных функций — там же и в комментариях.
// Таблицы имён (касты, типы построек, обработчики миссий) берём у этапа 2 через @loaders — не дублируем.

import { MISSION_HANDLERS } from '@loaders/formats/savestate/game.ts';
import { CASTES } from '@loaders/formats/savestate/man.ts';
import { BUILDING_TYPES } from '@loaders/formats/savestate/building.ts';
import { i16, list, nums, u8, u16, u32, type Io } from './io.ts';
import type {
  AIProvince, AsRay, BarMsg, Building, Coll, Cross, EmpireAI, EnterPosition, GameInfo, Job, MagicItem, Man, ManGrids,
  ManList, Mission, MissionHandler, MissionTimer, Province, Realm, RealmUnit, Road, SaveData, Tribe, UnitCmd,
} from './types.ts';

export const SAVE_MAGIC = 'theosg42';
export const TITLE_SIZE = 64;
export const TRIBES = 11;
export const CASTE_COUNT = 42;
export const RESOURCES = 7;
export const SPHERES = 5;
const SPELLSTAT_SIZE = 0xbb0;
const PROVINCE_GLOBALS = 0x3a;

const X = 'unknown' as const;
const S = 'struct' as const; // счётчики, метки, флаги «есть», терминаторы, сигнатура

/** Набор полей фиксированного размера: длина массива проверяется при записи. */
const fixed = (io: Io, n: number, v: readonly number[] | undefined, f: (io: Io, x: number | undefined) => number) => nums(io, n, v, f);

// ---------------------------------------------------------------- строки

/** cMsgString::Load FUN_08196b50: u32 len, len байт, \0. */
function msgString(io: Io, v: string | undefined): string {
  const n = io.u32(v?.length, S);
  io.check(n < 0x100000, `string length ${n}`);
  const s = io.latin1(n, v);
  io.check(io.u8(0, S) === 0, 'string without a trailing \\0');
  return s;
}

/** Метка зарегистрированного объекта (FUN_08073f50): u32 len (<100), имя класса с \0. */
function label(io: Io, cls: string | undefined): string {
  const n = io.u32(cls === undefined ? undefined : cls.length + 1, S);
  io.check(n > 0 && n < 100, `object label: length ${n}`);
  const s = io.latin1(n - 1, cls, S);
  io.check(io.u8(0, S) === 0, `label “${s}” without \\0`);
  return s;
}
function expectLabel(io: Io, want: readonly string[], cls?: string): string {
  const s = label(io, cls ?? (io.reading ? undefined : want[0]));
  io.check(want.includes(s), `expected object ${want.join('|')}, got “${s}”`);
  return s;
}

// ---------------------------------------------------------------- cTribe, миссии

function tribe(io: Io, v?: Tribe): Tribe {
  const id = io.u8(v?.id);
  const jewel = io.u32(v?.jewel);
  const relation: number[] = [], modification: number[] = [];
  for (let i = 0; i < TRIBES; i++) { relation.push(io.u8(v?.relation[i])); modification.push(io.u32(v?.modification[i])); }
  const mana: number[] = [], hasHighPriest: number[] = [];
  for (let i = 0; i < SPHERES; i++) { mana.push(io.u32(v?.mana[i])); hasHighPriest.push(io.u8(v?.hasHighPriest[i])); }
  return { id, jewel, relation, modification, mana, hasHighPriest, unkRect: fixed(io, 4, v?.unkRect, u32(X)), unkFlag: io.u8(v?.unkFlag, X) };
}

type Shape = (typeof MISSION_HANDLERS)[number];

function missionHandler(io: Io, h: Shape, v?: MissionHandler): MissionHandler {
  const day = io.u32(v?.day);
  if (!io.reading) io.check(v!.timers.length === h.timers.length && v!.missions.length === h.missions.length, `${h.cls}: number of timers/missions`);
  const timers = list(io, h.timers.length, v?.timers, (t, i): MissionTimer => ({
    day: io.u32(t?.day), flags: fixed(io, 3, t?.flags, u8(X)), extra: fixed(io, h.timers[i], t?.extra, u8(X)),
  }));
  const missions = list(io, h.missions.length, v?.missions, (m, i): Mission => ({
    day: io.u32(m?.day), flags: fixed(io, 5, m?.flags, u8(X)), extra: fixed(io, h.missions[i], m?.extra, u8(X)),
  }));
  const r: MissionHandler = { day, timers, missions };
  if (h.tailU16) r.tail = io.u16(v?.tail, X);
  return r;
}

// ---------------------------------------------------------------- сообщения панели

const MSG_EXTRA: Record<number, number[]> = { 1: [1, 4, 4, 4, 1], 2: [1, 4] }; // размеры добавок cProvMsg, cUnitMsg

function barMsg(io: Io, v?: BarMsg): BarMsg {
  const type = io.u8(v?.type);
  io.check(type <= 5, `unknown message type ${type}`);
  const flag = type !== 0 ? io.u8(v?.flag, X) : 0;
  const left = io.u32(v?.left);
  const history = io.u8(v?.history, X);
  const text = msgString(io, v?.text);
  const sizes = MSG_EXTRA[type] ?? [];
  const extra = list(io, sizes.length, v?.extra, (x, i) => sizes[i] === 1 ? io.u8(x, X) : io.u32(x, X));
  return { type, flag, left, history, text, extra };
}

// ---------------------------------------------------------------- люди

/** Добавка подкласса после cMan по касте (📖, конструкторы классов каст — см. man.ts этапа 2). */
const MAN_EXTRA: Record<number, 'worker' | 'priest' | 'leader' | 'hero' | 'mitem'> = {
  0: 'priest', 21: 'priest', 22: 'priest', 23: 'priest', 24: 'priest',
  8: 'worker', 14: 'worker', 15: 'worker', 19: 'worker', 20: 'worker', 25: 'worker', 29: 'worker', 30: 'worker',
  13: 'leader', 36: 'leader', 37: 'leader',
  10: 'hero', 33: 'hero', 34: 'hero', 35: 'hero',
  5: 'mitem',
};
/** Добавка подкласса касты: worker (cWorker +0x20c), priest (+0x210), leader/hero (cFormationLeader, cHero), mitem; нет — undefined. */
export const manExtraOf = (caste: number): 'worker' | 'priest' | 'leader' | 'hero' | 'mitem' | undefined => MAN_EXTRA[caste];
/** Работник оригинала (класс — наследник cWorker: место работы +0x20c, vslot59 = 1): 'worker' и жрецы. Жрецы
 *  (cMan_JudasPriest*.c: «базы: cWorker@+0») место работы в сохранение не пишут (vslot37 0x823dbd0 зовёт cMan::vslot37, не
 *  cWorker::vslot37 0x80b2f80), а конструктор из потока ставит его 0 (cWorker::cWorker 0x80b2ec0 с флагом 0) 📖 этап 76. */
export const isWorkerCaste = (caste: number): boolean => MAN_EXTRA[caste] === 'worker' || MAN_EXTRA[caste] === 'priest';

function magicItem(io: Io, v?: MagicItem): MagicItem {
  const type = io.u8(v?.type);
  io.check(type >= 1 && type <= 0x32, `magic item: type ${type}`);
  return { type, flag: io.u8(v?.flag, X), handle: io.u16(v?.handle) };
}

function grids(io: Io, v?: ManGrids): ManGrids {
  const w = io.u32(v?.w, S), h = io.u32(v?.h, S);
  io.check(w * h <= 0x10000, `man grid ${w}×${h}`);
  const cells: number[][] = [], tail: number[] = [];
  // FUN_08190160 / FUN_08190270: обход x (внешний, < w), y (внутренний, < h), клетка (x, y) — data[x + y·w] (FUN_0818fda0) —
  // в файле клетки по столбцам (x·h + y), в памяти (и у порта, cells) — по строкам (x + y·w). Этап 32 ✅ team.tsg = память эталона.
  const toFile = (c: readonly number[]) => Array.from({ length: w * h }, (_, j) => c[Math.floor(j / h) + (j % h) * w]);
  const fromFile = (f: readonly number[]) => Array.from({ length: w * h }, (_, i) => f[(i % w) * h + Math.floor(i / w)]);
  for (let g = 0; g < 4; g++) {
    const c = v?.cells[g];
    cells.push(fromFile(fixed(io, w * h, c ? toFile(c) : undefined, u16(X))));
    tail.push(io.u32(v?.tail[g], X));
  }
  return { w, h, cells, tail };
}

export function man(io: Io, v?: Man): Man {
  const caste = io.u8(v?.caste);
  io.check(!!CASTES[caste], `unknown caste ${caste}`);
  const m: Man = {
    caste,
    voidPosReason: io.u8(v?.voidPosReason, X),
    unk100: io.u16(v?.unk100, X),
    patrol: fixed(io, 18, v?.patrol, u8(X)),
    index: io.u16(v?.index),
    sphere: io.u8(v?.sphere),
    bonus: fixed(io, 4, v?.bonus.map(b => b >>> 0), u32()), // int в cMan: прибавка бывает < 0 (HEROk_MOD_*, снятый предмет — combat addBonus `| 0`); байты — те же
    leadPct: fixed(io, 4, v?.leadPct, u32()),
    cur: fixed(io, 4, v?.cur, u32()),
    max: fixed(io, 4, v?.max, u32()),
    xp: io.u32(v?.xp),
    food: io.u16(v?.food),
    visionBase: io.u8(v?.visionBase),
    unk87: io.u8(v?.unk87, X),
    magicRes: fixed(io, 5, v?.magicRes, i16()), // short[5] cMan +0x88: −100 / −80 после медальона антимагии, Soul2, Nature2 (замечание 65) 📖
    meleeRes: io.u8(v?.meleeRes),
    missileRes: io.u8(v?.missileRes),
    tribe: io.u8(v?.tribe),
    unk1a0: io.u32(v?.unk1a0, X),
    casteField: io.u8(v?.casteField),
    unkB1: io.u8(v?.unkB1, X),
    dir: io.u8(v?.dir),
    doing: io.u8(v?.doing),
    cargo: fixed(io, RESOURCES, v?.cargo, u16()),
    items: [],
    unkDa: 0, unkDc: 0, poisoned: 0, poisonImmune: 0, building: 0, x: 0, y: 0, unkF8: 0, unkFa: 0, unk1bc: 0, unk1bd: 0,
    unk1be: [], unk28: 0, unk1fe: [], grids: null,
  };
  const ni = io.u16(v?.items.length, S);
  io.check(ni <= 2, `man: ${ni} items`);
  m.items = list(io, ni, v?.items, x => magicItem(io, x));
  m.unkDa = io.u16(v?.unkDa, X); m.unkDc = io.u16(v?.unkDc, X);
  m.poisoned = io.u8(v?.poisoned); m.poisonImmune = io.u8(v?.poisonImmune);
  m.building = io.u16(v?.building); m.x = io.u16(v?.x); m.y = io.u16(v?.y);
  m.unkF8 = io.u16(v?.unkF8, X); m.unkFa = io.u16(v?.unkFa, X);
  m.unk1bc = io.u8(v?.unk1bc, X); m.unk1bd = io.u8(v?.unk1bd, X);
  m.unk1be = fixed(io, 8, v?.unk1be, u32(X));
  m.unk28 = io.u32(v?.unk28, X);
  m.unk1fe = fixed(io, 8, v?.unk1fe, u8(X));
  if (io.u8(v ? (v.grids ? 1 : 0) : undefined, S)) m.grids = grids(io, v?.grids ?? undefined);
  switch (MAN_EXTRA[caste]) {
    case 'worker': m.workBuilding = io.u16(v?.workBuilding); break;
    case 'priest': m.workBuilding = 0; m.isHighPriest = io.u8(v?.isHighPriest); break; // место работы в памяти, не в файле (isWorkerCaste) 📖
    case 'leader': m.formationLeading = io.u8(v?.formationLeading); break;
    case 'hero': m.formationLeading = io.u8(v?.formationLeading); m.heroId = io.u8(v?.heroId); break;
    case 'mitem': {
      const unk = io.u32(v?.mitem?.unk, X);
      const has = io.u8(v ? (v.mitem?.item ? 1 : 0) : undefined, S);
      m.mitem = { unk, item: has ? magicItem(io, v?.mitem?.item ?? undefined) : null };
      break;
    }
  }
  return m;
}

export function manList(io: Io, v?: ManList): ManList {
  const n = io.u32(v?.groups.length, S);
  io.check(n < 100000, `manList: ${n} teams`);
  const groups = list(io, n, v?.groups, g => {
    const leader = man(io, g?.leader);
    const k = io.u32(g?.members.length, S);
    io.check(k < 100000, `manList: ${k} members`);
    return { leader, members: list(io, k, g?.members, x => man(io, x)) };
  });
  const k = io.u32(v?.singles.length, S);
  io.check(k < 100000, `manList: ${k} singles`);
  return { groups, singles: list(io, k, v?.singles, x => man(io, x)) };
}

// ---------------------------------------------------------------- постройки

type BKind = 'prod' | 'mine' | 'armoury' | 'school' | 'boss' | 'lair' | 'pyramid';
const B_KIND: Record<number, BKind> = {};
const setKind = (k: BKind, ...t: number[]) => { for (const i of t) B_KIND[i] = k; };
setKind('prod', 0, 21, 22, 4, 7, 11, 17);
setKind('mine', 3, 14, 15);
setKind('armoury', 6);
setKind('school', 19, 23, 24, 25, 26, 27, 9, 28, 20, 29, 30, 31);
setKind('boss', 38);
setKind('lair', 8, 12);
setKind('pyramid', 13, 34, 35, 36, 39, 40, 41, 42, 43, 44);

function school(io: Io, v?: Building['school']): NonNullable<Building['school']> {
  return { learnTimer: io.u32(v?.learnTimer), educatedCaste: io.u32(v?.educatedCaste), educateCount: io.u32(v?.educateCount) };
}

/** Людей в постройке в сохранении: у оригинала — мест + 1 (загрузка cBuilding 0x81b5110, «Storage Full»); мест больше всего у дорожного
 *  камня — 50000 (cBld_RoadStone 0x827ba00). Предел общий для всех типов: порт держит в палатке отряд любого размера, оригинал — 500
 *  (отличие — stages/108-big-unit/out/assumptions.md). */
const MAX_INSIDE = 50001; // число: 50000 мест + 1

export function building(io: Io, v?: Building): Building {
  const type = io.u8(v?.type);
  io.check(!!BUILDING_TYPES[type], `unknown building type ${type}`);
  const index = io.u16(v?.index), tribeId = io.u16(v?.tribe);
  const x = io.u32(v?.x), y = io.u32(v?.y), w = io.u32(v?.w), h = io.u32(v?.h);
  const stage = io.u16(v?.stage), unkC = io.u32(v?.unkC, X), unk19 = io.u8(v?.unk19, X);
  const stock: number[] = [], needLeft: number[] = [];
  for (let i = 0; i < RESOURCES; i++) { stock.push(io.u32(v?.stock[i])); needLeft.push(io.u32(v?.needLeft[i])); }
  const b: Building = {
    type, index, tribe: tribeId, x, y, w, h, stage, unkC, unk19, stock, needLeft,
    assignedMen: fixed(io, CASTE_COUNT, v?.assignedMen, u16()),
    capacity: io.u32(v?.capacity),
    constructTicksLeft: io.u32(v?.constructTicksLeft),
    constructResource: io.u8(v?.constructResource),
    menInside: io.u16(v?.menInside),
    workers: [], underConstruction: 0, unkB9: 0,
  };
  // слоты с дырами (этап 50, п. 16): пишутся только занятые по порядку слотов — как у оригинала (0x81b5900…: n — ненулевых)
  const inside = v ? v.workers.filter(i => i !== 0) : undefined;
  const n = io.u32(inside?.length, S);
  io.check(n <= MAX_INSIDE, `building: ${n} men`);
  b.workers = list(io, n, inside, z => io.u16(z));
  b.underConstruction = io.u8(v?.underConstruction);
  b.unkB9 = io.u8(v?.unkB9, X);
  switch (B_KIND[type]) {
    case 'prod': b.progress = io.u32(v?.progress); break;
    case 'mine': b.progress = io.u32(v?.progress); b.deposit = io.u32(v?.deposit); break;
    case 'armoury': b.armoury = fixed(io, 4, v?.armoury, u32(X)); break;
    case 'school': b.school = school(io, v?.school); break;
    case 'boss': b.school = school(io, v?.school); b.upgraded = io.u8(v?.upgraded); break;
    case 'lair': b.school = school(io, v?.school); b.birthTimer = io.u32(v?.birthTimer); break;
    case 'pyramid': {
      b.school = school(io, v?.school);
      const p = v?.pyramid;
      const unk230 = io.u8(p?.unk230, X);
      const victimsLeft: number[] = [], manaPerVictim: number[] = [];
      for (let i = 0; i < CASTE_COUNT; i++) { victimsLeft.push(io.u32(p?.victimsLeft[i])); manaPerVictim.push(io.u32(p?.manaPerVictim[i])); }
      b.pyramid = { unk230, victimsLeft, manaPerVictim, tail: fixed(io, 3, p?.tail, u32(X)) };
      break;
    }
  }
  return b;
}

// ---------------------------------------------------------------- провинция

function job(io: Io, v?: Job): Job {
  const type = io.u32(v?.type);
  const raw = io.u16(v === undefined ? undefined : (v.value & 0x7fff) | (v.flag ? 0x8000 : 0));
  return { type, value: raw & 0x7fff, flag: (raw & 0x8000) !== 0, unk14: io.u32(v?.unk14, X), unk18: io.u32(v?.unk18, X), unk10: io.u8(v?.unk10, X) };
}

function enterPosition(io: Io, v?: EnterPosition): EnterPosition {
  return { x: io.u32(v?.x), y: io.u32(v?.y), unk: io.u8(v?.unk, X), men: manList(io, v?.men) };
}

export function province(io: Io, v?: Province): Province {
  const ml = io.u8(v?.mapFile.length, S);
  const mapFile = io.latin1(ml, v?.mapFile);
  const jn = io.u8(v?.jobs.length, S);
  const p: Partial<Province> = { mapFile };
  p.jobs = list(io, jn, v?.jobs, x => job(io, x));
  p.governorOn = io.u8(v?.governorOn);
  p.eduQuota = fixed(io, CASTE_COUNT, v?.eduQuota, u32());
  p.globalTable = io.bytes(PROVINCE_GLOBALS, v?.globalTable, X);
  p.men = list(io, TRIBES, v?.men, x => manList(io, x));
  const bn = io.u8(v?.buildings.length, S);
  p.buildings = list(io, bn, v?.buildings, x => building(io, x));
  p.storageLimit = fixed(io, RESOURCES, v?.storageLimit, u32());
  const en = io.u8(v?.enterPositions.length, S);
  p.enterPositions = list(io, en, v?.enterPositions, x => enterPosition(io, x));
  p.unk40a30 = io.u8(v?.unk40a30, X);
  p.underAttack = io.u8(v?.underAttack, X);
  p.msgCount = io.u32(v?.msgCount, X);
  p.owner = io.u8(v?.owner);
  p.viewX = io.u32(v?.viewX); p.viewY = io.u32(v?.viewY); p.enterView = io.u32(v?.enterView);
  p.lastEmulateDay = io.u32(v?.lastEmulateDay); p.lastEatDay = io.u32(v?.lastEatDay); p.birthAccumulator = io.u32(v?.birthAccumulator);
  p.panelToggle = io.u8(v?.panelToggle);
  p.emptyDays = io.u32(v?.emptyDays);
  p.town = io.u32(v?.town);
  p.puntChecked = io.u8(v?.puntChecked);
  if (!io.reading) io.check(v!.men.length === TRIBES, 'province: number of man lists ≠ 11');
  return p as Province;
}

// ---------------------------------------------------------------- отряды, дороги, перекрёстки

const UNIT_CMDS = ['cUnitCMDLast', 'cUCMDGoTown', 'cUCMDTenting', 'cUCMDEnter', 'cUCMDWait', 'cUCMDTrade'];
/** Размеры 14 полей cRealmUnit после id (📖 0x812ac60). */
const UNIT_FIELDS = [4, 4, 4, 4, 1, 2, 4, 1, 4, 4, 4, 4, 4, 4];
const UNIT_TAIL = [4, 4, 1, 1, 1];
const sized = (io: Io, sizes: number[], v: readonly number[] | undefined) =>
  list(io, sizes.length, v, (x, i) => sizes[i] === 1 ? io.u8(x, X) : sizes[i] === 2 ? io.u16(x, X) : io.u32(x, X));

/** cCollection<T>(stream) внутри объектов: u32 count, u32 step (≠ 0), count × зарегистрированный объект. */
function objColl<T>(io: Io, v: Coll<T> | undefined, item: (x: T | undefined) => T): Coll<T> {
  const n = io.u32(v?.items.length, S);
  const step = io.u32(v?.step, X);
  io.check(n < 30000 && step !== 0, `collection: count ${n}, step ${step}`);
  return { step, items: list(io, n, v?.items, item) };
}

function asRay(io: Io, size: 4 | 8, v?: AsRay): AsRay {
  const n = io.u32(v === undefined ? undefined : v.values.length * 4 / size, S);
  const step = io.u32(v?.step, X);
  io.check(n < 1000000 && step !== 0, `cAsRay: count ${n}, step ${step}`);
  return { step, values: fixed(io, n * size / 4, v?.values, (o, x) => o.i32(x, X)) };
}

function unitCmd(io: Io, v?: UnitCmd): UnitCmd {
  const cls = expectLabel(io, UNIT_CMDS, v?.cls);
  return { cls, unk14: io.u8(v?.unk14, X), unk4: io.u32(v?.unk4, X), unk10: io.u32(v?.unk10, X) };
}

function realmUnit(io: Io, v?: RealmUnit): RealmUnit {
  return {
    cmds: objColl(io, v?.cmds, x => unitCmd(io, x)),
    currentCmd: io.u32(v?.currentCmd, X),
    unkA4: io.bytes(0x1c, v?.unkA4, X),
    unkC4: io.u32(v?.unkC4, X),
    province: io.u32(v?.province),
    men: manList(io, v?.men),
    id: io.u32(v?.id),
    fields: sized(io, UNIT_FIELDS, v?.fields),
    unk28: io.bytes(6, v?.unk28, X),
    unk2e: io.bytes(6, v?.unk2e, X),
    tail: sized(io, UNIT_TAIL, v?.tail),
  };
}

function road(io: Io, v?: Road): Road {
  return {
    units: objColl(io, v?.units, x => { expectLabel(io, ['cRoadUnitItem']); return { unit: io.u32(x?.unit), point: fixed(io, 2, x?.point, u32(X)) }; }),
    points: asRay(io, 8, v?.points),
    fields: fixed(io, 5, v?.fields, u32(X)),
  };
}

function cross(io: Io, cls: 'cCross' | 'cTown', v?: Cross): Cross {
  const n = io.u32(v?.units.ids.length, S);
  const step = io.u32(v?.units.step, X);
  io.check(n < 30000 && step !== 0, `id collection: count ${n}, step ${step}`);
  const ids = fixed(io, n, v?.units.ids, u32());
  return { cls, units: { step, ids }, longs: asRay(io, 4, v?.longs), province: io.u32(v?.province), fields: fixed(io, 2, v?.fields, u32(X)) };
}

/** cCollection<T>::Load мира (0x82db440 и др.): u32 count, u32 ❓, count × зарегистрированный объект. */
function realmColl<T>(io: Io, want: readonly string[], v: Coll<T> | undefined, item: (cls: string, x: T | undefined) => T, clsOf?: (x: T) => string): Coll<T> {
  const n = io.u32(v?.items.length, S);
  const step = io.u32(v?.step, X);
  io.check(n < 100000, `collection: count ${n}`);
  return { step, items: list(io, n, v?.items, x => { const cls = expectLabel(io, want, x && clsOf ? clsOf(x) : undefined); return item(cls, x); }) };
}

// ---------------------------------------------------------------- Realm, cEmpireAI, cGameInfo

function realm(io: Io, h: Shape, v?: Realm): Realm {
  const mb = v?.msgBar;
  const letterButton = io.u8(mb?.letterButton, X), current = io.u32(mb?.current, X), newLetter = io.u8(mb?.newLetter, X);
  const lists = list(io, 2, mb?.lists, l => {
    const n = io.u32(l?.length, S);
    io.check(n < 10000, `msgBar: n ${n}`);
    return list(io, n, l, x => barMsg(io, x));
  });
  const r: Partial<Realm> = { msgBar: { letterButton, current, newLetter, lists } };
  r.spellStat = io.bytes(SPELLSTAT_SIZE, v?.spellStat, 'opaque');
  r.campaignDir = msgString(io, v?.campaignDir);
  r.unk5c0 = io.u32(v?.unk5c0, X);
  r.unk5c4 = fixed(io, 3, v?.unk5c4, u8(X));
  r.day = io.u32(v?.day);
  r.msPerDay = io.u32(v?.msPerDay);
  r.provinces = realmColl(io, ['cProvince'], v?.provinces, (_c, x) => province(io, x));
  r.realmUnits = realmColl(io, ['cRealmUnit'], v?.realmUnits, (_c, x) => realmUnit(io, x));
  r.roads = realmColl(io, ['cRoad'], v?.roads, (_c, x) => road(io, x));
  r.crosses = realmColl(io, ['cCross', 'cTown'], v?.crosses, (c, x) => cross(io, c as Cross['cls'], x), x => x.cls);
  r.missions2 = missionHandler(io, h, v?.missions2);
  r.unk838 = io.u32(v?.unk838, X);
  return r as Realm;
}

function aiProvince(io: Io, v?: AIProvince): AIProvince {
  return {
    army: io.u32(v?.army, X), armyRemainder: io.u32(v?.armyRemainder, X),
    days: io.u16(v?.days, X), capitalArmy: io.u16(v?.capitalArmy, X), fadeDays: io.u16(v?.fadeDays, X),
    realmUnit: io.u32(v?.realmUnit), transferTimer: io.u32(v?.transferTimer, X),
  };
}

function empireAI(io: Io, provinceCount: number, v: EmpireAI | null | undefined): EmpireAI | null {
  if (!io.u8(v === undefined ? undefined : v ? 1 : 0, S)) return null;
  const e = v ?? undefined;
  if (!io.reading) io.check(e!.provinces.length === provinceCount, 'cEmpireAI: not every province has a cAIProvince');
  return {
    provListTribe: io.u8(e?.provListTribe, X),
    provinces: list(io, provinceCount, e?.provinces, x => aiProvince(io, x)),
    men: manList(io, e?.men),
    state: io.u8(e?.state),
    tribe: io.u8(e?.tribe),
    lastGrowthTime: io.u32(e?.lastGrowthTime),
  };
}

function gameInfo(io: Io, v?: GameInfo): GameInfo {
  const scenarioId = io.u32(v?.scenarioId);
  const h = MISSION_HANDLERS[scenarioId];
  io.check(h !== undefined, `unknown scenarioId ${scenarioId}`);
  const playerTribe = io.u8(v?.playerTribe);
  if (!io.reading) io.check(v!.tribes.length === TRIBES && v!.empireAI.length === TRIBES, 'number of tribes ≠ 11');
  const tribes = list(io, TRIBES, v?.tribes, x => tribe(io, x));
  const settings51 = io.u32(v?.settings51);
  const scenarioFlag = io.u8(v?.scenarioFlag, X);
  const missions = missionHandler(io, h, v?.missions);
  const r = realm(io, h, v?.realm);
  const empire = list(io, TRIBES, v?.empireAI, x => empireAI(io, r.provinces.items.length, x));
  return { scenarioId, playerTribe, tribes, settings51, scenarioFlag, missions, realm: r, empireAI: empire };
}

export function saveData(io: Io, v?: SaveData): SaveData {
  const title = io.bytes(TITLE_SIZE, v?.title);
  io.check(io.latin1(SAVE_MAGIC.length, SAVE_MAGIC, S) === SAVE_MAGIC, `no ${SAVE_MAGIC} signature`);
  return { title, game: gameInfo(io, v?.game) };
}
