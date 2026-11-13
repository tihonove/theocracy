// Рамка выделения провинции (этап 14, кусок В): cProvince::Paint 0x81d93b0 (cProvince.c:29229…) — в самом конце сцены,
// после людей и красных рамок выбранных, до украшений рамки экрана. Чистый код. Разбор — notes/windows-cursors.md §1.
//   Рисуется, пока левая кнопка нажата и selRect.w ≠ 0 и h ≠ 0; экранная точка X = selRect.x + окно.x − камера.x (то же Y).
//   Две вложенные рамки (цикл «< 2»): HLine (X, Y, w), VLine (X, Y, h), HLine (X, Y + h − 1, w), VLine (X + w − 1, Y, h);
//   затем X + 1, Y + 1, w − 2, h − 2 (меньше 2 → 1). Непрозрачно (HLine_/VLine_), отсечение — окно карты.
//   Цвет — SELECTBOX_R/G/B selap.txt [OtherValues] (параметр). ✅ кадры drag-* (толщина 2, размер |курсор − начало|).
import { fill, rgb565, type Frame, type Rect } from '../../frame.ts';

const RINGS = 2; // число: cProvince::Paint — цикл «local_b1 < 2»

/** Нарисовать рамку r (экран) с отсечением clip; rgb — SELECTBOX_R/G/B. */
export function paintSelectBox(f: Frame, r: Rect, clip: Rect, rgb: readonly [number, number, number]): void {
  if (r.w === 0 || r.h === 0) return;
  const c = rgb565(rgb[0], rgb[1], rgb[2]);
  const line = (x: number, y: number, w: number, h: number) => {
    const a = { x: Math.max(x, clip.x), y: Math.max(y, clip.y), w: 0, h: 0 };
    a.w = Math.min(x + w, clip.x + clip.w) - a.x; a.h = Math.min(y + h, clip.y + clip.h) - a.y;
    if (a.w > 0 && a.h > 0) fill(f, c, a);
  };
  let { x, y, w, h } = r;
  for (let i = 0; i < RINGS; i++) {
    line(x, y, w, 1); line(x, y, 1, h); line(x, y + h - 1, w, 1); line(x + w - 1, y, 1, h);
    x++; y++; w = Math.max(1, w - 2); h = Math.max(1, h - 2); // число: следующая рамка — на 1 внутрь с каждой стороны
  }
}
