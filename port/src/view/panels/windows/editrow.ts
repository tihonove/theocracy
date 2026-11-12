// Строка ввода cVOEditRow (libmvos, с символами: work/1-code-map/decomp/libmvos.so.0.9/cVOEditRow.c, cEditRow.c) — окно
// имени сохранения cVOInputString (FUN_0819d6e0). Чистый код: модель (правка клавишами и мышью) и рисование.
// Разбор — stages/14-panels/src/notes/windows-editrow.md.
//
//   cEditRow (+0x70): предел длины +0 (0x28 = 40), курсор +1, длина +2, вставка +3 (1 — вставка, 0 — замена).
//   cVOEditRow: первый видимый символ +0x86 (прокрутка), состояние +0x88 (0 правка), сдвиг шрифта (+0x7c, +0x80) = (0, 2),
//     опции +0x84 = 3 (бит0 — правится, клик ставит курсор), шрифт small_black.mft, фон save/ribbonk.raw.
//   Key 0x51190: Right 0x33 → Action 2, Left 0x35 → 1, BackSpace 0x36 → 6, Home 0x46 → 3, End 0x47 → 4, Return 0x48 →
//     родителю {строка, 0xff} (= Ok), Insert 0x61 → 5, Delete 0x62 → 7; прочие — Raw2Char 0x50b40 → символ →
//     InputChFilter (isprint) → Insert/Replace (cEditRow::Action 0x50900).
//   Paint 0x51750: прокрутка (avail = w − 11); фон — cGD::Box: Tile ribbonk + FrameAlpha(1, 0x404040): верх и лево
//     HLineAdd/VLineAdd, низ и право HLineSub/VLineSub; глифы в (x + 0x7c + 1 + Σширин, y + 0x80), пробел — только шаг,
//     ширина 0 → глиф '?' и ширина '?'; затем ShowCursor 0x514f0: (x + 0x7c + Σширин [first, pos), y + 0x80 − 1),
//     2 × высота глифа 'g', серый (v, v, v); v — статический счётчик libmvos: «v < 0x97 ? v + 5 : 0» на каждый вызов.

import { blendAdd, blendSub, blit, rgb565, type Frame, type Rect } from '../../frame.ts';
import type { Resources } from '../../resources.ts';
import type { Font } from '../../text.ts';

export const EDIT_FONT = 'data/fonts/small_black.mft';
export const EDIT_BG = 'data/save/ribbonk.raw';
/** Предел длины (FUN_0819d6e0: cEditRow(+0x70, 0x28)). */
export const EDIT_MAX = 0x28; // число: FUN_0819d6e0
const FONT_DX = 0, FONT_DY = 2; // число: SetPoiFontOffset (+0x7c, +0x80) = (0, 2) в FUN_0819d6e0
const AVAIL_PAD = 0xb; // число: Paint 0x51750 — «w − 0xb»
const CURSOR_W = 2; // число: ShowCursor — ширина 2
const GLYPH_G = 0x67; // число: ShowCursor — высота глифа 'g' (font+0x40 + 0x678 + 4)
const NO_GLYPH = 0x3f; // число: +0x9d = '?' (глиф вместо отсутствующего)
const SPACE = 0x20; // число: пробел
const FRAME_RGB = 0x40; // число: FrameAlpha(…, 1, 0x404040) — по 0x40 на канал
const PULSE_STEP = 5, PULSE_TOP = 0x97; // число: ShowCursor — DAT_000bee82: «< 0x97 ? += 5 : = 0»

/** Состояние строки (сериализуемо): текст, курсор, первый видимый символ, вставка. */
export interface EditRow { text: string; pos: number; first: number; insert: boolean }

/** cVOEditRow::operator= (опция бит4 = 0): курсор в 0, вставка — как было (по умолчанию 1). */
export const editRowOf = (text: string): EditRow => ({ text: text.slice(0, EDIT_MAX), pos: 0, first: 0, insert: true });

// ---------------------------------------------------------------- клавиши
const KEY = { right: 0x33, left: 0x35, backspace: 0x36, home: 0x46, end: 0x47, enter: 0x48, insert: 0x61, del: 0x62 }; // число: eKeyCode (KeyTableConvert)

/** Raw2Char 0x50b40: eKeyCode (+ Shift) → код символа; 0 — нет. Caps Lock не учитывается. */
export function raw2char(code: number, shift: boolean): number {
  if (code >= 2 && code <= 11) return shift ? SHIFT_DIGITS.charCodeAt(code - 2) : DIGITS.charCodeAt(code - 2); // число: 1…9, 0
  if (code >= 12 && code <= 37) return (shift ? 0x41 : 0x61) + code - 12; // число: a…z / A…Z
  return (shift ? PUNCT_SHIFT : PUNCT)[code] ?? 0;
}
const DIGITS = '1234567890', SHIFT_DIGITS = '!@#$%^&*()';
const PUNCT: Readonly<Record<number, number>> = { 0x43: 0x2d, 0x44: 0x3d, 0x48: 0x0d, 0x49: 0x3b, 0x4a: 0x27, 0x4b: 0x60, 0x4c: 0x5c, 0x4d: 0x2c, 0x4e: 0x2e, 0x4f: 0x2f, 0x50: 0x2a, 0x51: 0x20, 0x55: 0x2d, 0x58: 0x2b }; // число: Raw2Char, без Shift
const PUNCT_SHIFT: Readonly<Record<number, number>> = { 0x43: 0x5f, 0x44: 0x2b, 0x48: 0x0d, 0x49: 0x3a, 0x4a: 0x22, 0x4b: 0x7e, 0x4c: 0x7c, 0x4d: 0x3c, 0x4e: 0x2e, 0x4f: 0x3f, 0x50: 0x2a, 0x51: 0x20, 0x55: 0x2d, 0x58: 0x2b }; // число: Raw2Char, с Shift (0x4e → '.')
/** InputChFilter 0x52860: isprint (glibc, локаль C) — 0x20…0x7e. */
const isprint = (c: number): boolean => c >= SPACE && c <= 0x7e; // число: печатные ASCII

/** Клавиша → новая строка; enter — Return (родителю 0xff: «сохранить»). */
export function editRowKey(r: EditRow, code: number, shift: boolean): { row: EditRow; enter: boolean } {
  const len = r.text.length;
  switch (code) {
    case KEY.left: return { row: { ...r, pos: Math.max(0, r.pos - 1) }, enter: false };
    case KEY.right: return { row: { ...r, pos: Math.min(len, r.pos + 1) }, enter: false };
    case KEY.home: return { row: { ...r, pos: 0 }, enter: false };
    case KEY.end: return { row: { ...r, pos: len }, enter: false };
    case KEY.insert: return { row: { ...r, insert: !r.insert }, enter: false };
    case KEY.enter: return { row: r, enter: true };
    case KEY.backspace: return { row: deletion(r), enter: false };
    case KEY.del: return { row: r.pos < len ? deletion({ ...r, pos: r.pos + 1 }) : r, enter: false };
  }
  const c = raw2char(code, shift);
  if (!isprint(c)) return { row: r, enter: false };
  const ch = String.fromCharCode(c);
  if (r.insert) { // cEditRow::Insert: длина < предела
    if (len >= EDIT_MAX) return { row: r, enter: false };
    return { row: { ...r, text: r.text.slice(0, r.pos) + ch + r.text.slice(r.pos), pos: r.pos + 1 }, enter: false };
  }
  if (r.pos >= EDIT_MAX) return { row: r, enter: false }; // cEditRow::Replace: курсор < предела
  return { row: { ...r, text: r.text.slice(0, r.pos) + ch + r.text.slice(r.pos + 1), pos: r.pos + 1 }, enter: false };
}

/** cVOEditRow::Deletion 0x52290: cEditRow::Deletion (символ перед курсором, pos > 0) и first − 1 (если > 0). */
function deletion(r: EditRow): EditRow {
  if (r.pos === 0) return { ...r, first: Math.max(0, r.first - 1) };
  return { ...r, text: r.text.slice(0, r.pos - 1) + r.text.slice(r.pos), pos: r.pos - 1, first: Math.max(0, r.first - 1) };
}

// ---------------------------------------------------------------- ширины, прокрутка, клик
/** Ширина символа (FontWidth / Paint): кадр глифа, 0 → ширина '?' (+0x9e). */
export function charWidth(font: Font, c: number): number {
  return font.mft.glyphs[c & 0xff]?.width || (font.mft.glyphs[NO_GLYPH]?.width ?? 0); // число: байт символа
}

/** Прокрутка и видимая часть (Paint 0x51750, шаг 2): новый first и число видимых символов от него. */
export function editRowLayout(r: EditRow, font: Font, w: number): { first: number; count: number } {
  let first = Math.min(r.first, r.pos, r.text.length);
  const avail = w - AVAIL_PAD;
  let count = 0;
  if (first < r.pos) { // курсор правее первого видимого: влезает ли [first, pos)?
    let sum = 0, k = r.pos - 1, over = false;
    for (; k >= first; k--) {
      if (sum > avail) { over = true; break; }
      sum += charWidth(font, r.text.charCodeAt(k));
    }
    if (over || sum > avail) { first = k + 1; count = r.pos - first; }
  }
  if (count === 0) {
    let sum = 0;
    while (first + count < r.text.length) {
      sum += charWidth(font, r.text.charCodeAt(first + count));
      if (avail <= sum) break;
      count++;
    }
  }
  return { first, count };
}

/** SetCursorPos 0x513b0: ближайшая к x (от левого края строки) граница символа i ∈ [first, len]; при равенстве — левая. */
export function editRowClick(r: EditRow, font: Font, x: number, w: number): EditRow {
  let best = w, pos = r.pos, xi = 0;
  for (let i = r.first; i <= r.text.length; i++) {
    const d = Math.abs(xi - x);
    if (d < best) { best = d; pos = i; }
    if (i < r.text.length) xi += charWidth(font, r.text.charCodeAt(i));
  }
  return { ...r, pos };
}

/** Следующее значение яркости курсора (ShowCursor: DAT_000bee82). */
export const pulseNext = (v: number): number => (v < PULSE_TOP ? v + PULSE_STEP : 0);

// ---------------------------------------------------------------- рисование
/** Нарисовать строку в rect (экран): фон с рамкой ±0x404040, текст, курсор яркости pulse (уже шагнувшей — ShowCursor). */
export function paintEditRow(f: Frame, res: Resources, rect: Rect, r: EditRow, pulse: number): void {
  const font = res.font(EDIT_FONT), bg = res.image(EDIT_BG);
  // cGD::Tile — картинка от угла, повторяется по прямоугольнику
  for (let y = rect.y; y < rect.y + rect.h; y += bg.height) for (let x = rect.x; x < rect.x + rect.w; x += bg.width) blit(f, bg, x, y, bg.pal, 'copy', rect);
  frameAlpha(f, rect, rgb565(FRAME_RGB, FRAME_RGB, FRAME_RGB));
  const { first, count } = editRowLayout(r, font, rect.w);
  const pal = font.pal[0];
  let acc = 0;
  for (let i = first; i < first + count; i++) {
    const c = r.text.charCodeAt(i) & 0xff, w = charWidth(font, c); // число: байт символа
    if (c !== SPACE) {
      const g = font.mft.glyphs[c]?.width ? font.mft.glyphs[c] : font.mft.glyphs[NO_GLYPH];
      if (g) blit(f, g, rect.x + FONT_DX + 1 + acc, rect.y + FONT_DY, pal, 'key', rect);
    }
    acc += w;
  }
  let cx = 0;
  for (let i = first; i < r.pos; i++) cx += charWidth(font, r.text.charCodeAt(i));
  const h = font.mft.glyphs[GLYPH_G]?.height ?? 0;
  const c = rgb565(pulse, pulse, pulse);
  for (let y = 0; y < h; y++) for (let x = 0; x < CURSOR_W; x++) {
    const X = rect.x + FONT_DX + cx + x, Y = rect.y + FONT_DY - 1 + y;
    if (X >= 0 && Y >= 0 && X < f.width && Y < f.height) f.px[Y * f.width + X] = c;
  }
}

/** cGD::FrameAlpha(rect, 1, color, false): верх (HLineAdd), лево (VLineAdd), низ (HLineSub), право (VLineSub) — по порядку.
 *  Длина линии в вызове — w / h, на экране — на 1 меньше ✅ кадры (углы: правый верхний — только Sub правой линии,
 *  левый нижний — только Sub нижней, правый нижний — без изменений, левый верхний — Add дважды). */
function frameAlpha(f: Frame, r: Rect, c: number): void {
  const at = (x: number, y: number, op: (d: number, s: number) => number) => {
    if (x >= 0 && y >= 0 && x < f.width && y < f.height) f.px[y * f.width + x] = op(f.px[y * f.width + x], c);
  };
  for (let x = 0; x < r.w - 1; x++) at(r.x + x, r.y, blendAdd);
  for (let y = 0; y < r.h - 1; y++) at(r.x, r.y + y, blendAdd);
  for (let x = 0; x < r.w - 1; x++) at(r.x + x, r.y + r.h - 1, blendSub);
  for (let y = 0; y < r.h - 1; y++) at(r.x + r.w - 1, r.y + y, blendSub);
}
