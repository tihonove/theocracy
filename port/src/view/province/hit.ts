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
import { cellAt, CELL_H, MAN_H, MAN_W, type Pt, type Rect } from './geometry.ts';
import { peopleOnScreen, type PeopleOptions } from './people.ts';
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
