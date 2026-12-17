// Этап 68 (замечание 35): кнопка письма полосы Realm — cVOMsgBar::cVOLetterButton (+0xb8, cVOMsgBar_cVOLetterButton.c). Вид.
//   cVOAButton в (0xaa, 3) от полосы (полоса cRealm — (0, 0x240)) → (170, 579), data/realm/msg/gomb.raw / нажатая gombb.raw (25×17)
//   ✅ кадр e68-realm/m03 (отличие от кадра без сообщения — ровно 170…194 × 579…595). Видна, пока в полосе есть сообщение с флагом
//   истории (+8) и провинция не открыта (хвост cVOMsgBar::Process 0x818c640 — core/msgbar.ts realmMsgAge: realm.msgBar.letterButton).
//   Нажатие (Notify, код 1) → FUN_0818f030 — окно Message History (view/panels/realm/msghist.ts).

import { blit, rgb565, type Frame, type Rect } from '../frame.ts';
import type { Resources } from '../resources.ts';

export const LETTER_IMG = 'data/realm/msg/gomb.raw';
export const LETTER_DOWN = 'data/realm/msg/gombb.raw';
const BAR_AT = { x: 0, y: 0x240 }; // число: cRealm — cVOProvMsgBar (0, 0x240) (FUN_081fc4b0)
export const LETTER_AT = { x: BAR_AT.x + 0xaa, y: BAR_AT.y + 3 }; // число: cVOLetterButton (0xaa, 3) от полосы

/** Прямоугольник кнопки (для ввода). */
export function letterRect(res: Resources): Rect {
  const im = res.image(LETTER_IMG);
  return { x: LETTER_AT.x, y: LETTER_AT.y, w: im.width, h: im.height };
}

const FOCUS_RGB = 8; // число: cVOAButton +0x98…+0x9a (BPal) — подсветка фокуса (как кнопки Realm, view/realm/realm.ts)
let focusPal: Uint16Array | undefined;
/** Нарисовать кнопку (PutBitmap_I картинки; фокус — Add BPal). */
export function paintLetterButton(f: Frame, res: Resources, pressed: boolean, focus = false): void {
  const im = res.image(pressed ? LETTER_DOWN : LETTER_IMG);
  blit(f, im, LETTER_AT.x, LETTER_AT.y, im.pal, 'copy');
  if (focus) {
    focusPal ??= (() => { const p = new Uint16Array(256).fill(rgb565(FOCUS_RGB, FOCUS_RGB, FOCUS_RGB)); p[0] = 0; return p; })(); // число: 256 цветов
    blit(f, im, LETTER_AT.x, LETTER_AT.y, focusPal, 'add');
  }
}

export const letterFiles = (): string[] => [LETTER_IMG, LETTER_DOWN];
