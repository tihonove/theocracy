import { beforeAll, describe, expect, test } from 'vitest';
import { parseMhwanh } from '../src/formats/mhwanh.ts';
import { lookup } from '../src/registry.ts';
import { prophecyResources } from '../src/node/level1.ts';
import { readGameFile, requireGameDir } from '../src/node/gamedata.ts';

beforeAll(() => { requireGameDir(); });

describe('mhwanh (.raw/.pic/.pal)', () => {
  test('menu/menubg.raw: 800×600, 256 цветов, пиксели по палитре', () => {
    const m = parseMhwanh(readGameFile('data/menu/menubg.raw'));
    expect([m.version, m.width, m.height, m.colors]).toEqual([4, 800, 600, 256]);
    expect(m.palette.length).toBe(768);
    expect(m.pixels.length).toBe(800 * 600);
    expect(m.reserved.every(b => b === 0)).toBe(true);
  });

  test('палитра 2 цвета (dumpmap/desert.raw) и мусор в резерве заголовка (8/mitem.raw)', () => {
    const d = parseMhwanh(readGameFile('data/dumpmap/desert.raw'));
    expect([d.width, d.height, d.colors]).toEqual([12, 6, 2]);
    const m = parseMhwanh(readGameFile('data/8/mitem.raw'));
    expect(m.gamma).toBe(2568);
    expect(m.reserved.some(b => b !== 0)).toBe(true);
  });

  test('.pic и .pal — тот же формат', () => {
    expect(parseMhwanh(readGameFile('data/map/netgame/1.pic')).width).toBe(163);
    expect(parseMhwanh(readGameFile('data/teamh/thfont.pal')).width).toBe(992);
  });

  test('реестр: .raw/.pic/.pal → mhwanh; файлов Prophecy > 200', () => {
    const ps = prophecyResources().filter(p => /\.(raw|pic|pal)$/i.test(p));
    expect(ps.length).toBeGreaterThan(200);
    for (const p of ps) expect(lookup(p)?.format, p).toBe('mhwanh');
  });

  test('ошибки: чужая сигнатура, неверный размер', () => {
    expect(() => parseMhwanh(new TextEncoder().encode('not an image at all, really, no'))).toThrow(/mhwanh/);
    const b = readGameFile('data/8/bullet/bullet.raw');
    expect(() => parseMhwanh(b.subarray(0, b.length - 1))).toThrow(/размер/);
  });
});
