// Бой строем — cFormationLeader::vslot17 0x80aef30 «FormationAttack», mechanics.md §5.5. Упрощённо (❓, список — в
// stages/8-combat/out/assumptions.md): осмотр строя (тип с прямоугольником, FUN_08065930) заменён перебором клеток прямоугольника
// (порядок обхода ❓, цены в квоте осмотра нет); распределение целей — по коду (FUN_080b0880 ближний, FUN_080b0440 дальний,
// FUN_080afdd0 жрецы — этап 88, насыщение FUN_080aee20, «достаёт» FUN_080afc30).
// ✅ squad/fight: подчинённые дерутся в mode 4 (AttackPerson), командир — в охране.

import { IS_LEADER_CASTE, type Man } from '../core/index.ts';
import { adjacent, chase, face, facing, hostile, inShotRange, isFormationLeader, isMelee, isShooter, shotRange, startAttack, takeMeleeHit, targetOf, attackTargetOf } from './fight.ts';
import { setAttackCooldown } from './formulas.ts';
import { dirTo } from './grid.ts';
import { isAlive } from './fighter.ts';
import { isFighter } from './formulas.ts';
import { FLAGS, clearFormFound, dropFormLook, formFound, foundOf, postFollowLook, postFormLook, seeNow, takeFormReady, takeReady } from './look.ts';
import { MODE, fightOf, liveOf, provLive } from './live.ts';
import { fighterFor, setDoing, type MoveCtx } from './move.ts';
import { formPos, groupOf } from './squad.ts';
import { manAt, step } from './grid.ts';
import { clearRangeAttacker } from './refs.ts';
import { CMD_CAST, probeRange } from './cast.ts';

const FORM_LOOK_DELAY = 0x14; // число: задержка осмотра строя, кадров (FUN_08065930 из vslot17; после vslot16 — 0)
const RECT = 13, RECT_PAD = 3, RECT_PLAYER = 6; // число: DAT_084c89fd = 13 — рамка вокруг командира, +3 — вокруг мест; радиус строя игрока в Move/Attack — +6
const NO_SPHERE = 5, SPHERE_NATURE = 3, MIN_RANGE = 2; // число: sphere 3 — Природа: жрец строя сам не колдует (0x80afdd0); sphere 5 — не жрец; дальность «достаёт» не меньше 2 (FUN_080afc30)
const CMD_SIT = 0x12, CMD_ATTACK = 7; // число: userCmd 0x12 — «сесть» (FUN_080a9030), 7 — атаковать (FUN_080a8be0)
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
  mv.form270 = false; mv.formAttack = 0; mv.formBusy = false; mv.form212 = true;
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
  let found: Enemy[] = []; // список врагов этого вызова (DAT_085a4d80; ClearManArrays чистит его в конце вызова)
  if (takeFormReady(leader)) {
    // FUN_080af3d0: подчинённые (живые, по порядку) и их текущая цель (DAT_085a4410): в бою (Follow/AttackPerson, status
    // 4…8) с целью, которую достаёт, — она; иначе «сесть» (FUN_080a9030)
    const infs = all.filter(m => isAlive(m));
    const tgt = new Map<Man, Man | null>();
    for (const m of infs) {
      tgt.set(m, null);
      const rt = liveOf(m).rt;
      if ((rt.mode !== MODE.follow && rt.mode !== MODE.attack) || rt.status < 4 || rt.status > 8) continue; // число: статусы атаки 4…8
      const t = attackTargetOf(c, m);
      if (t && reaches(c, leader, m, t)) tgt.set(m, t);
      else liveOf(m).mv.userCmd = { cmd: CMD_SIT, flag: true }; // FUN_080a9030: userCmd := 0x12
    }
    const target = attackTargetOf(c, leader);
    const enemies: Enemy[] = found = enemiesFound(c, leader).map(e => ({ man: e.man, sum: 0, melee: 0, limit: SAT_K * strength(e.man) * (e.target && e.man === target ? 2 : 1) })); // число: ×2 — цель приказа командира
    const add = (e: Enemy, m: Man) => { e.sum += strength(m); if (!isShooter(m) && isMelee(m)) e.melee++; }; // FUN_080aedb0
    for (const e of enemies) for (const m of infs) if (tgt.get(m) === e.man) add(e, m);
    const sat = (e: Enemy, melee: boolean) => e.sum >= e.limit || (melee && e.melee > SAT_MELEE); // FUN_080aee20
    const give = (m: Man, e: Enemy) => { tgt.set(m, e.man); add(e, m); };
    const pure = (m: Man) => isMelee(m) && !isShooter(m);
    const d2 = (ax: number, ay: number, b: Man) => (ax - b.x) ** 2 + (((ay - b.y) ** 2) >> 2); // число: dx² + dy²/4
    // FUN_080b0880, ч. 1: враг рядом с нашим не-ближним (стрелком) — ближайший свободный чистый ближний (по клетке), если
    // на этого врага ещё нет чистого ближнего (есть — следующий враг, 0x80b0b5b → 0x80b0e95). Свободного не нашлось — часть 1
    // кончается для всех оставшихся врагов: 0x80b0dd5 «best < 0» → 0x80b0eae, начало ч. 2 (не 0x80b0e95 — следующий враг)
    part1: for (const e of enemies) for (let d = 0; d < DIRS; d++) {
      const n = step(e.man.x, e.man.y, d), w = manAt(c.g, n.x, n.y);
      if (!w || c.leaderOf(w) !== leader || isMelee(w)) continue;
      if (!infs.some(m => pure(m) && tgt.get(m) === e.man)) {
        let best: Man | null = null, bm = 0;
        for (const m of infs) {
          if (tgt.get(m) || !pure(m) || !reaches(c, leader, m, e.man)) continue;
          const k = d2(m.x, m.y, e.man);
          if (!best || k < bm) { best = m; bm = k; }
        }
        if (!best) break part1; // 0x80b0dd9
        give(best, e);
      }
      break;
    }
    // ч. 2: каждому ненасыщенному врагу — один ближайший свободный ближний по месту строя (у стрелка — минус r²·4/9)
    for (const e of enemies) {
      if (sat(e, true)) continue;
      let best: Man | null = null, bm = 0;
      for (const m of infs) {
        if (tgt.get(m) || !isMelee(m) || !reaches(c, leader, m, e.man)) continue;
        const p = formPos(c, m);
        let k = d2(p.x, p.y, e.man);
        if (isShooter(m)) { const r = shotRange(c, m) & 0xff; k -= Math.trunc((r * r * RANGE_K) / RANGE_D); } // число: байт
        if (!best || k < bm) { best = m; bm = k; }
      }
      if (best) give(best, e);
    }
    // FUN_080b0440: врагу, пока не насыщен, — ближайшие свободные стрелки (по клетке); свободных нет — сам командир, если он
    // стрелок без своего боя (attackState 0) и достаёт (0x80b0720…0x80b0832): target := враг, attackState := 1, счётчик пути 0.
    // Насыщение командир не добавляет. Кто: мушкетёр-командир 37, герои-лучники 34, 35 📖
    for (const e of enemies) {
      while (!sat(e, false)) {
        let best: Man | null = null, bm = 0;
        for (const m of infs) {
          if (tgt.get(m) || !isShooter(m) || !reaches(c, leader, m, e.man)) continue;
          const k = d2(m.x, m.y, e.man);
          if (!best || k < bm) { best = m; bm = k; }
        }
        if (best) { give(best, e); continue; }
        if (!mv.formAttack && isShooter(leader) && reaches(c, leader, leader, e.man)) { fightOf(leader).target = e.man.index; mv.formAttack = 1; mv.findRouteCounter = 0; }
        break; // второй проход оригинала по тому же врагу (0x80b083f) ничего не найдёт: attackState уже 1
      }
    }
    // FUN_080afdd0: жрецы по порядку отряда — сфера не 5 и не 3, цели ещё нет. Проба дальности R заклинания 1-й кнопки — у каждого,
    // даже если врагов нет (цель пробы — враг с номером самого жреца в отряде: так в коде). Враг: не насыщен, достаёт,
    // dx² + dy²/4 < ⌊4R²/9⌋ (ближе 2/3 дальности) по клетке; ближайший из тех, на кого ещё никто не назначен (FUN_080aee00:
    // сумма 0), нет таких — просто ближайший. Нет никого — конец для всех оставшихся жрецов (return, 0x80b0347) 📖
    for (let i = 0; i < infs.length; i++) {
      const m = infs[i];
      if (m.sphere === NO_SPHERE || m.sphere === SPHERE_NATURE || tgt.get(m)) continue;
      const R = probeRange(c, m, enemies[i]?.man.index ?? 0), lim = Math.floor((R * R * RANGE_K) / RANGE_D);
      let fresh: Enemy | null = null, fm = 0, any: Enemy | null = null, am = 0;
      for (const e of enemies) {
        if (sat(e, false) || !reaches(c, leader, m, e.man)) continue;
        const k = d2(m.x, m.y, e.man);
        if (k >= lim) continue;
        if (!any || k < am) { any = e; am = k; }
        if (e.sum === 0 && (!fresh || k < fm)) { fresh = e; fm = k; }
      }
      const e = fresh ?? any;
      if (!e) break;
      give(m, e);
    }
    mv.formBusy = [...tgt.values()].some(t => !!t) || !!mv.formAttack; // FUN_080b12a0: назначения или attackState командира
    if (mv.formBusy) {
      for (const m of infs) { // FUN_080b12f0: приказ «атаковать» (FUN_080a8be0, флаг 1; жрецу — «колдовать»), если не дерётся уже с этой целью
        const t = tgt.get(m);
        if (!t) continue;
        const rt = liveOf(m).rt;
        let issue = true;
        if (rt.mode === MODE.follow || rt.mode === MODE.attack || rt.mode === MODE.pickUp || rt.mode === MODE.cast) {
          if (!(rt.mode === MODE.attack && attackTargetOf(c, m) !== t))
            issue = rt.status >= 0xd && rt.status <= 0x10; // число: стоит / в ногу / идёт / собирается (проверка mode ≠ 6 тут всегда истинна)
        }
        if (!issue) continue;
        if (m.sphere === NO_SPHERE) liveOf(m).mv.userCmd = { cmd: CMD_ATTACK, man: t.index, flag: true };
        else if (!rt.stunTimer) liveOf(m).mv.userCmd = { cmd: CMD_CAST.man, man: t.index, flag: false }; // жрецу — CastAt FUN_080a90d0 (0x80b1509): оглушённому ничего
      }
    } else if (mv.form270) { // путь командира снят: Move — status 1, Patrol — 0xd
      mv.route = null; mv.routePos = 0; mv.routeLen = 0;
      if (lv.rt.mode === MODE.move) lv.rt.status = 1; else if (lv.rt.mode === MODE.patrol) lv.rt.status = 0xd; // число: status 1 — нужен путь, 0xd — стоит
      mv.findRouteCounter = 0;
    }
  }
  attackInFormation(c, leader, all, found);
  clearRangeAttacker(leader); clearFormFound(leader); // ClearManArrays FUN_080b2000
  // круг осмотра: рамка мест строя (bx…, bw…) и внешняя рамка ±R вокруг командира и ±(R + 3) вокруг мест
  let bx = leader.x, by = leader.y, bw = 0, bh = 0;
  let ox = leader.x - RECT, oy = leader.y - RECT, ow = 2 * RECT | 1, oh = 2 * RECT | 1; // число: 2R + 1
  if (IS_LEADER_CASTE[leader.caste]) for (const m of all) {
    const p = formPos(c, m), k = RECT + RECT_PAD;
    // сравнения — как в коде: первое у рамки мест знаковое, остальные беззнаковые (uint: отрицательное — «очень большое»)
    // ✅ c2 @1238 этапа 26: место строя левее края (x − 16 < 0) рамку осмотра не расширяет
    const u = (v: number) => v >>> 0;
    if (p.x < bx) { bw += bx - p.x; bx = p.x; } else if (u(bw + bx) < u(p.x)) bw = p.x - bx;
    if (p.y < by) { bh += by - p.y; by = p.y; } else if (u(bh + by) < u(p.y)) bh = p.y - by;
    if (u(p.x - k) < u(ox)) { ow += k + (ox - p.x); ox = p.x - k; } else if (u(ow + ox) < u(k + p.x)) ow = k + p.x - ox;
    if (u(p.y - k) < u(oy)) { oh += k + (oy - p.y); oy = p.y - k; } else if (u(oh + oy) < u(p.y + k)) oh = p.y + k - oy;
  }
  const rOuter = (ow + oh) >>> 2; // число: (ширина + высота рамки) / 4 — радиус круга осмотра (0x80af2c8)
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
    if (!mv.cmdFlag || rBox * rBox < dx * dx + ((dy * dy) >> 2)) { at = box; radius = rBox; } // число: dy²/4 — шаг y людей вдвое мельче
  }
  if (at && radius) postFormLook(pc, leader, at.x, at.y, radius, c.env, mv.form212 ? 0 : FORM_LOOK_DELAY);
  else dropFormLook(pc, leader);
  mv.form212 = false;
  return mv.formBusy ?? false;
}

const sat0 = (e: Enemy): boolean => e.sum >= e.limit; // FUN_080aee20(враг, 0)
const DOING_HIT = 4, DOING_SHOOT = 5, EV_HIT = 2, EV_SHOOT = 1, FOLLOW_LOOK = 10; // число: doing удара/выстрела, биты событий кадра, задержка осмотра цели

/** Man_AttackInFormation 0x80b1570 — свой бой строевого командира (attackState +0x274, цель +0x10d) 📖: цель пропала, в
 *  здании, мертва, не враг или командир не боец — 0. 0: все подчинённые заняты (нет в Rest и в Follow 0xd…0x10) — цель: в
 *  AttackPerson — враг из списка, равный цели приказа, в Move/Rest/Guard/Patrol — первый в списке; не насыщен — target, 1.
 *  1 (unk_270 := 1): рядом — повернуться, 2; в дальности стрелка — повернуться, 4; иначе осмотр нашёл другого — 0; следить
 *  (FUN_08065b30, 10) и догонять (FUN_080a0ae0), не вышло — 0. 2 — перезарядка, рядом и смотрит — удар (3); 3 — событие
 *  удара: Man_TakeMeleeHit, перезарядка; 4/5 — то же выстрелом. Иначе — 1. */
function attackInFormation(c: MoveCtx, leader: Man, members: readonly Man[], enemies: readonly Enemy[]): void {
  const lv = liveOf(leader), mv = lv.mv, rt = lv.rt, ft = fightOf(leader);
  const t = targetOf(c, leader);
  if (!t || t.building || !isAlive(t) || !hostile(c, leader, t) || (!isShooter(leader) && !isMelee(leader))) mv.formAttack = 0;
  switch (mv.formAttack ?? 0) {
    case 0: {
      const idle = members.some(m => { const r = liveOf(m).rt; return r.mode === MODE.rest || (r.mode === MODE.follow && r.status >= 0xd && r.status <= 0x10); }); // число: Follow 0xd…0x10
      if (idle) return;
      let i = -1;
      if (rt.mode === MODE.attack) { const a = attackTargetOf(c, leader); i = enemies.findIndex(e => e.man === a); if (i < 0) return; }
      else if (rt.mode === MODE.move || rt.mode === MODE.rest || rt.mode === MODE.guard || rt.mode === MODE.patrol) i = 0;
      else return;
      if (i >= enemies.length || sat0(enemies[i])) return;
      ft.target = enemies[i].man.index; mv.formAttack = 1; mv.findRouteCounter = 0;
      return;
    }
    case 1:
      mv.form270 = true;
      if (isMelee(leader) && adjacent(c, leader, t)) { if (face(leader, dirTo(leader, t!))) mv.formAttack = 2; return; } // число: attackState 2 — рядом, бить
      if (isShooter(leader) && inShotRange(c, leader, t)) { if (face(leader, dirTo(leader, t!))) mv.formAttack = 4; return; } // число: attackState 4 — в дальности, стрелять
      if (takeReady(leader) && foundOf(leader, i => c.g.byIndex.get(i) ?? null) !== t) { mv.formAttack = 0; return; }
      postFollowLook(provLive(c.p), leader, t, FOLLOW_LOOK);
      if (!chase(c, leader, t!.x, t!.y)) mv.formAttack = 0;
      return;
    case 2: // число: attackState 2/3 — удар
      if (rt.cooldown) return;
      if (adjacent(c, leader, t) && facing(leader, t!)) { mv.formAttack = 3; setDoing(c, leader, DOING_HIT); return; } // число: attackState 3 — событие удара
      break;
    case 3: // число: attackState 4 — выстрел
      if (!(ft.events & EV_HIT)) {
        if (adjacent(c, leader, t) && facing(leader, t!)) takeMeleeHit(c, t, leader);
        setAttackCooldown(fighterFor(c, leader), false, c.params);
      }
      break;
    case 4: // число: attackState 4/5
      if (rt.cooldown) return;
      if (inShotRange(c, leader, t)) { if (facing(leader, t!)) { mv.formAttack = 5; setDoing(c, leader, DOING_SHOOT); return; } } // число: attackState 5 — событие выстрела
      break;
    case 5: // число: attackState 5
      if (!(ft.events & EV_SHOOT)) { startAttack(c, leader, t); setAttackCooldown(fighterFor(c, leader), true, c.params); }
      break;
    default: return;
  }
  mv.formAttack = 1;
}
