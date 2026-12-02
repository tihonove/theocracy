// Живой туман открытой провинции — шов CombatModule.fogFrame (этап 51, кусок Т, критерий 12). У оригинала счётчики клеток и
// засветка построек живут в cMap и меняются событиями шага: cMan::Process человека своей стороны снимает круг со старой клетки
// (cProvince::vslot33 0x81d1ea0 → FUN_080759b0(…, −1)) и ставит на новую (vslot32 Appear 0x81d1a80, +1); Man_UpdateVision
// 0x8093cd0 при смене радиуса — то же. Порт после кадра сверяет глаза людей в порядке кадра (cManList::Do — menOfFrame) с
// поставленными (core/fog.ts fogSync): у кого сменились клетка/радиус/«на карте»/сторона — снять и поставить. Радиус — как
// Man_UpdateVision (min(обзор, CAP_VISION), в лесу ·VRADIUS_PERCENT_IN_FOREST/100, не меньше 1) по клетке под человеком —
// тот же, что у вида (view/province/fog.ts manVision). След постройки — шов экономики SimContext.buildingMask.

import { FOG_BUILDING_VISION, fogCell, fogSync, manToCell, maskFromFlags, type GameState, type Man, type SimContext } from '../core/index.ts';
import { CAP_VISION } from './castes.gen.ts';
import { menOfFrame } from './grid.ts';

const FOREST = 3; // число: тип клетки «лес» — байт [0] = 3 (cProvince::Appear: +0xe8 = клетка == 3)
const PCT = 100; // число: проценты VRADIUS_PERCENT_IN_FOREST (Man_UpdateVision: /100)

function* frameOrder(p: Parameters<typeof menOfFrame>[0]): Generator<Man> { for (const x of menOfFrame(p)) yield x.man; }

/** Сверка живого тумана открытой провинции после кадра (CombatModule.fogFrame). */
export function fogFrame(s: GameState, province: number, ctx: SimContext): void {
  if (s.screen.kind !== 'province' || s.screen.province !== province) return;
  const t = ctx.terrain?.(province);
  if (!t) return;
  const g = s.save.game, p = g.realm.provinces.items[province], grid = { w: t.w, h: t.h };
  const radius = (m: Man): number => { // Man_UpdateVision 0x8093cd0
    let r = Math.min(m.visionBase, CAP_VISION);
    const c = manToCell(m.x, m.y);
    if (c.x >= 0 && c.y >= 0 && c.y < t.h && c.x < t.w + (c.y & 1) && t.flags[fogCell(grid, c.x, c.y)] === FOREST) {
      r = Math.max(1, Math.trunc((r * ctx.params.VRADIUS_PERCENT_IN_FOREST) / PCT));
    }
    return r;
  };
  p.fogLive = fogSync(p.fogLive, {
    province: p, grid, tribes: g.tribes, playerTribe: g.playerTribe, buildingVision: FOG_BUILDING_VISION, radius, eyes: p.magic?.fog,
    mask: ctx.buildingMask ?? (b => maskFromFlags(t.flags, grid, b)),
  }, s.screen.frames, frameOrder(p));
}
