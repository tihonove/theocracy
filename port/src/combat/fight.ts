// Бой человека в кадре провинции — mechanics.md §4.2–4.6 и разбор cMan.c (адреса у функций): осмотр vslot13, нападение
// BloodThirst (vslot14 0x809dd30), приказ «атаковать» (mode 4, cMan::Process 0x80a1ff0…), охрана (mode 7, 0x80a4a38…),
// ответ на удар (Man_TakeMeleeHit 0x8097860, Man_CanRetaliate 0x809d2b0, Man_Defend 0x809d3b0, Man_OnAttackedBy 0x80a6f00),
// события кадров анимации (Man_AttackStep 0x80a04b0), выстрел (Man_StartAttack 0x809ce60), смерть (FUN_080974d0).
// Тактического ИИ здесь нет (этап 11): люди без приказа — Rest/Guard + осмотр + ответный удар, как cMan без cBattleAI.
// Пометки: ✅ эталон / 📖 код / ❓ предположение.

import { removeFromSlots, rndScaled, IS_LEADER_CASTE, type Man } from '../core/index.ts';
import { GUARD_DEFAULT } from './castes.gen.ts';
import { meleeHit } from './damage.ts';
import { isAlive, isEnemyTribe, reveal, type Fighter } from './fighter.ts';
import { attackRange, combatOf, setAttackCooldown, updateSpeed } from './formulas.ts';
import { heroRange } from './heroes.ts';
import { dirTo, manAt, manDistance, NO_POS, removeFromGrid, step } from './grid.ts';
import { DOING, MODE, SELECTED, STATUS, fightOf, liveOf, provLive, selectedCount, type ManFight } from './live.ts';
import { FLAGS, MAXRAD, dropLook, foundOf, lookQueued, postEnemyLook, postFollowLook, postPrioLook, seeNow, serviceOne, takeReady } from './look.ts';
import { animOf, cellType, fighterFor, goToWork, requestRoute, setDoing, walkToTarget, type MoveCtx } from './move.ts';
import { clearRoute, dequeue, dropDest, inQueue } from './requests.ts';
import { launch } from './missiles.ts';
import { dropItems } from './drop.ts';
import { groupOf, removeFromTeam, unassignWork } from './squad.ts';
import { formationAttack, formReset } from './formation-fight.ts';
import { orderMove } from './orders.ts';
import { bloodThirstCast, bloodThirstCastEnd, guardAutoSpell, guardCast, guardCastEnd, lookAutoSpell, releaseSpell, spellEvent } from './cast.ts';

/** Статусы нападения (+0x108) 📖: 4…8 — AttackPerson/Guard (решить, готов к удару, бьёт, готов стрелять, стреляет),
 *  9/0xa/0xb — Man_Defend, 0x12…0x18 — BloodThirst (те же шаги), 0x19 — конец заклинания охраны. */
export const FST = {
  attack: 4, ready: 5, hit: 6, aim: 7, shoot: 8, defend: 9, defFace: 0xa, defHit: 0xb, stand: 0xd, // число: коды status (cMan +0x108)
  bt: 0x12, btReady: 0x13, btHit: 0x14, btAim: 0x15, btShoot: 0x16, btCast: 0x17, btEnd: 0x18, guardCast: 0x19, // число: коды status
} as const;
const DOING_HIT = 4, DOING_SHOOT = 5; // число: doing 4 — удар, 5 — выстрел
const EV_SHOOT = 1, EV_HIT = 2, EV_SPELL = 4, EV_SPELL_END = 8; // число: биты событий кадров анимации (.idx, столбец 3)
const RETREAT_N = 9, RETREAT_K = -4; // число: отскок не-бойца ближнего боя: trunc(9·Rnd − 4) по x и y (Man_TakeMeleeHit)
const ADJ_RADIUS = 2; // число: радиус проверки «рядом» FUN_0809cfe0 (FUN_08065bc0(…, 2, …))
const LOOK_DELAY = 10; // число: задержка осмотра, кадров (vslot13, охрана, BloodThirst)
const CHASE_MIN = 10, CHASE_K = 8, CHASE_FINE = 3; // число: FUN_080a0ae0: findRouteCounter := max(10, 8n) / max(10, 8n/3)
const WAIT_ROUTE = -1; // число: findRouteCounter 0xffff — ждёт ответа пути
const CMD_MOVE = 1; // число: userCmd 1 — идти в точку (FUN_080a85d0)
const GHOST = 10; // число: doing 10 — призрак
const VISION3 = 3; // число: радиус осмотра 3·обзор
const CASTE_DRAGONKILLER = 40; // число: каста Wonderbow — свой осмотр охраны FUN_08065d00 (тип 8): самый важный, а не ближайший

/** vslot18 «ближний бой» — классы с переопределением (cMan_Spearman, Jaguar, Shadow, Stonewarrior, Comm1, Cortes, Lovas,
 *  MainKnight, MoJaguar, Swordsman, Swordsman_Hero, Spearman_Hero; остальные — cMan::vslot18 0x80ad2a0 = 0) 📖. */
export const MELEE_CASTES: ReadonlySet<number> = new Set([1, 2, 3, 4, 10, 13, 17, 26, 29, 33, 34, 36]); // число: касты
export const isMelee = (m: Man): boolean => MELEE_CASTES.has(m.caste);
export const isShooter = (m: Man): boolean => combatOf(m.caste)?.shooter ?? false;
const CASTER_TIMER = 2; // число: vslot30 = 2 в таблице каст — cMan_ChPriest
export const isCaster = (m: Man): boolean => {
  const k = combatOf(m.caste)?.caster ?? 0;
  return k === CASTER_TIMER ? !(m.combat?.rt.convertTimer ?? 0) : k !== 0; // cMan_ChPriest::vslot30 0x82457d0: convertTimer == 0 (этап 9)
};
/** vslot36 «строевой командир» (cFormationLeader, +0x20c formationLeading) 📖 — строй: squad.ts, formation-fight.ts. */
export const isFormationLeader = (m: Man): boolean => IS_LEADER_CASTE[m.caste] && (m.formationLeading ?? 0) !== 0;

const byIdx = (c: MoveCtx, i: number): Man | null => (i ? c.g.byIndex.get(i) ?? null : null);
/** manByIndex[поле] с проверкой «призрак → поле := 0» (повторяется в cMan у каждого чтения цели) 📖. */
function ref(c: MoveCtx, ft: ManFight, key: 'target' | 'attackTarget'): Man | null {
  const t = byIdx(c, ft[key]);
  if (t && t.doing === GHOST) { ft[key] = 0; return null; }
  return t;
}
export const targetOf = (c: MoveCtx, m: Man): Man | null => ref(c, fightOf(m), 'target');
export const attackTargetOf = (c: MoveCtx, m: Man): Man | null => ref(c, fightOf(m), 'attackTarget');

/** «Враг» в проверках cMan: племя цели ≠ своё, отношение племени цели к своему ≠ 5, своё ≠ 9 📖. */
export const hostile = (c: MoveCtx, m: Man, t: Man): boolean => isEnemyTribe(t.tribe, m.tribe, c.env);

/** Поворот на 45° к направлению (BloodThirst, AttackPerson, Guard): (dir − нужное) & 7 = 0 — смотрит; 1…3 — dir − 1,
 *  4…7 — dir + 1; оглушённый не крутится 📖. Возврат: уже смотрит. */
export function face(m: Man, want: number): boolean {
  const diff = (m.dir - want) & 7; // число: & 7 — по модулю 8
  if (diff === 0) return true;
  if (!liveOf(m).rt.stunTimer) m.dir = (diff < 4 ? m.dir - 1 : m.dir + 1) & 7; // число: половина круга, & 7
  return false;
}
export const facing = (m: Man, t: Man): boolean => dirTo(m, t) === m.dir;

/** FUN_0809cfe0: цель жива и стоит в одной из 8 соседних клеток (обход 0…7), затем немедленная проверка «видна» (тип 6,
 *  радиус 2, флаги 0x50000) 📖. */
export function adjacent(c: MoveCtx, m: Man, t: Man | null): boolean {
  if (!t || !isAlive(t)) return false;
  for (let d = 0; d < 8; d++) { // число: 8 соседей
    const n = step(m.x, m.y, d);
    if (manAt(c.g, n.x, n.y) === t) return seeNow(provLive(c.p), m.x, m.y, ADJ_RADIUS, t, FLAGS.seen);
  }
  return false;
}

/** vslot12 — дальность выстрела касты (у Turmoth + HERO12_RANGE_MOD) 📖. */
export const shotRange = (c: MoveCtx, m: Man): number => heroRange(fighterFor(c, m), combatOf(m.caste)?.range ?? 0, c.params);

/** FUN_0809d180: цель не рядом и видна в min(vslot12, 3·обзор) 📖. */
export function inShotRange(c: MoveCtx, m: Man, t: Man | null): boolean {
  if (!t || adjacent(c, m, t)) return false;
  const v3 = liveOf(m).rt.vision * VISION3, r = shotRange(c, m);
  return seeNow(provLive(c.p), m.x, m.y, r < v3 ? r : v3, t, FLAGS.seen);
}

/** Man_GetAttackRange 0x80a6d20 (глобальная дальность без охраны — DAT_085a5870 = 60) 📖. */
export const engageRange = (c: MoveCtx, m: Man): number => attackRange(fighterFor(c, m), c.params, MAXRAD);

/** FUN_080a6e10: точки охраны нет (−1, −1) — да; иначе цель видна от точки охраны в радиусе Man_GetAttackRange 📖. */
function inGuardRange(c: MoveCtx, m: Man, t: Man): boolean {
  const mv = liveOf(m).mv;
  if (mv.guardX === -1 && mv.guardY === -1) return true;
  return seeNow(provLive(c.p), mv.guardX, mv.guardY, engageRange(c, m), t, FLAGS.seen);
}

/** FUN_080a0400 «надо охранять»: живой, не в строю строевого командира, (боец ближнего или дальнего боя, или жрец не
 *  сфер 3/5, или вампир 38/39) и в провинции враги (prov vslot43 hostilesPresent) 📖. */
export function needGuard(c: MoveCtx, m: Man): boolean {
  if (!isAlive(m)) return false;
  const l = c.leaderOf(m);
  if (!IS_LEADER_CASTE[m.caste] && l && isFormationLeader(l)) return false;
  if (!isShooter(m) && !isMelee(m) && (m.sphere === 5 || m.sphere === 3) && m.caste !== 38 && m.caste !== 39) return false; // число: сферы 5, 3; касты вампиров
  return provLive(c.p).battle?.hostiles ?? false;
}

// ------------------------------------------------------------------ путь к движущейся цели

/** FUN_080a0ae0 «идти к точке, которая двигается» 📖: таймер 0 или путь пуст и запроса нет — новый запрос к точке,
 *  таймер −1; пути нет — 1; пришёл ответ (таймер −1) — таймер max(10, 8n) (грубый) / max(10, ⌊8n/3⌋), n — шагов пути;
 *  дальше WalkToTarget; возврат «не дошёл». */
export function chase(c: MoveCtx, m: Man, x: number, y: number): boolean {
  const mv = liveOf(m).mv;
  const left = () => (mv.route ? mv.routePos + 1 : 0);
  if (mv.findRouteCounter === 0 || (left() === 0 && !inQueue(mv))) {
    dequeue(c.p, m, true);
    clearRoute(mv);
    requestRoute(c, m, { x, y });
    mv.findRouteCounter = WAIT_ROUTE;
  }
  const n = left();
  if (n === 0) return true;
  if (mv.findRouteCounter === WAIT_ROUTE) {
    mv.rsState = 3; // число: rsState 3 — готов
    const k = n * CHASE_K;
    mv.findRouteCounter = mv.rsCoarse === 1 ? (k > CHASE_MIN ? k : CHASE_MIN) : (Math.trunc(k / CHASE_FINE) < CHASE_MIN + 1 ? CHASE_MIN : Math.trunc(k / CHASE_FINE));
    mv.findRouteCounter = (mv.findRouteCounter << 16) >> 16; // число: short
  }
  return !walkToTarget(c, m);
}

// ------------------------------------------------------------------ удары

/** Man_OnAttackedBy 0x80a6f00 📖: attackers++; дальше — только если жертва и нападающий оба чисто ближние: жертва в охране
 *  с атакой (7/4) или в BloodThirst (0x12) переключается на нападающего, если её цель не рядом и нападающий виден в 3·обзор. */
export function onAttackedBy(c: MoveCtx, v: Man | null, a: Man): void {
  if (!v) return;
  const ft = fightOf(v), rt = liveOf(v).rt;
  ft.attackers++;
  if (isShooter(v) || !isMelee(v) || isShooter(a) || !isMelee(a)) return;
  const guard = rt.mode === MODE.guard && rt.status === FST.attack;
  if (!guard && rt.status !== FST.bt) return;
  const key = guard ? 'attackTarget' : 'target';
  const cur = ref(c, ft, key);
  if (cur === a) return;
  if (cur && isAlive(cur) && adjacent(c, v, cur)) return;
  if (!seeNow(provLive(c.p), v.x, v.y, rt.vision * VISION3, a, FLAGS.seen)) return;
  ft[key] = a.index;
  ft.targetX = a.x; ft.targetY = a.y;
  liveOf(v).mv.findRouteCounter = 0;
}

/** Man_CanRetaliate 0x809d2b0: нападающий жив, враг жертве, и клетка перед его лицом — жертва 📖. */
export function canRetaliate(c: MoveCtx, v: Man, a: Man | null): boolean {
  if (!a || !isAlive(a) || a.tribe === v.tribe || !isEnemyTribe(a.tribe, v.tribe, c.env)) return false;
  const n = step(a.x, a.y, a.dir);
  return manAt(c.g, n.x, n.y) === v;
}

/** Man_TakeMeleeHit 0x8097860: урон и опыт (damage.ts meleeHit), между ними — ответ на удар при guard on: жертва вне строя
 *  строевого командира, нападающий смотрит на неё, жертва не колдует (11/0x19): не-боец ближнего боя в Rest/Guard —
 *  отскок MoveTo(x + trunc(9·Rnd − 4), y + trunc(9·Rnd − 4)) (2 Rnd), боец ближнего боя — status 9, если сейчас идёт 📖. */
export function takeMeleeHit(c: MoveCtx, v: Man | null, a: Man): void {
  if (!v || !isAlive(v)) return;
  const r = meleeHit(fighterFor(c, v), fighterFor(c, a), c.env, c.world);
  if (r) c.emit?.({ type: 'manHit', province: c.province, attacker: a.index, victim: v.index, damage: r.damage, kind: 'melee', killed: r.killed, x: v.x, y: v.y });
  if (!GUARD_DEFAULT || !isAlive(v)) return;
  const l = c.leaderOf(v);
  if (!IS_LEADER_CASTE[v.caste] && l && isFormationLeader(l)) return;
  if (!canRetaliate(c, v, a)) return;
  const rt = liveOf(v).rt;
  if (rt.mode === MODE.cast && rt.status === FST.guardCast) return;
  if (!isMelee(v)) {
    if (rt.mode === MODE.rest || rt.mode === MODE.guard) {
      const dx = rndScaled(c.rng, RETREAT_N, RETREAT_K), dy = rndScaled(c.rng, RETREAT_N, RETREAT_K);
      orderMove(c, v, { x: v.x + dx, y: v.y + dy }, true, false); // FUN_080a85d0(…, 1, 0): командир отзывает и строевой отряд — на места у новой клетки ✅ hero @1735 (этап 88)
    }
  } else if (v.doing === DOING.walk) rt.status = FST.defend;
}

/** Man_StartAttack 0x809ce60: снаряд (vslot11 → ufoList), засвет 20; цель стоит в охране без дела с запросом в очереди —
 *  её осмотр исполняется сразу (FUN_08065f20) 📖. */
export function startAttack(c: MoveCtx, m: Man, t: Man | null): void {
  const target = t ?? attackTargetOf(c, m);
  launch(c, m, target);
  reveal(fighterFor(c, m));
  if (!target) return;
  const rt = liveOf(target).rt;
  if (rt.mode === MODE.guard && rt.status === FST.stand && lookQueued(provLive(c.p), target)) serviceOne(c.g, provLive(c.p), target);
}

/** Man_AttackStep 0x80a04b0 — события кадра анимации (до frame++): маска сработавших +0x123 (сброс на кадре 0); бит 2 —
 *  удар (0xb — по тому, кто перед лицом; 6 — по attackTarget; прочие — по target; если рядом и смотрит) и перезарядка
 *  ближнего (всегда); бит 1 — выстрел (0x16 — target, 8 — attackTarget, прочие — target) и перезарядка дальнего; бит 8 —
 *  Spell_Finish(currentSpell) (cast.ts, этап 9) 📖. */
export function attackStep(c: MoveCtx, m: Man): void {
  const lv = liveOf(m), mv = lv.mv, ft = fightOf(m);
  if (mv.frame >= mv.endFrame) return;
  if (mv.frame === 0) ft.events = 0;
  const anim = animEvents(m);
  let now = 0;
  for (const [f, b] of anim) if (f === mv.frame) now |= b;
  for (let bit = EV_SHOOT; bit <= EV_SPELL_END; bit <<= 1) {
    if ((ft.events & bit) || !(now & bit)) continue;
    if (bit === EV_HIT) {
      const st = lv.rt.status;
      if (st === FST.defHit) {
        const n = step(m.x, m.y, m.dir);
        const v = manAt(c.g, n.x, n.y);
        if (v) takeMeleeHit(c, v, m);
      } else {
        const t = st === FST.hit ? attackTargetOf(c, m) : targetOf(c, m);
        if (adjacent(c, m, t) && facing(m, t!)) takeMeleeHit(c, t, m);
      }
      setAttackCooldown(fighterFor(c, m), false, c.params);
    } else if (bit === EV_SHOOT) {
      const st = lv.rt.status;
      startAttack(c, m, st === FST.shoot ? attackTargetOf(c, m) : targetOf(c, m));
      setAttackCooldown(fighterFor(c, m), true, c.params);
    }
    else if (bit === EV_SPELL_END) spellEvent(c, m); // Spell_Finish(currentSpell) — этап 9; EV_SPELL (StartConc) в анимациях нет
  }
  ft.events |= now;
}
const animEvents = (m: Man): readonly (readonly [number, number])[] => animOf(m, m.doing)?.events ?? [];

// ------------------------------------------------------------------ Man_Defend, BloodThirst

/** Man_Defend 0x809d3b0 📖: 9 — тот, кто перед лицом, бьёт меня (CanRetaliate) → 0xa; иначе среди 8 соседей (0…7) такой
 *  есть → поворот dir + 1; никого → 0. 0xa — перед лицом бьющий: перезарядка 0 → 0xb, удар (doing 4); нет — 9. 0xb — конец
 *  удара: события «удар» не было — удар по тому, кто перед лицом; перезарядка; → 9. */
export function defend(c: MoveCtx, m: Man): boolean {
  const rt = liveOf(m).rt;
  const front = () => { const n = step(m.x, m.y, m.dir); return manAt(c.g, n.x, n.y); };
  if (rt.status === FST.defFace) {
    const f = front();
    if (f && canRetaliate(c, m, f)) {
      if (rt.cooldown === 0) { rt.status = FST.defHit; setDoing(c, m, DOING_HIT); }
      return true;
    }
    rt.status = FST.defend;
    return true;
  }
  if (rt.status === FST.defend) {
    if (canRetaliate(c, m, front())) { rt.status = FST.defFace; return true; }
    let found = false;
    for (let d = 0; d < 8 && !found; d++) { const n = step(m.x, m.y, d); const w = manAt(c.g, n.x, n.y); if (w && canRetaliate(c, m, w)) found = true; } // число: 8 соседей
    if (!found) return false;
    if (!rt.stunTimer) m.dir = (m.dir + 1) & 7; // число: & 7
    return true;
  }
  // 0xb
  if (!(fightOf(m).events & EV_HIT)) {
    const f = front();
    if (f) takeMeleeHit(c, f, m);
    setAttackCooldown(fighterFor(c, m), false, c.params);
  }
  rt.status = FST.defend;
  return true;
}

/** cMan::BloodThirst vslot14 0x809dd30 📖 (без заклинаний — этап 9). false — нападение кончилось (вызывающий ставит свой
 *  статус). */
export function bloodThirst(c: MoveCtx, m: Man): boolean {
  const lv = liveOf(m), rt = lv.rt, mv = lv.mv, ft = fightOf(m);
  const t = targetOf(c, m);
  if (!t || !isAlive(t) || !hostile(c, m, t)) { clearRoute(mv); dequeue(c.p, m); return false; }
  switch (rt.status) {
    case FST.bt: {
      if (m.building) return false;
      if (isCaster(m) && rt.cooldown) return true;
      if (bloodThirstCast(c, m, t)) return true; // колдун с заклинанием, цель в GetRange (этап 9)
      if (isMelee(m) && adjacent(c, m, t)) { if (face(m, dirTo(m, t))) rt.status = FST.btReady; return true; }
      if (isShooter(m) && inShotRange(c, m, t)) { if (face(m, dirTo(m, t))) rt.status = FST.btAim; return true; }
      if (takeReady(m) && foundOf(m, i => byIdx(c, i)) === t) { ft.targetX = t.x; ft.targetY = t.y; }
      postFollowLook(provLive(c.p), m, t, LOOK_DELAY);
      return chase(c, m, ft.targetX, ft.targetY);
    }
    case FST.btReady:
      if (m.building) return false;
      if (rt.cooldown) return true;
      if (adjacent(c, m, t) && facing(m, t)) { rt.status = FST.btHit; setDoing(c, m, DOING_HIT); return true; }
      rt.status = FST.bt; return true;
    case FST.btHit:
      if (m.building) return false;
      if (!(ft.events & EV_HIT)) {
        if (adjacent(c, m, t) && facing(m, t)) takeMeleeHit(c, t, m);
        setAttackCooldown(fighterFor(c, m), false, c.params);
      }
      rt.status = FST.bt; return true;
    case FST.btAim:
      if (m.building) return false;
      if (rt.cooldown) return true;
      if (inShotRange(c, m, t) && facing(m, t)) { rt.status = FST.btShoot; setDoing(c, m, DOING_SHOOT); return true; }
      rt.status = FST.bt; return true;
    case FST.btShoot:
      if (m.building) return false;
      if (!(ft.events & EV_SHOOT)) { startAttack(c, m, targetOf(c, m)); setAttackCooldown(fighterFor(c, m), true, c.params); }
      rt.status = FST.bt; return true;
    case FST.btCast: // 0x17 конец заклинания: Spell_Finish, *_GUARD_DELAY (этап 9)
      bloodThirstCastEnd(c, m);
      return false;
    default: // 0x18
      return false;
  }
}

/** cMan::vslot13 0x809d910 — осмотр при ходьбе без флага команды: боец/стрелок/колдун; запрос готов и нашёл — target,
 *  status 0x12, findRouteCounter 0, targetX/Y, Man_OnAttackedBy(цель), путь снят; затем новый осмотр (игрок —
 *  FUN_08065710, остальные — FUN_08065590; задержка 10) 📖. Заклинание колдуна — этап 9. */
export function lookAround(c: MoveCtx, m: Man): void {
  if (!isMelee(m) && !isShooter(m) && !isCaster(m)) return;
  const lv = liveOf(m), ft = fightOf(m);
  if (takeReady(m)) {
    const f = foundOf(m, i => byIdx(c, i));
    if (f) {
      if (!lookAutoSpell(c, m, f)) return; // колдун: заклинание 1-й кнопки; маны нет — не нападает (этап 9)
      lv.rt.status = FST.bt;
      lv.mv.findRouteCounter = 0;
      ft.target = f.index; ft.targetX = f.x; ft.targetY = f.y;
      onAttackedBy(c, targetOf(c, m), m);
      dequeue(c.p, m, true);
      clearRoute(lv.mv);
    }
  }
  postEnemyLook(provLive(c.p), m, lv.rt.vision * VISION3, c.env, LOOK_DELAY);
}

// ------------------------------------------------------------------ режимы

/** Приказ «атаковать» — Man_CmdAttackPerson 0x80a9ce0 📖: уже атакует эту цель — ничего; иначе mode 4, status 4,
 *  attackTarget, targetX/Y, путь и цель-точка сняты, findRouteCounter 0, cmdFlag. */
export function cmdAttack(c: MoveCtx, m: Man, t: Man, flag: boolean): void {
  const lv = liveOf(m), rt = lv.rt, mv = lv.mv, ft = fightOf(m);
  if (rt.mode === MODE.attack && attackTargetOf(c, m) === t) return;
  rt.mode = MODE.attack; rt.status = FST.attack;
  ft.attackTarget = t.index; ft.targetX = t.x; ft.targetY = t.y;
  dropRoute(mv); dequeue(c.p, m, true);
  mv.findRouteCounter = 0; mv.cmdFlag = flag;
  formReset(c, m); // Man_CmdAttackPerson 0x80a9ce0: строевому — vslot16
}
/** FUN_0809c5e0: стереть путь, rsDir 8, цель-точка (−1, −1), цель-здание 0 📖. */
export function dropRoute(mv: ReturnType<typeof liveOf>['mv']): void { dropDest(mv); }

/** Ветка mode 4 AttackPerson (cMan::Process) 📖. После ветки без явного выхода — status 4. */
export function attackPerson(c: MoveCtx, m: Man): void {
  const lv = liveOf(m), rt = lv.rt, ft = fightOf(m);
  const t = attackTargetOf(c, m);
  if (!t || t.building || !isAlive(t) || !hostile(c, m, t)) { goToWork(c, m); return; }
  // не стрелок и не боец ближнего боя — дальше только строевой командир командирской касты С подчинёнными (vtable +0x98,
  // FUN_080acb10, +0x10 не пуст — 0x80a20ed…0x80a211d), иначе Man_GoToWork 📖 (этап 77: «с подчинёнными» не проверялось)
  if (!isShooter(m) && !isMelee(m) && !(isFormationLeader(m) && (groupOf(c, m)?.members.length ?? 0) > 0)) { goToWork(c, m); return; }
  switch (rt.status) {
    case FST.attack: {
      // строевой командир командирской касты с подчинёнными — без проверок «рядом» / «в дальности» сразу к осмотру, vslot17 и
      // погоне (0x80a2142 → LAB_080a22c8 📖): свой удар у него — Man_AttackInFormation (vslot17), не ветка AttackPerson
      const team = isFormationLeader(m) && (groupOf(c, m)?.members.length ?? 0) > 0;
      if (!team && isMelee(m) && adjacent(c, m, t)) { if (face(m, dirTo(m, t))) rt.status = FST.ready; return; }
      if (!team && isShooter(m) && inShotRange(c, m, t)) { if (face(m, dirTo(m, t))) rt.status = FST.aim; return; }
      if (takeReady(m) && foundOf(m, i => byIdx(c, i)) === t) { ft.targetX = t.x; ft.targetY = t.y; }
      postFollowLook(provLive(c.p), m, t, LOOK_DELAY);
      // строевой командир с подчинёнными: vslot17 (0x80a2411) вернул «есть назначения» — не догоняет
      if (team && formationAttack(c, m)) return;
      chase(c, m, ft.targetX, ft.targetY);
      return;
    }
    case FST.ready:
      if (rt.cooldown) return;
      if (adjacent(c, m, t) && facing(m, t)) { rt.status = FST.hit; setDoing(c, m, DOING_HIT); return; }
      break;
    case FST.hit:
      if (!(ft.events & EV_HIT)) {
        if (adjacent(c, m, t) && facing(m, t)) takeMeleeHit(c, t, m);
        setAttackCooldown(fighterFor(c, m), false, c.params);
      }
      break;
    case FST.aim:
      if (rt.cooldown) return;
      if (inShotRange(c, m, t)) { if (!facing(m, t)) break; rt.status = FST.shoot; setDoing(c, m, DOING_SHOOT); return; }
      break;
    case FST.shoot:
      if (!(ft.events & EV_SHOOT)) {
        if (inShotRange(c, m, t) && facing(m, t)) startAttack(c, m, attackTargetOf(c, m));
        setAttackCooldown(fighterFor(c, m), true, c.params);
      }
      break;
    case FST.defend: case FST.defFace: case FST.defHit:
      if (defend(c, m)) return;
      rt.status = FST.attack; lv.mv.findRouteCounter = 0; return;
    case FST.stand:
      if (speedOf(c, m) === 0) return;
      break;
    default:
      if (rt.status >= 0x11 && rt.status <= FST.btEnd) { // число: 0x11…0x18 — BloodThirst
        if (bloodThirst(c, m)) return;
        rt.status = FST.attack; lv.mv.findRouteCounter = 0; return;
      }
      return;
  }
  rt.status = FST.attack;
}

const speedOf = (c: MoveCtx, m: Man): number => updateSpeed(fighterFor(c, m), m.building ? null : cellType(c.g, m), c.params, runTarget(c, m));
/** Цель бега Man_UpdateSpeed: mode 4, status 4 — attackTarget и расстояние до неё (FUN_080add00) 📖. */
export function runTarget(c: MoveCtx, m: Man): { f: Fighter; cells: number } | undefined {
  const rt = liveOf(m).rt;
  if (rt.mode !== MODE.attack || rt.status !== FST.attack) return undefined;
  const t = attackTargetOf(c, m);
  return t ? { f: fighterFor(c, t), cells: manDistance(m, t) } : undefined;
}

/** Ветка mode 7 Guard (cMan::Process 0x80a4a38…) 📖. Охрана выключена (guard off) или «не надо охранять» — в простой. */
export function guard(c: MoveCtx, m: Man): void {
  const lv = liveOf(m), rt = lv.rt, mv = lv.mv, ft = fightOf(m);
  if (!GUARD_DEFAULT || !(c.hooks.needGuard ?? (x => needGuard(c, x)))(m)) { goToWork(c, m); return; }
  const tOk = (t: Man | null): t is Man => !!t && isAlive(t) && !t.building;
  switch (rt.status) {
    case FST.attack: {
      const t = attackTargetOf(c, m);
      if (tOk(t) && inGuardRange(c, m, t) && (!isCaster(m) || !!fightOf(m).spell) && !t.poisoned) {
        if (guardCast(c, m, t)) return; // колдун: цель в GetRange — заклинание (этап 9)
        if (isMelee(m) && adjacent(c, m, t)) {
          if (face(m, dirTo(m, t))) { rt.status = FST.ready; dropRoute(mv); }
          mv.findRouteCounter = 0; return;
        }
        if (isShooter(m) && inShotRange(c, m, t)) {
          if (face(m, dirTo(m, t))) { rt.status = FST.aim; dropRoute(mv); }
          mv.findRouteCounter = 0; return;
        }
        if (takeReady(m) && foundOf(m, i => byIdx(c, i)) === t) { ft.targetX = t.x; ft.targetY = t.y; }
        postFollowLook(provLive(c.p), m, t, LOOK_DELAY);
        if (!chase(c, m, ft.targetX, ft.targetY)) rt.status = FST.stand;
        return;
      }
      rt.status = FST.stand; return;
    }
    case FST.ready: {
      const t = attackTargetOf(c, m);
      if (!tOk(t)) { rt.status = FST.stand; return; }
      if (rt.cooldown) return;
      if (adjacent(c, m, t) && facing(m, t)) { rt.status = FST.hit; setDoing(c, m, DOING_HIT); return; }
      rt.status = FST.attack; return;
    }
    case FST.hit: {
      if (!(ft.events & EV_HIT)) {
        const t = attackTargetOf(c, m);
        if (adjacent(c, m, t) && facing(m, t!) && !t!.building) takeMeleeHit(c, t, m);
        setAttackCooldown(fighterFor(c, m), false, c.params);
      }
      rt.status = FST.attack; return;
    }
    case FST.aim: {
      const t = attackTargetOf(c, m);
      if (!tOk(t)) { rt.status = FST.stand; return; }
      if (rt.cooldown) return;
      if (!inShotRange(c, m, t) || !facing(m, t) || t.building) { rt.status = FST.attack; return; }
      rt.status = FST.shoot; setDoing(c, m, DOING_SHOOT); return;
    }
    case FST.shoot: {
      if (!(ft.events & EV_SHOOT)) {
        const t = attackTargetOf(c, m);
        if (inShotRange(c, m, t) && facing(m, t!) && !t!.building) startAttack(c, m, attackTargetOf(c, m));
        setAttackCooldown(fighterFor(c, m), true, c.params);
      }
      rt.status = FST.attack; return;
    }
    case FST.defend: case FST.defFace: case FST.defHit:
      if (!defend(c, m)) { rt.status = FST.stand; mv.findRouteCounter = 0; }
      return;
    case FST.stand: guardIdle(c, m); return;
    default:
      if (rt.status >= 0x11 && rt.status <= FST.btEnd) { if (!bloodThirst(c, m)) { rt.status = FST.stand; mv.findRouteCounter = 0; } } // число: 0x11…0x18
      else if (rt.status === FST.guardCast) guardCastEnd(c, m); // 0x19 — конец заклинания охраны (этап 9)
      return;
  }
}

/** Охрана без дела (Guard 0xd) 📖: скорость 0 — стоять; результат осмотра (готов, цель жива и в радиусе охраны) — атака
 *  (status 4, targetX/Y, Man_OnAttackedBy); иначе последний стрелок становится attackTarget (без атаки); новый осмотр
 *  (радиус Man_GetAttackRange, задержка 10); путь — к точке охраны (если ушёл) или по пути; таймер unk_17f = 0 и есть
 *  цель-точка — MoveTo туда. */
function guardIdle(c: MoveCtx, m: Man): void {
  const lv = liveOf(m), rt = lv.rt, mv = lv.mv, ft = fightOf(m), pc = provLive(c.p);
  if (speedOf(c, m) === 0) return;
  // строевой командир с подчинёнными: vslot17 (0x80a4a30), затем только таймер unk_17f (0x80a519e) 📖
  const team = isFormationLeader(m) && !!c.p.men[m.tribe]?.groups.some(g => g.leader === m && g.members.length);
  if (team) formationAttack(c, m);
  // колдун, выделенный один в своём племени (posFlags & 0x80, SelectedMen.count == 1 — 0x80a4a38…0x80a4a6e): тоже только
  // таймер — цель сам не ищет (игрок ведёт его) 📖 этап 27, ✅ записи sun3/sun5 (выделенный жрец не бьёт охраной)
  const skip = team || (isCaster(m) && (m.unkF8 & SELECTED) !== 0 && selectedCount(c.p, m.tribe) === 1);
  let go = false;
  if (!skip && (!isCaster(m) || rt.cooldown === 0)) {
    const f = foundOf(m, i => byIdx(c, i));
    ft.attackTarget = f?.index ?? 0;
    let decided = false;
    if (takeReady(m)) {
      const t = attackTargetOf(c, m);
      if (t && isAlive(t)) { go = inGuardRange(c, m, t); decided = true; }
    }
    if (!decided) {
      const s = byIdx(c, rt.shooter);
      if (s && s.doing === GHOST) rt.shooter = 0;
      else if (s && isAlive(s)) ft.attackTarget = s.index;
    }
  }
  if (go && !guardAutoSpell(c, m, attackTargetOf(c, m)!)) { go = false; rt.shooter = 0; } // колдун: нет маны — не нападает (этап 9)
  if (go) {
    const t = attackTargetOf(c, m)!;
    mv.findRouteCounter = 0; rt.status = FST.attack; ft.targetX = t.x; ft.targetY = t.y;
    onAttackedBy(c, t, m);
    return;
  }
  if (!skip) {
    (m.caste === CASTE_DRAGONKILLER ? postPrioLook : postEnemyLook)(pc, m, engageRange(c, m), c.env, LOOK_DELAY);
    if (!mv.route || mv.routePos + 1 === 0) {
      if ((mv.guardX !== -1 || mv.guardY !== -1) && (m.x !== mv.guardX || m.y !== mv.guardY) && !inQueue(mv))
        requestRoute(c, m, { x: mv.guardX, y: mv.guardY });
    } else walkToTarget(c, m);
  }
  if (mv.unk17f === 0) {
    if (mv.destBuilding) mv.userCmd = { cmd: 2, building: mv.destBuilding, flag: true }; // число: userCmd 2 — в здание
    else if (mv.destX !== -1 || mv.destY !== -1) mv.userCmd = { cmd: CMD_MOVE, x: mv.destX, y: mv.destY, flag: true };
  }
}

// ------------------------------------------------------------------ смерть

/** FUN_080974d0 (из Man_Die 0x8098980 и Man_RecalcStats при HP < 1) 📖: предметы падают (FUN_080a83b0: сначала 2-й,
 *  потом 1-й — cMitemObj рядом, drop.ts), подчинённый выходит из отряда (RemoveFromTeam), у командира — все подчинённые;
 *  attackers−− у цели охраны (7, не 0xd) и цели BloodThirst (0x12…0x16); цели сняты; в здании — сразу призрак; снять с
 *  работы (prov vslot 0xfc = cProvince::vslot61); запрос пути снят. Потери для порта — счётчик losses ❓ (у оригинала окно
 *  итогов считает живых «до» и «после», счётчика нет). Анимация смерти — cMan::Process. */
export function manDie(c: MoveCtx, m: Man): void {
  const lv = liveOf(m), rt = lv.rt, ft = fightOf(m);
  if (m.items.length) { c.emit?.({ type: 'itemsLost', province: c.province, man: m.index, items: m.items.length }); dropItems(c, m); }
  m.unkF8 &= ~SELECTED; // выделенный — из набора SelectedMen (prov vslot 0xc4, 0x80974d0+…; условие prov vslot 0xe0 не разобрано — stages/27-verify-magic/out/assumptions.md) — этап 27
  leaveSquad(c, m);
  releaseSpell(c, m); // FUN_080a6cc0(currentSpell, 1) — этап 9
  if (rt.mode === MODE.guard && rt.status !== FST.stand) { const t = attackTargetOf(c, m); if (t && isAlive(t) && fightOf(t).attackers) fightOf(t).attackers--; }
  if (rt.status >= FST.bt && rt.status <= FST.btShoot) { const t = targetOf(c, m); if (t && isAlive(t) && fightOf(t).attackers) fightOf(t).attackers--; }
  ft.attackTarget = 0; ft.target = 0;
  if (m.building) vaporize(c, m);
  const b = provLive(c.p).battle;
  if (b) { if (m.tribe === c.env.playerTribe) b.losses.player++; else if (m.tribe !== 9) b.losses.enemy++; } // число: племя 9 — предметы
  c.emit?.({ type: 'manDied', province: c.province, man: m.index, tribe: m.tribe });
  if (m.workBuilding) unassignWork(c, m);
  dequeue(c.p, m);
}

/** FUN_080a7870 RemoveFromTeam у подчинённого / у командира — каждого подчинённого (с головы списка) 📖. */
function leaveSquad(c: MoveCtx, m: Man): void {
  if (!IS_LEADER_CASTE[m.caste]) { removeFromTeam(c, m); return; }
  const g = groupOf(c, m);
  while (g && g.members.length) removeFromTeam(c, g.members[0]);
}

/** Man_Vaporize 0x80989c0: doing 10, убрать из сетки; осмотр снят ❓ (у оригинала запрос живёт до удаления объекта) 📖.
 *  В постройке — cProvince::vslot36 LeaveBuilding 0x81d2ca0 веткой doing 10: +0xfc := 2, +0x100 := постройка, места нет, слот
 *  постройки свободен (FUN_081b4220), +0xe9 := 0 📖 (этап 95). */
export function vaporize(c: MoveCtx, m: Man): void {
  m.doing = GHOST;
  removeFromGrid(c.g, m);
  dropLook(provLive(c.p), m);
  if (!m.building) return;
  const b = c.building(m.building);
  if (b && removeFromSlots(b, m.index) && b.menInside > 0) b.menInside--;
  m.voidPosReason = VOID_LEFT; m.unk100 = m.building; m.building = 0; m.x = NO_POS; m.y = NO_POS;
}
const VOID_LEFT = 2; // число: +0xfc «вышел из постройки» (vslot36)

/** Ссылки на людей (manRefs) — refs.ts (этап 26; экспорт — из index.ts). */
export { referenced } from './refs.ts';
