// Здания-цели (М1, М2, М5, М7, М11): список зданий провинции с флагом карты bld+0xc & 2 строится в Start, «захвачено» —
// владелец здания (+0x3c) = игрок; при захвате флаг снимается и счётчик +0x54 −1 📖 formulas.md §2.0.
// TODO(В2): построить список в Start (поле флага карты у Building ❓ — unkC?) и снимать захваченные в Check. Пока списка
// нет (sub.targetsLeft не задан) — цель не выполнена.
import { RESULT } from '../handler.ts';
import type { MCtx } from './base.ts';

/** Счётчик +0x54 (не задан — список ещё не построен). */
export const targetsLeft = (c: MCtx): number | undefined => {
  const v = c.live.sub.targetsLeft;
  return typeof v === 'number' ? v : undefined;
};

/** +0x54 = 0 → успех. */
export function targetsCheck(c: MCtx): number {
  return targetsLeft(c) === 0 ? RESULT.success : RESULT.none;
}

/** Цель `missionNN_obj_0` — выполнена при +0x54 = 0. */
export function targetsObjective(c: MCtx, i: number, key = 0): { text: string; done: boolean } | null {
  if (i !== 0) return null;
  return { text: `mission${String(c.n).padStart(2, '0')}_obj_${key}`, done: targetsLeft(c) === 0 }; // число: ширина номера
}
