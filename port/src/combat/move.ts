// Шаг и ходьба по маршруту — mechanics.md §2.2–2.4, §3.5: анимация (FUN_0809bef0, FUN_0809bf60 SetDoing), шаг в клетку
// (FUN_0809c890 TryStep: перенос в начале шага, вход в здание, обход у грубого пути), cMan::WalkToTarget FUN_0809f280
// (повороты 45° за вызов, ожидание занятой клетки ≤ 20 кадров, объезд в окне), Man_GoToWork 0x80a02b0, переминание
// FUN_0809c340. Скорость — Man_UpdateSpeed куска Б (formulas.ts). Пометки: ✅ эталон / 📖 код / ❓ предположение.

import { IS_LEADER_CASTE, rndScaled, type Building, type GameEvent, type GameState, type Man, type Params, type Province, type RngState, type SpellBody, type SpellCaster } from '../core/index.ts';
import type { ItemWorld } from './items.ts';
import { MAN_ANIMS, type ManAnim } from './anims.gen.ts';
import { isAlive, setInForest, type CombatEnv, type Fighter } from './fighter.ts';
import { isFighter, terrainSpeed, updateSpeed } from './formulas.ts';
import {
  CELL_FOREST, NO_DIR, NO_POS, inFootprintOf, mapByteAt, inMen, manAt, passable, manToMapCell, menIndex, moveInGrid, removeFromGrid, freeCell, step,
  type MenGrid,
} from './grid.ts';
import { DOING, MODE, STATUS, liveOf, provLive, type ManCombat } from './live.ts';
import { isExitBuilding } from './stay.ts';
import { clearRoute, dequeue, dropDest, inQueue, postRequest } from './requests.ts';
import { patrolTarget } from './patrol.ts';
import { formReset } from './formation-fight.ts';
import { waveWindowCell } from './route.ts';
import { addToSlots } from '../core/index.ts';

const STEP_FULL = 100, STEP_START = 50, STEP_SHIFT = 3, ODD_K = 2; // число: накопитель шага (cMan::Process: +(E·k·speed)>>3, кадр на 100; старт 0x32)
const FOREST_DIE_FRAMES = 0xc; // число: endFrame смерти в лесу (FUN_0809bef0: doing 2 и +0xe8)
const WAIT_MAX = 0x15; // число: ждать упёршись — пока ++unk_164 < 21 (WalkToTarget)
const STUCK_FRAMES = 0x14; // число: unk_17f := 20 после шага у mode < 2
const COARSE_REPEAT = 2; // число: DAT_084c7786[1] = 2 — грубое направление = 3 шага людей
const DETOUR_NEXT = 3, DETOUR_STEPS = 3; // число: объезд — до 3 следующих направлений, по 3 шага (WalkToTarget)
const PATROL_RETRY = 0x1e; // число: findRouteCounter := 30 у патруля (WalkToTarget, Man_GoToWork)
const TURN_BACK = 6; // число: (dir − rsDir) mod 8 < 6 → dir − 1, иначе dir + 1 (WalkToTarget 0x809f36b)
const FIDGET_N = 101, FIDGET_KIND = 3; // число: переминание: trunc(101·Rnd) = 0 → trunc(3·Rnd) (FUN_0809c340)
const SOUND_RND = 2; // число: звук кадра — 2 вызова Rnd (FUN_0809fec0 + FUN_080a0150)
const ROUTE_MAX_DIR = 4; // число: шаг пути = path[i] ^ 4
const MODE_LT_BUILDING = 2; // число: mode < 2 (Move, MoveToBuilding) — unk_17f := 20
const CMD_STOP = 0xd; // число: userCmd 0xd — стоп (Man_CmdStop)
const FOLLOW_STEP = 0xe; // число: Follow, status 0xe — шаг в ногу с командиром
const BT = 0x12, BT_END = 0x18; // число: status 0x12 (BloodThirst) → 0x18 (конец), когда путь кончился (WalkToTarget)

/** Что движению нужно от кадра провинции (шов к бою, куску Д): «надо охранять» (FUN_080a0400 — в провинции враги ❓),
 *  захват чужого здания бойцом (FUN_081b0680), осмотр vslot13 при ходьбе без флага команды. Без хуков — мирная провинция. */
export interface MoveHooks {
  needGuard?(m: Man): boolean;
  capture?(m: Man, b: Building): void;
  lookAround?(m: Man): void;
  /** Man_AttackStep 0x80a04b0 — события кадра анимации (удар, выстрел), до frame++ (fight.ts). */
  attackStep?(m: Man): void;
  /** Цель бега Man_UpdateSpeed (mode 4, status 4 — attackTarget и расстояние) (fight.ts). */
  runTarget?(m: Man): { f: Fighter; cells: number } | undefined;
  /** IsTeamReady FUN_0809ec90 + FUN_0809ee20 у строевого командира в начале WalkToTarget (squad.ts). */
  teamReady?(leader: Man): boolean;
  /** FUN_0809ee90: командир дошёл — подчинённым в Follow Man_GoToWork(1), прочим стоп (squad.ts). */
  teamArrived?(leader: Man): void;
  /** Man_GoToWork(1) подчинённому (командир вошёл в здание шагом TeamWalk). */
  followerToWork?(m: Man): void;
}

/** Что нужно шагу: сетка, провинция, параметры, ГСЧ, среда боя (для скорости и выносливости), командир. */
export interface MoveCtx {
  s: GameState; p: Province; province: number; g: MenGrid; params: Params; rng: RngState; env: CombatEnv; hooks: MoveHooks;
  /** Объекты заклинаний (шов магии SimContext.spells, этап 9); нет — жрецы не колдуют. Тело людей для них — cast.ts bodyOf. */
  spells?: SpellCaster; body?: SpellBody;
  leaderOf(m: Man): Man | null;
  /** Пересобрать «кто чей командир» после смены состава отрядов (вступление, выход, переход племени). */
  relink?(): void;
  building(index: number): Building | null;
  /** Кадр провинции (VM_GetFrameCounter ❓ — кадры с входа), события, мир предметов (кадр боя). */
  frame?: number;
  emit?(e: GameEvent): void;
  world?: ItemWorld;
  /** Ссылки cManREF на номер, которые держит ИИ (шов SimContext.aiRefs, refs.ts; этап 26). Нет — 0. */
  aiRefs?(idx: number): number;
  /** cBuilding::vslot7 AddMan (шов SimContext.addMan, экономика; этап 39): есть место — в список людей постройки, true. Нет шва —
   *  места не считаются. */
  addMan?(b: Building, m: Man): boolean;
  /** cBuilding::GetLeavingPos FUN_081b4360 (шов SimContext.leavingPos, экономика; этап 50): место выхода из постройки по местам
   *  выхода её типа; null — места нет. Нет шва — orders.ts leaveBuilding ищет место сам. */
  leavingPos?(b: Building, m: Man, push?: (at: { x: number; y: number }, dir: number) => void): { x: number; y: number } | null;
  /** Маска следа постройки (+0x5c; шов SimContext.buildingMask, экономика) — вход живого тумана (fog.ts fogInput; этап 51). */
  buildingMask?(b: Building): readonly number[];
  /** cMan_Lama::vslot52 — лама в постройке сдаёт груз (шов SimContext.lamaUnload, экономика; этап 48). */
  lamaUnload?(m: Man, b: Building): void;
  /** Man_GoToWork работнику — часть экономики: поход экономики снят (шов SimContext.workerToWork; этап 73). */
  workerToWork?(m: Man): void;
}

export const fighterFor = (c: MoveCtx, m: Man): Fighter => {
  const l = c.leaderOf(m);
  return { man: m, rt: liveOf(m).rt, leader: l ? { man: l, rt: liveOf(l).rt, leader: null, members: [] } : null, members: [] };
};

/** cProvince::Appear (vslot32 0x81d1a80, cProvince.c 23882…23983) — постановка на карту в реальном режиме 📖: «в лесу» +0xe8 :=
 *  байт [0] клетки карты == 3; в лесу при hideTime 0 (не каста 5) — hideTime := 1 (+0x95 := 1 — порт держит «на карте» по x, y).
 *  Кроме входа (enter.ts appearForest) Appear зовут (этап 87, Б): Man_PlaceOnMap 0x8095860 (cMan.c 1142: CreateManAt vslot55 в
 *  реальном режиме — новые люди миссий и заклинаний, Man_CloneAsCaste; ветка патруля — в клетке после переноса), Step vslot34 с
 *  переносом не на соседнюю клетку (cProvince.c 24301: телепорт mode 9), LeaveBuilding vslot36 (24418), TransferTribe vslot45
 *  (25174, 25187: Disappear, смена племени, Appear — людям вне постройки и не призракам). Вне карты (в постройке) — ничего. */
export function appear(c: MoveCtx, m: Man): void {
  if (m.building || m.x === NO_POS || m.doing === DOING.ghost || !inMen(c.g, m.x, m.y)) return;
  setInForest(fighterFor(c, m), mapByteAt(c.g, m.x, m.y) === CELL_FOREST); // карта, не тип матрицы людей (у рамки — 0xe)
}

/** Анимация касты по (shape, doing) — таблица anims.gen.ts; нет такого doing у касты — анимация стояния ❓. */
export function animOf(m: Man, doing: number): ManAnim | null {
  const sets = MAN_ANIMS[m.casteField] ?? MAN_ANIMS[m.caste];
  if (!sets) return null;
  const set = sets[m.unkB1] ?? sets[0];
  return set[doing] ?? set[DOING.stand] ?? null;
}

/** Звук кадра (FUN_0809fec0): у кадра есть звук — 2 Rnd игрового ГСЧ (выбор варианта, высота) 📖; значения не нужны правилам,
 *  их получает звук событием manSound (этап 21). */
export function frameSound(m: Man, lv: ManCombat, rng: RngState, c?: Pick<MoveCtx, 'province' | 'emit'>): void {
  const a = animOf(m, m.doing);
  if (!a || !a.sound.includes(lv.mv.frame)) return;
  const r: number[] = [];
  for (let i = 0; i < SOUND_RND; i++) { rndScaled(rng, 1); r.push(rng.x); }
  c?.emit?.({ type: 'manSound', province: c.province, man: m.index, caste: m.casteField, shape: m.unkB1, doing: m.doing, row: lv.mv.frame, x: m.x, y: m.y, r1: r[0], r2: r[1] });
}

/** Тип клетки людей под человеком (prov.vslot40) или null вне сетки. */
export function cellType(g: MenGrid, m: Man): number | null {
  return inMen(g, m.x, m.y) ? g.type[menIndex(g, m.x, m.y)] : null;
}

/** Man_UpdateSpeed 0x80995f0 (кусок Б) по клетке под человеком; у строевого командира (vslot 0x98, IS_LEADER_CASTE) —
 *  не быстрее подчинённых в Follow/0xe (в ногу): их Man_GetTerrainSpeed, 0 — такому Man_GetTerrainSpeed(0) → Man_GoToWork(0)
 *  (0x8099744…0x80997ad) 📖, ✅ трасса c2 (командир 285 и отряд — скорость 75, этап 26). */
const FOLLOW_STEP_STATUS = 0xe; // число: status 0xe — Follow «в ногу»
export function speedNow(c: MoveCtx, m: Man): number {
  const f = fighterFor(c, m);
  let v = updateSpeed(f, m.building ? null : cellType(c.g, m), c.params, c.hooks.runTarget?.(m));
  if (m.formationLeading && IS_LEADER_CASTE[m.caste]) {
    for (const x of c.p.men[m.tribe]?.groups.find(g => g.leader === m)?.members ?? []) {
      const rt = liveOf(x).rt;
      if (rt.mode !== MODE.follow || rt.status !== FOLLOW_STEP_STATUS) continue;
      const u = terrainSpeed(fighterFor(c, x), x.building ? null : cellType(c.g, x), c.params);
      if (u === 0) goToWork(c, x);
      else if (u < v) v = u;
    }
    f.rt.speed = v;
  }
  return v;
}

/** Шов ядра SimContext.animLength (этап 50): длина анимации (FUN_0809bef0 без ветки «смерть в лесу») — нет — 1. */
export const animLength = (m: Man, d: number): number => animOf(m, d)?.n ?? 1;

/** FUN_0809bef0: endFrame анимации (смерть в лесу — 12) 📖. */
function endFrameOf(m: Man, lv: ManCombat, d: number): number {
  if (d === DOING.dying && lv.rt.inForest) return FOREST_DIE_FRAMES;
  return animOf(m, d)?.n ?? 1;
}

/** FUN_0809bf60 SetDoing 📖: doing 1 — сначала шаг (TryStep; не вышло → false), stepAcc := 50; endFrame новой анимации;
 *  кадр := 0, если старая кончилась, шло действие, новое ≠ 0 или длина сменилась; звук кадра; doing > 1 → unk_122 := 0. */
export function setDoing(c: MoveCtx, m: Man, d: number): boolean {
  const lv = liveOf(m), mv = lv.mv;
  if (d === DOING.walk) {
    if (m.formationLeading && IS_LEADER_CASTE[m.caste]) { if (!teamWalk(c, m)) return false; } // FUN_0809ef10
    else if (!followsInStep(c, m) && !tryStep(c, m)) return false; // подчинённого в ногу шагает командир
    mv.stepAcc = STEP_START;
  }
  const old = mv.endFrame;
  mv.endFrame = endFrameOf(m, lv, d);
  if (mv.endFrame <= mv.frame || m.doing !== DOING.stand || d !== DOING.stand || old !== mv.endFrame) mv.frame = 0;
  m.doing = d;
  frameSound(m, lv, c.rng, c);
  if (m.doing > 1) mv.unk122 = 0;
  return true;
}

/** Анимация за кадр (cMan::Process 0x80a1333…0x80a14e2) 📖: идёт — накопитель += (E·k·speed)>>3, за каждые 100 — кадр (и звук);
 *  иначе — кадр за кадр. Возврат: «логика в этом кадре идёт» (гейт 0x80a14e2: кадр < E и (действие или стоит без приказа и
 *  (index + frame) & 3 ≠ 0) — нет). */
export function animate(c: MoveCtx, m: Man): boolean {
  const lv = liveOf(m), mv = lv.mv;
  if (m.doing === DOING.walk) {
    mv.stepAcc += (mv.endFrame * ((m.dir & 1) ? ODD_K : 1) * lv.rt.speed) >> STEP_SHIFT;
    while (mv.stepAcc >= STEP_FULL) {
      mv.stepAcc -= STEP_FULL;
      c.hooks.attackStep?.(m);
      mv.frame++;
      if (mv.frame < mv.endFrame) frameSound(m, lv, c.rng, c);
    }
    if (mv.frame > mv.endFrame) mv.frame = mv.endFrame;
    const l = lv.rt.mode === MODE.follow && lv.rt.status === FOLLOW_STEP ? c.leaderOf(m) : null;
    if (l) { // шаг в ногу (0x80a13f5…): ждать командира на последнем кадре; командир начал шаг — логика сейчас
      const ll = liveOf(l).mv;
      if (mv.frame === mv.endFrame && ll.frame !== 0) mv.frame = mv.endFrame - 1;
      if (ll.frame === 0 && ll.stepAcc === STEP_START) mv.frame = mv.endFrame;
    }
  } else {
    c.hooks.attackStep?.(m);
    mv.frame++;
    if (mv.frame < mv.endFrame) frameSound(m, lv, c.rng, c);
  }
  return !(mv.frame < mv.endFrame && (m.doing !== DOING.stand
    || (lv.rt.status === STATUS.stand && !mv.userCmd && ((m.index + mv.frame) & 3) !== 0))); // число: & 3 — раз в 4 кадра
}

/** Войти в здание (cProvince::vslot35 EnterBuilding 0x81d2b70): провинция реальная, враги есть (vtbl+0xb4) и постройка — выход
 *  (bld vslot34 +0x90: палатка, дорожный камень) — 0 (этап 50: была только у выхода из провинции, enter.ts enterEmu); места —
 *  cBuilding::vslot7 AddMan, menInside < room; нет — 0; есть — убрать с карты, +0xe9 := здание; x, y не обнуляются 📖. Без шва
 *  экономики (`c.addMan`) мест не считает. Зовут TryStep (шаг в след цели) и боевой ИИ (Asylums, tactics-ops.ts). */
export function enterBuilding(c: MoveCtx, m: Man, b: Building): boolean {
  if (provLive(c.p).battle?.hostiles && isExitBuilding(b)) return false;
  if (c.addMan) { if (!c.addMan(b, m)) return false; }
  else if (!b.workers.includes(m.index)) { addToSlots(b, m.index); b.menInside++; }
  removeFromGrid(c.g, m);
  m.building = b.index;
  return true;
}

/** FUN_0809c890 TryStep 📖: клетка впереди по dir вне сетки или занята человеком → 0; проходима → перенос (cProvince::Step:
 *  +0xe8 «в лесу»), 1. Непроходима: status 2 и это след целевой постройки — вход (боец в чужое — захват, хук куска Д);
 *  иначе у грубого пути — обход: свободна dir+1 (иначе dir−1) → rsDir := она, повтор 1, routePos++. */
export function tryStep(c: MoveCtx, m: Man, move = true): boolean {
  const lv = liveOf(m), mv = lv.mv;
  const n = step(m.x, m.y, m.dir);
  if (!inMen(c.g, n.x, n.y)) return false;
  if (manAt(c.g, n.x, n.y)) return false;
  if (freeCell(c.g, n.x, n.y)) {
    if (move) {
      moveInGrid(c.g, m, n);
      mv.rsFromX = n.x; mv.rsFromY = n.y; // запись места (+0x138/+0x13c): запрос, ждущий волны, пойдёт из новой клетки ✅ h35 @922, №9153 (этап 88)
      // cProvince::vslot34 Step 0x81d20c0: +0xe8 := клетка карты == 3, и в лесу при hideTime = 0 (не каста 5) — hideTime := 1
      // (этап 51, кусок Я: ✅ ya-m2 — хозяин и ягуары, входя в лес, «прячутся» в том же кадре)
      setInForest(fighterFor(c, m), c.g.type[menIndex(c.g, n.x, n.y)] === CELL_FOREST);
    }
    return true;
  }
  if (lv.rt.status === STATUS.walkBld && mv.destBuilding) {
    const b = c.building(mv.destBuilding);
    if (b && inFootprintOf(c.g, b, n.x, n.y)) {
      if (!move) return true;
      if (b.tribe !== m.tribe && c.hooks.capture && isFighter(fighterFor(c, m))) c.hooks.capture(m, b);
      else if (!enterBuilding(c, m, b)) goToWork(c, m); // TryStep (cMan.c 5577): vslot35 вернул 0 — Man_GoToWork (этап 39)
      else return true; // vslot35 = 1 → TryStep 1: SetDoing(1) идёт дальше — шаг (анимация ходьбы) уже в постройке 📖, ✅ c/hut-wait (этап 50, п. 10)
      return false;
    }
  }
  if (mv.rsCoarse === 1) {
    for (const d of [(m.dir + 1) & 7, (m.dir - 1) & 7]) { // число: & 7 — по модулю 8
      const q = step(m.x, m.y, d);
      if (freeCell(c.g, q.x, q.y)) {
        if (mv.route && mv.routePos + 1 < mv.routeLen) mv.routePos++;
        mv.rsDir = d; mv.rsRepeat = 1;
        break;
      }
    }
  }
  return false;
}

/** Подчинённый строевого командира в Follow/0xe — шаг за него делает командир (FUN_0809bf60: TryStep не зовётся) 📖. */
function followsInStep(c: MoveCtx, m: Man): boolean {
  if (IS_LEADER_CASTE[m.caste]) return false;
  const l = c.leaderOf(m), rt = liveOf(m).rt;
  return !!l && !!l.formationLeading && rt.mode === MODE.follow && rt.status === FOLLOW_STEP;
}
const inStep = (c: MoveCtx, leader: Man, x: Man): boolean => {
  const rt = liveOf(x).rt;
  return c.leaderOf(x) === leader && rt.mode === MODE.follow && rt.status === FOLLOW_STEP && !liveOf(x).mv.userCmd;
};

/** TeamWalk FUN_0809ef10 (шаг строевого командира) 📖: цепочка «клетка впереди» от командира (у каждого — по своему dir):
 *  непроходимая у командира — TryStep (вход в здание: подчинённым Man_GoToWork(1)); у подчинённого — нет шага; занятая не
 *  своим «в ногу» без приказа — нет шага; свободная — конец цепочки. Затем проходами: командир и подчинённые в ногу (без
 *  приказа) TryStep, пока кто-то сдвинулся; не сдвинувшиеся подчинённые в ногу — стоп. Возврат: командир шагнул. */
export function teamWalk(c: MoveCtx, leader: Man): boolean {
  const members = c.p.men[leader.tribe]?.groups.find(g => g.leader === leader)?.members ?? [];
  let moved0 = false;
  for (let x: Man | null = leader, k = 0; x && k <= members.length + 1; k++) {
    const n = step(x.x, x.y, x.dir);
    const free = freeCellType(c.g, n.x, n.y);
    if (!free) {
      if (x !== leader || !tryStep(c, leader)) return false;
      if (leader.building) { for (const m of members) c.hooks.followerToWork?.(m); return true; }
      moved0 = true;
      break;
    }
    const w = manAt(c.g, n.x, n.y);
    if (!w) break;
    if (!inStep(c, leader, w)) return false;
    x = w;
  }
  const moved = new Set<Man>();
  if (moved0) moved.add(leader);
  for (let progress = true; progress;) {
    progress = false;
    if (!moved.has(leader) && tryStep(c, leader)) { moved.add(leader); progress = true; }
    for (const m of members) if (inStep(c, leader, m) && !moved.has(m) && tryStep(c, m)) { moved.add(m); progress = true; }
  }
  for (const m of members) if (inStep(c, leader, m) && !moved.has(m)) liveOf(m).mv.userCmd = { cmd: CMD_STOP, flag: true };
  return moved.has(leader);
}
const freeCellType = (g: MenGrid, x: number, y: number): boolean => inMen(g, x, y) && passable(g.type[menIndex(g, x, y)]);

/** Встать (FUN_0809bf60(this, 0)). */
export const stand = (c: MoveCtx, m: Man): void => { setDoing(c, m, DOING.stand); };

/** Man_GoToWork 0x80a02b0 — «в простой» 📖: патруль — mode 8; надо охранять — Guard на месте; иначе Rest (mode 6, 0xd);
 *  SetDoing(0); с флагом — случайный кадр стояния (Rnd); снять запрос пути. */
export function goToWork(c: MoveCtx, m: Man, random = false): void {
  if (!isAlive(m)) return;
  const lv = liveOf(m), mv = lv.mv, rt = lv.rt;
  dropDest(mv); // FUN_0809c5e0
  dequeue(c.p, m, true);
  if (m.patrol[0]) { rt.mode = MODE.patrol; rt.status = STATUS.stand; mv.findRouteCounter = PATROL_RETRY; }
  else if (c.hooks.needGuard?.(m)) { // FUN_080aa450
    rt.mode = MODE.guard; rt.status = STATUS.stand; mv.guardX = m.x; mv.guardY = m.y; mv.findRouteCounter = 0; rt.guardFlag = 0; rt.shooter = 0;
    if (lv.ft) lv.ft.attackTarget = 0;
    formReset(c, m); // FUN_080aa450: строевому — vslot16
  } else { rt.mode = MODE.rest; rt.status = STATUS.stand; mv.joinRetry = 0; mv.findRouteCounter = 0; } // FUN_080aa400
  setDoing(c, m, DOING.stand);
  if (random) mv.frame = rndScaled(c.rng, animOf(m, DOING.stand)?.n ?? 1);
  mv.joinRetry = 0;
  dequeue(c.p, m);
}

/** «Путь кончился, не дошёл» — статус перезапроса по mode (WalkToTarget) 📖. */
function needRouteStatus(c: MoveCtx, m: Man): void {
  const rt = liveOf(m).rt;
  switch (rt.mode) {
    case MODE.move: case MODE.pickUp: rt.status = rt.status === BT ? BT_END : STATUS.needRoute; break;
    case MODE.toBuilding: rt.status = STATUS.needRouteBld; break;
    case MODE.attack: rt.status = rt.status === BT ? BT_END : 4; break; // число: status 4 — догонять (AttackPerson)
    case MODE.cast: rt.status = 4; break; // число: status 4 — догонять (Cast)
    case MODE.rest: rt.status = STATUS.gather; break;
    case MODE.guard: case MODE.patrol: rt.status = STATUS.stand; break;
    case MODE.follow: if (rt.status === 4) rt.status = STATUS.gather; else goToWork(c, m); break; // число: status 4
  }
}

/** Дошёл ли (ветка «путь кончился» WalkToTarget) 📖. */
function arrived(c: MoveCtx, m: Man): boolean {
  const lv = liveOf(m), mv = lv.mv;
  switch (lv.rt.mode) {
    case MODE.toBuilding: return m.building !== 0;
    case MODE.guard: return m.x === mv.guardX && m.y === mv.guardY;
    case MODE.patrol: { const t = patrolTarget(m); return m.x === t.x && m.y === t.y; } // WalkToTarget case 8: стоит на точке[индекс]
    default: return m.x === mv.destX && m.y === mv.destY;
  }
}

/** cMan::WalkToTarget FUN_0809f280 📖 (строевой командир: IsTeamReady в начале, TeamWalk в SetDoing). `stepper` — начать шаг (по умолчанию SetDoing(1); шов
 *  экономики — только проверка). Возврат 1 — дошёл, 0 — нет. */
export function walkToTarget(c: MoveCtx, m: Man, stepper: (m: Man) => boolean = x => setDoing(c, x, DOING.walk)): number {
  const lv = liveOf(m), mv = lv.mv, rt = lv.rt;
  if (m.formationLeading && IS_LEADER_CASTE[m.caste] && c.hooks.teamReady) { // строевой командир ждёт отряд (IsTeamReady)
    if (!c.hooks.teamReady(m)) { setDoing(c, m, DOING.stand); return 0; }
  }
  if (speedNow(c, m) === 0) { rt.status = STATUS.stand; return 0; }
  const live = () => mv.route !== null && mv.routePos >= 0 && mv.routePos < mv.routeLen;
  if (mv.rsDir === NO_DIR) {
    const has = live();
    mv.rsDir = has ? mv.route![mv.routePos] ^ ROUTE_MAX_DIR : NO_DIR;
    if (has) mv.routePos--;
    if (mv.rsDir < NO_DIR) mv.rsRepeat = mv.rsCoarse === 1 ? COARSE_REPEAT : 0;
  }
  if (mv.rsDir >= NO_DIR) {
    clearRoute(mv); dequeue(c.p, m, true); // rsState := 0 ✅ h35 @916 (этап 88)
    if (arrived(c, m)) { if (IS_LEADER_CASTE[m.caste]) c.hooks.teamArrived?.(m); return 1; } // FUN_0809ee90
    if (rt.mode === MODE.patrol) { rt.status = STATUS.stand; mv.findRouteCounter = PATROL_RETRY; return 0; }
    needRouteStatus(c, m);
    mv.findRouteCounter = 0;
    return 0;
  }
  if (m.dir !== mv.rsDir) { // поворот на 45° за вызов
    if (rt.stunTimer) return 0;
    const diff = (m.dir - mv.rsDir) & 7; // число: & 7 — по модулю 8
    m.dir = (diff < TURN_BACK ? m.dir - 1 : m.dir + 1) & 7; // число: & 7 — по модулю 8
    return 0;
  }
  if (stepper(m)) {
    if (rt.mode < MODE_LT_BUILDING) mv.unk17f = STUCK_FRAMES;
    mv.blockWait = 0;
    if (mv.rsRepeat-- === 0) mv.rsDir = NO_DIR;
    return 0;
  }
  if (m.building) return 0; // вошёл в здание в TryStep
  const n = step(m.x, m.y, m.dir);
  const who = manAt(c.g, n.x, n.y);
  mv.blockWait++;
  if (mv.blockWait < WAIT_MAX && (!who || (isAlive(who) && liveOf(who).mv.blockWait === 0))) { stand(c, m); return 0; }
  if (!inQueue(mv)) {
    mv.blockWait = 0;
    if (mv.rsCoarse === 1) {
      let p = { x: m.x, y: m.y };
      do { p = step(p.x, p.y, mv.rsDir); } while (mv.rsRepeat-- !== 0);
      const next: number[] = [];
      while (next.length < DETOUR_NEXT) {
        const has = live();
        const d = has ? mv.route![mv.routePos] ^ ROUTE_MAX_DIR : NO_DIR;
        if (has) mv.routePos--;
        if (d >= NO_DIR) break;
        next.push(d);
      }
      clearRoute(mv);
      for (const d of next) {
        for (let k = 0; k < DETOUR_STEPS; k++) p = step(p.x, p.y, d);
        const cell = manToMapCell(p.x, p.y);
        const path = waveWindowCell(c.g, { x: m.x, y: m.y }, cell.x, cell.y);
        if (path) {
          mv.route = path; mv.routeLen = path.length; mv.routePos = path.length - 1;
          mv.rsRepeat = 0; mv.rsCoarse = 0; mv.rsDir = NO_DIR;
          stand(c, m); return 0;
        }
      }
    }
    dequeue(c.p, m, true);
    clearRoute(mv);
    mv.findRouteCounter = 0; mv.rsDir = NO_DIR;
    needRouteStatus(c, m);
  }
  stand(c, m);
  return 0;
}

/** FUN_0809c660 (к точке) / FUN_0809c7b0 (к постройке) → FUN_08153360 📖: третий аргумент «проверять соседей» = 0, если
 *  человек — строевой командир (vtable +0x98: cFormationLeader::vslot36 0x80b3b50 — байт +0x20c, у cMan::vslot36 — 0), каста
 *  командирская (FUN_080acb10: DAT_084c7740[каста]) и список подчинённых (+0x10) не пуст; иначе 1. Командира, стоящего в
 *  кольце своего отряда, проверка «зажат» не отсекает (этап 77, замечание 47: до правки — отказ пути, командир стоял). */
export function requestRoute(c: MoveCtx, m: Man, to: { x: number; y: number } | { building: Building }): void {
  const team = !!m.formationLeading && IS_LEADER_CASTE[m.caste] && (c.p.men[m.tribe]?.groups.find(g => g.leader === m)?.members.length ?? 0) > 0;
  postRequest(c.g, c.p, m, to, !team);
}

/** Запросить путь к точке/зданию, если пути нет и таймер вышел (mode 0 status 1, mode 1 status 3: раз в 10 кадров) 📖.
 *  Возврат: путь есть. */
const RETRY = 10; // число: findRouteCounter := 10 (cMan::Process, mode 0/1)
export function needRoute(c: MoveCtx, m: Man): boolean {
  const mv = liveOf(m).mv;
  if (mv.route && mv.routeLen) return true;
  if (mv.findRouteCounter === 0) {
    const b = mv.destBuilding ? c.building(mv.destBuilding) : null;
    if (liveOf(m).rt.mode === MODE.toBuilding) { if (b) requestRoute(c, m, { building: b }); }
    else requestRoute(c, m, { x: mv.destX, y: mv.destY });
    mv.findRouteCounter = RETRY;
  }
  return false;
}

/** FUN_0809c340 переминание стоящего (ГСЧ) 📖: trunc(101·Rnd) ≠ 0 → SetDoing(0); иначе r = trunc(3·Rnd): 0 → SetDoing(3),
 *  1, 2 → dir − 1 (если не оглушён). */
export function fidget(c: MoveCtx, m: Man): void {
  if (rndScaled(c.rng, FIDGET_N) !== 0) { setDoing(c, m, DOING.stand); return; }
  const r = rndScaled(c.rng, FIDGET_KIND);
  if (r === 0) { setDoing(c, m, DOING.fidget); return; }
  if (liveOf(m).rt.stunTimer) return;
  m.dir = r < 0 || r > 2 ? (m.dir + 1) & 7 : (m.dir - 1) & 7; // число: r ∈ 0…2; & 7 — по модулю 8
}
