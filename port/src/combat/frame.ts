// Кадр открытой провинции в части людей — cProvince::Do FUN_081da420 (mechanics.md §1.1) и cMan::Process 0x80a0c60 (§4.1)
// в части движения. Порядок шагов кадра — каркасом; шаги боя (флаг боя, снаряды и заклинания, боевой ИИ, капитуляция,
// осмотр) — точки расширения куска Д (хуки MoveHooks и пометки «кусок Д» ниже). Пометки: ✅ / 📖 / ❓.

import { rndScaled, STEP_WAIT, type Building, type GameState, type Man, type Province, type SimContext, type StepGoal } from '../core/index.ts';
import { isAlive, type CombatEnv } from './fighter.ts';
import { frameTick } from './formulas.ts';
import { heroRegen, isHero, regenTick } from './heroes.ts';
import { gridFor, menOfFrame, onMap, removeFromGrid, type MenGrid } from './grid.ts';
import { DOING, MODE, STATUS, liveOf, provLive, resetLive } from './live.ts';
import {
  animate, cellType, fidget, fighterFor, goToWork, needRoute, setDoing, tryStep, walkToTarget, type MoveCtx, type MoveHooks,
} from './move.ts';
import { processUserCommand } from './orders.ts';
import { clearRoute, dequeue, inQueue, serviceQueue } from './requests.ts';

const CHECKSUM_N = 1000001; // число: контрольная сумма сети — trunc(1000001·Rnd) (FUN_081d7770), 1 Rnd каждый кадр
const JOIN_NEAR = 30, JOIN_FAR = 10; // число: joinRetryCounter := 30 (командир в Rest/0xd), иначе 10 (cMan::Process Rest)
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
  const leaders = new Map<number, Man>();
  for (const l of p.men) for (const gr of l.groups) for (const m of gr.members) leaders.set(m.index, gr.leader);
  return { s, p, province, g, params: ctx.params, rng: ctx.rng, env: envOf(s, ctx), hooks, leaderOf: m => leaders.get(m.index) ?? null, building: bldOf(p) };
}

/** Кем движет модуль боя: всеми, кроме работников, которых сейчас ведёт модуль экономики через шов stepToward (у них
 *  задан ключ цели goalKey) ❓ — у оригинала один автомат cMan, экономика — vslot52 в нём; приказ игрока работнику,
 *  которого экономика ведёт к зданию, в порте спорит с экономикой (не разобрано). */
export const driven = (m: Man): boolean => m.workBuilding === undefined || !m.combat?.mv.goalKey;
/** Шов ядра manOrdered: человек исполняет приказ боя (приказ ждёт, или режим не Rest/Guard, или идёт шаг) — экономика его
 *  не водит. У людей экономики (goalKey задан) — нет. */
export function ordered(m: Man): boolean {
  const lv = m.combat;
  if (!lv || lv.mv.goalKey) return false;
  return lv.mv.userCmd !== null || (lv.rt.mode !== MODE.rest && lv.rt.mode !== MODE.guard) || m.doing === DOING.walk;
}

/** Подчинённый в Rest/0xd (cMan::Process 0x80a3c86…0x80a3fb3) 📖 — нестроевой вариант (строй — кусок Д ❓):
 *  joinRetryCounter; при 0 — dx² + dy² > n → собраться у командира (status 0x10), иначе переминаться; затем 30/10. */
function memberRest(c: MoveCtx, m: Man, leader: Man): void {
  const lv = liveOf(m), rt = lv.rt;
  const counter = lv.mv;
  if (counter.joinRetry > 0) { counter.joinRetry--; return; }
  const n = c.p.men[m.tribe]?.groups.find(g => g.leader === leader)?.members.length ?? 0;
  const dx = m.x - leader.x, dy = m.y - leader.y;
  if (dx * dx + dy * dy > n) rt.status = STATUS.gather;
  else fidget(c, m);
  const lr = liveOf(leader).rt;
  counter.joinRetry = lr.mode === MODE.rest && lr.status === STATUS.stand ? JOIN_NEAR : JOIN_FAR;
}

/** Rest 0x10 — точка у командира: trunc(Rnd·(2k+1) − k) по x и y, k = ⌊2√n⌋ ❓ (у оригинала 2√n в x87 без округления),
 *  затем идти (0xf) 📖. */
function gather(c: MoveCtx, m: Man, leader: Man): void {
  const n = c.p.men[m.tribe]?.groups.find(g => g.leader === leader)?.members.length ?? 0;
  const k = Math.trunc(GATHER_K * Math.sqrt(n));
  const mv = liveOf(m).mv;
  mv.destX = leader.x + rndScaled(c.rng, 2 * k + 1, -k); // число: 2k + 1 вариантов
  mv.destY = leader.y + rndScaled(c.rng, 2 * k + 1, -k); // число: 2k + 1 вариантов
  liveOf(m).rt.status = 0xf; // число: status 0xf — идёт к месту у командира
}

/** cMan::Process (движение) 📖. Возврат false — человек кончился (призрак). */
export function manProcess(c: MoveCtx, m: Man, frame: number): void {
  if (m.doing === DOING.ghost) return;
  const lv = liveOf(m), mv = lv.mv, rt = lv.rt;
  if (isAlive(m)) {
    const f = fighterFor(c, m);
    frameTick(f, frame, m.building ? null : cellType(c.g, m), c.env, x => (isHero(x) ? heroRegen(x, c.env) : regenTick(x, c.env)));
    if (mv.findRouteCounter > 0) mv.findRouteCounter--;
    if (mv.unk17f) mv.unk17f--;
    if (m.doing === DOING.walk) mv.unk122 = 20; // число: unk_122 := 0x14 при ходьбе
    else if (mv.unk122) mv.unk122--;
  }
  if (!animate(c, m)) return;
  if (m.doing === DOING.dying) { m.doing = DOING.ghost; removeFromGrid(c.g, m); return; } // Man_Vaporize
  if (!isAlive(m)) { // Man_Die → анимация смерти — кусок Д (здесь: в здании — сразу призрак)
    if (m.building) { m.doing = DOING.ghost; return; }
    setDoing(c, m, DOING.dying);
    return;
  }
  setDoing(c, m, DOING.stand);
  processUserCommand(c, m);
  if (m.building) return; // в здании: режимы не идут (vslot51, FUN_081b4140 ❓) — кроме приказа «выйти»
  const leader = c.leaderOf(m);
  switch (rt.mode) {
    case MODE.move:
      if (rt.status === STATUS.walk) {
        if (walkToTarget(c, m)) goToWork(c, m);
        else if (!mv.cmdFlag) c.hooks.lookAround?.(m); // vslot13 осмотр — кусок Д
      } else if (rt.status === STATUS.needRoute) {
        if (needRoute(c, m)) rt.status = STATUS.walk;
      }
      break;
    case MODE.toBuilding:
      if (rt.status === STATUS.walkBld) {
        if (walkToTarget(c, m)) goToWork(c, m);
      } else if (rt.status === STATUS.needRouteBld) {
        if (needRoute(c, m)) rt.status = STATUS.walkBld;
      }
      break;
    case MODE.rest:
      if (c.hooks.needGuard?.(m)) { goToWork(c, m); break; }
      if (rt.status === STATUS.stand) { if (leader) memberRest(c, m, leader); else fidget(c, m); }
      else if (rt.status === STATUS.gather) { if (leader) gather(c, m, leader); else rt.status = STATUS.stand; }
      else if (rt.status === 0xf) { // число: status 0xf — идёт к месту у командира
        if (!mv.route || !mv.routeLen) { if (!inQueue(mv)) needRoute(c, m); }
        else if (walkToTarget(c, m)) goToWork(c, m);
      }
      break;
    case MODE.guard: // охрана без врагов: стоять; возврат к точке и бой — кусок Д
      break;
  }
  if (rt.mode < MODE_LT_BUILDING && mv.unk17f === 0 && mv.cmdFlag && c.hooks.needGuard?.(m)) goToWork(c, m); // «застрял» — Guard
}

/** Шов экономики (SimContext.stepToward): работник идёт к цели настоящим путём — запрос в очереди, WalkToTarget с
 *  поворотами, ожиданием и объездом; шагает сам модуль экономики. Возврат: направление шага, −1 — дошёл (точка), STEP_WAIT
 *  — стоять в этом кадре; null — карты нет (жадный шаг экономики). */
export function stepToward(s: GameState, province: number, m: Man, goal: StepGoal, ctx: SimContext): number | null {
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
  if (mv.goalKey !== key) {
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
    rt.status = bld ? STATUS.walkBld : STATUS.walk;
  }
  let dir = -1;
  // TryStep без переноса (шагает экономика): свободна или след цели — шаг; иначе обход у грубого пути
  const r = walkToTarget(c, m, x => { if (!tryStep(c, x, false)) return false; dir = x.dir; return true; });
  if (dir >= 0) return dir;
  if (r && !bld) return done();
  return wait;
}

/** Кадр людей провинции (часть cProvince::Do) 📖. */
export function combatFrame(s: GameState, province: number, ctx: SimContext, hooks: MoveHooks = {}): void {
  rndScaled(ctx.rng, CHECKSUM_N); // шаг 1: контрольная сумма сети — всегда, и в одиночной игре 📖
  // шаг 4: состояние боя (FUN_081d7e40) — кусок Д
  // шаг 5: приказы игрока — команды ядра, исполнены до кадра (combatCommand: userCmd)
  const g = gridFor(s, province, ctx.terrain);
  if (!g) return;
  const c = moveCtx(s, province, g, ctx, hooks);
  const frame = s.screen.kind === 'province' ? s.screen.frames : 0; // VM_GetFrameCounter ❓ — кадры с входа
  if (frame === 1) combatEnter(s, province, frame); // первый кадр после входа: Man_PlaceOnMap — живое заново
  for (const { man } of menOfFrame(c.p)) { // шаг 9: племена 0…10, командиры → одиночки → подчинённые
    if (!driven(man) || (!onMap(man) && !man.building)) continue;
    manProcess(c, man, frame);
  }
  // шаги 10–17: птицы, ufoList (снаряды, заклинания), миссии, боевой ИИ, капитуляция (1 Rnd при враге) — кусок Д / этапы 9, 11, 12
  serviceQueue(g, c.p, c.building); // шаг 18: очередь путей (вся, ❓ решено без человека)
}

/** Вход в провинцию: живое состояние людей заново (Man_ResetRuntime; Man_PlaceOnMap — таймеры боя 0) 📖, очередь пуста. */
export function combatEnter(s: GameState, province: number, frame?: number): void {
  const p = s.save.game.realm.provinces.items[province];
  for (const { man } of menOfFrame(p)) {
    if (frame !== undefined && man.combat && man.combat.mv.seenFrame === frame) continue; // уже ведёт шов экономики в этом кадре
    resetLive(man);
  }
  provLive(p).queue = provLive(p).queue.filter(i => [...menOfFrame(p)].some(x => x.man.index === i && frame !== undefined && x.man.combat?.mv.seenFrame === frame));
}
