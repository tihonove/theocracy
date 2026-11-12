// Задачи людей экономики в открытой провинции (Man_GoToWork 0x80a02b0 и др.) — заполняется в куске В1, п. 3.
// В закрытой провинции режим/цель человека (+0x104, +0x16c…) в сохранение не идут — там вызовы ничего не меняют 📖.

import type { GameState, Man } from '../core/index.ts';

/** Man_GoToWork 0x80a02b0: идти к назначенному зданию. */
export function goToWork(_st: GameState, _province: number, _m: Man): void { /* п. 3 */ }

/** Идти к клетке (FUN_080a85d0) — «скучающие» наместника. */
export function sendToCell(_st: GameState, _province: number, _m: Man, _cell: { x: number; y: number }): void { /* п. 3 */ }
