// Камера провинции: положение (cProvince+0x40dc0/+0x40dc4 — Province.viewX/viewY сохранения), вид (+0x40b30: 0 ближний,
// 1 дальний, 2 карта провинции; при сохранении — Province.enterView +0x40dd0), переходы между видами и границы.
// Источник — theocracy.real 📖, сверено с кадрами эталона ✅ (tests/province-view.test.ts):
//   при входе в провинцию камера и вид — из сохранения как есть (журнал эталона «Coord1 3549;1978», «Coord1 340;192» ✅);
//   FUN_081d8c30 «Change View to 2 from 1»: x' = ((w/2 + x)·0x12)/0x60 − w/2, y' = (h/2 + y)/5 − h/2 (w, h — окно карты);
//   FUN_081d8970 «Change View to 1 from 2» (кнопка «ближний» в дальнем виде включает выбор точки, затем клик по карте —
//     точка p окна): x' = ((p.x + x)·0x60)/0x12 − w/2, y' = (y + p.y)·5 − h/2;
//   затем FUN_081d90a0 / FUN_081d9190 (BoundCoord1/2): не меньше нуля (у провинций без рамки +0x40e80 = 0) по x, не меньше
//   2·клетки по y, не больше (мир − окно); у дальнего вида — ещё «середина», если окно больше мира.
// Окно карты: 800×546 под верхней полосой; с открытой боковой панелью (построек, людей) — 640×546 ✅ (кадры province-*).

import type { Pt, Rect } from './geometry.ts';
import { CELL_H, CELL_W, FAR } from './geometry.ts';

export type ViewId = 0 | 1 | 2; // число: виды 0/1/2 (cProvince+0x40b30)
export const VIEW_NEAR = 0, VIEW_FAR = 1, VIEW_MAP = 2; // число: cProvince+0x40b30 (FUN_081d8970/8c30/8ed0)

/** Окно карты: без боковой панели и с ней (cVOProvinceMap 0, 0x1e, 0x280, 0x222 — с панелью; cVOSidePanel 0x280…). */
export const WIN_FULL: Rect = { x: 0, y: 0x1e, w: 800, h: 0x222 }; // число: окно 800×546 ✅ кадр province-new
export const WIN_PANEL: Rect = { x: 0, y: 0x1e, w: 0x280, h: 0x222 }; // число: FUN_080bc060 — cVOProvinceMap (0, 0x1e, 0x280, 0x222)

const NEAR_TO_FAR_X = 0x12, NEAR_TO_FAR_DIV = 0x60, NEAR_TO_FAR_Y = 5; // число: FUN_081d8c30 / FUN_081d8970 (·0x12/0x60, /5, ·5)

/** Ближний → дальний (FUN_081d8c30). */
export function nearToFar(v: Pt, win: Rect): Pt {
  const hw = win.w >> 1, hh = win.h >> 1;
  return { x: Math.trunc(((hw + v.x) * NEAR_TO_FAR_X) / NEAR_TO_FAR_DIV) - hw, y: Math.trunc((hh + v.y) / NEAR_TO_FAR_Y) - hh };
}

/** Дальний → ближний с точкой окна p в центре (FUN_081d8970). */
export function farToNear(v: Pt, p: Pt, win: Rect): Pt {
  return { x: Math.trunc(((p.x + v.x) * NEAR_TO_FAR_DIV) / NEAR_TO_FAR_X) - (win.w >> 1), y: (v.y + p.y) * NEAR_TO_FAR_Y - (win.h >> 1) };
}

/** Размер мира в пикселях вида (cMap view1W/H ближний, view2W/H дальний) — FUN_080781d0 (cMap::SetSize):
 *  W·клетка − клетка/2, H·(высота/2) − высота/2 📖. */
export function worldPx(grid: { w: number; h: number }, far: boolean): { w: number; h: number } {
  const cw = far ? FAR.cw : CELL_W, ch = far ? FAR.ch : CELL_H;
  return { w: grid.w * cw - (cw >> 1), h: ((grid.h * ch) >> 1) - (ch >> 1) };
}

/**
 * BoundCoord1/2 (FUN_081d90a0 ближний / FUN_081d9190 дальний): нижние границы — у провинции с рамкой (+0x40e80 ≠ 0)
 * (клетка·16) по обеим осям, без рамки — x ≥ 0, y ≥ 2·высота клетки; верхние — мир − нижняя граница − окно.
 * Дальний вид затем сдвигает «на половину недостачи», если окно больше мира. Провинции Prophecy — с рамкой ✅
 * (дальний вид эталона: y = 192 = 12·16 при расчётных 177 и 189). Размер мира — worldPx (FUN_080781d0).
 */
export function boundView(v: Pt, win: Rect, world: { w: number; h: number }, far: boolean, framed = true): Pt {
  const cw = far ? FAR.cw : CELL_W, ch = far ? FAR.ch : CELL_H;
  const FRAME = 4; // число: FUN_081d90a0 — (клетка) << 4
  const minX = framed ? cw << FRAME : 0, minY = framed ? ch << FRAME : ch * 2; // число: без рамки — (высота клетки)·2
  let x = v.x, y = v.y;
  if (x < minX) x = minX;
  if (world.w - minX < x + win.w) x = world.w - minX - win.w;
  if (y < minY) y = minY;
  if (world.h - minY < y + win.h) y = world.h - minY - win.h;
  if (far) { if (x < minX) x = x + Math.trunc((minX - x) / 2); if (y < minY) y = y + Math.trunc((minY - y) / 2); } // число: FUN_081d9190 — половина недостачи
  return { x, y };
}
