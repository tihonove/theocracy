// Кнопка-надпись cVOAButton (libmvos) — конструктор «прямоугольник, шрифт, текст» 0x45610: без картинки (+0x70 = 0),
// поэтому Paint 0x46710 рисует только текст (PaintText 0x465d0):
//   x = (w − ширина текста) / 2, y = (h − высота шрифта) / 2 (выравнивание 0 — по центру; деление нацело к нулю, как idiv);
//   нажата (+0xb6) — сдвиг на смещение текста (+0xc1/+0xc5, SetTextOffset); x не меньше 2;
//   текст — PutText шрифтом кнопки, отсечение — прямоугольником кнопки (clip Paint).
// Подсветки под курсором у кнопки-надписи нет: фокус (+0xaa) влияет только на палитру картинки (Paint, ветка +0xa9),
// а картинки нет 📖 (✅ кадр hover эталона = кадр menu, кроме курсора — tests/view-menu.test.ts).

import type { Frame, Rect } from './frame.ts';
import { fontHeight, putText, textLength, type Font } from './text.ts';

export interface TextButton {
  id: string;
  rect: Rect;
  text: string;
  font: Font;
  /** Смещение текста нажатой кнопки (SetTextOffset). */
  pressOffset: { x: number; y: number };
  /** Горячая клавиша (eKeyCode, SetHotkey +0xbc; 0 — нет) и требуемое состояние модификатора (+0xc0). */
  hotkey: number;
  hotkeyQualifier: number;
}

const MIN_X = 2; // число: PaintText 0x465d0 — «if (x < 2) x = 2»
const half = (n: number) => Math.trunc(n / 2); // число: idiv на 2 (знаковое, к нулю)

/** Где рисуется текст кнопки (левый верх глифов). */
export function buttonTextAt(b: TextButton, pressed: boolean): { x: number; y: number } {
  let x = half(b.rect.w - textLength(b.font, b.text)), y = half(b.rect.h - fontHeight(b.font));
  if (pressed) { x += b.pressOffset.x; y += b.pressOffset.y; }
  if (x < MIN_X) x = MIN_X;
  return { x: b.rect.x + x, y: b.rect.y + y };
}

export function paintButton(f: Frame, b: TextButton, pressed: boolean): void {
  const p = buttonTextAt(b, pressed);
  putText(f, b.font, b.text, p.x, p.y, b.rect);
}
