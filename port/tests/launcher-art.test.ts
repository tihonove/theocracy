// Этап 102: рисунки лаунчера и страницы игры (src/app/launcher/art.ts) — свои, кодом: строки SVG разбираются, ничего не тянут
// извне (ни ссылок на файлы, ни адресов сети), рисунок повторяем (тот же вызов — та же строка). Замечание 66: размеры листа рамки — те же,
// что у родного (native.ts), подмена не двигает раскладку. Замечание 69: сцена — обложка cover.webp, нарисованных жреца и надписи нет. Идёт без файлов игры (CI-набор).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FRAME_SHEET, frameSvg, stoneSvg, svgUri, wallSvg } from '../src/app/launcher/art.ts';

/** Теги закрыты и вложены правильно. */
function balanced(svg: string): boolean {
  const stack: string[] = [];
  for (const m of svg.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^<>]*?)(\/?)>/g)) {
    if (m[4]) continue;
    if (m[1]) { if (stack.pop() !== m[2]) return false; } else stack.push(m[2]!);
  }
  return stack.length === 0;
}

describe('рисунки лаунчера', () => {
  const all = { frame: frameSvg, stone: stoneSvg, wall: wallSvg };
  for (const [name, draw] of Object.entries(all)) {
    const svg = draw();
    it(`${name}: один корневой <svg>, теги закрыты, чисел NaN нет, рисунок повторяем`, () => {
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
      expect(balanced(svg)).toBe(true);
      expect(svg).not.toMatch(/NaN|undefined|Infinity/);
      expect(draw()).toBe(svg);
    });
    it(`${name}: ничего не тянет извне; ссылки url(#…) — на свои определения`, () => {
      expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org)|href\s*=|<image|<script|url\((?!#)/);
      for (const m of svg.matchAll(/url\(#([\w-]+)\)/g)) expect(svg, m[1]).toContain(`id="${m[1]}"`);
    });
  }
  it('сцена — обложка: своё место 4:3 задано в виде до загрузки картинки (раскладка не дёргается)', () => {
    const css = readFileSync(new URL('../src/app/launcher/launcher.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.ln-scene \{[^}]*height: calc\(var\(--sw\) \* \.75\)/);
    expect(css.match(/url\(([^)]*)\)/g)).toEqual(['url("./cover.webp")']);
    const b = readFileSync(new URL('../src/app/launcher/cover.webp', import.meta.url)), bits = b.readUInt32LE(21); // число: заголовок VP8L после подписи 0x2f
    expect([b.toString('latin1', 8, 16), (bits & 0x3fff) + 1, (bits >> 14 & 0x3fff) + 1]).toEqual(['WEBPVP8L', 800, 600]); // без потерь, 800×600
  });
  it('лист рамки — размеры border-image (theme.css — те же срезы)', () => {
    expect(frameSvg()).toContain(`width="${FRAME_SHEET.w}" height="${FRAME_SHEET.h}"`);
    const css = readFileSync(new URL('../src/app/launcher/theme.css', import.meta.url), 'utf8');
    expect(css).toContain(`var(--tx-frame, none) ${FRAME_SHEET.y} ${FRAME_SHEET.x} / calc(${FRAME_SHEET.y}px * var(--fs)) calc(${FRAME_SHEET.x}px * var(--fs)) round`);
  });
  it('svgUri — data-адрес SVG; кавычки не рвут значение CSS', () => {
    const u = svgUri(`<svg a='1' b="2"/>`);
    expect(u.startsWith('url("data:image/svg+xml,')).toBe(true);
    expect(u.slice(5, -2)).not.toMatch(/["'<>#]/);
    expect(decodeURIComponent(u.slice(5, -2))).toContain(`<svg a='1' b="2"/>`);
  });
});
