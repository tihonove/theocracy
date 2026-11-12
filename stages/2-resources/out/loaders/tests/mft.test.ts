import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { beforeAll, describe, expect, test } from 'vitest';
import { parseMft } from '../src/formats/mft.ts';
import { cdDir, gameDir, readGameFile, requireGameDir } from '../src/node/gamedata.ts';

beforeAll(() => { requireGameDir(); });

const read = (abs: string) => readGameFile(relative(gameDir(), abs));

describe('.mft (шрифт MVOS)', () => {
  test('menu.mft: таблица, пиксели, палитра', () => {
    const f = parseMft(readGameFile('data/fonts/menu.mft'));
    expect(f.version).toBe(1);
    expect(f.palettes).toHaveLength(1);
    expect(f.glyphs).toHaveLength(256);
    expect(f.glyphs.filter(Boolean)).toHaveLength(193);
    expect(f.glyphs.slice(0, 33).every(g => g === null)).toBe(true);
    const a = f.glyphs[65]!;
    expect([a.width, a.height]).toEqual([13, 22]);
    expect(a.pixels.length).toBe(13 * 22);
    // у глифов пустой левый столбец отступа; у «A» — пустые верхние строки и нижний ряд из пикселей
    for (let y = 0; y < a.height; y++) expect(a.pixels[y * a.width]).toBe(0);
    expect(a.pixels.subarray(0, 4 * 13).every(v => v === 0)).toBe(true);
    // индекс 0 палитры — цветовой ключ (0,255,0)
    expect([...f.palettes[0].subarray(0, 3)]).toEqual([0, 255, 0]);
  });

  test('big_1pix.mft: версия 2, 9 палитр', () => {
    const f = parseMft(readGameFile('data/fonts/big_1pix.mft'));
    expect(f.version).toBe(2);
    expect(f.palettes).toHaveLength(9);
  });

  test('все .mft в data/ и Addon/data разбираются, каждый байт учтён', () => {
    const files = [
      ...readdirSync(join(gameDir(), 'data/fonts')).map(n => join(gameDir(), 'data/fonts', n)),
      join(gameDir(), 'data/teamh/thfont.mft'),
      ...readdirSync(join(cdDir(), 'Addon/data/fonts')).map(n => join(cdDir(), 'Addon/data/fonts', n)),
    ].filter(p => p.toLowerCase().endsWith('.mft'));
    expect(files.length).toBe(11);
    for (const p of files) expect(() => parseMft(read(p)), p).not.toThrow();
  });

  test('чужой файл — понятная ошибка', () => {
    expect(() => parseMft(new TextEncoder().encode('not a font, definitely'))).toThrow(/MVOSFONT/);
  });
});
