// Бой строем — cFormationLeader::vslot17 0x80aef30 «FormationAttack», mechanics.md §5.5. Упрощённо (❓, список — в
// stages/8-combat/out/assumptions.md): осмотр строя (тип с прямоугольником, FUN_08065930) заменён перебором клеток прямоугольника
// (порядок обхода ❓, цены в квоте осмотра нет), заклинания жрецов (FUN_080afdd0) и свой удар командира (Man_AttackInFormation
// 0x80b1570) не делаются; распределение целей — по коду (FUN_080b0880 ближний, FUN_080b0440 дальний, насыщение FUN_080aee20,
// «достаёт» FUN_080afc30). ✅ squad/fight: подчинённые дерутся в mode 4 (AttackPerson), командир — в охране.

import { IS_LEADER_CASTE, type Man } from '../core/index.ts';
import { adjacent, cmdAttack, isFormationLeader, isMelee, isShooter, shotRange, attackTargetOf } from './fight.ts';
import { isAlive } from './fighter.ts';
import { isFighter } from './formulas.ts';
import { FLAGS, clearFormFound, dropFormLook, formFound, postFormLook, seeNow, takeFormReady } from './look.ts';
import { MODE, liveOf, provLive } from './live.ts';
import { fighterFor, type MoveCtx } from './move.ts';
import { formPos, groupOf } from './squad.ts';
import { manAt, onMap, step } from './grid.ts';
import { clearRangeAttacker } from './refs.ts';

const FORM_LOOK_DELAY = 0x14; // число: задержка осмотра строя, кадров (FUN_08065930 из vslot17; после vslot16 — 0)
const RECT = 13, RECT_PAD = 3, RECT_PLAYER = 6; // число: DAT_084c89fd = 13 — рамка вокруг командира, +3 — вокруг мест; радиус строя игрока в Move/Attack — +6
const NO_SPHERE = 5, MIN_RANGE = 2; // число: sphere 5 — не жрец; дальность «достаёт» не меньше 2 (FUN_080afc30)
const CMD_SIT = 0x12; // число: userCmd 0x12 — «сесть» (FUN_080a9030)
const MAX_ENEMIES = 99; // число: врагов в списке cEnemy не больше 99
const SAT_K = 6; // число: предел «силы» на врага — 6·(maxAtt + maxDef) (FUN_080aee20)
const SAT_MELEE = 4; // число: ближних на врага не больше 4 (насыщен, если > 4)
const RANGE_K = 4, RANGE_D = 9; // число: метрика ближнего: dx² + dy²/4 − range²·4/9 у стрелков (FUN_080b0880)
const DY_K = 4; // число: dy²/4 — шаг y людей вдвое мельче
const VISION3 = 3; // число: радиус 3·обзор
const DIRS = 8; // число: соседи

interface Enemy { man: Man; sum: number; melee: number; limit: number }
const strength = (m: Man): number => Math.max(1, m.max[2] + m.max[3]); // FUN_080aacf0: maxAtt + maxDef (≥ 1)

/** FUN_080afc30 «достаёт» 📖: стрелок (не ближний), уже рядом с видимой целью (FUN_0809cfe0), — нет; охрана командира
 *  (guardFlag командира) 0 — да; иначе цель видна от места строя (немедленная проверка FUN_08065bc0, флаги 0x50000) в
 *  радиусе: у обычного (sphere 5) max(vslot12, 2), у жреца — 3·обзор; не больше 3·обзор. */
function reaches(c: MoveCtx, leader: Man, m: Man, e: Man): boolean {
  if (!isMelee(m) && isShooter(m) && adjacent(c, m, e)) return false;
  if (liveOf(leader).rt.guardFlag === 0) return true;
  const p = formPos(c, m), v3 = liveOf(m).rt.vision * VISION3, r = shotRange(c, m);
  let u = m.sphere === NO_SPHERE ? (r > MIN_RANGE ? r : MIN_RANGE) : (r > v3 ? r : v3);
  if (v3 <= u) u = v3;
  return seeNow(provLive(c.p), p.x, p.y, u, e, FLAGS.seen);
}

/** cFormationLeader::vslot16 0x80aeef0 (из приказов идти/атаковать/охранять/патруль строевому командиру, vtbl+0x98): сброс
 *  строя — unk_270, unk_211 := 0, ClearManArrays, осмотр строя снят, unk_212 := 1 (следующий осмотр — без задержки) 📖. */
export function formReset(c: MoveCtx, m: Man): void {
  if (!isFormationLeader(m)) return;
  const mv = liveOf(m).mv;
  mv.form270 = false; mv.formBusy = false; mv.form212 = true;
  clearRangeAttacker(m); clearFormFound(m); dropFormLook(provLive(c.p), m);
}

/** Враги из набора осмотра строя и rangeAttacker (FUN_080af3d0, вторая часть) 📖: живые; у строя игрока (не сеть) — только
 *  бойцы (vslot 0x10), кроме цели приказа командира в AttackPerson; цель приказа командира (mode 4) — предел ×2; в mode 4 с
 *  флагом команды прочие не идут в список; не больше 99. */
function enemiesFound(c: MoveCtx, leader: Man): { man: Man; target: boolean }[] {
  const ids = [...formFound(leader)];
  const ra = liveOf(leader).rangeAttacker;
  if (ra) { const r = c.g.byIndex.get(ra); if (r && isAlive(r)) ids.push(ra); }
  const player = leader.tribe === c.env.playerTribe, lrt = liveOf(leader).rt, target = attackTargetOf(c, leader);
  const out: { man: Man; target: boolean }[] = [];
  for (const i of ids) {
    const w = c.g.byIndex.get(i);
    if (!w || !isAlive(w)) continue;
    if (player && !isFighter(fighterFor(c, w)) && (lrt.mode !== MODE.attack || w !== target)) continue;
    if (lrt.mode === MODE.attack) {
      if (w === target) out.push({ man: w, target: true });
      else if (!liveOf(leader).mv.cmdFlag) out.push({ man: w, target: false });
    } else out.push({ man: w, target: false });
    if (out.length > MAX_ENEMIES - 1) break;
  }
  return out;
}

/** vslot17 строевого командира с подчинёнными 0x80aef30 (каждый такт логики из cMan::Process в Move/Guard/Rest/
 *  AttackPerson/Patrol) 📖: готов осмотр строя (+0x22c) — списки (FUN_080af3d0: подчинённые в бою, чья цель не достаётся, —
 *  «сесть» FUN_080a9030), назначения, unk_211; затем ClearManArrays и новый осмотр строя (FUN_08065930, тип 5, задержка 20,
 *  после vslot16 — 0) по кругу вокруг строя: центр и радиус — по местам строя (0x80af0dd…0x80af352). Возврат — unk_211.
 *  ✅ трасса rndshim c2/B1 этапа 26 (запросы строя в очереди сервера осмотра, цены шага 18). */
export function formationAttack(c: MoveCtx, leader: Man): boolean {
  const g = groupOf(c, leader);
  const all = g?.members ?? [];
  const lv = liveOf(leader), mv = lv.mv, pc = provLive(c.p);
  if (takeFormReady(leader)) {
    const members = all.filter(m => isAlive(m));
    const engaged = new Map<Man, Man>();
    for (const m of members) { // FUN_080af3d0: подчинённые в бою (Follow или AttackPerson, status 4…8)
      const rt = liveOf(m).rt;
      if ((rt.mode !== MODE.follow && rt.mode !== MODE.attack) || rt.status < 4 || rt.status > 8) continue; // число: статусы атаки 4…8
      const t = attackTargetOf(c, m);
      if (t && reaches(c, leader, m, t)) engaged.set(m, t);
      else liveOf(m).mv.userCmd = { cmd: CMD_SIT, flag: true }; // FUN_080a9030: userCmd := 0x12
    }
    const target = attackTargetOf(c, leader);
    const enemies: Enemy[] = enemiesFound(c, leader).map(e => ({ man: e.man, sum: 0, melee: 0, limit: SAT_K * strength(e.man) * (e.target && e.man === target ? 2 : 1) })); // число: ×2 — цель приказа командира
    const assigned = new Map<Man, Enemy>();
    const sat = (e: Enemy, melee: boolean) => e.sum >= e.limit || (melee && e.melee > SAT_MELEE);
    const give = (m: Man, e: Enemy) => { assigned.set(m, e); e.sum += strength(m); if (isMelee(m)) e.melee++; };
    for (const e of enemies) for (const [m, t] of engaged) if (t === e.man) give(m, e); // FUN_080aedb0: уже дерётся с этим врагом
    const free = (m: Man) => !assigned.has(m) && onMap(m);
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
    mv.formBusy = assigned.size > 0; // FUN_080b12a0 → unk_211
    if (mv.formBusy) { for (const [m, e] of assigned) if (attackTargetOf(c, m) !== e.man || liveOf(m).rt.mode !== MODE.attack) cmdAttack(c, m, e.man, true); } // FUN_080b12f0
    else if (mv.form270) { // путь командира снят: Move — status 1, Patrol — 0xd
      mv.route = null; mv.routePos = 0; mv.routeLen = 0;
      if (lv.rt.mode === MODE.move) lv.rt.status = 1; else if (lv.rt.mode === MODE.patrol) lv.rt.status = 0xd; // число: status 1 — нужен путь, 0xd — стоит
      mv.findRouteCounter = 0;
    }
  }
  // Man_AttackInFormation 0x80b1570 (свой удар командира) — не делается ❓
  clearRangeAttacker(leader); clearFormFound(leader); // ClearManArrays FUN_080b2000
  // круг осмотра: рамка мест строя (bx…, bw…) и внешняя рамка ±R вокруг командира и ±(R + 3) вокруг мест
  let bx = leader.x, by = leader.y, bw = 0, bh = 0;
  let ox = leader.x - RECT, oy = leader.y - RECT, ow = 2 * RECT | 1, oh = 2 * RECT | 1; // число: 2R + 1
  if (IS_LEADER_CASTE[leader.caste]) for (const m of all) {
    const p = formPos(c, m), k = RECT + RECT_PAD;
    if (p.x < bx) { bw += bx - p.x; bx = p.x; } else if (bw + bx < p.x) bw = p.x - bx;
    if (p.y < by) { bh += by - p.y; by = p.y; } else if (bh + by < p.y) bh = p.y - by;
    if (p.x - k < ox) { ow += k + (ox - p.x); ox = p.x - k; } else if (ow + ox < k + p.x) ow = k + p.x - ox;
    if (p.y - k < oy) { oh += k + (oy - p.y); oy = p.y - k; } else if (oh + oy < p.y + k) oh = p.y + k - oy;
  }
  const rOuter = (ow + oh) >>> 2;
  let rBox = Math.max(bh >>> 1, bw >>> 1);
  const mode = lv.rt.mode;
  rBox += mode === MODE.guard || mode === MODE.patrol || leader.tribe !== c.env.playerTribe ? RECT : RECT_PLAYER;
  const outer = { x: (ow >>> 1) + ox, y: (oh >>> 1) + oy }, box = { x: (bw >>> 1) + bx, y: (bh >>> 1) + by };
  let at: { x: number; y: number } | null = null, radius = 0;
  if (mv.formBusy) { at = outer; radius = rOuter; }
  else if (mode === MODE.attack) { at = box; radius = rBox; }
  else if (mode === MODE.rest || mode === MODE.guard || mode === MODE.patrol) { at = outer; radius = rOuter; }
  else if (mode === MODE.move) {
    const dx = mv.destX - box.x, dy = mv.destY - box.y;
    if (!mv.cmdFlag || rBox * rBox < dx * dx + ((dy * dy) >> 2)) { at = box; radius = rBox; }
  }
  if (at && radius) postFormLook(pc, leader, at.x, at.y, radius, c.env, mv.form212 ? 0 : FORM_LOOK_DELAY);
  else dropFormLook(pc, leader);
  mv.form212 = false;
  return mv.formBusy ?? false;
}
