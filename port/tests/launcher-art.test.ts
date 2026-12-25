// Этап 102: рисунки лаунчера (src/app/launcher/art.ts) — свои, кодом: строки SVG разбираются, ничего не тянут извне
// (ни ссылок на файлы, ни адресов сети), рисунок повторяем (тот же вызов — та же строка). Идёт без файлов игры (CI-набор).
import { describe, expect, it } from 'vitest';
import { pyramidSvg, STEP_ICON, stoneNoiseUri, sunStoneSvg } from '../src/app/launcher/art.ts';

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
  const all = { sun: sunStoneSvg(), pyramid: pyramidSvg(), icon: STEP_ICON };
  for (const [name, svg] of Object.entries(all)) {
    it(`${name}: один корневой <svg>, теги закрыты, чисел NaN нет`, () => {
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
      expect(balanced(svg)).toBe(true);
      expect(svg).not.toMatch(/NaN|undefined|Infinity/);
    });
    it(`${name}: ничего не тянет извне`, () => {
      expect(svg).not.toMatch(/https?:|href\s*=\s*"(?!#)|<image|<script|url\((?!#)/);
    });
  }
  it('рисунок повторяем', () => {
    expect(sunStoneSvg()).toBe(all.sun);
    expect(pyramidSvg()).toBe(all.pyramid);
  });
  it('солнечный камень: кольца, меандр и знаки дней на месте', () => {
    expect(all.sun).toMatch(/<circle/);
    expect(all.sun).toMatch(/<polygon points="/);
    expect(all.sun).toMatch(/class="mark"/);
  });
  it('каменная фактура — data-адрес со своим SVG (feTurbulence), не файл', () => {
    const uri = stoneNoiseUri();
    expect(uri.startsWith('url("data:image/svg+xml,')).toBe(true);
    expect(decodeURIComponent(uri)).toMatch(/feTurbulence/);
    expect(decodeURIComponent(uri)).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
  });
});
