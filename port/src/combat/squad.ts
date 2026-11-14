// Отряд и строй — mechanics.md §5 (cMan.c 0x80a7470…0x80a7cf0, cFormationLeader.c, cProvince.c команды 0x29…0x33).
// Здесь — состав отряда (вступление Man_AddInferior, выход RemoveFromTeam), сетки строя и места, смерть. Пометки:
// ✅ эталон / 📖 код / ❓ предположение.

import { IS_LEADER_CASTE, type Man } from '../core/index.ts';
import { isAlive, recalc } from './fighter.ts';
import { liveOf, MODE } from './live.ts';
import { fighterFor, type MoveCtx } from './move.ts';

const CMD_STOP = 0xd; // число: userCmd 0xd — стоп (Man_CmdStop)
const ST_STEP = 0xe; // число: Follow, status 0xe — шаг в ногу с командиром

/** vslot 0xfc (cProvince::vslot61 0x81d41f0): работник снимается с работы (cBuilding::UnassignMan, workBuilding := 0) 📖. */
export function unassignWork(c: MoveCtx, m: Man): void {
  const b = c.building(m.workBuilding ?? 0);
  if (b && b.assignedMen[m.caste] > 0) b.assignedMen[m.caste]--;
  m.workBuilding = 0;
}

/** Man_Die 0x8098980: hp := 0, затем FUN_080974d0 (смерть — fight.ts manDie через env.die) 📖. */
export function kill(c: MoveCtx, m: Man): void {
  m.cur[0] = 0;
  c.env.die?.(fighterFor(c, m));
}

/** Отряд, где человек — командир (ManGroup) или null. */
export const groupOf = (c: MoveCtx, leader: Man) => c.p.men[leader.tribe]?.groups.find(g => g.leader === leader) ?? null;

/** Man_CmdStop(1) 📖: живому — приказ «стоп» (userCmd 0xd). */
export function cmdStop(m: Man): void { if (isAlive(m)) liveOf(m).mv.userCmd = { cmd: CMD_STOP, flag: true }; }

/** FUN_080a7870 RemoveFromTeam 📖: у строевого командира — свои клетки в 4 сетках := 0; leader := 0; в конец одиночек
 *  племени (FUN_08147b60); Man_CmdStop(1); Follow/0xe → Move/0; Man_RecalcStats (без процентов командира). */
export function removeFromTeam(c: MoveCtx, m: Man): void {
  if (IS_LEADER_CASTE[m.caste]) return;
  const leader = c.leaderOf(m);
  const l = c.p.men[m.tribe];
  const gr = leader ? groupOf(c, leader) : null;
  if (!leader || !l || !gr) return;
  clearPlaces(leader, m);
  gr.members.splice(gr.members.indexOf(m), 1);
  l.singles.push(m);
  c.relink?.();
  cmdStop(m);
  const rt = liveOf(m).rt;
  if (rt.mode === MODE.follow && rt.status === ST_STEP) { rt.mode = MODE.move; rt.status = 0; }
  if (isAlive(m)) recalc(fighterFor(c, m), c.env); // мёртвому пересчёт снова позвал бы смерть ❓ (у оригинала — Man_RecalcStats без смерти при hp 0)
}

const GRIDS = 4; // число: 4 сетки строя cFormationLeader
/** Обнулить клетки человека в сетках строя командира (FUN_0818fda0(сетка i, место +0x1be + 8i) := 0) 📖. */
export function clearPlaces(leader: Man, m: Man): void {
  const g = leader.grids;
  if (!g || !leader.formationLeading) return;
  for (let i = 0; i < GRIDS; i++) {
    const x = m.unk1be[2 * i], y = m.unk1be[2 * i + 1];
    if (x >= 0 && y >= 0 && x < g.w && y < g.h) g.cells[i][x + y * g.w] = 0;
  }
}
