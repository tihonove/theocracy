// Общее панелей Realm (этап 14, кусок Б): шрифты, ползунок cVOSlider, место панели (MoveToCenter). Чистый код.

import { blit, SCREEN_H, SCREEN_W, type Frame, type Rect } from '../../frame.ts';
import { putText as putTextAt, type Font } from '../../text.ts';
import type { Resources } from '../../resources.ts';

export const BIG_BLACK = 'data/fonts/big_black.mft'; // DAT_085bfaa0
export const SMALL_BLACK = 'data/fonts/small_black.mft'; // DAT_085bfb60 / DAT_085a7180
/** Кнопка с надписью 55×25 (cVOAButton/cTextButton): обычная и нажатая. */
export const G1 = 'data/provinfo/g1.raw';
export const G1B = 'data/provinfo/g1b.raw';

/** Ползунок cVOSlider (libmvos; vslot1 0x82cef60, SetRange FUN_082cf1b0): дорожка-картинка (AMask) и бегунок cVODragBox. */
export interface Slider { track: string; knob: string; min: number; max: number; step: number }

/** cVObject::MoveToCenter(obj, 0): левый верхний угол = середина экрана − половина размера (целочисленно):
 *  (400 − ⌊w/2⌋, 300 − ⌊h/2⌋) ✅ кадры: Settings 563×397 → (119, 102), Storage 311×362 → (245, 119) — 100 % пикселей окна. */
export const centered = (w: number, h: number): { x: number; y: number } => ({ x: (SCREEN_W >> 1) - (w >> 1), y: (SCREEN_H >> 1) - (h >> 1) });

const FULL = 0xffff; // число: 16-битная доля положения бегунка (cVODragBox +0x92)

/**
 * Смещение бегунка от левого края дорожки по значению (cVOSlider, целые беззнаковые):
 * ((((v − min)·0xffff / ((max − min) − (step − 1))) & 0xffff) · (ширина дорожки − ширина бегунка)) / 0xffff.
 * ✅ scroll 80 при 50..200 → 13; FX 179 при 0..255 → 47; Ambient 204 при 0..500 → 27 (заметка realm-settings.md §3.3).
 */
export function sliderKnobDx(s: Slider, v: number, trackW: number, knobW: number): number {
  const span = (s.max - s.min) - (s.step - 1);
  const t = Math.floor(((v - s.min) * FULL) / span) & FULL;
  return Math.floor((t * (trackW - knobW)) / FULL);
}

/** Значение по смещению бегунка (перетаскивание cVODragBox): v = min + XX·((max − min) − (step − 1)) / 0xffff, XX — доля. */
export function sliderValueAt(s: Slider, dx: number, trackW: number, knobW: number): number {
  const range = trackW - knobW;
  const c = Math.min(range, Math.max(0, dx));
  const xx = range > 0 ? Math.floor((c * FULL) / range) : 0;
  return s.min + Math.floor((xx * ((s.max - s.min) - (s.step - 1))) / FULL);
}

/** Нарисовать ползунок в (x, y): дорожка и бегунок — AMask (cVOSlider +0x8d = 1). */
export function paintSlider(f: Frame, res: Resources, s: Slider, v: number, x: number, y: number): void {
  const t = res.image(s.track), k = res.image(s.knob);
  blit(f, t, x, y, t.pal, 'key');
  blit(f, k, x + sliderKnobDx(s, v, t.width, k.width), y, k.pal, 'key');
}

// ---------------------------------------------------------------- cTextBox (libmvos-подобный класс игры, cTextBox.c)
// vslot1 0x816cec0: строки сверху вниз (высота строки и шаг пробела — по глифу 'A': высота и высота/3 — FUN_0816d0b0,
// конструктор: +0x82 = высота 'A'); слово за словом (FUN_0816d320), перенос, когда слово не влезает в w − 2;
// выравнивание +0x7c (FUN_0816d6b0): −1 (по умолчанию) — x = 1; 0 — по центру ((w − (длина + 2)) >> 1) + 1;
// 1 — справа (w − длина − 5) + 1. Строки, начавшиеся ниже высоты окна, не рисуются; глифы отсекаются окном.
export type TextBoxAlign = -1 | 0 | 1;
const GLYPH_A = 0x41; // число: глиф 'A' (смещение 0x418 = 0x41·16 + 8 в FUN_0816d0b0)
const SPACE_DIV = 3; // число: FUN_0816d0b0 — пробел = высота 'A' / 3


function charW(font: Font, c: number): number {
  return c === 0x20 ? Math.floor((font.mft.glyphs[GLYPH_A]?.height ?? 0) / SPACE_DIV) : (font.mft.glyphs[c]?.width ?? 0); // число: пробел
}
/** Длина «пробелы + слово» с позиции i (FUN_0816d0b0). */
function wordLen(font: Font, s: string, i: number): number {
  let n = 0;
  while (s.charCodeAt(i) === 0x20) { n += charW(font, 0x20); i++; } // число: пробел
  while (i < s.length && s.charCodeAt(i) !== 0x20 && s.charCodeAt(i) !== 0x0a) { n += charW(font, s.charCodeAt(i) & 0xff); i++; } // число: пробел, перевод строки, байт
  return n;
}
/** Длина строки, которая влезет (FUN_0816d1e0). */
function lineLen(font: Font, s: string, i: number, w: number): number {
  let n = 0;
  for (; i < s.length && s.charCodeAt(i) !== 0x0a; i++) { // число: перевод строки
    if (w - 2 <= wordLen(font, s, i) + n) return n; // число: cTextBox — рамка 2 пикс. / байт символа
    n += charW(font, s.charCodeAt(i) & 0xff); // число: cTextBox — рамка 2 пикс. / байт символа
  }
  return n;
}

/** Текст cTextBox в окне box (экранные координаты). */
export function paintTextBox(f: Frame, font: Font, s: string, box: Rect, align: TextBoxAlign): void {
  const lh = font.mft.glyphs[GLYPH_A]?.height ?? 0;
  let i = 0, y = 0;
  while (i < s.length && y < box.h) {
    let x = 0;
    if (align === 0) x = (box.w - (lineLen(font, s, i, box.w) + 2)) >> 1; // число: cTextBox — рамка 2 пикс. / байт символа
    else if (align === 1) x = box.w - lineLen(font, s, i, box.w) - 5; // число: cTextBox::vslot1 (w − длина − 5)
    while (s.charCodeAt(i) === 0x20) i++; // число: пробел
    while (i < s.length && s.charCodeAt(i) !== 0x0a) { // число: перевод строки
      const wl = wordLen(font, s, i);
      if (box.w - 2 <= x + wl) break; // число: cTextBox — рамка 2 пикс. / байт символа; слово не влезает — перенос (слово длиннее окна не рисуется никогда)
      // слово: пробелы — шаг, буквы — глифы
      let cx = box.x + x + 1;
      while (s.charCodeAt(i) === 0x20) { cx += charW(font, 0x20); i++; } // число: пробел
      const st = i;
      while (i < s.length && s.charCodeAt(i) !== 0x20 && s.charCodeAt(i) !== 0x0a) i++; // число: пробел, перевод строки
      putTextAt(f, font, s.slice(st, i), cx, box.y + y, box);
      x += wl;
    }
    y += lh;
    if (s.charCodeAt(i) === 0x0a) i++; // число: перевод строки
  }
}

/** Длина строки cTextBox/cTextButton: пробел = высота 'A' / 3 (cTextButton +0x120). */
export function boxTextLength(font: Font, s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) n += charW(font, s.charCodeAt(i) & 0xff); // число: байт символа
  return n;
}

/** Надпись cTextButton (конструктор 0x8173…: +0x122 = (w − длина) >> 1, +0x126 = ((h − высота 'A') >> 1) + 1; Paint 0x8173603 —
 *  PutText в (+0x122, +0x126); у нажатой — ещё сдвиг +0x118/+0x11c: даёт вызывающий (diplomacy.ts PRESS_SHIFT, этап 90). */
export function paintTextButtonLabel(f: Frame, font: Font, s: string, x: number, y: number, w: number, h: number): void {
  const hA = font.mft.glyphs[GLYPH_A]?.height ?? 0;
  let cx = x + ((w - boxTextLength(font, s)) >> 1);
  const cy = y + ((h - hA) >> 1) + 1;
  for (const word of s.split(' ')) { // пробел cTextButton — высота 'A' / 3, не ширина 'n' (PutText)
    if (word) putTextAt(f, font, word, cx, cy);
    cx += boxTextLength(font, word) + charW(font, 0x20); // число: пробел
  }
}
