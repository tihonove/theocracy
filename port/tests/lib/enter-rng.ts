// ГСЧ подготовки карты при входе в провинцию (cProvince::vslot1 0x81c81d0, между AISpawnArmy и AIPlaceWorkers) — вывод
// stages/17-ai-tactics/out/notes-enter-rng.md 📖 (псевдокод cProvince.c, cMapAnim.c, cBird.c, _other/081b0000-081bffff.c).
// По порядку вызовов RandomServer:
//  1. FUN_0814e3d0 — анимации карты mapNN.anim: cMapAnim::cMapAnim 0x814d2d0 → FUN_0814d600: запись с режимом старта 1 —
//     1 Rnd (случайный кадр); режим 0 — нет;
//  2. птицы: ⌊W·H/100⌋ (W, H — ширина и высота провинции в клетках карты: W = ширина .map − 1, как cMap::SetupMap), каждая —
//     ⌊6·Rnd⌋ (вид) + cBird::cBird 0x8174740: вид 2 или 5 — ещё 1 Rnd, затем 1 Rnd (фаза) + FUN_081762e0 — 2 Rnd (место);
//  3. FUN_0813c120 — Place каждой постройки, кроме Tent (vslot 0x14 ≠ 0x34): FUN_081b3850 → FUN_081b0410
//     (cBuildingLeavePositions::Mix): n мест выхода типа, n > 1 — n Rnd.
import { rngNext, rndScaled, type RngState } from '../../src/core/index.ts';

export interface MapPrep { w: number; h: number; animStartModes: readonly number[]; leaveCounts: readonly number[] }
const BIRD_KINDS = 6; // число: ⌊6·Rnd⌋ — вид птицы (cProvince::vslot1)
const BIRD_AREA = 100; // число: птиц ⌊W·H/100⌋
const BIRD_EXTRA = new Set([2, 5]); // число: виды cBird с лишним Rnd (case 2: ⌊2·Rnd⌋, case 5: ⌊8·Rnd⌋)
const BIRD_FIXED = 3; // число: 1 (фаза ⌊Rnd·кадров⌋) + 2 (FUN_081762e0: x, y)

/** Прогнать ГСЧ подготовки карты; вернуть число вызовов. */
export function mapPrepRng(r: RngState, m: MapPrep): number {
  const c0 = r.count;
  for (const mode of m.animStartModes) if (mode === 1) rngNext(r);
  const birds = Math.floor(m.w * m.h / BIRD_AREA);
  for (let i = 0; i < birds; i++) {
    if (BIRD_EXTRA.has(rndScaled(r, BIRD_KINDS))) rngNext(r);
    for (let k = 0; k < BIRD_FIXED; k++) rngNext(r);
  }
  for (const n of m.leaveCounts) if (n > 1) for (let k = 0; k < n; k++) rngNext(r);
  return (r.count - c0) | 0;
}
