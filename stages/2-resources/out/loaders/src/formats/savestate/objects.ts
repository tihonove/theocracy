// Зарегистрированные объекты (FUN_08073f50 «LoadRegistredObject»): u32 длина метки (<100), метка (имя класса с \0),
// затем конструктор класса из потока. Здесь — диспетчер и классы мира.

import { FormatError } from '../../reader.ts';
import { SaveReader } from './sreader.ts';
import { readManList, type ManList } from './man.ts';
import { readBuilding, type Building } from './building.ts';

export interface RegObject { label: string; data: unknown }

type ObjReader = (s: SaveReader) => unknown;
export const REG_CLASSES: Record<string, ObjReader> = {};

/** FUN_08073f50: u32 len (<100), len байт метки, объект по метке. */
export function readRegObject(s: SaveReader): RegObject {
  const at = s.pos;
  const n = s.u32();
  s.check(n > 0 && n < 100, `object label: length ${n}`);
  const label = s.str(n);
  const rd = REG_CLASSES[label];
  if (!rd) throw new FormatError(`savestate: unregistered object “${label}”`, at);
  return { label, data: s.sec(label, undefined, () => rd(s)) };
}

/** Хвост игрока FUN_08159de0: u8 «есть», затем cPlayerAI ❓ (объект 0x80, FUN_08050350):
 *  FUN_08053300: u8, затем по cAIProvince (0x80537b0, 22 байта) на КАЖДУЮ провинцию мира — число в потоке не хранится,
 *  берётся из уже прочитанной коллекции провинций; затем cManList (люди), u8 +0, u8 +1 (номер племени ❓ → tribe%d.dsc), u32 +0x22. */
export interface PlayerTail {
  unknown4c: number;
  aiProvinces: { a: number; b: number; c: number[]; unit: number; d: number }[];
  men: ManList; unknown0: number; tribe: number; unknown22: number;
}
export function readPlayerTail(s: SaveReader): PlayerTail | null {
  const has = s.u8();
  if (!has) return null;
  const unknown4c = s.x8();
  const n = s.ctx.provinceCount;
  s.check(n !== undefined, 'player tail before the province collection');
  const aiProvinces = s.arr('aiProvinces', '0x80537b0', n!, () => ({ a: s.x32(), b: s.x32(), c: [s.x16(), s.x16(), s.x16()], unit: s.u32(), d: s.x32() }));
  const men = s.sec('men', '0x8147540', () => readManList(s));
  return { unknown4c, aiProvinces, men, unknown0: s.x8(), tribe: s.u8(), unknown22: s.x32() };
}

// ---------------------------------------------------------------- коллекции внутри объектов

/** cCollection<T>(stream) (082ccc50 / 082ccf10): u32 count, u32 step (≠0), count × зарегистрированный объект. */
function readObjColl(s: SaveReader, expect: string[]): RegObject[] {
  const n = s.u32(); const step = s.x32();
  s.check(n < 30000 && step !== 0, `collection: count ${n}, step ${step}`);
  const a: RegObject[] = [];
  for (let i = 0; i < n; i++) { const o = readRegObject(s); s.check(expect.includes(o.label), `collection: expected ${expect.join('|')}, got ${o.label}`); a.push(o); }
  return a;
}
/** cCollection<cRealmUnit>(stream) 082cc060: u32 count, u32 step, count × u32 id отряда. */
function readIdColl(s: SaveReader): number[] {
  const n = s.u32(); const step = s.x32();
  s.check(n < 30000 && step !== 0, `id collection: count ${n}, step ${step}`);
  const a: number[] = []; for (let i = 0; i < n; i++) a.push(s.u32()); return a;
}
/** cAsRay<T>(stream) (082cca50 / 082d0da0): u32 count, u32 step, count·size байт одним блоком. */
function readAsRay(s: SaveReader, size: 4 | 8): number[] {
  const n = s.u32(); const step = s.x32();
  s.check(n < 1000000 && step !== 0, `cAsRay: count ${n}, step ${step}`);
  const a: number[] = []; for (let i = 0; i < n * size / 4; i++) a.push(s.i32()); return a;
}

// ---------------------------------------------------------------- команды отрядов, дороги, перекрёстки, города, отряды

/** cUnitCMD::cUnitCMD(stream) 0x8129fe0 — общая для cUnitCMDLast/cUCMD*: u8 +0x14, u32 +4, u32 +0x10. */
function readUnitCmd(s: SaveReader) { return { unknown14: s.x8(), unknown4: s.x32(), unknown10: s.x32() }; }
const CMDS = ['cUnitCMDLast', 'cUCMDGoTown', 'cUCMDTenting', 'cUCMDEnter', 'cUCMDWait', 'cUCMDTrade'];
for (const c of CMDS) REG_CLASSES[c] = readUnitCmd;

/** cRoadUnitItem 0x8129400: u32 id отряда, 8 байт ❓ точка. */
REG_CLASSES.cRoadUnitItem = s => ({ unit: s.u32(), point: [s.x32(), s.x32()] });

/** cRoad 0x8129240: cCollection<cRoadUnitItem>, cAsRay<tPoint> (точки пути), 5×u32 (+8,+0xc,+0x10,+0x14,+0x2c). */
REG_CLASSES.cRoad = s => ({ units: readObjColl(s, ['cRoadUnitItem']), points: readAsRay(s, 8), fields: s.x32s(5) });

/** cCross FUN_08128590 (cTown 0x8128770 — то же): id отрядов, cAsRay<long>, u32 провинция ❓, u32 +4, u32 +8. */
const readCross = (s: SaveReader) => ({ units: readIdColl(s), longs: readAsRay(s, 4), province: s.u32(), fields: [s.x32(), s.x32()] });
REG_CLASSES.cCross = readCross;
REG_CLASSES.cTown = readCross;

/** cRealmUnit 0x812ac60 — отряд на карте мира: команды (cCMDCollection 0x812a9c0), FUN_080b82f0, cManList, 75 байт полей. */
REG_CLASSES.cRealmUnit = s => {
  const cmds = readObjColl(s, CMDS); const currentCmd = s.x32();
  const blockA4 = s.xbytes(0x1c); const unknownC4 = s.x32(); const province = s.u32(); // u32: 0 или номер провинции+1
  const men = s.sec('men', '0x8147540', () => readManList(s));
  const id = s.u32();  // → +0x10 ❓ id отряда (ищется по нему cRoadUnitItem/cCross)
  const fields = [s.x32(), s.x32(), s.x32(), s.x32(), s.x8(), s.x16(), s.x32(), s.x8(), s.x32(), s.x32(), s.x32(), s.x32(), s.x32(), s.x32()];
  const b28 = s.xbytes(6), b2e = s.xbytes(6);
  const tail = [s.x32(), s.x32(), s.x8(), s.x8(), s.x8()];
  return { cmds, currentCmd, blockA4, unknownC4, province, men, id, fields, b28, b2e, tail };
};

// ---------------------------------------------------------------- cProvince (0x81ebaa0)


export interface Job { type: number; value: number; flag15: boolean; unknown14: number; unknown18: number; unknown10: number }

export interface Province {
  map: string;                 // tMemBlock<cMapItem>(stream) 0x8078590: u8 len + len байт — путь к .map
  jobs: Job[];                 // FUN_080b8a80: u8 n × cJob(stream) 0x80b86c0
  jobsFlag: number;            // u8 (+0x1c)
  jobsValues: number[];        // 42×u32 (+0x1d) ❓ по ресурсам/работам
  globals3a: Uint8Array;       // 0x3a байт в глобальный массив DAT_0865a760 (не в объект!) ❓
  manLists: ManList[];         // 11× cManList::Load FUN_08147540 — люди каждого игрока
  buildings: Building[];       // FUN_0813bc60: u8 n × постройка FUN_081afef0
  unknown7: number[];          // 7×u32 (+0x103d3*4)
  enterPositions: { x: number; y: number; unknown: number; men: ManList }[]; // u8 n × cEnterPosition 0x81c6230
  tail: number[];              // 14 полей (см. readProvince)
}

function readJob(s: SaveReader): Job {
  const type = s.u32();
  const v = s.u16();
  return { type, value: v & 0x7fff, flag15: (v >> 15) !== 0, unknown14: s.x32(), unknown18: s.x32(), unknown10: s.x8() };
}

export function readProvince(s: SaveReader): Province {
  const n = s.u8();
  const map = s.str(n);
  const jn = s.u8();
  const jobs = s.arr('jobs', '0x80b86c0', jn, () => readJob(s));
  const jobsFlag = s.x8();
  const jobsValues = s.x32s(42);
  // 0x3a байт игра читает по одному (цикл у 0x81ebd80; ✅ уровень 2)
  const globals3a = Uint8Array.from({ length: 0x3a }, () => s.x8());
  const manLists = s.arr('manLists', '0x8147540', 11, () => readManList(s));
  const bn = s.u8();
  const buildings = s.arr('buildings', '0x813bc60', bn, () => readBuilding(s));
  const unknown7 = s.x32s(7);
  const en = s.u8();
  const enterPositions = s.arr('enterPositions', '0x81c6230', en, () => ({ x: s.u32(), y: s.u32(), unknown: s.x8(), men: readManList(s) }));
  // u8 +0x1028c, u8 +0x40a31, u32 +0x102aa, u8 +0x40aae, u32 +0x10370, u32 +0x10371, u32 +0x10374,
  // u32 +0x103da, u32 +0x103db, u32 +0x103dc, u8 (bool +0x400f9), u32 +0x40a4d, u32 (+0x102ac), u8 (bool +0x40a51)
  const tail = [s.x8(), s.x8(), s.x32(), s.x8(), s.x32(), s.x32(), s.x32(), s.x32(), s.x32(), s.x32(), s.x8(), s.x32(), s.x32(), s.x8()];
  return { map, jobs, jobsFlag, jobsValues, globals3a, manLists, buildings, unknown7, enterPositions, tail };
}
REG_CLASSES.cProvince = readProvince;
