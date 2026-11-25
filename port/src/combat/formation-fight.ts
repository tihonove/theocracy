// Бой строем — cFormationLeader::vslot17 0x80aef30 «FormationAttack», mechanics.md §5.5. Упрощённо (❓, список — в
// stages/8-combat/out/assumptions.md): осмотр строя (тип с прямоугольником, FUN_08065930) заменён перебором клеток прямоугольника
// (порядок обхода ❓, цены в квоте осмотра нет), заклинания жрецов (FUN_080afdd0) и свой удар командира (Man_AttackInFormation
// 0x80b1570) не делаются; распределение целей — по коду (FUN_080b0880 ближний, FUN_080b0440 дальний, насыщение FUN_080aee20,
// «достаёт» FUN_080afc30). ✅ squad/fight: подчинённые дерутся в mode 4 (AttackPerson), командир — в охране.

import type { Man } from '../core/index.ts';
import { cmdAttack, hostile, isMelee, isShooter, shotRange, attackTargetOf } from './fight.ts';
import { isAlive } from './fighter.ts';
import { FLAGS, seeNow, tribeMask } from './look.ts';
import { MODE, liveOf, provLive } from './live.ts';
import type { MoveCtx } from './move.ts';
import { formPos, groupOf } from './squad.ts';
import { manAt, onMap, step } from './grid.ts';
import { clearRangeAttacker } from './refs.ts';

const LOOK_DELAY = 20; // число: задержка осмотра строя, кадров (FUN_08065930 из vslot17)
const RECT = 13, RECT_MEMBER = 16; // число: прямоугольник осмотра — ±DAT_084c89fd (13) у командира, ±(13 + 3) у мест подчинённых
const MAX_ENEMIES = 99; // число: врагов в списке cEnemy не больше 99
const SAT_K = 6; // число: предел «силы» на врага — 6·(maxAtt + maxDef) (FUN_080aee20)
const SAT_MELEE = 4; // число: ближних на врага не больше 4 (насыщен, если > 4)
const RANGE_K = 4, RANGE_D = 9; // число: метрика ближнего: dx² + dy²/4 − range²·4/9 у стрелков (FUN_080b0880)
const DY_K = 4; // число: dy²/4 — шаг y людей вдвое мельче
const VISION3 = 3; // число: радиус 3·обзор
const DIRS = 8; // число: соседи
const BIT_FIGHTER = 0x20000; // число: бит 17 tribeMask — боец

interface Enemy { man: Man; sum: number; melee: number; limit: number }
const strength = (m: Man): number => Math.max(1, m.max[2] + m.max[3]); // FUN_080aacf0: maxAtt + maxDef (≥ 1)

/** FUN_080afc30 «достаёт» 📖: стрелок (не ближний), уже в дальности, — нет ❓ (так в коде); guardFlag 0 — да; иначе цель видна
 *  от места строя в min(vslot12, 3·обзор). */
function reaches(c: MoveCtx, leader: Man, m: Man, e: Man): boolean {
  if (liveOf(m).rt.guardFlag === 0) return true;
  const p = formPos(c, m), v3 = liveOf(m).rt.vision * VISION3, r = shotRange(c, m);
  return seeNow(provLive(c.p), p.x, p.y, Math.min(r, v3), e, FLAGS.seen);
}

/** Враги в прямоугольнике строя (командир ±13, места подчинённых ±16): живые, враждебные, видимые; у строя игрока — только
 *  бойцы (бит 17) или цель приказа командира ❓ обход построчно. */
function enemiesAround(c: MoveCtx, leader: Man, members: Man[]): Man[] {
  let x0 = leader.x - RECT, x1 = leader.x + RECT, y0 = leader.y - RECT, y1 = leader.y + RECT;
  for (const m of members) { const p = formPos(c, m); x0 = Math.min(x0, p.x - RECT_MEMBER); x1 = Math.max(x1, p.x + RECT_MEMBER); y0 = Math.min(y0, p.y - RECT_MEMBER); y1 = Math.max(y1, p.y + RECT_MEMBER); }
  const player = leader.tribe === c.env.playerTribe, target = attackTargetOf(c, leader);
  const out: Man[] = [];
  for (let y = Math.max(0, y0); y <= Math.min(c.g.h - 1, y1) && out.length < MAX_ENEMIES; y++)
    for (let x = Math.max(0, x0); x <= Math.min(c.g.w - 1, x1) && out.length < MAX_ENEMIES; x++) {
      const w = manAt(c.g, x, y);
      if (!w || !isAlive(w) || !hostile(c, leader, w) || (tribeMask(w) & FLAGS.seen) !== FLAGS.seen) continue;
      if (player && w !== target && !(tribeMask(w) & BIT_FIGHTER)) continue;
      out.push(w);
    }
  return out;
}

/** vslot17 строевого командира с подчинёнными (каждый кадр из cMan::Process в Move/Guard/Rest/AttackPerson/Patrol) 📖 ❓.
 *  Возврат: есть назначения (в Move — командир не идёт). */
export function formationAttack(c: MoveCtx, leader: Man): boolean {
  clearRangeAttacker(leader); // ClearManArrays FUN_080b2000 (конец vslot17; в порте rangeAttacker до неё не читается) 📖
  const g = groupOf(c, leader);
  const members = (g?.members ?? []).filter(m => isAlive(m) && onMap(m));
  if (!members.length) return false;
  const mv = liveOf(leader).mv;
  mv.formLook = (mv.formLook ?? 0) - 1;
  if (mv.formLook > 0) return mv.formBusy ?? false;
  mv.formLook = LOOK_DELAY;
  const target = attackTargetOf(c, leader);
  const enemies: Enemy[] = enemiesAround(c, leader, members).map(e => ({ man: e, sum: 0, melee: 0, limit: SAT_K * strength(e) * (e === target ? 2 : 1) })); // число: ×2 — цель приказа командира
  const assigned = new Map<Man, Enemy>();
  const sat = (e: Enemy, melee: boolean) => e.sum >= e.limit || (melee && e.melee > SAT_MELEE);
  const give = (m: Man, e: Enemy) => { assigned.set(m, e); e.sum += strength(m); if (isMelee(m)) e.melee++; };
  for (const m of members) { // уже дерётся с живой целью, которую достаёт, — сохраняет
    const rt = liveOf(m).rt, t = attackTargetOf(c, m), e = enemies.find(x => x.man === t);
    if ((rt.mode === MODE.attack || rt.mode === MODE.follow) && rt.status >= 4 && rt.status <= 8 && e && reaches(c, leader, m, e.man)) give(m, e); // число: статусы атаки 4…8
  }
  const free = (m: Man) => !assigned.has(m);
  for (const e of enemies) for (let d = 0; d < DIRS; d++) { // ближний: свои ближние в 8 соседних клетках врага
    const n = step(e.man.x, e.man.y, d), w = manAt(c.g, n.x, n.y);
    if (w && members.includes(w) && free(w) && isMelee(w) && !sat(e, true)) give(w, e);
  }
  for (const e of enemies) { // ближний: ближайший свободный по месту строя
    while (!sat(e, true)) {
      let best: Man | null = null, bm = Infinity;
      for (const m of members) {
        if (!free(m) || !isMelee(m) || !reaches(c, leader, m, e.man)) continue;
        const p = formPos(c, m), dx = p.x - e.man.x, dy = p.y - e.man.y, r = isShooter(m) ? shotRange(c, m) : 0;
        const k = dx * dx + Math.trunc((dy * dy) / DY_K) - Math.trunc((r * r * RANGE_K) / RANGE_D);
        if (k < bm) { bm = k; best = m; }
      }
      if (!best) break;
      give(best, e);
    }
  }
  for (const e of enemies) { // дальний: ближайший свободный стрелок, который достаёт
    if (sat(e, false)) continue;
    let best: Man | null = null, bm = Infinity;
    for (const m of members) {
      if (!free(m) || !isShooter(m) || !reaches(c, leader, m, e.man)) continue;
      const p = formPos(c, m), k = (p.x - e.man.x) ** 2 + Math.trunc((p.y - e.man.y) ** 2 / DY_K); // число: квадраты расстояния
      if (k < bm) { bm = k; best = m; }
    }
    if (best) give(best, e);
  }
  for (const [m, e] of assigned) if (attackTargetOf(c, m) !== e.man || liveOf(m).rt.mode !== MODE.attack) cmdAttack(c, m, e.man, true); // FUN_080b12f0
  mv.formBusy = assigned.size > 0; // unk_211; нет назначений и unk_270 — сброс пути командира — не делается ❓
  return mv.formBusy;
}
