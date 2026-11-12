// Верхний уровень потока сохранения: cGameInfo (0x817b610) → игроки, сценарий (миссии), мир (Realm 0x81fba80).
// Порядок и размеры — 📖 по декомпиляту theocracy.real (адреса функций в именах секций), ✅ сходится на всех образцах (тест).

import { SaveReader } from './sreader.ts';
import { readPlayerTail, readRegObject, type PlayerTail, type RegObject } from './objects.ts';

// ---------------------------------------------------------------- игроки (11 слотов)

/** Игрок/племя, часть 1 (FUN_08159b20, объект 0x84). */
export interface PlayerHead {
  unknown0: number;            // u8 @+0
  unknown1: number;            // u32 @+1
  relations: { a: number; b: number }[]; // 11× (u8 → +8+4i, u32 → +0x56+4i) ❓ отношения к остальным 11 игрокам
  slots5: { value: number; flag: boolean }[]; // 5× (u32 +0x34+4i, u8 → bool +0x51+i) ❓
  rect: number[];              // FUN_080b7ed0: 4×u32 ❓ прямоугольник (x0,y0,x1,y1)
  flagAfter: number;           // u8 cGameInfo+0x2e+i
}

function readPlayerHead(s: SaveReader): PlayerHead {
  const unknown0 = s.x8();
  const unknown1 = s.x32();
  const relations = [];
  for (let i = 0; i < 11; i++) relations.push({ a: s.x8(), b: s.x32() });
  const slots5 = [];
  for (let i = 0; i < 5; i++) slots5.push({ value: s.x32(), flag: s.x8() !== 0 });
  const rect = s.x32s(4);
  const flagAfter = s.x8();
  return { unknown0, unknown1, relations, slots5, rect, flagAfter };
}

// ---------------------------------------------------------------- миссии сценария

/** Набор таймеров и миссий обработчика миссий — задан конструктором класса сценария, в потоке не хранится. */
interface HandlerShape {
  cls: string;
  timers: number[];    // число доп. байтов у таймера сверх cMissionTimer (0 — обычный; Spain: 4; S5_0: 1; S7_0: 2)
  missions: number[];  // число доп. байтов у миссии сверх cMission (WallChecker: 1)
  tailU16: boolean;    // S4, S6: после базовой загрузки ещё u16
}
const STD4 = [0, 0, 4, 4]; // Dragon0, Dragon1 (0x8211dc0), Spain0, Spain1 (0x8213770: +u32)
/** По scenarioId (FUN_0817ad90): 0 — кампания, 1..8 — сценарии. Конструкторы обработчиков: cMissionHandler 0x8215f00, _S1.._S8. */
export const MISSION_HANDLERS: HandlerShape[] = [
  { cls: 'cMissionHandler', timers: STD4, missions: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], tailU16: false }, // 13 слотов, [0] пуст
  { cls: 'cMissionHandler_S1', timers: [], missions: [0], tailU16: false },
  { cls: 'cMissionHandler_S2', timers: [], missions: [0], tailU16: false },
  { cls: 'cMissionHandler_S3', timers: [0, 0, 0], missions: [], tailU16: false },
  { cls: 'cMissionHandler_S4', timers: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], missions: [0], tailU16: true },
  { cls: 'cMissionHandler_S5', timers: [1, 0, 0], missions: [0, 0], tailU16: false },
  { cls: 'cMissionHandler_S6', timers: [0], missions: [0, 0], tailU16: true },
  { cls: 'cMissionHandler_S7', timers: [2, 0, 0], missions: [], tailU16: false },
  { cls: 'cMissionHandler_S8', timers: [], missions: [0], tailU16: false },
];

export interface MissionState {
  time: number;          // u32 cTomyTime (FUN_081a2000 раскладывает на день/час/…)
  timers: { time: number; flags: number[]; extra: number[] }[];
  missions: { time: number; flags: number[]; extra: number[] }[];
  tail?: number;         // u16 (S4, S6) ❓ индекс человека/объекта
}

/** iMissionHandler::Load (0x820fcd0) + перекрытия S4 (0x822ed30), S6 (0x8233210). */
function readMissions(s: SaveReader, h: HandlerShape): MissionState {
  const time = s.u32();
  // таймер: cTomyTime::Load (0x81a1ec0) u32 + cMissionTimer::Load (0x8211dc0) 3×u8 (+0x18..0x1a) + доп. (Spain 0x8213770 u32, S5_0 0x82314c0 u8, S7_0 0x82383b0 2×u8)
  const timers = s.arr('timers', '0x8211dc0', h.timers.length, i => ({ time: s.u32(), flags: [s.x8(), s.x8(), s.x8()], extra: Array.from({ length: h.timers[i] }, () => s.x8()) }));
  // миссия: cMission::Load (0x820e570) u32 время + 5×u8 (+0x2c..0x2f, +0x39); WallChecker (0x821ec60) +u8
  const missions = s.arr('missions', '0x820e570', h.missions.length, i => ({ time: s.u32(), flags: [s.x8(), s.x8(), s.x8(), s.x8(), s.x8()], extra: Array.from({ length: h.missions[i] }, () => s.x8()) }));
  const st: MissionState = { time, timers, missions };
  if (h.tailU16) st.tail = s.x16();
  return st;
}

// ---------------------------------------------------------------- сообщения (панель сообщений)

export interface Msg { type: number; flag: number; time: number; kind: number; text: string; extra: number[] }

/** cMsg::cMsg(stream) 0x818bc50: [u8 если withFlag] u32 время, u8, cMsgString (FUN_08196b50: u32 len + len+1 байт). */
export function readMsgBase(s: SaveReader, withFlag: boolean): { flag: number; time: number; kind: number; text: string } {
  const flag = withFlag ? s.x8() : 0;
  const time = s.u32();
  const kind = s.x8();
  const text = readMsgString(s);
  return { flag, time, kind, text };
}

/** cMsgString::Load FUN_08196b50: u32 len, затем len+1 байт (с завершающим \0). */
export function readMsgString(s: SaveReader): string {
  const n = s.u32();
  s.check(n < 0x100000, `длина строки ${n}`);
  return s.str(n + 1);
}

/** Сообщение панели по типу (FUN_0818cd00, switch): 0 cMsg без флага, 1 cProvMsg, 2 cUnitMsg, 3 cLetterMsg, 4 cWarningMsg, 5 cNewLetterMsg. */
function readBarMsg(s: SaveReader): Msg {
  const type = s.u8();
  s.check(type <= 5, `неизвестный тип сообщения ${type}`);
  const b = readMsgBase(s, type !== 0);
  const extra: number[] = [];
  if (type === 1) extra.push(s.x8(), s.u32(), s.x32(), s.x32(), s.x8()); // cProvMsg 0x818b950: u8 +0x24, u32 провинция +0x20, u32, u32, u8
  if (type === 2) extra.push(s.x8(), s.u32());                          // cUnitMsg 0x818bb60: u8 +0x24, u32 юнит +0x20
  return { type, ...b, extra };
}

// ---------------------------------------------------------------- мир (Realm)

export interface Collection<T> { count: number; unknown: number; items: T[] }

/** cCollection<T>::Load (cProvince 0x82db440, cRealmUnit 0x82cc160, cRoad 0x82db500, cCross 0x82db5b0):
 *  u32 count, u32 (+0x10) ❓, count × зарегистрированный объект (FUN_08073f50). */
function readCollection(s: SaveReader, name: string, fn: string, expect: string[]): Collection<RegObject> {
  return s.sec(name, fn, () => {
    const count = s.u32();
    const unknown = s.x32();
    s.check(count < 100000, `${name}: count ${count}`);
    s.setCount(count);
    const items: RegObject[] = [];
    for (let i = 0; i < count; i++) {
      const o = readRegObject(s);
      s.check(expect.includes(o.label), `${name}[${i}]: ожидался ${expect.join('|')}, есть ${o.label}`);
      items.push(o);
    }
    return { count, unknown, items };
  });
}

export interface Realm {
  msgBar: { letterButton: number; unknownB0: number; unknownB4: number; lists: Msg[][] };
  spellStat: Uint8Array;  // 0xbb0 байт как есть
  title: string;          // cMsgString @+0x5ac
  unknown5c0: number; flags5c4: number[];
  time: number;           // cTomyTime @+0x83c
  unknown1408: number;
  provinces: Collection<RegObject>;
  realmUnits: Collection<RegObject>;
  roads: Collection<RegObject>;
  crosses: Collection<RegObject>;
  missions2: MissionState;
  unknown838: number;
}

/** Realm::Load — конструктор мира из потока FUN_081fba80. */
function readRealm(s: SaveReader, h: HandlerShape): Realm {
  // FUN_0818cd00 (cVOProvMsgBar): u8 «кнопка письма», u32 +0xb0, u8 +0xb4, 2 списка сообщений (u32 n + n×(u8 тип + сообщение))
  const msgBar = s.sec('realm.msgBar', '0x818cd00', () => {
    const letterButton = s.x8(); const unknownB0 = s.x32(); const unknownB4 = s.x8();
    const lists: Msg[][] = [];
    for (let k = 0; k < 2; k++) { const n = s.u32(); s.check(n < 10000, `msgBar: n ${n}`); lists.push(s.arr(`list${k}`, undefined, n, () => readBarMsg(s))); }
    return { letterButton, unknownB0, unknownB4, lists };
  });
  // cSpellStat::Load FUN_08159070: один Read 0xbb0 байт в объект (+4) — внутренняя раскладка не разбиралась
  const spellStat = s.sec('realm.spellStat', '0x8159070', () => s.blob(0xbb0));
  // FUN_081f5810 — из потока не читает
  const rest = s.sec('realm.globals', '0x81fba80', () => {
    const title = readMsgString(s);                       // FUN_08196b50 @+0x5ac
    const unknown5c0 = s.x32();
    const flags5c4 = [s.x8(), s.x8(), s.x8()];
    const time = s.u32();                                  // cTomyTime::Load 0x81a1ec0 @+0x83c
    const unknown1408 = s.x32();
    return { title, unknown5c0, flags5c4, time, unknown1408 };
  });
  const provinces = readCollection(s, 'realm.provinces', '0x82db440', ['cProvince']);
  s.ctx.provinceCount = provinces.count;
  const realmUnits = readCollection(s, 'realm.realmUnits', '0x82cc160', ['cRealmUnit']);
  const roads = readCollection(s, 'realm.roads', '0x82db500', ['cRoad']);
  const crosses = readCollection(s, 'realm.crosses', '0x82db5b0', ['cCross', 'cTown']); // cTown — наследник cCross
  // повторная загрузка обработчика миссий (тот же объект, что и в iScenario::Load)
  const missions2 = s.sec('realm.missionHandler', h.cls === 'cMissionHandler_S4' ? '0x822ed30' : h.cls === 'cMissionHandler_S6' ? '0x8233210' : '0x820fcd0', () => readMissions(s, h));
  const unknown838 = s.sec('realm.tail', '0x81fba80', () => s.x32());
  return { msgBar, spellStat, ...rest, provinces, realmUnits, roads, crosses, missions2, unknown838 };
}

// ---------------------------------------------------------------- cGameInfo

export interface GameState {
  scenarioId: number;          // 0 — кампания (Prophecy), 1..8 — сценарии
  unknown2d: number;
  players: PlayerHead[];
  unknown51: number;           // u32 cGameInfo+0x51 ❓ (перезаписывается из .gamesettings)
  scenarioFlag: number;        // u8 iScenario+0xc ❓ «игра уже инициализирована»
  missions: MissionState;
  realm: Realm;
  playerTails: (PlayerTail | null)[]; // 11× FUN_08159de0: u8 есть? + объект 0x80 (FUN_08050350)
}

/** cGameInfo::cGameInfo(stream) FUN_0817b610. */
export function readGameState(s: SaveReader): GameState {
  const head = s.sec('gameInfo', '0x817b610', () => ({ scenarioId: s.u32(), unknown2d: s.x8() }));
  const h = MISSION_HANDLERS[head.scenarioId];
  s.check(h !== undefined, `неизвестный scenarioId ${head.scenarioId}`);
  const players = s.arr('players', '0x8159b20', 11, () => readPlayerHead(s));
  const unknown51 = s.sec('gameInfo.settings', '0x817b610', () => s.x32());
  // iScenario::Load (0x8225950): u8, обработчик миссий, затем Realm
  const scenarioFlag = s.sec('scenario.flag', '0x8225950', () => s.x8());
  const missions = s.sec('scenario.missionHandler', h.cls === 'cMissionHandler_S4' ? '0x822ed30' : h.cls === 'cMissionHandler_S6' ? '0x8233210' : '0x820fcd0', () => readMissions(s, h));
  const realm = readRealm(s, h);
  const playerTails = s.arr('playerTails', '0x8159de0', 11, () => readPlayerTail(s));
  return { scenarioId: head.scenarioId, unknown2d: head.unknown2d, players, unknown51, scenarioFlag, missions, realm, playerTails };
}

