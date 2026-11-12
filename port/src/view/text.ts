// Текст шрифтом игры (.mft = cAnimBitmap из 256 кадров) — как libmvos:
//   GetTextLength(cFont&, char const*) 0x58180: сумма ширин глифов; пробел (0x20) — ширина глифа 'n' (кадр 110) 📖;
//   PutText(cGD&, cFont&, char const*, tPoint, cRectangle const&, cPaletteFull*) 0x58720: глифы вплотную, кадр
//     глифа {0,0,w,h} рисуется в (x, y) с отсечением по clip (PutAnimBitmap_I: индекс 0 прозрачный); пробел — шаг на
//     ширину 'n'; '\n' — x к началу, y += высота 'n'; глиф ширины 0 — пропуск без шага 📖 (✅ пункты меню, этап 2);
//   cAnimBitmap::GetBoundingBox 0x4b380: объединение прямоугольников кадров (у шрифта — {0,0,max w,max h}) 📖.
// Строки — байты (latin1): символ = код & 0xff.

import type { Mft } from '@loaders/formats/mft.ts';
import { blit, fullRect, type Frame, type Rect } from './frame.ts';

const SPACE = 0x20; // число: код пробела (PutText 0x58720)
const NEWLINE = 0x0a; // число: код перевода строки (PutText 0x58720)
const N_GLYPH = 0x6e; // число: глиф 'n' — ширина пробела и высота строки (смещение 0x6e0 = 110·16 в PutText)

export interface Font {
  mft: Mft;
  /** Палитры шрифта в 565 (v2 — несколько; GetPalette(font, i) — палитра i). */
  pal: Uint16Array[];
}

const glyphW = (f: Mft, c: number) => f.glyphs[c]?.width ?? 0;

export function textLength(font: Font, s: string): number {
  let w = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i) & 0xff; // число: байт символа
    w += glyphW(font.mft, c === SPACE ? N_GLYPH : c);
  }
  return w;
}

/** Высота шрифта: GetBoundingBox — наибольшая высота глифа. */
export function fontHeight(font: Font): number {
  let h = 0;
  for (const g of font.mft.glyphs) if (g && g.height > h) h = g.height;
  return h;
}

/** Высота глифа (строки) — для шага строк (cScrollTextVO: высота 'g'; PutText '\n': высота 'n'). */
export function glyphHeight(font: Font, code: number): number { return font.mft.glyphs[code]?.height ?? 0; }

/** PutText: строка в (x, y), отсечение по clip; palette — номер палитры шрифта (null — своя, 0). */
export function putText(f: Frame, font: Font, s: string, x: number, y: number, clip: Rect = fullRect(f), palette = 0): void {
  const pal = font.pal[palette] ?? font.pal[0];
  let cx = x, cy = y;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i) & 0xff; // число: байт символа
    if (c === SPACE) { cx += glyphW(font.mft, N_GLYPH); continue; }
    if (c === NEWLINE) { cx = x; cy += glyphHeight(font, N_GLYPH); continue; }
    const g = font.mft.glyphs[c];
    if (!g || !g.width) continue;
    blit(f, g, cx, cy, pal, 'key', clip);
    cx += g.width;
  }
}
