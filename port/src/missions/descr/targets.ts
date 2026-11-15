// Здания-цели (М1, М2, М5, М7, М11): список зданий провинции с флагом карты bld+0xc & 2 (Building.unkC — поле +0xc
// cBuilding::cBuilding(stream) 0x81b5110, читается после stage +0xa8 📖; в init.dat флаг у Lamal ×5 в 19, Pyramb2 в 26,
// Vampire в 23, Armourer ×2 в 5, Pyrama2 в 2, Monsta в 43, Ring в 11 ✅ сохранение) строится в Start; «захвачено» —
// владелец здания (+0x3c) = игрок и флаг ещё стоит: флаг снимается (&= ~2), счётчик +0x54 −1 (Check М1 0x8218170) 📖.
import type { Building } from '../../core/index.ts';
import { RESULT } from '../handler.ts';
import { player, province, type MCtx } from './base.ts';

export const TARGET_FLAG = 2; // число: bld+0xc & 2 — здание миссии (флаг карты)
const isTarget = (b: Building): boolean => (b.unkC & TARGET_FLAG) !== 0;

/** Start: список зданий с флагом 2 (номера Building.index) и счётчик +0x54. */
export function buildTargets(c: MCtx): void {
  const list = province(c).buildings.filter(isTarget).map(b => b.index);
  c.live.sub.targets = list;
  c.live.sub.targetsLeft = list.length;
}

/** Последнее здание с флагом 2 (пещера М6, дом колец М8) — номер; нет — 0 (у оригинала Fatal). */
export function lastTarget(c: MCtx): number {
  const l = province(c).buildings.filter(isTarget);
  return l.length ? l[l.length - 1].index : 0;
}

/** Захват: здание списка у игрока с флагом 2 — флаг снять, счётчик −1 («You are captured a mission building.»). */
export function captureTargets(c: MCtx): void {
  const list = c.live.sub.targets;
  if (!Array.isArray(list)) return;
  const pl = player(c), bs = province(c).buildings;
  for (const idx of list) {
    const b = bs.find(x => x.index === idx);
    if (b && b.tribe === pl && isTarget(b)) {
      b.unkC &= ~TARGET_FLAG;
      c.live.sub.targetsLeft = (targetsLeft(c) ?? 0) - 1;
      c.ctx.emit({ type: 'missionTargetCaptured', mission: c.n, province: c.prov, building: idx });
    }
  }
}

/** Счётчик +0x54 (не задан — список ещё не построен: Start не было). */
export const targetsLeft = (c: MCtx): number | undefined => {
  const v = c.live.sub.targetsLeft;
  return typeof v === 'number' ? v : undefined;
};

/** Захват, затем +0x54 = 0 → успех. */
export function targetsCheck(c: MCtx): number {
  captureTargets(c);
  return targetsLeft(c) === 0 ? RESULT.success : RESULT.none;
}

/** Цель `missionNN_obj_0` — выполнена при +0x54 = 0. */
export function targetsObjective(c: MCtx, i: number, key = 0): { text: string; done: boolean } | null {
  if (i !== 0) return null;
  return { text: `mission${String(c.n).padStart(2, '0')}_obj_${key}`, done: targetsLeft(c) === 0 }; // число: ширина номера
}
