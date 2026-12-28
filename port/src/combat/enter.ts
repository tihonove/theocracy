// ГСЧ входа в провинцию, который тратят вид и подготовка карты, — из RandomServer правил игры (этап 26). Значения в
// симуляции не нужны (картинка панели, птицы, крапинки радара — вид), но вызовы сдвигают общий ГСЧ, и без них бой порта
// идёт на другом ГСЧ. Источник — код theocracy.real 📖, разложение по вызывающим — трасса rndshim эталона ✅
// (stages/17-ai-tactics/out/notes-rnd-shim.md, находки 2 и 3; stages/26-battle-exact/out/notes-rng.md):
//  1. shellEnterRng — до cProvince::vslot1: оболочка провинции FUN_080bb590+0x103 строит боковую панель cVOSidePanel →
//     cVOManPanel → две cVOManInfo::cVOManInfo (+0x492: вариант картинки ⌊3·Rnd⌋);
//  2. mapPrepRng — cProvince::vslot1 0x81c81d0 между AISpawnArmy (+0x1a4) и AIPlaceWorkers: анимации карты FUN_0814e3d0
//     (+0x3d1; cMapAnim::cMapAnim → FUN_0814d600: режим старта 1 — 1 Rnd), птицы (+0xa7a: ⌊W·H/100⌋, вид ⌊6·Rnd⌋;
//     cBird::cBird 0x8174740 — у видов 2 и 5 ещё 1 Rnd, фаза 1 Rnd, FUN_081762e0 место 2 Rnd); места выхода построек
//     (+0xb27, FUN_0813c120) — модуль экономики (EconomyModule.placeBuildings), он хранит их порядок;
//  3. radarRng — vslot1+0xdd0 (после MissionList_Start): FUN_08124a80 → FUN_08125e80 → FUN_08124330 — земля радара: по
//     каждой клетке (строки H, в строке W + (y & 1)) типа (байт & 0x3f; 11 → 5) 2, 3 или 6 — 8 Rnd (крапинки ⌊2·Rnd⌋).
import type { Building, GameState, Man, ProvinceTerrain, RngState, SimContext } from '../core/index.ts';
import { rngNext, rndScaled, subcellBits } from '../core/index.ts';
import { combatEnter, moveCtx } from './frame.ts';
import { CELL_FOREST, freeCell, gridFor, mapByteAt, menOfFrame, onMap, inMap, inMen, manAt, manToMapCell, mapCellCenter, mapIndex, NO_POS, passable, removeFromGrid, step, type Cell, type MenGrid } from './grid.ts';
import { kill } from './squad.ts';
import { isAlive, recalc, setInForest } from './fighter.ts';
import { patrolPlace } from './patrol.ts';
import { isFighter } from './formulas.ts';
import { takeItem } from './pickup.ts';
import { fighterFor } from './move.ts';
import { MODE, STATUS, liveOf, provLive } from './live.ts';
import type { MoveCtx } from './move.ts';
import { CMD } from './orders.ts';
import { isExitBuilding } from './stay.ts';
import { cellOf, waveMap, waveMapBuilding } from './route.ts';
import { manSetsClear, manSetsRebuild } from './team.ts';
import { addToSlots, removeFromSlots } from '../core/index.ts';

const MAN_INFO_PANELS = 2; // число: cVOManPanel — две cVOManInfo (сама и через FUN_080c7f40), ✅ rndshim B1–B3, Е1
const MAN_INFO_PICS = 3; // число: cVOManInfo::cVOManInfo+0x492 — ⌊3·Rnd⌋ (вариант картинки cVOManPicOb)
const ANIM_RANDOM_START = 1; // число: режим старта записи .anim: 1 — случайный кадр (FUN_0814d600, 1 Rnd)
const BIRD_KINDS = 6; // число: cProvince::vslot1 — вид птицы ⌊6·Rnd⌋
const BIRD_AREA = 100; // число: птиц ⌊W·H/100⌋ (cProvince::vslot1)
const BIRD_EXTRA = new Set([2, 5]); // число: cBird::cBird — case 2 ⌊2·Rnd⌋, case 5 ⌊8·Rnd⌋
const BIRD_FIXED = 3; // число: фаза ⌊Rnd·кадров⌋ (1) + FUN_081762e0 место x, y (2)
const DOING_2 = 2, DOING_GHOST = 10; // число: ChangeToEmuMode 0x80965a0 — «doing != 2 && doing != 10» (10 — призрак)
const TYPE_MASK = 0x3f; // число: тип клетки — байт [0] & 0x3f (FUN_08125e80)
const TYPE_11 = 11, TYPE_11_AS = 5; // число: FUN_08124330 — тип 11 как 5
const DITHER_TYPES = new Set([2, 3, 6]); // число: FUN_08124330 — (тип − 2) < 2 или тип = 6
const DITHER_PX = 8; // число: FUN_08124330 — ромб клетки из 8 пикселей, Rnd на каждый

/** Две cVOManInfo боковой панели провинции (до vslot1). */
export function shellEnterRng(rng: RngState): void {
  for (let i = 0; i < MAN_INFO_PANELS; i++) rndScaled(rng, MAN_INFO_PICS);
}

/** Анимации карты и птицы (vslot1 между AISpawnArmy и местами выхода построек). Карты нет — ничего. */
export function mapPrepRng(t: ProvinceTerrain, rng: RngState): void {
  for (const mode of t.animStartModes ?? []) if (mode === ANIM_RANDOM_START) rngNext(rng);
  const birds = Math.floor(t.w * t.h / BIRD_AREA);
  for (let i = 0; i < birds; i++) {
    if (BIRD_EXTRA.has(rndScaled(rng, BIRD_KINDS))) rngNext(rng);
    for (let k = 0; k < BIRD_FIXED; k++) rngNext(rng);
  }
}

/** Клеток с крапинками радара (FUN_08125e80 → FUN_08124330) по флагам клеток на момент постройки радара. */
export function radarDitherCells(t: ProvinceTerrain): number {
  let n = 0;
  for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w + (y & 1); x++) {
    let ty = t.flags[t.w * y + x + (y >> 1)] & TYPE_MASK;
    if (ty === TYPE_11) ty = TYPE_11_AS;
    if (DITHER_TYPES.has(ty)) n++;
  }
  return n;
}

/** Земля радара (vslot1+0xdd0, после MissionList_Start): 8 Rnd на клетку типа 2, 3, 6. */
export function radarRng(t: ProvinceTerrain, rng: RngState): void {
  const n = radarDitherCells(t) * DITHER_PX;
  for (let i = 0; i < n; i++) rngNext(rng);
}

/** cProvince::Appear (vslot32 0x81d1a80, cProvince.c 23994) у людей, поставленных на карту при входе (Man_PlaceOnMap, места
 *  входа, люди без места): «в лесу» +0xe8 := байт [0] клетки карты == 3; в лесу при hideTime 0 (не каста 5) — hideTime := 1 📖.
 *  Порт ставил +0xe8 только шагом (Step), и стоящие в лесу от входа видели полным обзором (Man_UpdateVision: в лесу
 *  ·VRADIUS_PERCENT_IN_FOREST) — у охраны осмотр радиуса 3·8 = 24 вместо 3·3 = 9; цена шага 18 (осмотр) выше, и очередь путей
 *  пропускала кадр, ✅ запись эталона at137-1 (этап 77, ord144: 5073, 4426, 4215, 4588, 3552 в строке 177 — радиус 9). Зовётся в
 *  конце входа (radarPrep, после placeVoidMen и placeEntryMen): до первого кадра +0xe8 никто не читает. */
export function appearForest(s: GameState, province: number, t: ProvinceTerrain): void {
  const p = s.save.game.realm.provinces.items[province];
  if (!p) return;
  const map = { W: t.w, H: t.h, map: t.flags };
  for (const { man } of menOfFrame(p)) {
    if (!onMap(man) || !isAlive(man)) continue;
    setInForest({ man, rt: liveOf(man).rt, leader: null, members: [] }, mapByteAt(map, man.x, man.y) === CELL_FOREST);
  }
}

/** Шов CombatModule: вход в провинцию по шагам ядра. */
export const enterHooks = {
  shellEnter: (_s: GameState, _p: number, ctx: SimContext): void => shellEnterRng(ctx.rng),
  mapPrep: (s: GameState, p: number, ctx: SimContext): void => {
    combatEnter(s, p); // живое состояние людей заново — до PlaceWorkers и cBattleAI::Init (их приказы и SetDoing остаются к кадру 1)
    const pv = s.save.game.realm.provinces.items[p];
    if (pv) manSetsRebuild(pv); // Man_PlaceOnMap: наборы-группы из битов +0xfa (этап 32)
    const t = ctx.terrain?.(p);
    if (t) mapPrepRng(t, ctx.rng);
  },
  radarPrep: (s: GameState, p: number, ctx: SimContext): void => {
    const t = ctx.terrain?.(p);
    if (t) { appearForest(s, p, t); radarRng(t, ctx.rng); }
  },
  patrolEnter: (s: GameState, p: number, m: Man, ctx: SimContext, search?: (x: number, y: number) => Cell | null): Cell | null => {
    const g = gridFor(s, p, ctx.terrain);
    if (!g || !isAlive(m) || !m.patrol[0] || m.building) return null;
    const c = moveCtx(s, p, g, ctx);
    recalc(fighterFor(c, m), c.env); // Man_PlaceOnMap: Man_RecalcStats раньше ветки патруля (ST := доля максимума)
    return patrolPlace(c, m, search);
  },
  provinceLeave: (s: GameState, p: number, ctx: SimContext): void => { emuModeAll(s, p, ctx); const pv = s.save.game.realm.provinces.items[p]; if (pv) manSetsClear(pv); }, // cProvince::vslot2: наборы пусты
};

/** Выход из провинции: FUN_081c9da0 — по спискам каждого племени (командир, затем его подчинённые; затем одиночки)
 *  cMan::ChangeToEmuMode 0x80965a0 (cMan.c ~1220) 📖. Живой (hp > 0), не doing 2 и не призрак (10):
 *   1. выносливость до полной (st = maxSt) ✅ c0.tsg и W0 эталона (в лагере ST падает до 6738 из 8000, в .tsg — 8000);
 *   2. не в постройке (+0xe9 = 0) — приказы доигрываются мгновенно (этап 34, строка 7 bugs.md):
 *      а) mode 0 (идти), status < 2: есть путь TD по клеткам карты к цели (FUN_081520e0) — перенос в клетку цели, подклетка,
 *         +0xfc = 3, +0x100 = 0;
 *      б) командир или одиночка, mode 1 (в постройку), status 2/3: есть путь TD к следу цели (FUN_081522b0) — войти
 *         (cProvince::EnterBuilding vslot35 0x81d2b70);
 *      в) подчинённый, чей командир уже в постройке (командир обходится раньше): путь к ней есть — войти туда же;
 *      ✅ b34-camp эталона: правый клик по палатке и через 0,4 с Escape — в отряде Realm все 24 (никто ещё не дошёл);
 *   3. в постройке с приказом «выйти» (userCmd 5) — cProvince::LeaveBuilding vslot36 вне реального режима: +0xfc = 2,
 *      +0x100 = постройка, место (−1, −1).
 *  Этап 39 (реализатор В, out/feedback-c.md): у раба (каста 0x19) до всего — man vslot 0xfc (cMan_Slave::vslot61 0x8251e20:
 *  команда носильщика сброшена, картинка груза +0xb1 := 0); mode 3 (подобрать предмет) — как mode 0 и подбор (FUN_080a8120,
 *  cProvince::vslot53); вход vslot35 — с проверкой мест vslot7 (AddMan, шов экономики SimContext.addMan).
 *  Без карты (ctx без terrain) — только п. 1 и раб. */
export function emuModeAll(s: GameState, prov: number, ctx?: SimContext): void {
  const p = s.save.game.realm.provinces.items[prov];
  if (!p) return;
  const g = ctx ? gridFor(s, prov, ctx.terrain) : null;
  const c = g && ctx ? moveCtx(s, prov, g, ctx) : null;
  const addMan = addManOf(s, prov, ctx);
  // FUN_081c9da0: каждому — ChangeToEmuMode, затем, если место есть, ReplaceToSmallMap FUN_081c98d0 (этап 39, строка 11)
  const one = (m: Man, leader: Man | null) => {
    if (g) removeFromGrid(g, m); // ChangeToEmuMode: posFlags & 0x80 → prov vtbl+0xc4 — с матрицы людей до всего прочего 📖
    emuMode(c, m, leader, addMan);
    if (g && m.x !== NO_POS) replaceToSmallMap(g, m, c);
  };
  for (const l of p.men) {
    if (!l) continue;
    for (const gr of [...l.groups]) { one(gr.leader, null); for (const m of [...gr.members]) one(m, gr.leader); }
    for (const m of [...l.singles]) one(m, null);
  }
}

/** cBuilding::vslot7 — шов экономики. */
const addManOf = (s: GameState, prov: number, ctx?: SimContext): AddMan => (ctx?.addMan ? (b, m) => ctx.addMan!(s, prov, b, m) : null);

/** Шов BattleOps.toEmuMode: ChangeToEmuMode одному человеку — при уходе в отряд из окна выхода (FUN_081e9d90, этап 108); без
 *  ReplaceToSmallMap (его зовёт только FUN_081c9da0). */
export function manToEmu(c: MoveCtx, s: GameState, ctx: SimContext): (m: Man, leader: Man | null) => void {
  const addMan = addManOf(s, c.province, ctx);
  return (m, leader) => { removeFromGrid(c.g, m); emuMode(c, m, leader, addMan); };
}

const SMALL_X = 0x14, SMALL_Y = 0x28; // число: FUN_081c98d0 — рамка «малой карты»: x ∈ [0x14, W − 0x14), y ∈ [0x28, H − 0x28)
const ODD_DIRS = [7, 5, 3, 1], EVEN_DIRS = [6, 4, 2, 0]; // число: FUN_081529f0 — нечётные (+1), затем чётные (+2)
const RING_SIDES = [1, 3, 5, 7]; // число: FUN_081525c0 — стороны кольца
const RING_LIMIT = 0x100; // число: предел колец порта (у оригинала цикл без предела) ❓

/** cProvince::ReplaceToSmallMap FUN_081c98d0 (выход, после ChangeToEmuMode) 📖: живой вне постройки (gameInfo+0x50 = 0 —
 *  одиночная игра), чья клетка карты вне рамки [0x14, W − 0x14) × [0x28, H − 0x28), переносится в центр клетки
 *  (3X + (~Y & 1), 3Y), которую нашла волна FUN_081529f0 по клеткам карты с проверкой FUN_081c9700: клетка в рамке и
 *  свободна (нет человека на матрице и тип годен, DAT_084c9320) сама или хоть один из 8 соседей её центра. Матрица — люди
 *  ещё не ушедшие в emu (ушедшие сняты ChangeToEmuMode — поэтому переносимые встают в одну клетку). Подклетка, +0xfc = 3,
 *  +0x100 = 0. Не нашлось — «Couldn't find place for this man ... he's dead» (Man_Die).
 *  ✅ init → Y эталона: копейщики 55 (71, 114) → (73, 120), 1458 (58, 332) → (60, 327); ✅ place-s6-year R: трое → (76, 120). */
export function replaceToSmallMap(g: MenGrid, m: Man, c: MoveCtx | null): void {
  if (!(m.cur[0] > 0 && m.doing !== DOING_2 && m.doing !== DOING_GHOST) || m.building !== 0) return;
  const at = manToMapCell(m.x, m.y);
  const rw = g.W - 2 * SMALL_X, rh = g.H - 2 * SMALL_Y; // число: рамка с двух сторон — DAT_0865a65c = W − 0x28, DAT_0865a660 = H − 0x50
  const inRect = (q: Cell) => q.x >= SMALL_X && q.y >= SMALL_Y && q.x < SMALL_X + rw && q.y < SMALL_Y + rh;
  if (at.x > SMALL_X - 1 && at.y > SMALL_Y - 1 && at.x < g.W - SMALL_X && at.y < g.H - SMALL_Y) return;
  const fits = (q: Cell) => { // FUN_081c9700
    if (!inRect(q)) return false;
    const ctr = mapCellCenter(q.x, q.y);
    if (freeCell(g, ctr.x, ctr.y)) return true;
    for (let d = 0; d < 8; d++) { const n = step(ctr.x, ctr.y, d); if (freeCell(g, n.x, n.y)) return true; } // число: 8 соседей
    return false;
  };
  const f = smallMapSearch(g, at, fits);
  if (!inRect(f)) {
    if (c) kill(c, m); else m.cur[0] = 0; // Man_Die
    return;
  }
  const ctr = mapCellCenter(f.x, f.y);
  m.x = ctr.x; m.y = ctr.y;
  m.unkF8 = (m.unkF8 & F8_HIGH) | subcellBits(m.x, m.y);
  m.voidPosReason = VOID_PLACED; m.unk100 = 0;
  if (m.combat) { m.combat.mv.rsFromX = ctr.x; m.combat.mv.rsFromY = ctr.y; }
}

/** FUN_081529f0 (волна по клеткам карты cRouteSearchTD с проверкой) 📖: начало — FUN_081525c0 (сама клетка, если тип годен,
 *  иначе первая годная на кольцах r = 1, 2, … от (x − r, y) по 2r шагов направлениями 1, 3, 5, 7); список — стек (берётся
 *  последний), снятая клетка проверяется, затем соседи: нечётные 7, 5, 3, 1 (+1), чётные 6, 4, 2, 0 (+2) — в свои списки,
 *  если не барьер и цена меньше (начальная клетка цены не получает); переход уровня — не больше двух сдвигов (FUN_082d2290).
 *  Не нашлось — начальная клетка. */
function smallMapSearch(g: MenGrid, from: Cell, fits: (c: Cell) => boolean): Cell {
  const ok = (x: number, y: number) => inMap(g, x, y) && passable(g.map[mapIndex(g, x, y)]);
  const st = smallMapStart(g, from);
  if (!st) return from;
  const dist = new Map<number, number>();
  const cost = (q: Cell) => { if (!ok(q.x, q.y)) return -1; return dist.get(mapIndex(g, q.x, q.y)) ?? FREE_COST; };
  let cur: Cell[] = [st], p1: Cell[] = [], p2: Cell[] = [], level = 0;
  while (cur.length) {
    while (cur.length) {
      const q = cur.pop()!;
      if (fits(q)) return q;
      for (const [dirs, add, into] of [[ODD_DIRS, 1, p1], [EVEN_DIRS, 2, p2]] as const) { // число: цена +1 / +2
        for (const d of dirs) {
          const n = step(q.x, q.y, d), w = cost(n), nd = level + add;
          if (w < 0 || !(nd < w)) continue;
          dist.set(mapIndex(g, n.x, n.y), nd);
          (into as Cell[]).push(n);
        }
      }
    }
    for (let k = 0; k < 2; k++) { cur = p1; p1 = p2; p2 = []; level++; if (cur.length) break; } // число: FUN_082d2290 — не больше двух сдвигов
  }
  return st;
}
const FREE_COST = 0x7fff; // число: «не посещено» сетки расстояний cRouteSearchTD
/** FUN_081525c0 (начало волны FUN_081529f0) 📖: сама клетка карты, если тип годен (DAT_084c9320), иначе первая годная на
 *  кольцах r = 1, 2, … от (x − r, y) по 2r шагов направлениями 1, 3, 5, 7 (проверка — до шага); нет — null. */
export function smallMapStart(g: MenGrid, from: Cell): Cell | null {
  const ok = (x: number, y: number) => inMap(g, x, y) && passable(g.map[mapIndex(g, x, y)]);
  let st: Cell | null = ok(from.x, from.y) ? from : null;
  for (let r = 1; !st && r < RING_LIMIT; r++) {
    let q = { x: from.x - r, y: from.y };
    for (const d of RING_SIDES) for (let i = 0; i < 2 * r && !st; i++) { if (ok(q.x, q.y)) st = q; else q = step(q.x, q.y, d); } // число: 2r шагов на сторону
  }
  return st;
}

const VOID_PLACED = 3, VOID_LEFT = 2, F8_HIGH = 0xf0; // число: +0xfc — 3 «стоит», 2 «вышел из постройки»; +0xf8 без подклетки

const SLAVE = 25; // число: каста раба (0x19 в ChangeToEmuMode)
const NO_LOAD_SHAPE = 0; // число: картинка груза ресурса 7 «нет» (FUN_082509d0(this, 7) в cMan_Slave::vslot61)
const CASTE_MITEM = 5, CASTE_LAMA = 28, CASTE_JAGUAR = 2; // число: ChangeToEmuMode mode 3 — предмет каста 5; лама 0x1c и ягуар 2 не берут
type AddMan = ((b: Building, m: Man) => boolean) | null;

/** Перенос в клетку цели (ChangeToEmuMode, mode 0 и mode 3, status < 2): цель в ромбе и путь TD к ней есть (FUN_081520e0) —
 *  x, y := цель, подклетка, +0xfc = 3, +0x100 = 0; rsFrom := цель. */
function carryToDest(c: MoveCtx, m: Man): boolean {
  const mv = m.combat!.mv;
  if (!inMen(c.g, mv.destX, mv.destY) || !waveMap(c.g, cellOf(m), cellOf({ x: mv.destX, y: mv.destY }))) return false;
  m.x = mv.destX; m.y = mv.destY;
  m.unkF8 = (m.unkF8 & F8_HIGH) | subcellBits(m.x, m.y);
  m.voidPosReason = VOID_PLACED; m.unk100 = 0;
  mv.rsFromX = mv.destX; mv.rsFromY = mv.destY;
  return true;
}

/** cMan::ChangeToEmuMode одного человека (см. emuModeAll); `leader` — командир подчинённого, иначе null. */
function emuMode(c: MoveCtx | null, m: Man, leader: Man | null, addMan: AddMan = null): void {
  if (!(m.cur[0] > 0 && m.doing !== DOING_2 && m.doing !== DOING_GHOST)) return;
  emuModeLive(c, m, leader, addMan);
  // конец ChangeToEmuMode (cMan.c 0x80971b7): путь, осмотр, UserCmd_Clear — приказ провинции в Realm не переходит (иначе
  // всплыл бы при следующем входе: combatEnter приказ сохраняет — для отданных в Realm) 📖, этап 47
  if (m.combat) m.combat.mv.userCmd = null;
}

function emuModeLive(c: MoveCtx | null, m: Man, leader: Man | null, addMan: AddMan): void {
  m.cur[1] = m.max[1];
  // man vslot 0xfc у касты 0x19 — cMan_Slave::vslot61 0x8251e20: цель +0x210 := 0, res1/res2 := 7, стадия := 0, картинка груза
  // FUN_082509d0(this, 7) = 0 📖. Команду носильщика порта (живое поле экономики m.work, в .tsg его нет) модуль экономики
  // стирает при следующем входе (resetWork) — здесь только картинка (поле сохранения).
  if (m.caste === SLAVE) m.unkB1 = NO_LOAD_SHAPE;
  if (!c || !m.combat) return; // живого состояния нет — приказов нет
  const { rt, mv } = m.combat;
  if (m.building === 0) {
    if (rt.mode === MODE.move && rt.status < STATUS.walkBld) carryToDest(c, m);
    // mode 3 «подобрать» (cMan.c 1367…1455): перенос, как mode 0, и в клетке цели (prov.vslot40 — матрица людей) предмет:
    // cMitemObj (каста 5) с предметом (vtbl+0xa4); не лама (0x1c) и не ягуар (2), боец (vslot2) — FUN_080a8120 (взять, надеть
    // FUN_080a81f0; нет места — предупреждение) и prov.vslot53 0x81d0370 (Man_Vaporize предмета, предмет := 0)
    if (rt.mode === MODE.pickUp && rt.status < STATUS.walkBld && carryToDest(c, m)) {
      const o = manAt(c.g, mv.destX, mv.destY);
      if (o && o.caste === CASTE_MITEM && o.mitem?.item && m.caste !== CASTE_LAMA && m.caste !== CASTE_JAGUAR
        && isFighter(fighterFor(c, m)) && takeItem(c, m, o.mitem.item)) {
        c.emit?.({ type: 'itemPicked', province: c.province, man: m.index, item: o.mitem.item.type, obj: o.index });
        o.mitem.item = null;
        o.doing = DOING_GHOST; removeFromGrid(c.g, o);
      }
    }
    if (!leader && rt.mode === MODE.toBuilding && (rt.status === STATUS.walkBld || rt.status === STATUS.needRouteBld)) {
      const b = c.building(mv.destBuilding);
      if (b && waveMapBuilding(c.g, cellOf(m), b)) enterEmu(c, m, b, addMan);
    }
    if (leader && leader.building !== 0 && m.building === 0) {
      const b = c.building(leader.building);
      if (b && waveMapBuilding(c.g, cellOf(m), b)) enterEmu(c, m, b, addMan);
    }
  } else if (mv.userCmd?.cmd === CMD.leave) {
    const b = c.building(m.building);
    if (b) { if (removeFromSlots(b, m.index) && b.menInside > 0) b.menInside--; } // FUN_081b4220: слот — дыра (этап 50, п. 16)
    m.voidPosReason = VOID_LEFT; m.unk100 = m.building; m.building = 0; m.x = NO_POS; m.y = NO_POS;
  }
}

/** cProvince::EnterBuilding vslot35 0x81d2b70 для человека вне реального режима: провинция ещё реальная, враги есть и
 *  постройка — выход (vslot34 = 1: палатка, дорожный камень) — отказ; мест нет (cBuilding::vslot7 AddMan: menInside < room,
 *  шов экономики SimContext.addMan) — отказ; иначе +0xe9 := постройка (x, y не меняются). Без шва экономики — мест не
 *  считает (как до этапа 39). */
function enterEmu(c: MoveCtx, m: Man, b: Building, addMan: AddMan): void {
  if (provLive(c.p).battle?.hostiles && isExitBuilding(b)) return;
  if (addMan) { if (!addMan(b, m)) return; }
  else if (!b.workers.includes(m.index)) { addToSlots(b, m.index); b.menInside++; }
  m.building = b.index;
}
