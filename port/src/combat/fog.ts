// Живой туман открытой провинции — шов CombatModule.fogFrame (этап 51, кусок Т, критерий 12). У оригинала счётчики клеток и
// засветка построек живут в cMap и меняются событиями шага: cMan::Process человека своей стороны снимает круг со старой клетки
// (cProvince::vslot33 0x81d1ea0 → FUN_080759b0(…, −1)) и ставит на новую (vslot32 Appear 0x81d1a80, +1); Man_UpdateVision
// 0x8093cd0 при смене радиуса — то же. Порт после кадра сверяет глаза людей в порядке кадра (cManList::Do — menOfFrame) с
// поставленными (core/fog.ts fogSync): у кого сменились клетка/радиус/«на карте»/сторона — снять и поставить. Радиус — как
// Man_UpdateVision (min(обзор, CAP_VISION), в лесу ·VRADIUS_PERCENT_IN_FOREST/100, не меньше 1) по клетке под человеком —
// тот же, что у вида (view/province/fog.ts manVision). След постройки — шов экономики SimContext.buildingMask.

import { FOG_BUILDING_VISION, fogCell, fogSync, manToCell, maskFromFlags, type Building, type FogCount, type GameState, type Man, type Params, type Province, type SimContext } from '../core/index.ts';
import { CAP_VISION } from './castes.gen.ts';
import { menOfFrame } from './grid.ts';

const FOREST = 3; // число: тип клетки «лес» — байт [0] = 3 (cProvince::Appear: +0xe8 = клетка == 3)
const PCT = 100; // число: проценты VRADIUS_PERCENT_IN_FOREST (Man_UpdateVision: /100)

export function frameOrder(p: Parameters<typeof menOfFrame>[0]): Man[] {
  // этап 72: массивом, без генераторов — порядок menOfFrame (племена: командиры → одиночки → подчинённые); туман списков людей
  // не меняет, поэтому снимок списков до обхода = обход живых списков
  const out: Man[] = [];
  for (let t = 0; t < p.men.length; t++) {
    const l = p.men[t];
    for (let k = 0; k < l.groups.length; k++) out.push(l.groups[k].leader);
    for (let k = 0; k < l.singles.length; k++) out.push(l.singles[k]);
    for (let k = 0; k < l.groups.length; k++) { const ms = l.groups[k].members; for (let j = 0; j < ms.length; j++) out.push(ms[j]); }
  }
  return out;
}

/** Карта провинции для тумана: сетка и байт [0] клеток (cMap). */
export interface FogTerrain { w: number; h: number; flags: Uint8Array }

/** Что считать туману открытой провинции (общий вход fogFrame и читателей видимости модуля боя — ягуар). Радиус — как
 *  Man_UpdateVision 0x8093cd0 (min(обзор, CAP_VISION), в лесу ·VRADIUS_PERCENT_IN_FOREST/100, не меньше 1) по клетке под
 *  человеком; след постройки — шов экономики (SimContext.buildingMask), нет — по флагам карты. */
export function fogInput(s: GameState, p: Province, t: FogTerrain, params: Params, playerTribe: number, mask?: (b: Building) => readonly number[]): FogCount {
  const g = s.save.game, grid = { w: t.w, h: t.h };
  const radius = (m: Man): number => { // Man_UpdateVision 0x8093cd0
    let r = Math.min(m.visionBase, CAP_VISION);
    const c = manToCell(m.x, m.y);
    if (c.x >= 0 && c.y >= 0 && c.y < t.h && c.x < t.w + (c.y & 1) && t.flags[fogCell(grid, c.x, c.y)] === FOREST) {
      r = Math.max(1, Math.trunc((r * params.VRADIUS_PERCENT_IN_FOREST) / PCT));
    }
    return r;
  };
  return { province: p, grid, tribes: g.tribes, playerTribe, buildingVision: FOG_BUILDING_VISION, radius, eyes: p.magic?.fog,
    mask: mask ?? (b => maskFromFlags(t.flags, grid, b)) };
}

/** Сверка живого тумана открытой провинции после кадра (CombatModule.fogFrame). */
export function fogFrame(s: GameState, province: number, ctx: SimContext): void {
  if (s.screen.kind !== 'province' || s.screen.province !== province) return;
  const t = ctx.terrain?.(province);
  if (!t) return;
  const p = s.save.game.realm.provinces.items[province];
  p.fogLive = fogSync(p.fogLive, fogInput(s, p, t, ctx.params, s.save.game.playerTribe, ctx.buildingMask), s.screen.frames, frameOrder(p));
}
