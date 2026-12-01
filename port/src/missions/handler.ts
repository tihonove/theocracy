// Обработчик миссий Prophecy (cMissionHandler 0x8215f00, iMissionHandler 0x820f420) — данные. Источник —
// stages/12-missions/out/formulas.md §1 (поля, номера), §3 (раскладка .tsg). Пометки: ✅ эталон / 📖 код / ❓ догадка.
//
// В .tsg обработчик лежит дважды (save.game.missions и save.game.realm.missions2; загрузка читает обе в один объект —
// вторая побеждает 📖, в сохранениях эталона копии равны ✅). Модуль меняет первую и в конце каждого входа копирует её во
// вторую (sync). Поля подклассов и базы, которых нет в .tsg (finished +0x38, endDelay +0x34, списки целей), — живое
// состояние `s.missionsLive` (как aiSentUnits у ИИ): после загрузки — значения конструктора (finished = 1,
// endDelay = MISSION_END_SHOW_DELAY) 📖 §3.3.

import type { GameState, Mission, MissionHandler, MissionTimer, Params } from '../core/index.ts';

/** Номера миссий (индекс в массиве обработчика; в .tsg — missions[N − 1], слот 0 пуст) 📖 §1.1. */
export const M = {
  mountainVillage: 1, villageOfJaguar: 2, scroll: 3, scrollLost: 4, vampire: 5, dragon: 6, heavyArmory: 7, twoRings: 8, // число: номера слотов миссий (0x8215f00)
  josdaPre: 9, josda: 10, theWall: 11, wallChecker: 12, // число: номера слотов миссий cMissionHandler (0x8215f00)
} as const;
export const MISSION_COUNT = 12; // число: слоты 1…12 (+0x20 = 13 с пустым нулевым)

/** Таймеры (handler +4, 4 шт.) 📖 §1.1. */
export const T = { dragon0: 0, dragon1: 1, spain0: 2, spain1: 3 } as const; // число: номера таймеров cMissionHandler

/** Байты флагов миссии в .tsg: [complete, active, initialized, timeIsActive, firstTime] ✅ §3.2. */
export const COMPLETE = 0, ACTIVE = 1, INITIALIZED = 2, TIME_ACTIVE = 3, FIRST_TIME = 4; // число: номера байтов Mission.flags
/** Байты флагов таймера: [missionNo +0x18, fired +0x19, armed +0x1a] ✅ §3.2. */
export const T_MISSION = 0, T_FIRED = 1, T_ARMED = 2; // число: номера байтов MissionTimer.flags
/** missionNo «нет миссии» (0xff) ✅ init.dat. */
export const NO_MISSION = 0xff; // число: cMissionTimer +0x18 = 0xff

/** Исходы (+0x2c) 📖. */
export const RESULT = { none: 0, success: 1, fail: 2 } as const; // число: значения cMission +0x2c

/** Племена 📖. */
export const SPAIN = 6; // число: племя испанцев
export const NEUTRAL = 7; // число: племя нейтралов
export const IZTAHUACAN = 4; // число: племя 4 (Josda — Iztahuacan, formulas §2.10)
export const TRIBES = 11; // число: племена 0…10 (cManList ×11)
/** «Племя 11» — вопрос без племени (FUN_0820f240) 📖 §6а. */
export const ANY_TRIBE = 11; // число: param_2 == '\v' в AIProvince_IsMissionLocked

// ------------------------------------------------------------------ доступ

export const handlerOf = (s: GameState): MissionHandler => s.save.game.missions;
export const mission = (s: GameState, n: number): Mission => s.save.game.missions.missions[n - 1];
export const timer = (s: GameState, k: number): MissionTimer => s.save.game.missions.timers[k];
export const flag = (m: Mission, i: number): number => m.flags[i];
export const setFlag = (m: Mission, i: number, v: number): void => { m.flags[i] = v & U8; };
const U8 = 0xff; // число: байт

export const isActive = (m: Mission): boolean => m.flags[ACTIVE] !== 0;
export const complete = (m: Mission): number => m.flags[COMPLETE];

/** Счётчик высадок испанского таймера (+0x1c, u32 LE в extra) ✅ [3,0,0,0]. */
export function landingsLeft(t: MissionTimer): number {
  const e = t.extra;
  return ((e[0] | (e[1] << BYTE) | (e[2] << (2 * BYTE)) | (e[3] << (3 * BYTE))) >>> 0); // число: байты u32 LE
}
export function setLandingsLeft(t: MissionTimer, v: number): void {
  const u = v >>> 0;
  t.extra = [u & U8, (u >>> BYTE) & U8, (u >>> (2 * BYTE)) & U8, (u >>> (3 * BYTE)) & U8]; // число: байты u32 LE
}
const BYTE = 8; // число: бит в байте

/** Вторая копия обработчика (Realm, cRealm.c:79) = первой 📖 §3.1. */
export function sync(s: GameState): void {
  s.save.game.realm.missions2 = structuredClone(s.save.game.missions);
}

// ------------------------------------------------------------------ живое состояние (не в .tsg)

/** Поля cMission вне .tsg. `sub` — поля подкласса (списки целей, счётчики; кусок В2). */
export interface LiveMission { finished: boolean; endDelay: number; sub: Record<string, number | number[]> }
export interface MissionsLive {
  /** missions[N − 1] — миссия N. */
  missions: LiveMission[];
  /** Список миссий открытой провинции (province.missionObj +0x40aa4) — номера миссий; null — не в провинции. */
  list: number[] | null;
  province: number;
  /** Остаток суточного шага, отложенный входом по требованию миссии (FUN_081fa470 из Initialize М3/М4/М10): у оригинала
   *  цикл провинции идёт внутри DailyTick, и шаги после Initialize выполняются после выхода игрока ✅ (С2, С15) — `day` сутки
   *  обработчика, `step` — первый невыполненный шаг. */
  resume?: { day: number; step: number } | null;
  /** Миссия требует вывести игрока на Realm (prov+0x40aad := 1, провал М6) — модуль отдаёт leaveProvince после кадра. */
  exit?: boolean;
  /** cWallDestruct в ufoList открытой провинции (М11, Check 0x821e130): счётчик кадров +0x10 (этап 41). */
  wallUfo?: { province: number; counter: number } | null;
}

declare module '../core/state.ts' {
  interface GameState {
    /** Живое (не в .tsg) состояние модуля миссий (этап 12): см. src/missions/handler.ts. */
    missionsLive?: MissionsLive;
  }
}

/** Конструктор cMission: finished = 1, Reset → endDelay = MISSION_END_SHOW_DELAY 📖 §1.2, §3.3. */
export function liveOf(s: GameState, params: Params): MissionsLive {
  return (s.missionsLive ??= {
    missions: Array.from({ length: MISSION_COUNT }, () => ({ finished: true, endDelay: params.MISSION_END_SHOW_DELAY, sub: {} })),
    list: null, province: -1,
  });
}
export const liveMission = (s: GameState, params: Params, n: number): LiveMission => liveOf(s, params).missions[n - 1];

// ------------------------------------------------------------------ провинции

/** P(N): провинция N у игрока (owner == gameInfo.playerTribe) 📖 §1.6. */
export function owns(s: GameState, prov: number): boolean {
  return s.save.game.realm.provinces.items[prov]?.owner === s.save.game.playerTribe;
}

/** Число провинций игрока по всем провинциям Realm (цикл по realm+0x1470) 📖 §1.6 п. 14, 16. */
export function playerProvinces(s: GameState): number {
  const pl = s.save.game.playerTribe;
  return s.save.game.realm.provinces.items.filter(p => p.owner === pl).length;
}
