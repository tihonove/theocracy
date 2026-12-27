// Состояние игры для порта: сохранение (init.dat / .tsg) + настройки (.gamesettings, Д-20).
// Простые данные: сериализуется structuredClone / JSON, без методов.

import { freePromotedCells, loadNormalize, readSave, writeSave, type SaveData } from './save/index.ts';
import { applyGameSettings, readGameSettings, type GameSettings } from './save/gamesettings.ts';
import { newGameRng, type GameRng, type RngState } from './random.ts';
import { newTimer, type GameTimer } from './time.ts';
import type { Command, Outcome } from './command.ts';

export interface GameState {
  save: SaveData;
  /** Настройки игрока; null — файла нет (игра берёт свои умолчания ❓). */
  settings: GameSettings | null;
  // --- Живое состояние партии, которого нет в .tsg (📖: оригинал сбрасывает его при загрузке) ---
  /** ГСЧ: RandomServer и звуковой поток (random.ts). После загрузки — зерно 0x2a. */
  rng: GameRng;
  /** Таймер Realm cGameTimer (time.ts). */
  timer: GameTimer;
  /** Экран: Realm или провинция (кадр 83 333 мкс). */
  screen: Screen;
  /** Партия идёт или кончилась (флаг «игра идёт» *(realm+0x140c)+0x4f4 и исход миссий ❓). */
  flow: 'playing' | Outcome;
  /** Тактов step() с загрузки (для лаборатории и журнала). */
  tick: number;
  /** cProvince +edgeMargin открытой провинции: край мира с рамкой (вход без боя) или без (в провинции при входе враги —
   *  FUN_081d7e40 → vslot43, cProvince::vslot1 0x81c81d0) 📖; нет — с рамкой. Ставит вход (step.ts). Этап 17. */
  edgeFramed?: boolean;
  /** Прерванные сутки кадра Realm (step.ts): вход в провинцию посреди суток (автовход по брифингу, этап 88) — остаток доделает
   *  выход; письмо державы (этап 90, FUN_08162390) — остаток доделает следующий такт. В .tsg нет. */
  dayRest?: DayRest;
  /** Карта Realm сброшена (FUN_081f9b80) и ещё не перерисована: обзор провинций и знакомства пересчитает ближайший кадр Realm
   *  (realmmap.ts, этап 94). После загрузки — всегда. В .tsg нет. */
  mapDirty?: true;
}

/** Остаток суток кадра Realm: n — суток осталось (с прерванными), passed — прошло; letter — сутки прерваны письмом: ИИ какой
 *  державы ходил и какие его команды ещё не исполнены (дальше — следующие державы и модуль Realm). */
export interface DayRest { n: number; passed: number; letter?: { tribe: number; commands: Command[] } }

export type Screen =
  | { kind: 'realm' }
  /** accUs — накоплено к следующему кадру провинции (со знаком: кадр в ближайший такт, provinceFrameDue — time.ts);
   *  frames — кадров с входа; owner — владелец при входе (DAT_0865aa8c cProvince::vslot1; нужен ИИ при выходе — этап 11; нет — текущий владелец);
 *  prepRng — RandomServer в начале подготовки карты (vslot1 +0x3d1): виду — стартовые кадры анимаций карты и птиц тем же ГСЧ
 *  на копии (этап 25, stages/25-animations/out/anim.md); в сохранении нет. */
  | { kind: 'province'; province: number; accUs: number; frames: number; owner?: number; prepRng?: RngState };

/** Живое состояние сразу после загрузки: ГСЧ с зерна, таймер сброшен и заперт (время в Realm стоит ✅ эталон п. 7;
 *  где именно ставится запирание при старте — ❓), экран Realm. */
export function freshRuntime(): Omit<GameState, 'save' | 'settings'> {
  return { rng: newGameRng(), timer: newTimer(1), screen: { kind: 'realm' }, flow: 'playing', tick: 0, mapDirty: true };
}

/** Загрузка партии как в игре: разбор сохранения, шаг загрузки оригинала (Д-1: члены отрядов в обратном порядке —
 *  save/normalize.ts, ✅ байты = оригиналу), затем поле +0x51 из настроек (✅ Д-20);
 *  клетки сеток, испорченные портом до этапа 105, — freePromotedCells. */
export function loadGame(saveBytes: Uint8Array, settingsBytes?: Uint8Array | null): GameState {
  const settings = settingsBytes ? readGameSettings(settingsBytes) : null;
  return { save: applyGameSettings(freePromotedCells(loadNormalize(readSave(saveBytes))), settings), settings, ...freshRuntime() };
}

/** Запись партии в родной формат .tsg. */
export function saveGame(s: GameState): Uint8Array { return writeSave(s.save); }
