// Этап 102, замечание 74: иконка полного экрана в правом нижнем углу кадра страницы игры — логика без DOM: место и размер, рисунок,
// подпись с клавишами, нажатие. Элемент страницы, не кадр: сама кнопка — fs-icon-page.ts, переход — toggleFs (main.ts).
// Почему угол свободен (stages/102-launcher/out/research.md): во всех экранах там украшение рамки или фон; ближайшие кнопки игры —
// приказы боковой панели людей — кончаются выше FS_ICON.free. Поэтому иконка не выше и не шире free пикселей кадра.
// Под захватом курсора мышь браузера до кнопки не доходит: иконку нажимает курсор игры (pointer-lock.ts Area.corner).
import { t, type Lang } from './launcher/i18n.ts';
import type { ModeId } from './web-mode.ts';

export const FS_ICON = {
  size: 32, // число: пикс. страницы — сторона иконки, когда кадр крупный
  min: 20, // число: пикс. страницы — меньше не нажать
  free: 32, // число: пикс. кадра — свободный угол под иконкой (y ≥ 568; приказы людей кончаются выше)
  /** Кадр мельче этого масштаба (телефон стоймя) и под ним есть поле — иконка под кадром, а не на нём. */
  smallK: 0.7, // число: доля от 800×600
  gap: 6, // число: пикс. страницы — от кадра до иконки под ним
} as const;

/** Прямоугольник кадра в обёртке и высота обёртки, пикс. страницы; h0 — высота логического кадра. */
export interface FsIconBox { x: number; y: number; w: number; h: number; gameH: number; h0: number }
export interface FsIconPlace { left: number; top: number; size: number; /** Лежит на кадре (не под ним). */ over: boolean }

/** Место иконки: правый нижний угол кадра; у мелкого кадра с полем снизу — под его углом. */
export function fsIconPlace(b: FsIconBox): FsIconPlace {
  const k = b.h / b.h0, right = b.x + b.w, bottom = b.y + b.h;
  if (k < FS_ICON.smallK && b.gameH - bottom >= FS_ICON.size + FS_ICON.gap) return { left: right - FS_ICON.size, top: bottom + FS_ICON.gap, size: FS_ICON.size, over: false };
  const size = Math.max(FS_ICON.min, Math.min(FS_ICON.size, Math.floor(FS_ICON.free * k)));
  return { left: right - size, top: bottom - size, size, over: true };
}

/** Угол иконки в логическом кадре шириной w0 (для курсора под захватом); под кадром — null: курсор игры туда не ходит. */
export function fsIconCorner(b: FsIconBox, p: FsIconPlace, w0: number): { x0: number; y0: number; x1: number } | null {
  if (!p.over || b.w <= 0 || b.h <= 0) return null;
  return { x0: w0 - p.size * w0 / b.w, y0: b.h0 - p.size * b.h0 / b.h, x1: w0 };
}

/** Угол, который иконка занимает сейчас: под чёрным слоем роликов (video-player.ts) её нет — ни курсору, ни щелчку. */
export const fsIconLive = <C>(corner: C | null, covered: boolean): C | null => (covered ? null : corner);

/** Точка кадра — на иконке. */
export const onFsIcon = (c: { x0: number; y0: number } | null, p: { x: number; y: number }): boolean => c !== null && p.x >= c.x0 && p.y >= c.y0;

/** Что сейчас: полный экран, режим страницы, Esc у игры (Keyboard Lock: выход — удержанием Esc). */
export interface FsIconState { fs: boolean; mode: ModeId; escHeld: boolean }

/** Подпись и клавиши — только те, что работают: Alt+Enter — веб-режим (page-keys.ts), в классике он уходит игре; Esc — браузера. */
export function fsIconLabel(lang: Lang, s: FsIconState): string {
  const keys = [...(s.mode === 'web' ? ['Alt+Enter'] : []), ...(s.fs ? [t(lang, s.escHeld ? 'fs.esc.hold' : 'fs.esc')] : [])];
  return t(lang, s.fs ? 'fs.exit' : 'fs.enter') + (keys.length ? ` (${keys.join(t(lang, 'fs.or'))})` : '');
}

/** Рисунок: каменная плитка и четыре уголка — наружу (войти) или внутрь (выйти). */
export function fsIconSvg(fs: boolean): string {
  const d = fs ? 'M12 6V12H6M20 6V12H26M12 26V20H6M20 26V20H26' : 'M6 12V6H12M20 6H26V12M6 20V26H12M20 26H26V20';
  return `<svg viewBox="0 0 32 32" width="100%" height="100%" aria-hidden="true" focusable="false"><path d="M5 1.5H27L30.5 5V27L27 30.5H5L1.5 27V5Z" fill="#26231a" fill-opacity=".8" stroke="#8d8669"/>`
    + `<g fill="none" stroke-linecap="square"><path d="${d}" stroke="#0f0d08" stroke-width="4" transform="translate(.8 1)"/><path d="${d}" stroke="#d9d3a8" stroke-width="2.4"/></g></svg>`;
}

/** Нажатые на иконке кнопки мыши: page — сама кнопка страницы (сработает её click), lock — курсором игры под захватом. */
export type FsIconPress = Map<number, 'page' | 'lock'>;

/** Отпускание: 'toggle' — нажали и отпустили на иконке под захватом; 'swallow' — нажатие было её, игре не идёт; null — игре. */
export function fsIconRelease(s: FsIconPress, button: number, over: boolean): 'toggle' | 'swallow' | null {
  const via = s.get(button);
  if (via === undefined) return null;
  s.delete(button);
  return via === 'lock' && over ? 'toggle' : 'swallow';
}
