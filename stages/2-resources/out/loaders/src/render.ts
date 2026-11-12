// Для глаз: картинка/кадр + палитра → RGBA (width×height×4, строки сверху вниз). Чистый код, без DOM.
// Годится для ImageData в браузере и для PNG в node (src/node/png.ts).

import type { Mhwanh } from './formats/mhwanh.ts';
import type { Sprite, SpriteFrame } from './formats/sprite.ts';

export interface Rgba { width: number; height: number; rgba: Uint8Array }

/**
 * Индексы → RGBA по палитре (n×3 байт RGB). `transparent` — индекс, который становится прозрачным
 * (у спрайтов 0; у картинок mhwanh по умолчанию прозрачных нет — null). Индексы за палитрой — пурпурные (видно ошибку).
 */
export function indexedToRgba(pixels: Uint8Array, width: number, height: number, palette: Uint8Array, transparent: number | null = 0): Rgba {
  const n = width * height;
  const rgba = new Uint8Array(n * 4);
  const colors = Math.floor(palette.length / 3);
  for (let i = 0; i < n; i++) {
    const c = pixels[i], o = i * 4;
    if (c === transparent) continue; // 0,0,0,0
    if (c < colors) { rgba[o] = palette[c * 3]; rgba[o + 1] = palette[c * 3 + 1]; rgba[o + 2] = palette[c * 3 + 2]; }
    else { rgba[o] = 255; rgba[o + 2] = 255; }
    rgba[o + 3] = 255;
  }
  return { width, height, rgba };
}

/** Картинка mhwanh → RGBA (8 бит по своей палитре или другой; 24 бит — как есть). */
export function mhwanhToRgba(img: Mhwanh, palette: Uint8Array = img.palette, transparent: number | null = null): Rgba {
  if (img.colors) return indexedToRgba(img.pixels, img.width, img.height, palette, transparent);
  const n = img.width * img.height;
  const rgba = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    rgba[i * 4] = img.pixels[i * 3]; rgba[i * 4 + 1] = img.pixels[i * 3 + 1]; rgba[i * 4 + 2] = img.pixels[i * 3 + 2]; rgba[i * 4 + 3] = 255;
  }
  return { width: img.width, height: img.height, rgba };
}

/** Кадр спрайта → RGBA; палитра — своя (palettes[i]) или внешняя (у SPR\0/1/2 своей нет). Индекс 0 прозрачный. */
export function frameToRgba(frame: SpriteFrame, palette: Uint8Array): Rgba {
  return indexedToRgba(frame.pixels, frame.width, frame.height, palette, 0);
}

/** Палитра спрайта по номеру, иначе внешняя; если нет ни той, ни другой — серая шкала (для отладки). */
export function spritePalette(s: Sprite, index = 0, external?: Uint8Array): Uint8Array {
  if (s.palettes[index]) return s.palettes[index];
  if (external) return external;
  const g = new Uint8Array(768);
  for (let i = 0; i < 256; i++) g[i * 3] = g[i * 3 + 1] = g[i * 3 + 2] = i;
  return g;
}

/** Лист кадров: все кадры в ряд(ы) с привязкой по общей точке (x, y кадра), фон прозрачный. */
export function spriteSheet(s: Sprite, palette: Uint8Array, columns = 8, frames: SpriteFrame[] = s.frames): Rgba {
  if (!frames.length) return { width: 0, height: 0, rgba: new Uint8Array(0) };
  const minX = Math.min(...frames.map(f => f.x)), minY = Math.min(...frames.map(f => f.y));
  const cw = Math.max(...frames.map(f => f.x + f.width)) - minX, ch = Math.max(...frames.map(f => f.y + f.height)) - minY;
  const cols = Math.min(columns, frames.length), rows = Math.ceil(frames.length / cols);
  const width = cols * cw, height = rows * ch;
  const rgba = new Uint8Array(width * height * 4);
  frames.forEach((f, i) => {
    const img = frameToRgba(f, palette);
    const ox = (i % cols) * cw + f.x - minX, oy = Math.floor(i / cols) * ch + f.y - minY;
    for (let y = 0; y < f.height; y++)
      rgba.set(img.rgba.subarray(y * f.width * 4, (y + 1) * f.width * 4), ((oy + y) * width + ox) * 4);
  });
  return { width, height, rgba };
}
