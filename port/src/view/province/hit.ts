// Попадание: точка экрана → мир → клетка карты / человек / постройка. Для ввода (прокрутка, выделение — следующий кусок).
//   Человек — рамка касты (FUN_080991d0: таблица 0x85a2000 {x, y, w, h} от центра клетки + сдвиг идущего FUN_080997e0 —
//   поза `o.pose`, как у рисования; та же рамка — красная рамка выделенного в cProvince::Paint 0x81d93b0 📖); из нескольких —
//   нарисованный позже (ниже на экране) ❓.
//   Постройка — непрозрачный пиксель её картинки (кадр 0) под точкой; из нескольких — нарисованная позже ❓
//   (функцию попадания оригинала по постройкам не разбирали; оригинал знает занятые клетки — маска +0x5c).
//   Клетка — ромб, содержащий точку (geometry.cellAt, ❓ своё обращение проекции, проверено тестом как обратная).

import type { Building, Man, Province } from '../../core/index.ts';
import type { Resources } from '../resources.ts';
import { buildingFile, buildingImagePos } from './buildings.ts';
import { cellAt, cellCenter, CELL_H, FAR, MAN_H, MAN_W, type Pt, type Rect } from './geometry.ts';
import { manMatrix, manShift, menOnMap, peopleOnScreen, type PeopleOptions } from './people.ts';
import { MAN_RECTS } from './tables.gen.ts';

export const screenToWorld = (p: Pt, view: Pt, win: Rect): Pt => ({ x: p.x - win.x + view.x, y: p.y - win.y + view.y });
export const worldToScreen = (p: Pt, view: Pt, win: Rect): Pt => ({ x: p.x - view.x + win.x, y: p.y - view.y + win.y });
export const inWindow = (p: Pt, win: Rect): boolean => p.x >= win.x && p.y >= win.y && p.x < win.x + win.w && p.y < win.y + win.h;

/** Клетка карты под точкой экрана (ближний вид). */
export function cellUnder(p: Pt, view: Pt, win: Rect): Pt { const w = screenToWorld(p, view, win); return cellAt(w.x, w.y); }
/** Клетка постановки постройки w×h (столбцы +0xa0, строки +0xa4) под курсором, ближний вид: движение мыши при mouseState 5
 *  (cProvince 0x81dd0xx, ветка вида 0) — y курсора минус половина высоты рамки постройки FUN_081b0a10 ((w + h)·cellH1 / 2),
 *  x без сдвига 📖 ✅ W0 эталона (лагерь 2×2 под (250, 450) — в (39, 78): люди входят из клеток над ним). */
export function placeCellUnder(p: Pt, view: Pt, win: Rect, w: number, h: number): Pt {
  return cellUnder({ x: p.x, y: p.y - ((((w + h) * CELL_H) >>> 1) >>> 1) }, view, win);
}
/** Клетка матрицы людей под точкой экрана. */
export function manCellUnder(p: Pt, view: Pt, win: Rect): Pt { const w = screenToWorld(p, view, win); return cellAt(w.x, w.y, MAN_W, MAN_H); }

/** Рамка человека на экране по центру его клетки c (FUN_080991d0). */
export function manRect(m: Pick<Man, 'caste'>, c: Pt): Rect {
  const r = MAN_RECTS[m.caste] ?? MAN_RECTS[0] ?? [0, 0, 0, 0];
  return { x: c.x - (r[2] >> 1) + r[0], y: c.y - r[3] + r[1], w: r[2], h: r[3] };
}

export function manAt(p: Pt, prov: Province, view: Pt, win: Rect, o: PeopleOptions = {}): Man | null {
  if (!inWindow(p, win)) return null;
  let hit: Man | null = null;
  for (const { man, c } of peopleOnScreen(prov, view, win, o)) {
    const r = manRect(man, c);
    if (p.x >= r.x && p.y >= r.y && p.x < r.x + r.w && p.y < r.y + r.h) hit = man;
  }
  return hit;
}

/** Люди, чьи точки рисования (центр клетки + сдвиг идущего) попали в прямоугольник экрана (рамка выделения левой кнопкой;
 *  у оригинала — пересечение рамки человека FUN_080991d0 с рамкой выделения ❓ в порте не так). */
export function menInRect(r: Rect, prov: Province, view: Pt, win: Rect, o: PeopleOptions = {}): Man[] {
  return peopleOnScreen(prov, view, win, o).filter(({ c }) => c.x >= r.x && c.y >= r.y && c.x < r.x + r.w && c.y < r.y + r.h).map(x => x.man);
}

export function buildingAt(p: Pt, res: Resources, prov: Province, view: Pt, win: Rect): Building | null {
  if (!inWindow(p, win)) return null;
  let hit: Building | null = null;
  for (const b of prov.buildings) {
    const file = buildingFile(b);
    if (!file || !res.has(file)) continue;
    const fr = res.sprite(file).sprite.frames[0], q = buildingImagePos(b);
    const x = p.x - (win.x + q.x - view.x + fr.x), y = p.y - (win.y + q.y - view.y + fr.y);
    if (x >= 0 && y >= 0 && x < fr.width && y < fr.height && fr.pixels[y * fr.width + x] !== 0) hit = b;
  }
  return hit;
}

/** Клетка матрицы людей (cw × ch) под точкой мира `r` — разбор полуклеток с диагоналями ромба: начало FUN_081dde10 /
 *  FUN_081de1f0 / FUN_081dd510 / FUN_081dd990 (один и тот же разбор, сетка ближнего или дальнего вида) 📖. */
export function selCornerCell(r: Pt, cw: number, ch: number): Pt {
  const hw = cw >> 1, hh = ch >> 1;
  const q = Math.floor(r.x / hw), rx = r.x - q * hw, rq = Math.floor(r.y / hh), ry = r.y - rq * hh;
  let col = q >> 1, row = rq;
  if ((q & 1) === 0) {
    if ((rq & 1) === 0) { if (cw * ry > ch * rx) row = rq + 1; }
    else if (cw * ry > ch * (hw - rx)) row = rq + 1;
  } else if ((rq & 1) === 0) {
    if (ch * (hw - rx) < cw * ry) { col++; row = rq + 1; }
  } else if (cw * ry <= ch * rx) col++;
  else row = rq + 1;
  return { x: col, y: row };
}

const overlaps = (b: Rect, r: Rect) => Math.min(b.x + b.w, r.x + r.w) - Math.max(b.x, r.x) >= 1 && Math.min(b.y + b.h, r.y + r.h) - Math.max(b.y, r.y) >= 1;

/** Обход матрицы людей для рамки (общий для FUN_081dde10 и FUN_081de1f0): строки от клетки угла − 2, `rows` строк; в строке
 *  клетки от неё − 1, `cols` клеток; берётся человек клетки своего `tribe`, чья рамка `rectOf` пересекает рамку `r`. */
function walkSelection(r: Rect, prov: Province, tribe: number, cw: number, ch: number, rows: number, cols: number, rectOf: (m: Man) => Rect): Man[] {
  const c0 = selCornerCell(r, cw, ch);
  const ROWS_ABOVE = 2, COLS_LEFT = 1; // число: FUN_081dde10 / FUN_081de1f0 — local_70 = row − 2, iVar7 = col − 1
  const mm = manMatrix(menOnMap(prov)), out: Man[] = [];
  for (let y = c0.y - ROWS_ABOVE, i = 0; i < rows; i++, y++) {
    for (let x = c0.x - COLS_LEFT, j = 0; j < cols; j++, x++) {
      const m = mm.get(y * 0x10000 + x); // число: ключ клетки manMatrix
      if (m && m.tribe === tribe && overlaps(rectOf(m), r)) out.push(m);
    }
  }
  return out;
}

/**
 * Выделение рамкой в ближнем виде — FUN_081dde10 (команда 0xb/0xd, режим 0) 📖: клетка матрицы людей под левым верхним углом
 * рамки (selCornerCell), затем обход матрицы — строки от неё −2, (h+9)/10 + 6 строк; в строке клетки от неё −1,
 * (w+31)/32 + 2 клеток; человек клетки своего `tribe` берётся, если его рамка (FUN_080991d0 — рамка касты от центра
 * клетки со сдвигом идущего) пересекается с рамкой выделения (пересечение не меньше 1×1). Порядок — строки, затем клетки
 * в строке (y, затем x) ✅ order-1 этапа 21. `r` — рамка в мире ближнего вида.
 */
export function menInSelection(r: Rect, prov: Province, tribe: number, o: PeopleOptions = {}): Man[] {
  const ROWS_EXTRA = 6, COLS_EXTRA = 2; // число: FUN_081dde10 — +6 строк, +2 клетки
  const rows = Math.trunc((r.h + (MAN_H >> 1) - 1) / (MAN_H >> 1)) + ROWS_EXTRA, cols = ((r.w + MAN_W - 1) >> 5) + COLS_EXTRA; // число: (h+9)/10, (w+0x1f)>>5
  return walkSelection(r, prov, tribe, MAN_W, MAN_H, rows, cols, m => {
    const c = cellCenter(m.x, m.y, MAN_W, MAN_H), sh = manShift(m, o.pose?.(m));
    return manRect(m, { x: c.x + sh.x, y: c.y + sh.y });
  });
}

const FAR_SHIFT = 5, FAR_BOX = 4, FAR_BOX_DX = 2, FAR_BOX_DY = 3; // число: FUN_080992d0 — сдвиг идущего / 5, рамка 4×4, −2 / −3
/** Рамка человека в мире дальнего вида — FUN_080992d0 📖: x = mx·mw − (my нечётная ? mw/2 : 0) + mw/2 + sx/5 − 2,
 *  y = my·(mh/2) + sy/5 − 3, 4×4 (деление C — к нулю; sx, sy — сдвиг идущего FUN_080997e0). Та же рамка — кольцо точки
 *  человека на дальнем виде (FUN_0809b6e0). */
export function manRectFar(m: Pick<Man, 'x' | 'y'>, sh: Pt): Rect {
  const hw = FAR.mw >> 1;
  return {
    x: m.x * FAR.mw - (m.y & 1 ? hw : 0) + hw + Math.trunc(sh.x / FAR_SHIFT) - FAR_BOX_DX,
    y: m.y * (FAR.mh >> 1) + Math.trunc(sh.y / FAR_SHIFT) - FAR_BOX_DY, w: FAR_BOX, h: FAR_BOX,
  };
}

/**
 * Выделение рамкой в дальнем виде — FUN_081de1f0 (команда 0xb/0xd, режим 1) 📖: как FUN_081dde10, но по сетке людей дальнего
 * вида (FAR.mw × FAR.mh, cProvince +0x400e4/+0x400e8), (w+5)/6 + 2 клеток в строке, ((h+1)>>1) + 4 строк; рамка человека —
 * FUN_080992d0 (manRectFar). `r` — рамка в мире дальнего вида.
 */
export function menInSelectionFar(r: Rect, prov: Province, tribe: number, o: PeopleOptions = {}): Man[] {
  const ROWS_EXTRA = 4, COLS_EXTRA = 2; // число: FUN_081de1f0 — +4 строки, +2 клетки
  const rows = ((r.h + 1) >> 1) + ROWS_EXTRA, cols = Math.trunc((r.w + FAR.mw - 1) / FAR.mw) + COLS_EXTRA; // число: (h+1)>>1, (w+5)/6
  return walkSelection(r, prov, tribe, FAR.mw, FAR.mh, rows, cols, m => manRectFar(m, manShift(m, o.pose?.(m))));
}

/**
 * Человек под точкой мира дальнего вида — FUN_081dd990 (движение мыши, вид 1 → cProvince +0x40e44) 📖: клетка людей под
 * точкой (selCornerCell), обход 7 строк от неё −2 × 3 клеток от неё −1; живой (HP > 0, действие ≠ 2, ≠ 10) человек любого
 * племени, в чью рамку FUN_080992d0 попала точка; из нескольких — последний по обходу. Видимость Man_IsVisibleToPlayer
 * (туман, ≠ 2) — `o.sight` (этап 33); клетки вне карты не проверяются ❓.
 */
export function manAtFar(w: Pt, prov: Province, o: PeopleOptions = {}): Man | null {
  return manUnderWalk(w, prov, FAR.mw, FAR.mh, m => manRectFar(m, manShift(m, o.pose?.(m))), o.sight);
}

/**
 * Человек под точкой мира ближнего вида — FUN_081dd510 (кадр провинции FUN_081e76e0, вид 0 → cProvince +0x40e44; его берут
 * правая кнопка FUN_081e0510 событие 2 — приказ, и курсор) 📖: тот же обход, что FUN_081dd990, по сетке людей ближнего вида
 * (MAN_W × MAN_H, cMap +0x400d8/+0x400dc); рамка человека — FUN_080991d0 (рамка касты от центра клетки со сдвигом идущего,
 * manRect). Видимость Man_IsVisibleToPlayer ≠ 2 — `o.sight` (fog.ts manSight; нет — видны все).
 */
export function manAtNear(w: Pt, prov: Province, o: PeopleOptions = {}): Man | null {
  return manUnderWalk(w, prov, MAN_W, MAN_H, m => {
    const c = cellCenter(m.x, m.y, MAN_W, MAN_H), sh = manShift(m, o.pose?.(m));
    return manRect(m, { x: c.x + sh.x, y: c.y + sh.y });
  }, o.sight);
}

/** Обход FUN_081dd510 / FUN_081dd990: клетка людей под точкой (selCornerCell), 7 строк от неё −2 × 3 клетки от неё −1; живой
 *  (HP > 0, действие ≠ 2, ≠ 10) человек любого племени, в чью рамку попала точка; из нескольких — последний по обходу. */
function manUnderWalk(w: Pt, prov: Province, cw: number, ch: number, rectOf: (m: Man) => Rect, sight?: (m: Man) => number): Man | null {
  const c0 = selCornerCell(w, cw, ch);
  const ROWS = 7, COLS = 3, ROWS_ABOVE = 2, COLS_LEFT = 1; // число: FUN_081dd510 / FUN_081dd990 — 7 строк × 3 клетки от (col − 1, row − 2)
  const DYING = 2, GHOST = 10, UNSEEN = 2; // число: cMan.doing — пропуск (+0x11c ≠ 2, ≠ 10); Man_IsVisibleToPlayer = 2 — не виден
  const mm = manMatrix(menOnMap(prov));
  let hit: Man | null = null;
  for (let i = 0, y = c0.y - ROWS_ABOVE; i < ROWS; i++, y++) {
    for (let j = 0, x = c0.x - COLS_LEFT; j < COLS; j++, x++) {
      const m = mm.get(y * 0x10000 + x); // число: ключ клетки manMatrix
      if (!m || (m.cur[0] ?? 0) <= 0 || m.doing === DYING || m.doing === GHOST) continue;
      const b = rectOf(m);
      if (w.x >= b.x && w.y >= b.y && w.x < b.x + b.w && w.y < b.y + b.h && (sight?.(m) ?? 0) !== UNSEEN) hit = m;
    }
  }
  return hit;
}
