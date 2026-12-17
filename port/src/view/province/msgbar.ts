// Текст полосы сообщений провинции (cVOMsgBar::Paint 0x818e4f0) поверх fopanel3.raw — вид (этап 24, кусок Б): строка, шрифт,
// сколько кадров она показывается (сдвиг «маятника»). Что показывать — решает app/msgbar.ts.
//   x = полоса + ширина data/realm/msg/gomb.raw (DAT_085bef00, кнопка письма cVOLetterButton) + 0x96 + сдвиг, y = полоса + 2;
//   отсечение: от полоса + ширина gomb + 0x96, ширина 0x1e0 − ширина gomb, высота — полосы. Сообщение — своим шрифтом (cMsg::vslot7
//   0x818c190: PutText(шрифт +0x18, …); cWarningMsg — small_red.mft), подсказка — small_black.mft; ширина для прокрутки —
//   GetTextLength шрифта small_black (DAT_085bfba0). Строка «NULL» не рисуется (cMsg::vslot7 / Paint сравнивают с ней).

import type { Frame } from '../frame.ts';
import { LOCALE_SDB, type Resources } from '../resources.ts';
import { putText, textLength } from '../text.ts';
import { BOTTOM_AT, BOTTOM_BAR, FONT_SMALL } from './panel.ts';

export const LETTER_BUTTON = 'data/realm/msg/gomb.raw';
export const FONT_RED = 'data/fonts/small_red.mft';
const BAR_X0 = 0x96; // число: cVOMsgBar::Paint — DAT_085bef00 + 0x96 (без кнопки письма)
const BAR_W = 0x1e0; // число: Paint — local_c = 0x1e0 − DAT_085bef00
const BAR_X0_LETTER = 0xaf; // число: Paint — DAT_085bef00 + 0xaf, если кнопка письма +0xb8 видна (этап 68, полоса Realm)
const BAR_W_LETTER = 0x1c7; // число: Paint — local_c = 0x1c7 − DAT_085bef00 при кнопке письма
const TEXT_DY = 2; // число: Paint — y + 2
const NULL_TEXT = 'NULL'; // строка «нет текста» (cMsg::vslot7, Paint)

export const msgBarFiles = (): string[] => [LETTER_BUTTON, FONT_RED, FONT_SMALL, BOTTOM_BAR, LOCALE_SDB];

/** Окно текста полосы: x0 и ширина (для прокрутки и отсечения); letter — кнопка письма видна (этап 68). */
export function msgBarWindow(res: Resources, letter = false): { x: number; w: number } {
  const g = res.image(LETTER_BUTTON).width;
  return { x: BOTTOM_AT.x + g + (letter ? BAR_X0_LETTER : BAR_X0), w: (letter ? BAR_W_LETTER : BAR_W) - g };
}

/** Ширина строки для прокрутки (small_black). */
export const msgBarTextWidth = (res: Resources, text: string): number => textLength(res.font(FONT_SMALL), text);

/** Нарисовать строку полосы: `dx` — сдвиг (msgBarScroll), red — шрифт предупреждения. */
export function paintMsgBarText(f: Frame, res: Resources, text: string, red: boolean, dx: number, letter = false): void {
  if (text === NULL_TEXT) return;
  const w = msgBarWindow(res, letter), bar = res.image(BOTTOM_BAR);
  putText(f, res.font(red ? FONT_RED : FONT_SMALL), text, w.x + dx, BOTTOM_AT.y + TEXT_DY, { x: w.x, y: BOTTOM_AT.y, w: w.w, h: bar.height });
}
