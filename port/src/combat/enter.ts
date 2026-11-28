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
import { BUILDING_TYPES, rngNext, rndScaled, subcellBits } from '../core/index.ts';
import { combatEnter, moveCtx } from './frame.ts';
import { gridFor, inMen, NO_POS } from './grid.ts';
import { MODE, STATUS, provLive } from './live.ts';
import type { MoveCtx } from './move.ts';
import { CMD } from './orders.ts';
import { cellOf, waveMap, waveMapBuilding } from './route.ts';
import { manSetsClear, manSetsRebuild } from './team.ts';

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
  radarPrep: (_s: GameState, p: number, ctx: SimContext): void => { const t = ctx.terrain?.(p); if (t) radarRng(t, ctx.rng); },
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
 *  Не сделано (out/assumptions.md ❓): mode 3 (подобрать предмет — перенос и подбор), vslot 0xfc у касты 25 и prov.vslot61
 *  (vtbl+0xb0 = 6/7), vtbl+0x98 → +0x44, ReplaceToSmallMap FUN_081c98d0 (стоящих у края карты — внутрь), вместимость vslot7.
 *  Без карты (ctx без terrain) — только п. 1. */
export function emuModeAll(s: GameState, prov: number, ctx?: SimContext): void {
  const p = s.save.game.realm.provinces.items[prov];
  if (!p) return;
  const g = ctx ? gridFor(s, prov, ctx.terrain) : null;
  const c = g && ctx ? moveCtx(s, prov, g, ctx) : null;
  for (const l of p.men) {
    if (!l) continue;
    for (const gr of [...l.groups]) { emuMode(c, gr.leader, null); for (const m of [...gr.members]) emuMode(c, m, gr.leader); }
    for (const m of [...l.singles]) emuMode(c, m, null);
  }
}

const isExitBuilding = (b: Building): boolean => EXIT_TYPES.has(BUILDING_TYPES[b.type] ?? ''); // vslot34 = 1: cBld_Tent, cBld_RoadStone
const EXIT_TYPES = new Set(['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E']);
const VOID_PLACED = 3, VOID_LEFT = 2, F8_HIGH = 0xf0; // число: +0xfc — 3 «стоит», 2 «вышел из постройки»; +0xf8 без подклетки

/** cMan::ChangeToEmuMode одного человека (см. emuModeAll); `leader` — командир подчинённого, иначе null. */
function emuMode(c: MoveCtx | null, m: Man, leader: Man | null): void {
  if (!(m.cur[0] > 0 && m.doing !== DOING_2 && m.doing !== DOING_GHOST)) return;
  m.cur[1] = m.max[1];
  if (!c || !m.combat) return; // живого состояния нет — приказов нет
  const { rt, mv } = m.combat;
  if (m.building === 0) {
    if (rt.mode === MODE.move && rt.status < STATUS.walkBld && inMen(c.g, mv.destX, mv.destY)
      && waveMap(c.g, cellOf(m), cellOf({ x: mv.destX, y: mv.destY }))) {
      m.x = mv.destX; m.y = mv.destY;
      m.unkF8 = (m.unkF8 & F8_HIGH) | subcellBits(m.x, m.y);
      m.voidPosReason = VOID_PLACED; m.unk100 = 0;
      mv.rsFromX = mv.destX; mv.rsFromY = mv.destY;
    }
    if (!leader && rt.mode === MODE.toBuilding && (rt.status === STATUS.walkBld || rt.status === STATUS.needRouteBld)) {
      const b = c.building(mv.destBuilding);
      if (b && waveMapBuilding(c.g, cellOf(m), b)) enterEmu(c, m, b);
    }
    if (leader && leader.building !== 0 && m.building === 0) {
      const b = c.building(leader.building);
      if (b && waveMapBuilding(c.g, cellOf(m), b)) enterEmu(c, m, b);
    }
  } else if (mv.userCmd?.cmd === CMD.leave) {
    const b = c.building(m.building);
    if (b) { const i = b.workers.indexOf(m.index); if (i >= 0) { b.workers.splice(i, 1); if (b.menInside > 0) b.menInside--; } }
    m.voidPosReason = VOID_LEFT; m.unk100 = m.building; m.building = 0; m.x = NO_POS; m.y = NO_POS;
  }
}

/** cProvince::EnterBuilding vslot35 0x81d2b70 для человека вне реального режима: провинция ещё реальная, враги есть и
 *  постройка — выход (vslot34 = 1: палатка, дорожный камень) — отказ; вместимость (vslot 0x24 → vslot7) — не проверяется ❓;
 *  иначе +0xe9 := постройка (x, y не меняются). */
function enterEmu(c: MoveCtx, m: Man, b: Building): void {
  if (provLive(c.p).battle?.hostiles && isExitBuilding(b)) return;
  m.building = b.index;
  if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }
}
