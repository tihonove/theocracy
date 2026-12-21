// Этап 84, замечание 55 (stages/84-feedback-21/out/research.md): рамка человека под курсором — шаг cProvince::Paint 0x81d93b0
// после людей, снарядов, призрака постройки и птиц, до рамки выделения 📖 ✅ (кадры oracle55 A1–A11, B-*, F-*).
//   Человек — manByIndex[cProvince +0x40e44] (кто под курсором — приложение: app/hover-target.ts; FUN_081dd510 / FUN_081dd990);
//   не рисуется, если он в постройке (FUN_080bb2f0(+0xe9) ≠ 0) или тянут рамку выделения (dragX ≠ −1 — решает приложение).
//   Четыре линии cGD::HLine_ / VLine_ толщиной 1 пикс. цветом 0xff3030 (младший байт — R: в кадре RGB 49, 48, 255 ✅) по рамке
//   человека: ближний вид — FUN_080991d0 (рамка касты MAN_RECTS от центра клетки со сдвигом идущего; та же, что для попадания),
//   дальний — FUN_080992d0 (4×4); отсечение окном карты (provinceMapVO +0x28).
import type { Man } from '../../core/index.ts';
import { fill, rgb565, type Frame, type Rect } from '../frame.ts';
import { cellCenter, MAN_H, MAN_W, type Pt } from './geometry.ts';
import { manRect, manRectFar, worldToScreen } from './hit.ts';
import { manShift, type PeopleOptions } from './people.ts';

/** Цвет рамки: 0xff3030 (cGD: 0xBBGGRR) — R 0x30, G 0x30, B 0xff ✅ кадр (49, 48, 255). */
export const HOVER_RGB = [0x30, 0x30, 0xff] as const; // число: 0xff3030 — cProvince::Paint 0x81d93b0
const IN_BUILDING = 0; // число: Man.building = 0 — на карте (FUN_080bb2f0(+0xe9) = 0)

/** Рамка человека на экране (null — он в постройке): ближний — рамка касты со сдвигом идущего, дальний — 4×4. */
export function hoverRect(m: Man, view: Pt, win: Rect, far: boolean, pose?: PeopleOptions['pose']): Rect | null {
  if (m.building !== IN_BUILDING) return null;
  const sh = manShift(m, pose?.(m));
  if (far) { const r = manRectFar(m, sh), p = worldToScreen(r, view, win); return { x: p.x, y: p.y, w: r.w, h: r.h }; }
  const c = cellCenter(m.x, m.y, MAN_W, MAN_H), p = worldToScreen({ x: c.x + sh.x, y: c.y + sh.y }, view, win);
  return manRect(m, p);
}

const clip = (a: Rect, b: Rect): Rect => {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y };
};

/** Четыре линии рамки (верх, лево, низ, право) толщиной 1, отсечённые окном карты. */
export function paintHoverRect(f: Frame, r: Rect, win: Rect): void {
  if (r.w <= 0 || r.h <= 0) return;
  const c = rgb565(HOVER_RGB[0], HOVER_RGB[1], HOVER_RGB[2]);
  for (const l of [{ x: r.x, y: r.y, w: r.w, h: 1 }, { x: r.x, y: r.y, w: 1, h: r.h }, { x: r.x, y: r.y + r.h - 1, w: r.w, h: 1 }, { x: r.x + r.w - 1, y: r.y, w: 1, h: r.h }]) {
    const k = clip(l, win);
    if (k.w > 0 && k.h > 0) fill(f, c, k);
  }
}
