// Живое состояние человека и провинции для движения и боя — поля cMan/cProvince, которых нет в .tsg (mechanics.md §7).
// Одно место: `Man.combat` = ManRuntime куска Б (таймеры, перезарядка, скорость, mode/status) + поля движения и приказа.
// Как `work` у экономики: необязательное поле человека, в сохранение не пишется, сериализуемо (JSON, structuredClone).
// После загрузки поля нет — первое обращение создаёт его как Man_ResetRuntime 0x8095130: mode 6 (Rest), status 0xd,
// frame 0, endFrame 1, unk_164 = 1 📖.

import type { Man, Province } from '../core/index.ts';
import { newRuntime, type ManRuntime } from './fighter.ts';

/** Режимы cMan +0x104 (таблица 0x8317190) 📖. */
export const MODE = { move: 0, toBuilding: 1, pickUp: 3, attack: 4, rest: 6, guard: 7, patrol: 8, teleport: 9, follow: 10, cast: 11 } as const; // число: коды mode
/** Статусы cMan +0x108, нужные движению 📖. */
export const STATUS = { walk: 0, needRoute: 1, walkBld: 2, needRouteBld: 3, stand: 0xd, gather: 0x10 } as const; // число: коды status
/** doing +0x11c 📖: 0 стоит, 1 идёт, 2 умирает, 3 переминается, 4 удар, 5 выстрел, 7 заклинание, 10 призрак. */
export const DOING = { stand: 0, walk: 1, dying: 2, fidget: 3, ghost: 10 } as const; // число: коды doing

/** Состояние запроса пути cRouteSearchInterface +0x14c 📖. */
export const RS = { none: 0, greedy: 1, wave: 2, done: 3, fail: 4 } as const; // число: rsState

/** Отложенный приказ игрока (+0x98 userCmd и аргументы +0x9c…+0xad) 📖. */
export interface UserCmd {
  /** 1 идти в точку, 2 в здание, 5 выйти из здания, 0xd стоп, 0xe охранять здесь, 0xf Guard, 0x10 охранять точку. */
  cmd: number;
  x?: number; y?: number; building?: number;
  /** +0xad «флаг команды» (cmdFlag после исполнения). */
  flag: boolean;
}

/** Поля движения cMan (не в .tsg). */
export interface ManMove {
  /** +0x120 кадр анимации, +0x121 endFrame, +0x168 накопитель шага. */
  frame: number; endFrame: number; stepAcc: number;
  /** +0x98 отложенный приказ; +0x10c cmdFlag. */
  userCmd: UserCmd | null; cmdFlag: boolean;
  /** +0x16c/+0x170 цель-точка, +0x174 цель-здание (хэндл, 0 — нет). */
  destX: number; destY: number; destBuilding: number;
  /** +0x177/+0x17b точка охраны. */
  guardX: number; guardY: number;
  /** Запрос пути (+0x138…+0x14c): откуда, куда, здание, состояние; в очереди провинции — rsState 1/2. */
  rsFromX: number; rsFromY: number; rsToX: number; rsToY: number; rsBuilding: number; rsState: number;
  /** +0x150 текущее направление (8 — взять из пути), +0x151 повторов, +0x152 грубый путь, +0x153 кадров в очереди. */
  rsDir: number; rsRepeat: number; rsCoarse: number; rsDelay: number;
  /** +0x158 путь (направления «к старту»; null — нет), +0x15c позиция (−1 — кончился), +0x160 длина. */
  route: number[] | null; routePos: number; routeLen: number;
  /** +0x164 кадров подряд упёрся, +0x1a4 таймер перезапроса, +0x17f таймер «застрял» (20/50), +0x122 (20 при ходьбе). */
  blockWait: number; findRouteCounter: number; unk17f: number; unk122: number;
  /** +0x1fc joinRetryCounter — подчинённый в Rest проверяет место у командира раз в 10/30 кадров. */
  joinRetry: number;
  /** Ключ цели шва экономики stepToward (смена цели — новый запрос). */
  goalKey: string;
  /** Кадр провинции, когда шов stepToward последний раз считал таймеры (для людей экономики). */
  seenFrame: number;
}

export interface ManCombat { rt: ManRuntime; mv: ManMove }

/** Живое состояние провинции: очередь запросов пути (список @0x8641120 — номера людей по порядку постановки). */
export interface ProvinceCombat { queue: number[] }

declare module '../core/save/types.ts' {
  interface Man { combat?: ManCombat }
  interface Province { combat?: ProvinceCombat }
}

const ROUTE_UNSET = -1; // число: позиция пути «кончился» (0xffffffff как u32)
const BLOCK_RESET = 1; // число: +0x164 := 1 (Man_ResetRuntime)
const END_FRAME_RESET = 1; // число: endFrame := 1 (Man_ResetRuntime)

export function newMove(): ManMove {
  return {
    frame: 0, endFrame: END_FRAME_RESET, stepAcc: 0, userCmd: null, cmdFlag: false, destX: 0, destY: 0, destBuilding: 0,
    guardX: 0, guardY: 0, rsFromX: -1, rsFromY: -1, rsToX: -1, rsToY: -1, rsBuilding: 0, rsState: RS.none,
    rsDir: 8, rsRepeat: 0, rsCoarse: 0, rsDelay: 0, route: null, routePos: ROUTE_UNSET, routeLen: 0, // число: rsDir 8 — нет
    blockWait: BLOCK_RESET, findRouteCounter: 0, unk17f: 0, unk122: 0, joinRetry: 0, goalKey: '', seenFrame: -1,
  };
}

/** Man_ResetRuntime 0x8095130 📖: mode 6, status 0xd, frame 0, endFrame 1, таймеры 0. */
export function resetLive(m: Man): ManCombat {
  const rt = newRuntime(m);
  rt.mode = MODE.rest; rt.status = STATUS.stand;
  return (m.combat = { rt, mv: newMove() });
}
export const liveOf = (m: Man): ManCombat => m.combat ?? resetLive(m);
export const provLive = (p: Province): ProvinceCombat => (p.combat ??= { queue: [] });
