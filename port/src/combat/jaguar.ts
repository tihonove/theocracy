// Ягуар cMan_Jaguar: хозяин +0x20c (cManREF) и FollowMaster — cMan_Jaguar::vslot52 0x823f5c0, зовётся cMan::Process перед
// Man_ProcessUserCommand (0x80a15a4) 📖; этап 41, кусок В (stages/41-verify-tails/out/part-v-refs-magic.md).
//  • в отряде (не командир, leader ≠ 0): дальше JAGUARMAXDISTANCE клеток (FUN_080add00) от командира и цель-точка не у
//    командира — FUN_080a85d0 (идти к командиру, флаг 0);
//  • одиночка: хозяин — призрак → ссылку отпустить; хозяина нет, он мёртв (hp ≤ 0), умирает (doing 2), призрак или в другой
//    провинции — дикий: ссылку отпустить, племя ≠ 8 → Man_SetTribe(8) (сеть — flag50 — нет); в постройке — «выйти»
//    (FUN_080a8b60(1)), иначе mode ≠ 7 — «охранять здесь» (FUN_080a8e50, userCmd 0xe); одиночная игра, status 0xd и игрок
//    его не видит (Man_IsVisibleToPlayer == 2) — Man_Die. Хозяин жив — дальше JAGUARMAXDISTANCE и цель-точка не у хозяина —
//    FUN_080a85d0 к хозяину.
// Хозяина пишет cSpell_Nature6::vslot8 0x8271750 (шов SpellBody.setMaster). В .tsg поле не пишется (конструктор из потока
// 0x823f500 обнуляет ссылку) — после Load ягуар без хозяина дичает 📖.

import { FOG_BUILDING_VISION, FOG_ON, IS_LEADER_CASTE, SIGHT_NONE, countFog, manSight, maskFromFlags, type Man } from '../core/index.ts';
import { transferMan } from './capture.ts';
import { manDistance } from './grid.ts';
import { DOING, MODE, STATUS, liveOf } from './live.ts';
import { goToWork, type MoveCtx } from './move.ts';
import { CMD } from './orders.ts';
import { kill } from './squad.ts';

export const C_JAGUAR = 2; // число: каста cMan_Jaguar
const WILD = 8; // число: племя диких (Man_SetTribe(this, 8))

declare module './live.ts' {
  interface ManCombat {
    /** cMan_Jaguar +0x20c masterIdx — хозяин (номер; cManREF). Этап 41. */
    master?: number;
  }
}

const byIdx = (c: MoveCtx, i: number): Man | null => (i ? c.g.byIndex.get(i) ?? null : null);

/** Хозяин ягуара (FUN_08240000): живой не-призрак — номер, иначе 0. */
export function setMaster(m: Man, master: Man | null): void {
  liveOf(m).master = master ? master.index : 0;
}

/** Man_IsVisibleToPlayer 0x8099a30 == 2: туман ядра (core/fog.ts countFog — тот же счёт, что у вида и М3) по карте боя. */
function unseen(c: MoveCtx, m: Man): boolean {
  const g = c.s.save.game, grid = { w: c.g.W, h: c.g.H };
  const vis = countFog({ province: c.p, grid, tribes: g.tribes, playerTribe: c.env.playerTribe, mask: b => maskFromFlags(c.g.map, grid, b),
    buildingVision: FOG_BUILDING_VISION, radius: x => liveOf(x).rt.vision, eyes: c.p.magic?.fog });
  const rt = liveOf(m).rt;
  return manSight(m, { hideTime: rt.hideTime, revealTime: rt.revealTime }, vis, g.tribes, c.env.playerTribe, FOG_ON) === SIGHT_NONE;
}

/** FUN_080a85d0 без подчинённых: UserCmd_Clear, userCmd 1 в клетку, флаг 0. */
const moveOrder = (m: Man, x: number, y: number) => { liveOf(m).mv.userCmd = { cmd: CMD.move, x, y, flag: false }; };

/** Идти к человеку `to`, если дальше JAGUARMAXDISTANCE и цель-точка не его клетка. */
function keepNear(c: MoveCtx, m: Man, to: Man): void {
  if (manDistance(m, to) <= c.params.JAGUARMAXDISTANCE) return;
  const mv = liveOf(m).mv;
  if (mv.destX === to.x && mv.destY === to.y) return;
  moveOrder(m, to.x, to.y);
}

/** cMan_Jaguar::vslot52 0x823f5c0 (FollowMaster). */
export function jaguarFollow(c: MoveCtx, m: Man): void {
  const leader = IS_LEADER_CASTE[m.caste] ? null : c.leaderOf(m);
  if (leader) { keepNear(c, m, leader); return; }
  const lv = liveOf(m);
  let master = byIdx(c, lv.master ?? 0);
  if (master && master.doing === DOING.ghost) { lv.master = 0; master = null; }
  if (!master || !(master.cur[0] > 0 && master.doing !== DOING.dying)) { wild(c, m); return; }
  keepNear(c, m, master);
}

function wild(c: MoveCtx, m: Man): void {
  const lv = liveOf(m);
  lv.master = 0;
  if (m.tribe !== WILD) { transferMan(c, m, WILD, false); goToWork(c, m); } // Man_SetTribe: vslot45(m, 8, 0) + Man_GoToWork
  if (m.building) { lv.mv.userCmd = { cmd: CMD.leave, flag: true }; return; } // FUN_080a8b60(this, 1)
  if (lv.rt.mode !== MODE.guard) lv.mv.userCmd = { cmd: CMD.guardHere, flag: false }; // FUN_080a8e50(this, 1): UserCmd_Clear (флаг 0), 0xe
  if (lv.rt.status !== STATUS.stand) return;
  if (unseen(c, m)) kill(c, m); // Man_Die
}
