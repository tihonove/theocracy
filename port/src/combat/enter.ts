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
import type { GameState, ProvinceTerrain, RngState, SimContext } from '../core/index.ts';
import { rngNext, rndScaled } from '../core/index.ts';
import { combatEnter } from './frame.ts';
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
  provinceLeave: (s: GameState, p: number): void => { emuModeAll(s, p); const pv = s.save.game.realm.provinces.items[p]; if (pv) manSetsClear(pv); }, // cProvince::vslot2: наборы пусты
};

/** Выход из провинции: FUN_081c9da0 — по спискам каждого племени (командиры с подчинёнными, одиночки) cMan::ChangeToEmuMode
 *  0x80965a0 📖: живой (hp > 0), не doing 2 и не призрак (10) — выносливость до полной (st = maxSt) ✅ c0.tsg и W0 эталона
 *  (в лагере ST падает до 6738 из 8000, в .tsg после выхода — 8000). Остальное ChangeToEmuMode (vslot 0xfc у касты 25,
 *  перенос идущего в клетку цели с voidPosReason 3, вход в постройку цели) не сделано — out/assumptions.md ❓. */
export function emuModeAll(s: GameState, prov: number): void {
  const p = s.save.game.realm.provinces.items[prov];
  if (!p) return;
  for (const l of p.men) {
    if (!l) continue;
    for (const m of [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]) {
      if (m.cur[0] > 0 && m.doing !== DOING_2 && m.doing !== DOING_GHOST) m.cur[1] = m.max[1];
    }
  }
}
