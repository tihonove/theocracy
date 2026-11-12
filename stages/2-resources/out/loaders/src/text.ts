// Строка шрифтом .mft → RGBA (для глаз и сверки с кадром эталона). Чистый код.
// Глифы ставятся вплотную: шаг = ширина глифа (у глифов слева свой пустой столбец) ✅ — совпадает с кадрами эталона
// (refs.md: «Prophecy», «Tutorials»… на кадре menu). Индекс 0 — прозрачный. Код без глифа (пробел) — шаг `spaceWidth` ❓.
// Перевод строки не поддерживается (одна строка).

import type { Mft } from './formats/mft.ts';
import type { Rgba } from './render.ts';

export function textWidth(font: Mft, text: string, spaceWidth = 0): number {
  let w = 0;
  for (const ch of text) { const g = font.glyphs[ch.charCodeAt(0) & 255]; w += g ? g.width : spaceWidth; }
  return w;
}

export function textToRgba(font: Mft, text: string, paletteIndex = 0, spaceWidth = 0): Rgba {
  const pal = font.palettes[paletteIndex] ?? font.palettes[0];
  const width = Math.max(1, textWidth(font, text, spaceWidth));
  const height = Math.max(1, ...[...text].map(ch => font.glyphs[ch.charCodeAt(0) & 255]?.height ?? 0));
  const rgba = new Uint8Array(width * height * 4);
  let x0 = 0;
  for (const ch of text) {
    const g = font.glyphs[ch.charCodeAt(0) & 255];
    if (!g) { x0 += spaceWidth; continue; }
    for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) {
      const c = g.pixels[y * g.width + x];
      if (!c) continue;
      const d = (y * width + x0 + x) * 4;
      rgba[d] = pal[c * 3]; rgba[d + 1] = pal[c * 3 + 1]; rgba[d + 2] = pal[c * 3 + 2]; rgba[d + 3] = 255;
    }
    x0 += g.width;
  }
  return { width, height, rgba };
}
