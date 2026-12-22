// Кадр открытой провинции в части людей — cProvince::Do FUN_081da420 (mechanics.md §1.1) и cMan::Process 0x80a0c60 (§4.1)
// в части движения. Порядок шагов кадра — каркасом; шаги боя (флаг боя, снаряды и заклинания, боевой ИИ, капитуляция,
// осмотр) — точки расширения куска Д (хуки MoveHooks и пометки «кусок Д» ниже). Пометки: ✅ / 📖 / ❓.

import { AI_TRIBES, IS_LEADER_CASTE, rndScaled, STEP_WAIT, type Building, type GameState, type Man, type Province, type SimContext, type StepArrive, type StepGoal } from '../core/index.ts';
import { battleFrame, battleLeaveEarly, surrenderFrame, type BattleHooks } from './battle.ts';
import { captureBuilding } from './capture.ts';
import { pickUp } from './pickup.ts';
import { formationAttack } from './formation-fight.ts';
import { follow, formPos, inPlace, teamArrived, teamReady } from './squad.ts';
import {
  attackPerson, attackStep, isFormationLeader, attackTargetOf, bloodThirst, defend, guard, hostile, lookAround, manDie, needGuard, runTarget, FST,
  targetOf, vaporize,
} from './fight.ts';
import { isEnemyTribe, REVEAL_FRAMES } from './fighter.ts';
import { updateVision } from './formulas.ts';
import { dirTo, freeCell, inFootprintOf, manAt, step } from './grid.ts';
import { itemsTick, type ItemWorld } from './items.ts';
import { FLAGS, lookAll, resetLooks, serviceLooks } from './look.ts';
import { ufoFrame } from './missiles.ts';
import { addLightning } from './lightning.ts';
import { freshDragons } from './dragon.ts';
import { bodyOf, castMode, chPriestLook, teleportMode } from './cast.ts';
import { C_JAGUAR, jaguarFollow } from './jaguar.ts';
import { CMD } from './orders.ts';
import { mayStay } from './stay.ts';
import { isFighter } from './formulas.ts';
import { isAlive, recalc, type CombatEnv, type Fighter } from './fighter.ts';
import { frameTick, hideTick, tireStep } from './formulas.ts';
import { chPriestTimer, heroRegen, isHero, regenTick, shadowRegen } from './heroes.ts';
import { gridFor, menOfFrame, onMap, removeFromGrid, type MenGrid } from './grid.ts';
import { DOING, MODE, STATUS, fightOf, liveOf, provLive, resetLive } from './live.ts';
import {
  animOf, animate, cellType, fidget, fighterFor, goToWork, needRoute, requestRoute, setDoing, speedNow, tryStep, walkToTarget, type MoveCtx, type MoveHooks,
} from './move.ts';
import { blindWander, orderMove, processUserCommand } from './orders.ts';
import { patrolMode } from './patrol.ts';
import { clearRoute, dequeue, inQueue, serviceQueue } from './requests.ts';

const BIT_VIS = 0x40000, BIT_CLEAN = 0x80000; // число: биты tribeMask 18 «виден», 19 «не отравлен»
const CHECKSUM_N = 1000001; // число: контрольная сумма сети — trunc(1000001·Rnd) (FUN_081d7770), 1 Rnd каждый кадр
const JOIN_NEAR = 30, JOIN_FAR = 10; // число: joinRetryCounter := 30 (командир в Rest/0xd), иначе 10 (cMan::Process Rest)
const CMD_SIT = 0x12; // число: userCmd 0x12 — «сесть» (FUN_080a9030 → FUN_080aa810: Rest/Follow, status 0x10)
const GATHER_K = 2; // число: смещение у командира trunc(Rnd·(2k+1) − k), k = 2√n (cMan::Process 0x80a46fc)
const MODE_LT_BUILDING = 2; // число: mode < 2 (Move, MoveToBuilding)

/** Среда боя для формул куска Б над состоянием партии (качество — Tribe.unkRect, отношения — Tribe.relation). */
export function envOf(s: GameState, ctx: SimContext): CombatEnv {
  const t = s.save.game.tribes;
  return {
    params: ctx.params, rng: ctx.rng, playerTribe: s.save.game.playerTribe,
    quality: i => t[i]?.unkRect ?? [100, 100, 100, 100], // число: качество по умолчанию 100 % ❓ (племя без записи)
    relation: (a, b) => t[a]?.relation[b] ?? 0,
  };
}

const bldOf = (p: Province) => (i: number): Building | null => p.buildings.find(b => b.index === i) ?? null;

/** Контекст шага на кадр. */
export function moveCtx(s: GameState, province: number, g: MenGrid, ctx: SimContext, hooks: MoveHooks = {}): MoveCtx {
  const p = s.save.game.realm.provinces.items[province];
  const leaders = new Map<Man, Man>();
  const relink = () => { leaders.clear(); for (const l of p.men) for (const gr of l.groups) for (const m of gr.members) leaders.set(m, gr.leader); };
  relink();
  const env: CombatEnv = envOf(s, ctx);
  const c: MoveCtx = { s, p, province, g, params: ctx.params, rng: ctx.rng, env, hooks, spells: ctx.spells, leaderOf: m => leaders.get(m) ?? null, relink,
    building: bldOf(p), frame: s.screen.kind === 'province' ? s.screen.frames : 0, emit: e => ctx.emit(e),
    aiRefs: ctx.aiRefs ? i => ctx.aiRefs!(s, province, i) : undefined, addMan: ctx.addMan ? (b, m) => ctx.addMan!(s, province, b, m) : undefined,
    leavingPos: ctx.leavingPos ? (b, m, push) => ctx.leavingPos!(s, province, b, m, push) : undefined, buildingMask: ctx.buildingMask,
    lamaUnload: ctx.lamaUnload, workerToWork: ctx.workerToWork ? m => ctx.workerToWork!(s, province, m) : undefined };
  c.hooks = { ...fightHooks(c), ...hooks };
  c.world = itemWorld(c);
  (env as { die?: CombatEnv['die'] }).die = f => manDie(c, f.man);
  return c;
}

/** Кем движет модуль боя: всеми, кроме работников, которых сейчас ведёт модуль экономики через шов stepToward (у них
 *  задан ключ цели goalKey) ❓ — у оригинала один автомат cMan, экономика — vslot52 в нём. Приказ (userCmd) ждёт — движет
 *  бой: Man_ProcessUserCommand 0x80a9260 у оригинала идёт в cMan::Process каждого человека; FUN_080aa7d0 → Man_GoToWork
 *  стирает цель (и ключ goalKey, dropDest) — дальше работника ведёт бой, пока приказ не кончится простоем (этап 20). */
export const driven = (m: Man): boolean => m.workBuilding === undefined || !m.combat?.mv.goalKey || !!m.combat.mv.userCmd;
/** Шов ядра manOrdered: человек исполняет приказ боя (приказ ждёт, или режим не Rest/Guard, или идёт шаг, удар, выстрел) —
 *  экономика его не водит (✅ h35 @1826: №9041, хозяин ягуаров в охране, доводит удар до конца — этап 88). У людей экономики (goalKey задан) — нет. */
export function ordered(m: Man): boolean {
  const lv = m.combat;
  if (!lv || lv.mv.goalKey) return false;
  return lv.mv.userCmd !== null || (lv.rt.mode !== MODE.rest && lv.rt.mode !== MODE.guard) || (m.doing !== DOING.stand && m.doing !== DOING.fidget);
}

/** Подчинённый в Rest/0xd (cMan::Process 0x80a3c86…0x80a3fb3) 📖: joinRetryCounter; при 0: строевой командир — не на
 *  месте строя → «сесть» (userCmd 0x12 → Rest/0x10), на месте — переминаться; нестроевой — dx² + dy² > n → то же, иначе
 *  переминаться; затем 30 (командир сам в Rest/0xd) или 10. */
function memberRest(c: MoveCtx, m: Man, leader: Man): void {
  const lv = liveOf(m);
  const counter = lv.mv;
  if (counter.joinRetry > 0) { counter.joinRetry--; return; }
  // Rest 0xd, счётчик 0, командир в постройке (FUN_080a2.. 0x80a3cd3: FUN_080bb2f0(leader +0xe9) ≠ 0) — сразу
  // Man_CmdToBuilding(постройка командира, 1, 1) 0x80a3d14, без «сесть» и проверки расстояния 📖 ✅ b10e (ламы идут в логово
  // по одной за кадр в порядке своих счётчиков); этап 47
  if (leader.building) counter.userCmd = { cmd: CMD.toBuilding, building: leader.building, flag: true };
  else if (leader.formationLeading) {
    if (!inPlace(c, m)) counter.userCmd = { cmd: CMD_SIT, flag: true }; else fidget(c, m);
  } else {
    const n = c.p.men[m.tribe]?.groups.find(g => g.leader === leader)?.members.length ?? 0;
    const dx = m.x - leader.x, dy = m.y - leader.y;
    if (dx * dx + dy * dy > n) counter.userCmd = { cmd: CMD_SIT, flag: true };
    else fidget(c, m);
  }
  const lr = liveOf(leader).rt;
  counter.joinRetry = lr.mode === MODE.rest && lr.status === STATUS.stand ? JOIN_NEAR : JOIN_FAR;
}

/** Rest 0x10 — куда собираться (cMan::Process 0x80a43..) 📖: строевой командир — место строя (GetFormPosOnMap); иначе точка
 *  у командира trunc(Rnd·(2k+1) − k) по x и y, k = ⌊2√n⌋ ❓ (у оригинала 2√n в x87 без округления); затем идти (0xf). */
function gather(c: MoveCtx, m: Man, leader: Man): void {
  const mv = liveOf(m).mv, lmv = liveOf(leader).mv, lmode = liveOf(leader).rt.mode;
  // командир идёт (mode 0, 0x80a4062…0x80a522c): к его цели — строевой: место строя при командире в его цели (FUN_080a79b0),
  // иначе сама цель; приказ FUN_080a85d0(this, место, 1, 1) — userCmd «идти» 📖, ✅ трасса B1 (кадр 24 → 25: Move/1)
  if (lmode === MODE.move) {
    const at = leader.formationLeading ? formPos(c, m, { x: lmv.destX, y: lmv.destY }) : { x: lmv.destX, y: lmv.destY };
    mv.userCmd = { cmd: CMD.move, x: at.x, y: at.y, flag: true };
    return;
  }
  if (lmode === MODE.toBuilding) { mv.userCmd = { cmd: CMD.toBuilding, building: lmv.destBuilding, flag: true }; return; } // Man_CmdToBuilding(цель командира) 0x80a51cd
  // Rest 0x10, командир в постройке (+0xe9 ≠ 0): тоже LAB_080a51cd — Man_CmdToBuilding(постройка командира) 📖 ✅ b10 (лама 321
  // погонщика в логове заняла место вышедшего полного за ≤ 2 с после входа); этап 47
  if (leader.building) { mv.userCmd = { cmd: CMD.toBuilding, building: leader.building, flag: true }; return; }
  if (leader.formationLeading) {
    const p = formPos(c, m);
    mv.destX = p.x; mv.destY = p.y;
  } else {
    const n = c.p.men[m.tribe]?.groups.find(g => g.leader === leader)?.members.length ?? 0;
    const k = Math.trunc(GATHER_K * Math.sqrt(n));
    mv.destX = leader.x + rndScaled(c.rng, 2 * k + 1, -k); // число: 2k + 1 вариантов
    mv.destY = leader.y + rndScaled(c.rng, 2 * k + 1, -k); // число: 2k + 1 вариантов
  }
  // 0x80a48e5: путь есть — status 0xf (идти); нет — запрос пути к dest FUN_0809c660(this, −1, −1) (0x80a6088), остаётся 0x10
  // и в следующий кадр место считается заново 📖, ✅ трасса c2/B1 (16 → 15 через кадр после приказа «сесть»; этап 26)
  if (mv.route && mv.routeLen) liveOf(m).rt.status = 0xf; // число: status 0xf — идёт к месту у командира
  else requestRoute(c, m, { x: mv.destX, y: mv.destY });
}

const ATTACKERS_PERIOD = 100; // число: attackers −1 раз в 100 кадров (VM_GetFrameCounter % 100)
const BIT_ALIVE_STEP = 0x14; // число: unk_122 := 20 при ходьбе
const STUCK_GUARD = 0x32; // число: unk_17f := 50 — «застрял» в охране (cMan::Process Move 0)
const DOING_DYING_ANIM = 2; // число: doing 2 — анимация смерти
const C_SHADOW = 3, C_CHPRIEST = 27; // число: касты cMan_Shadow, cMan_ChPriest (свои vslot52/53, этап 9)
const C_LAMA = 28; // число: каста cMan_Lama (0x1c), свой vslot52 0x8240240 (этап 48)
const C_MITEM = 5; // число: каста cMitemObj (предмет на земле)
const MITEM_LAST = 0x13; // число: cMitemObj::vslot53 0x8242a00 — «if (old == 0x13) +0x210 = 0»

/** cMitemObj::vslot53 0x8242a00 📖 (замечание 39): счётчик кадра предмета +0x210 (Man.mitem.unk; int, в порте — u32 тех же
 *  битов) +1; только если старое значение 19 — 0 (иначе просто +1, хоть и ≥ 20: кадр рисования — (uint) % 20). Вернёт 1 —
 *  cMan::Process (0x80a1164) на этом и кончается (у предмета нет ни анимации касты, ни автомата). */
export function mitemTick(m: Pick<Man, 'mitem'>): void {
  if (!m.mitem) return;
  const k = m.mitem.unk >>> 0;
  m.mitem.unk = k === MITEM_LAST ? 0 : (k + 1) >>> 0;
}

/** Таймеры живого (cMan::Process 0x80a0d00…0x80a12cf) 📖: усталость, невидимость (бит 18 «виден»), vslot53, яд (бит 19
 *  «не отравлен»), findRouteCounter, перезарядка, attackers (раз в 100 кадров), unk_17f, unk_122, слепота. */
function liveTick(c: MoveCtx, m: Man, frame: number): void {
  const lv = liveOf(m), mv = lv.mv, rt = lv.rt, ft = fightOf(m);
  const f = fighterFor(c, m);
  if (rt.blindTimer !== 0 && isAlive(m)) c.emit?.({ type: 'manBlind', province: c.province, man: m.index, timer: rt.blindTimer, x: m.x, y: m.y }); // этап 21: звук para.wav
  if (m.caste === C_MITEM) { mitemProcess(c, m, f); return; }
  frameTick(f, frame, m.building ? null : cellType(c.g, m), c.env, x => (isHero(x) ? heroRegen(x, c.env) // vslot53 по классу
    : x.man.caste === C_SHADOW ? shadowRegen(x, c.env) : x.man.caste === C_CHPRIEST ? chPriestTimer(x) : regenTick(x, c.env)));
  ft.visible = !(rt.hideTime !== 0 && rt.revealTime === 0);
  ft.clean = !m.poisoned;
  // tribeMask +0x1a0 — поле человека (пишется в .tsg): бит 18 «виден» и бит 19 (+0x1a2 & 8) «не отравлен» — cMan::Process
  // 0x80a1150…0x80a11b0 📖 ✅ c0.tsg эталона (0xF0001 у бойцов после провинции)
  m.unk1a0 = ((m.unk1a0 & ~(BIT_VIS | BIT_CLEAN)) | (ft.visible ? BIT_VIS : 0) | (ft.clean ? BIT_CLEAN : 0)) >>> 0;
  if (mv.findRouteCounter > 0) mv.findRouteCounter--;
  if (ft.attackers && (frame >>> 0) % ATTACKERS_PERIOD === 0) ft.attackers--;
  if (mv.unk17f) mv.unk17f--;
  if (m.doing === DOING.walk) mv.unk122 = BIT_ALIVE_STEP;
  else if (mv.unk122) mv.unk122--;
}

/** Предмет на земле (cMitemObj) в cMan::Process 📖: до vslot53 — как у всех (усталость +0x16a, невидимость +0xe0/+0xe4 — в
 *  лесу у касты 5 не прячется, бит 18 «виден» в +0x1a0, 0x80a1150), затем vslot53 = mitemTick (0x80a1164) вернул 1 — Process
 *  окончен (`if (cVar8) return true`, 0x80a1169): яда и бита 19 (+0x1a2 & 8), +0x1a4, findRouteCounter, перезарядки,
 *  attackers, +0x17f, +0x122, слепоты у предмета нет. */
function mitemProcess(c: MoveCtx, m: Man, f: Fighter): void {
  if (!isAlive(m)) return; // frameTick: только живой
  tireStep(f, c.env);
  hideTick(f, m.building ? null : cellType(c.g, m));
  const rt = liveOf(m).rt;
  fightOf(m).visible = !(rt.hideTime !== 0 && rt.revealTime === 0);
  m.unk1a0 = ((m.unk1a0 & ~BIT_VIS) | (fightOf(m).visible ? BIT_VIS : 0)) >>> 0;
  mitemTick(m);
}

/** Сброс целей (cMan::Process 0x80a15c3…0x80a1740) 📖: attackTarget (кроме mode 11) и target — призрак или уже не враг. */
function dropTargets(c: MoveCtx, m: Man): void {
  const ft = fightOf(m), rt = liveOf(m).rt;
  const at = attackTargetOf(c, m);
  if (at && rt.mode !== MODE.cast && !hostile(c, m, at)) ft.attackTarget = 0;
  const t = targetOf(c, m);
  if (t && !hostile(c, m, t)) ft.target = 0;
}

/** Конец логики кадра (0x80a6ac0) 📖: Man_UpdateVision; не в здании — у соседей другой стороны засвет 20 (cTribe::IsSameSide ❓
 *  = своё племя или союз). */
function epilogue(c: MoveCtx, m: Man): void {
  updateVision(fighterFor(c, m), true, onMap(m), c.params);
  if (m.building) return;
  for (let d = 0; d < 8; d++) { // число: 8 соседей
    const n = step(m.x, m.y, d), w = manAt(c.g, n.x, n.y);
    if (w && w.tribe !== m.tribe && isEnemyTribe(m.tribe, w.tribe, c.env)) liveOf(w).rt.revealTime = REVEAL_FRAMES;
  }
}

/** cMan::Process, человек в постройке (0x80a1740…0x80a1863, после Man_ProcessUserCommand, BlindWander и сброса целей) 📖, ✅
 *  c/hut-wait (этап 50, п. 10: солдат, вошедший в чужую хижину, выходит через кадр после конца анимации шага): vslot51 (у всех
 *  классов 0) не держит; подчинённый (не командирская каста) с командиром — остаться можно, только если командир в той же
 *  постройке или идёт в неё (mode 1, destBld +0x174); иначе и командир/одиночка — FUN_081b4140 «может ли остаться»
 *  (stay.ts mayStay). Нельзя — FUN_080a8b60(this, 1): приказ «выйти» (userCmd 5, флаг +0xad), исполнит Man_ProcessUserCommand
 *  в следующем кадре. Switch по mode не идёт. */
export function inBuilding(c: MoveCtx, m: Man): void {
  const b = c.building(m.building);
  if (!b) return;
  const leader = c.leaderOf(m);
  if (leader && !IS_LEADER_CASTE[m.caste]) {
    const lr = liveOf(leader);
    const withLeader = (leader.building !== 0 && leader.building === m.building)
      || (lr.rt.mode === MODE.toBuilding && lr.mv.destBuilding === m.building);
    if (!withLeader) { liveOf(m).mv.userCmd = { cmd: CMD.leave, flag: true }; return; }
  }
  if (!mayStay(b, m, isFighter(fighterFor(c, m)), !!provLive(c.p).battle?.hostiles)) liveOf(m).mv.userCmd = { cmd: CMD.leave, flag: true };
}

/** cMan::Process 0x80a0c60 📖 (mechanics.md §4.1). */
export function manProcess(c: MoveCtx, m: Man, frame: number): void {
  if (m.doing === DOING.ghost) return;
  const lv = liveOf(m), mv = lv.mv, rt = lv.rt;
  // этап 38 (строка 20): у оригинала один автомат cMan — findRouteCounter убывает каждый кадр у всех (cMan::Process). Работника,
  // которого вела экономика (stepToward догоняет счётчик по seenFrame), а теперь ведёт бой (приказ), догоняем за пропущенные
  // кадры: иначе вошедший в постройку держит «замёрзший» счётчик и приказ «выйти» (Man_ProcessUserCommand case 5: ждёт
  // findRouteCounter == 0) не исполняется — зажатый «−» находил того же ✅ эталон inside (4 внутри → 5 «−» → 0 внутри)
  if (mv.seenFrame >= 0 && c.frame !== undefined) { mv.findRouteCounter = Math.max(0, mv.findRouteCounter - Math.max(0, c.frame - mv.seenFrame - 1)); mv.seenFrame = c.frame; }
  if (isAlive(m)) liveTick(c, m, frame);
  if (m.caste === C_MITEM) return; // vslot53 предмета вернул 1 — cMan::Process окончен (mitemProcess в liveTick)
  if (m.items.length && c.world) itemsTick(fighterFor(c, m), c.env, c.world);
  if (!animate(c, m)) return;
  if (m.doing === DOING_DYING_ANIM) { vaporize(c, m); return; } // Man_Vaporize
  if (!isAlive(m)) { // hp ≤ 0: в здании — сразу призрак, иначе анимация смерти
    if (m.building) { vaporize(c, m); return; }
    setDoing(c, m, DOING.dying);
    return;
  }
  setDoing(c, m, DOING.stand);
  if (m.caste === C_CHPRIEST) chPriestLook(c, m); // vslot52 иезуита (база cMan::vslot52 0x80ac5b0 в бою не разобрана ❓)
  else if (m.caste === C_JAGUAR) jaguarFollow(c, m); // vslot52 ягуара — FollowMaster (этап 41; после Man_Die cMan::Process идёт дальше)
  else if (m.caste === C_LAMA) {
    // vslot52 ламы 0x8240240, начало: без командира (+0xc == 0; каста ламы не командирская) и не в простое (mode 6) —
    // Man_GoToWork(0): приказ «идти»/«в здание» гасится в следующем кадре, лама стоит (замечание 34, этап 66) 📖 ✅ x34
    if (!c.leaderOf(m) && rt.mode !== MODE.rest) goToWork(c, m);
    if (m.building) { // в постройке — сдать груз (этап 48, замечание 25) 📖 ✅ x25 store
      const b = c.building(m.building);
      if (b) c.lamaUnload?.(m, b);
    }
  }
  processUserCommand(c, m);
  blindWander(c, m); // Man_BlindWander, если ослеплён (0x80a15bd) — этап 27
  dropTargets(c, m);
  if (m.building) { inBuilding(c, m); return; } // в здании: режимы не идут — кроме приказа «выйти»
  const leader = c.leaderOf(m);
  // бой строем vslot17 (formation-fight.ts) — в ветках, где его зовёт cMan::Process: Move 0 и 1, AttackPerson 4, Guard 0xd,
  // Patrol 0 (у командира с подчинёнными; в Move 1 — у любого строевого) 📖 0x80a1960, 0x80a191f, 0x80a2411, 0x80a4a30, 0x80a60e6
  const team = isFormationLeader(m) && !!c.p.men[m.tribe]?.groups.find(g => g.leader === m)?.members.length;
  switch (rt.mode) {
    case MODE.move:
      if (rt.status === STATUS.walk) {
        const formBusy = team && formationAttack(c, m);
        if (!formBusy && walkToTarget(c, m)) goToWork(c, m);
        // vslot13 осмотр — только не у строевого командира с подчинёнными (0x80a1940…0x80a1986: у него vslot17 и шаг, без
        // осмотра) 📖, ✅ трасса c2/B1 этапа 26 (Comm1 с отрядом идёт без запроса осмотра: тип 10)
        if (!team && !mv.cmdFlag) lookAround(c, m); // 0x80a19a8: и после Man_GoToWork (дошёл) — vslot13 идёт ✅ B4 @96
        // 0x80a19be: проверка идёт после WalkToTarget без повторной проверки status — и когда WalkToTarget только что сдался
        // (status 1, «упёрся»): ✅ эталон oracle/one кадр 165 — у 760 +0x17f = 0 и status 1 в том же кадре, приказ заново
        // (подчинённым MoveTo с +0x17f = 20 в кадре 165); порт с проверкой status 0 опаздывал (этап 77)
        if (rt.mode === MODE.move && c.hooks.needGuard?.(m) && mv.unk17f === 0 && mv.cmdFlag) { // «застрял» — в охрану, цель-точка сохраняется
          // строевой командир (vtable +0x98) — не в охрану, а приказ заново: FUN_080a85d0(this, цель, флаг, без рекурсии)
          // 0x80a19ef → LAB_080a522c 📖; ✅ эталон oracle/one (этап 77, замечание 47): у 760, зажатого своими, +0x17f доходит
          // до 0 (кадры 165, 186) — userCmd 1, следующий кадр MoveTo (+0x17f = 20, +0x1a6 = 0), охраны нет
          if (isFormationLeader(m)) { orderMove(c, m, { x: mv.destX, y: mv.destY }, mv.cmdFlag, false); break; }
          const x = mv.destX, y = mv.destY;
          goToWork(c, m);
          mv.destX = x; mv.destY = y; mv.unk17f = STUCK_GUARD;
        }
      } else if (rt.status === STATUS.needRoute) {
        if (needRoute(c, m)) rt.status = STATUS.walk;
        if (isFormationLeader(m)) formationAttack(c, m); // 0x80a190b: строевой — vslot17 и без подчинённых
      } else if (rt.status === FST.defend || rt.status === FST.defFace || rt.status === FST.defHit) {
        if (!defend(c, m)) { rt.status = STATUS.needRoute; mv.findRouteCounter = 0; }
      } else if (rt.status === FST.stand) {
        if (speedNow(c, m) !== 0) rt.status = STATUS.walk;
      } else if (rt.status >= 0x11 && rt.status <= FST.btEnd) { // число: 0x11…0x18 — BloodThirst
        if (!bloodThirst(c, m)) { rt.status = STATUS.needRoute; mv.findRouteCounter = 0; }
      }
      break;
    case MODE.toBuilding:
      if (rt.status === STATUS.walkBld) {
        if (walkToTarget(c, m)) goToWork(c, m);
      } else if (rt.status === STATUS.needRouteBld) {
        if (needRoute(c, m)) rt.status = STATUS.walkBld;
      } else if (rt.status === FST.defend || rt.status === FST.defFace || rt.status === FST.defHit) {
        if (!defend(c, m)) { rt.status = STATUS.needRouteBld; mv.findRouteCounter = 0; }
      } else if (rt.status >= 0x11 && rt.status <= FST.btEnd) { // число: 0x11…0x18
        if (!bloodThirst(c, m)) { rt.status = STATUS.needRouteBld; mv.findRouteCounter = 0; }
      }
      break;
    case MODE.attack:
      attackPerson(c, m);
      break;
    case MODE.pickUp:
      pickUp(c, m);
      break;
    case MODE.rest:
      // cMan::Process Rest 0x80a2...: подчинённый (не командирская каста), командир в постройке, не лама (0x1c) и не ягуар (2) —
      // сразу LAB_080a51cd: Man_CmdToBuilding(постройка командира) = userCmd 2 📖, этап 47 (до этапа 47 подчинённый стоял)
      if (leader && leader.building && m.caste !== 28 && m.caste !== 2) { // число: лама, ягуар
        lv.mv.userCmd = { cmd: CMD.toBuilding, building: leader.building, flag: true };
        break;
      }
      if (c.hooks.needGuard?.(m)) { goToWork(c, m); break; }
      if (rt.status === STATUS.stand) {
        if (speedNow(c, m) === 0) break;
        if (leader) memberRest(c, m, leader); else fidget(c, m);
      } else if (rt.status === STATUS.gather) { if (leader) gather(c, m, leader); else rt.status = STATUS.stand; }
      else if (rt.status === 0xf) { // число: status 0xf — идёт к месту у командира
        // cMan::Process Rest case 0xf (0x80a4930…) 📖: подчинённый (не командирская каста, есть командир) — WalkToTarget
        // всегда (пути нет — «путь кончился, не дошёл»: Rest → 0x10, снять из очереди); дошёл или не подчинённый —
        // LAB_080a69b1 (Man_GoToWork). Этап 32 (кусок В, «Входящие» этапа 8): у порта было «пути нет — запросить путь,
        // оставаясь в 0xf» — после пустого обхода (FUN_08150570 нашёл путь длины 0) подчинённый не возвращался в 0x10 и
        // тратил ST, стоя (✅ teamfight: №1618 @1437 — у эталона 0x10, rsState 0).
        if (!leader || IS_LEADER_CASTE[m.caste]) goToWork(c, m);
        else if (walkToTarget(c, m)) goToWork(c, m);
      } else if (rt.status === FST.defend || rt.status === FST.defFace || rt.status === FST.defHit) {
        if (!defend(c, m)) { rt.status = STATUS.stand; mv.joinRetry = 0; }
      } else if (rt.status >= 0x11 && rt.status <= FST.btEnd) { rt.status = STATUS.stand; mv.joinRetry = 0; } // число: 0x11…0x18
      break;
    case MODE.guard:
      guard(c, m);
      break;
    case MODE.patrol: // mode 8 Patrol (этап 17, patrol.ts)
      patrolMode(c, m, () => team && formationAttack(c, m));
      break;
    case MODE.cast: // mode 11 Cast (этап 9, cast.ts)
      castMode(c, m);
      break;
    case MODE.teleport: // mode 9 Teleport (этап 9, cast.ts)
      teleportMode(c, m);
      break;
    case MODE.follow:
      follow(c, m, {
        setDoing: d => { setDoing(c, m, d); }, walk: () => walkToTarget(c, m), route: () => needRoute(c, m), speed: () => speedNow(c, m),
        defend: () => defend(c, m),
      });
      break;
  }
  epilogue(c, m);
}

/** Шов магии (SimContext.spellBody): люди провинции для заклинаний над кадром боя (cast.ts bodyOf); нет карты — null. */
export function spellBody(s: GameState, province: number, ctx: SimContext) {
  const g = gridFor(s, province, ctx.terrain);
  return g ? bodyOf(moveCtx(s, province, g, ctx)) : null;
}

/** Шов экономики (SimContext.stepToward): работник идёт к цели настоящим путём — запрос в очереди, WalkToTarget с
 *  поворотами, ожиданием и объездом; шагает сам модуль экономики. Возврат: направление шага, −1 — дошёл (точка), STEP_WAIT
 *  — стоять в этом кадре; null — карты нет (жадный шаг экономики). */
export function stepToward(s: GameState, province: number, m: Man, goal: StepGoal, ctx: SimContext, arrive?: StepArrive): number | null {
  const wait = STEP_WAIT;
  const g = gridFor(s, province, ctx.terrain);
  if (!g) return null;
  const c = moveCtx(s, province, g, ctx);
  const lv = liveOf(m), mv = lv.mv, rt = lv.rt;
  const now = s.screen.kind === 'province' ? s.screen.frames : 0;
  if (mv.seenFrame >= 0) mv.findRouteCounter = Math.max(0, mv.findRouteCounter - (now - mv.seenFrame));
  mv.seenFrame = now;
  const bld = 'building' in goal;
  const key = bld ? `b${goal.building}` : `${goal.x},${goal.y}`;
  // cWorker::vslot52 0x80b3000 📖: простой (mode 6, status 0xd) → Man_CmdToBuilding (mode 1) — цель выдаётся заново. Выданная
  // цель живёт в mode 1 (здание) / 0 (точка); mode 6 значит, что её сняли (Man_GoToWork → FUN_080aa400, напр. «стоп»: цель-точка
  // уже (−1, −1)) — выдать снова, а не искать путь к (−1, −1) в mode 6 (этап 20, combat-route-minus1)
  if (goal.order || mv.goalKey !== key || rt.mode === MODE.rest) {
    clearRoute(mv); dequeue(c.p, m, true);
    mv.goalKey = key; mv.rsDir = 8; mv.findRouteCounter = 0; // число: rsDir 8 — нет
    rt.mode = bld ? MODE.toBuilding : MODE.move;
    rt.status = bld ? STATUS.needRouteBld : STATUS.needRoute;
    mv.destBuilding = bld ? goal.building : 0;
    if (!bld) { mv.destX = goal.x; mv.destY = goal.y; }
  }
  const done = () => { mv.goalKey = ''; rt.mode = MODE.rest; rt.status = STATUS.stand; return -1; };
  if (!bld && m.x === mv.destX && m.y === mv.destY) return done();
  if (rt.status === STATUS.needRoute || rt.status === STATUS.needRouteBld || rt.status === STATUS.stand) {
    if (rt.status === STATUS.stand) rt.status = bld ? STATUS.needRouteBld : STATUS.needRoute;
    if (!needRoute(c, m)) return wait;
    // cMan::Process mode 1 status 3 (mode 0 status 1): путь пришёл — status 2 (0) и break; идти — со следующего кадра 📖, ✅ a/s3,
    // c/walk (этап 50, п. 13: status 3 → 2 через кадр, поворот — в кадре после)
    rt.status = bld ? STATUS.walkBld : STATUS.walk;
    return wait;
  }
  let dir = -1;
  // TryStep без переноса (шагает экономика): свободна или след цели — шаг; иначе обход у грубого пути. След цели при `arrive` —
  // решает экономика (FUN_0809c890: FUN_08250cd0 / FUN_08250d40 / vslot35); не вошёл — TryStep 0, упор (unk_164 + 1) 📖, ✅ a/s3
  // (этап 50, п. 13: 1634 коснулся склада 468 в кадре 66 — 1636 за ним сразу перезапросил путь, а не ждал)
  const b = bld ? c.building(goal.building) : null;
  const r = walkToTarget(c, m, x => {
    if (!tryStep(c, x, false)) return false;
    const n = step(x.x, x.y, x.dir);
    if (!arrive || !b || freeCell(c.g, n.x, n.y) || !inFootprintOf(c.g, b, n.x, n.y)) { dir = x.dir; return true; }
    if (arrive()) return true;
    // TryStep 0: коснулся (FUN_08250cd0 / FUN_08250d40) или не вошёл (vslot35 = 0) — Man_GoToWork (mode 6 status 0xd, цель стёрта)
    // ✅ a/s3 after.tsg (этап 50: 976, коснувшись склада, при выходе входит в 629 — цель нового приказа, не в 468). Ключ цели
    // остаётся: человека ведёт экономика (новый приказ — StepGoal.order)
    goToWork(c, x); mv.goalKey = key;
    return false;
  });
  if (dir >= 0) return dir;
  if (r && !bld) return done();
  return wait;
}

const QUOTA = 40000, QUOTA_MORE = 10000; // число: квота очередей пути и осмотра за кадр, добор (cProvince::Do 0x81daf4b…)

/** Шаг 18 cProvince::Do 📖: первым обслуживается тот, кто в прошлом кадре потратил меньше (осмотр — если его траты <
 *  трат пути); первый — квота 40000, второй — 40000 − потрачено, затем (одиночная игра) добор по 10000, пока вызов
 *  что-то сделал (у оригинала — ещё и пока с начала шага не прошло 30 000 мкс настенного времени; порт считает, что
 *  успевает: ✅ 11 записей B4x — число вызовов сервера осмотра в кадре (по убыванию задержек всех запросов очереди), цены
 *  DAT_0865aa84/88 и очередь — как у порта в каждом кадре до отскока лучника, обрезания по времени не было). Каждый вызов
 *  сервера осмотра уменьшает задержку всех запросов на 1 — поэтому второй в паре ускоряет осмотр. */
export function serviceFrame(c: MoveCtx): void {
  const pc = provLive(c.p);
  const look = (b: number) => serviceLooks(c.g, pc, b);
  const route = (b: number) => serviceQueue(c.g, c.p, c.building, b);
  if ((pc.lookSpent ?? 0) < (pc.routeSpent ?? 0)) {
    pc.lookSpent = look(QUOTA);
    if (QUOTA - pc.lookSpent < 1) pc.routeSpent = 0;
    else { pc.routeSpent = route(QUOTA - pc.lookSpent); for (let r = route(QUOTA_MORE); ; r = route(QUOTA_MORE)) { pc.routeSpent += r; if (!r) break; } }
  } else {
    pc.routeSpent = route(QUOTA);
    if (QUOTA - pc.routeSpent < 1) pc.lookSpent = 0;
    else { pc.lookSpent = look(QUOTA - pc.routeSpent); for (let r = look(QUOTA_MORE); ; r = look(QUOTA_MORE)) { pc.lookSpent += r; if (!r) break; } }
  }
}

/** Хуки кадра боя по умолчанию (настоящие правила): надо охранять, осмотр, события анимации, бег. */
export function fightHooks(c: MoveCtx): MoveHooks {
  return {
    needGuard: m => needGuard(c, m),
    capture: (m, b) => captureBuilding(c, m, b),
    teamReady: m => teamReady(c, m),
    teamArrived: m => teamArrived(c, m, x => goToWork(c, x, true)),
    followerToWork: m => goToWork(c, m, true),
    lookAround: m => lookAround(c, m),
    attackStep: m => attackStep(c, m),
    runTarget: m => runTarget(c, m),
  };
}

/** Мир предметов над сеткой (ItemWorld): клетка перед лицом, люди вокруг (спираль осмотра, живые и видимые), направление,
 *  стоп (Man_CmdStop — приказ 0xd) 📖 / ❓ (порядок «вокруг»). */
export function itemWorld(c: MoveCtx): ItemWorld {
  return {
    inFront: f => { const n = step(f.man.x, f.man.y, f.man.dir); const w = manAt(c.g, n.x, n.y); return w ? fighterFor(c, w) : null; },
    around: (f, r) => lookAll(c.g, f.man.x, f.man.y, r, FLAGS.seen).map(w => fighterFor(c, w)),
    dirTo: (a, b) => dirTo(a.man, b.man),
    stop: f => { liveOf(f.man).mv.userCmd = { cmd: CMD.stop, flag: true }; },
    lightning: (x, y) => addLightning(c, x, y),
  };
}

/** Man_PlaceOnMap 0x8095860 → Man_GoToWork: в провинции с врагами подчинённый нестроевого командира — в охране сразу с входа, а не
 *  когда откроются ворота Rest по фазе номера ✅ p26a: ягуары в mode 7 уже на кадре 0 (этап 88). Командиров и одиночек ведёт начало боя
 *  (battleFrame); `placed` — племена, которых ставит FUN_081ca040 (людей ИИ при боевом ИИ ставит он сам, по фазе ✅ h35). */
function enterGuard(c: MoveCtx, placed: (tribe: number) => boolean): void {
  for (const { man: m, tribe } of menOfFrame(c.p)) { // патрульный — в режим патруля и без врагов в провинции ✅ b-m2: свои отряды идут с входа
    if (placed(tribe) && onMap(m) && !m.building && (m.patrol[0] || (c.leaderOf(m) && needGuard(c, m)))) goToWork(c, m);
  }
}

/** Man_PlaceOnMap 0x8095860, конец: точка сбора (+0x1fe, i32 x, y; −1, −1 — нет; из .tsg) — «идти» туда (FUN_080a85d0(…, 0, 1): командир
 *  ведёт и подчинённых), точка снята ✅ p26a: №879 с отрядом → (65, 195) с входа (этап 88). */
export function goRally(c: MoveCtx, m: Man): void {
  const v = new DataView(Uint8Array.from(m.unk1fe).buffer), I32 = 4; // число: два i32
  if (v.byteLength < I32 + I32 || !onMap(m) || m.building) return;
  const at = { x: v.getInt32(0, true), y: v.getInt32(I32, true) };
  if (at.x === -1 && at.y === -1) return;
  orderMove(c, m, at, false, true);
  m.unk1fe = m.unk1fe.map(() => 0xff); // число: −1, −1 — точки нет
}

/** Кадр людей провинции (часть cProvince::Do) 📖. `hooks` — замена правил (тесты, лаборатория); `battle` — точки Д2. */
export function combatFrame(s: GameState, province: number, ctx: SimContext, hooks: MoveHooks = {}, battle: BattleHooks = {}): void {
  rndScaled(ctx.rng, CHECKSUM_N); // шаг 1: контрольная сумма сети — всегда, и в одиночной игре 📖
  const g = gridFor(s, province, ctx.terrain);
  if (!g) { ctx.economyMen?.(s, province); return; } // без карты боя нет — люди экономики как есть
  const c = moveCtx(s, province, g, ctx, hooks);
  const frame = s.screen.kind === 'province' ? s.screen.frames : 0;
  // Man_PlaceOnMap 0x8095860 при входе: живому — Man_RecalcStats: в сохранении максимумы могут отставать от опыта (опыт в Realm их
  // не пересчитывает) ✅ h35 @4: №8994 с опытом 106 — HP 184, а не 180 (этап 88)
  if (frame === 1) for (const { man } of menOfFrame(c.p)) if (isAlive(man)) { recalc(fighterFor(c, man), c.env); goRally(c, man); }
  const vm = frame + (provLive(c.p).vmBase ?? 0); // VM_GetFrameCounter ❓ — общий счётчик игры; порт: кадры с входа + сдвиг
  battleFrame(c, battle); // шаг 4: флаг боя, начало и конец боя
  if (frame === 1) enterGuard(c, t => !s.battleAi || t === c.env.playerTribe || t >= AI_TRIBES);
  // шаг 9, люди экономики (cWorker, этап 73): после шага 4 — видят флаг и Man_GoToWork этого кадра ✅ a-newgame (носильщик бросает
  // команду в кадре флага). Порядок внутри шага: работники экономики, затем люди боя (у оригинала — один проход по спискам; stages/73-slaves-attack/out/assumptions.md)
  if (ctx.economyMen) { ctx.economyMen(s, province); gridFor(s, province, ctx.terrain); } // занятость сетки — после шагов экономики
  // шаг 5: приказы игрока — команды ядра, исполнены до кадра (combatCommand: userCmd)
  // Призрак в кадре не удаляется: cMan::Process для doing 10 лишь возвращает manRefs ≠ 0, а cManList::Do FUN_08147c40
  // результат не смотрит (у командира 0 — только Fatal при подчинённых) 📖; удаление — в сутках (EatHealBirth) ✅ трасса
  // B2/B3/B4 этапа 26: призрак со счётчиком 0 живёт до конца боя, номер не переходит к выпавшему предмету.
  for (const { man } of menOfFrame(c.p)) { // шаг 9: племена 0…10, командиры → одиночки → подчинённые
    if (man.doing === DOING.ghost) continue;
    if (!driven(man) || (!onMap(man) && !man.building)) continue;
    manProcess(c, man, vm);
  }
  // шаг 10: птицы (вид); шаг 11: ufoList — снаряды (заклинания и cUFO — этапы 9, 12)
  ufoFrame(c);
  // шаг 13: миссии (этап 12); шаг 14: боевой ИИ cBattleAI — при hostilesPresent (шов SimContext.provinceAi, этап 17)
  if (provLive(c.p).battle?.hostiles) ctx.provinceAi?.(s, province);
  surrenderFrame(c, battle); // шаг 16: капитуляция (1 Rnd, когда счётчик дошёл)
  serviceFrame(c); // шаг 18: очереди пути и осмотра
  // флаг +0x40aad (конец боя, FUN_081d85d0): цикл провинции (0x8181b..) прерывается — выход в Realm, там Realm_CheckGameEnd
  if (provLive(c.p).battle?.endFlag && s.screen.kind === 'province' && s.screen.province === province) {
    battleLeaveEarly(c); // после цикла (FUN_080bb590 0x80bbeff): бой идёт — его конец сразу (окно итогов), этап 51
    ctx.dispatch({ type: 'leaveProvince' });
  }
}

/** Вход в провинцию: живое состояние людей заново (Man_ResetRuntime; Man_PlaceOnMap — таймеры боя 0) 📖, очередь пуста. */
export function combatEnter(s: GameState, province: number, frame?: number): void {
  const p = s.save.game.realm.provinces.items[province];
  for (const { man } of menOfFrame(p)) {
    if (frame !== undefined && man.combat && man.combat.mv.seenFrame === frame) continue; // уже ведёт шов экономики в этом кадре
    const master = man.combat?.master; // cMan_Jaguar +0x20c: вход его не трогает (Man_ResetRuntime — поля cMan) 📖, этап 41
    // userCmd (+0x98) Man_ResetRuntime тоже не трогает: приказ, отданный в Realm (полному погонщику — «выйти», FUN_080a8b60),
    // исполнит первый кадр; приказы прошлого визита стёрты при выходе (ChangeToEmuMode → UserCmd_Clear) 📖 ✅ b1, этап 47
    const cmd = man.combat?.mv.userCmd ?? null;
    const mv = resetLive(man).mv;
    if (master) man.combat!.master = master;
    mv.userCmd = cmd;
    // Man_PlaceOnMap 0x8095860 (FUN_081ca040 при входе, у всех людей провинции): живой, не doing 2 и не призрак (10) —
    // Man_GoToWork → SetDoing(0) FUN_0809bf60: doing 0 (и у сохранённых шедшими, в том числе в постройке) и длина анимации
    // стояния до первого кадра (Man_ResetRuntime ставит 1) 📖, ✅ трасса rndshim c2/B1–B3: кадр 1, endFrame 8;
    // ✅ кадры панели постройки этапа 15 (носильщики выходят в первом кадре — panels-v2-nm)
    if (man.cur[0] > 0 && man.doing !== DOING.dying && man.doing !== DOING.ghost) {
      man.doing = DOING.stand;
      mv.endFrame = animOf(man, DOING.stand)?.n ?? mv.endFrame;
    } else man.doing = DOING.ghost; // там же, 0x80959a7: мёртвый (и умиравший) — Man_Vaporize, без анимации и звука ✅ m4 @1 (этап 88)
  }
  const pc = provLive(p);
  pc.queue = pc.queue.filter(i => [...menOfFrame(p)].some(x => x.man.index === i && frame !== undefined && x.man.combat?.mv.seenFrame === frame));
  // ufoList заново; дракон, поставленный миссией при этом входе (Start — в конце vslot1, после очистки), остаётся (этап 23)
  resetLooks(pc); pc.ufos = freshDragons(pc.ufos ?? []); pc.anims = undefined; pc.battle = undefined; pc.routeSpent = 0; pc.lookSpent = 0; // vslot1: бой и очереди заново
}
