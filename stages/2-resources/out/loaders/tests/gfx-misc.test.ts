// .anim, .ico, Green, функции «для глаз» (render) и PNG.
import { inflateSync } from 'node:zlib';
import { beforeAll, describe, expect, test } from 'vitest';
import { parseGreen } from '../src/formats/green.ts';
import { parseIco } from '../src/formats/ico.ts';
import { parseMapAnim } from '../src/formats/mapanim.ts';
import { parseMhwanh } from '../src/formats/mhwanh.ts';
import { parseSprite } from '../src/formats/sprite.ts';
import { frameToRgba, indexedToRgba, mhwanhToRgba, spriteSheet } from '../src/render.ts';
import { readGameFile, requireGameDir } from '../src/node/gamedata.ts';
import { encodePng } from '../src/node/png.ts';

beforeAll(() => { requireGameDir(); });

describe('.anim (анимации на карте Realm)', () => {
  test('campaign/map/realm/map25.anim (Prophecy)', () => {
    const a = parseMapAnim(readGameFile('data/campaign/map/realm/map25.anim'));
    expect(a.unknown0).toBe(0);
    expect(a.entries.length).toBeGreaterThan(0);
    for (const e of a.entries) {
      expect(e.path).toMatch(/^data\/mapanim\/[\w-]+\.spn$/);
      expect([0, 1]).toContain(e.startMode);
    }
  });
  test('map01.anim: первая запись', () => {
    const a = parseMapAnim(readGameFile('data/campaign/map/realm/map01.anim'));
    expect(a.entries.length).toBe(10);
    expect(a.entries[0]).toMatchObject({ path: 'data/mapanim/chick2.spn', x: 0xfbe, y: 0xb63, unknown1: 0, startMode: 1, pause: 0 });
  });
});

describe('.ico и Green', () => {
  test('theocracy.ico: 32×32, 24 бит, с маской', () => {
    const i = parseIco(readGameFile('data/theocracy.ico'));
    expect(i.images).toHaveLength(1);
    expect([i.images[0].width, i.images[0].height, i.images[0].bitCount, i.images[0].rgba.length]).toEqual([32, 32, 24, 4096]);
  });
  test('Green', () => {
    expect(parseGreen(readGameFile('data/anim/Green')).text).toBe('Green');
  });
});

describe('render: кадр + палитра → RGBA', () => {
  test('индекс 0 прозрачный, остальные по палитре', () => {
    const pal = new Uint8Array([1, 2, 3, 10, 20, 30]);
    expect([...indexedToRgba(new Uint8Array([0, 1, 7]), 3, 1, pal).rgba]).toEqual([0, 0, 0, 0, 10, 20, 30, 255, 255, 0, 255, 255]);
  });
  test('картинка mhwanh и спрайт со своей палитрой', () => {
    const m = parseMhwanh(readGameFile('data/8/bullet/bullet.raw'));
    const img = mhwanhToRgba(m);
    expect([img.width, img.height, img.rgba[3]]).toEqual([2, 2, 255]);
    const s = parseSprite(readGameFile('data/pointer/arrow.spn'));
    const f = frameToRgba(s.frames[0], s.palettes[0]);
    expect([...f.rgba.subarray(0, 4)]).toEqual([...s.palettes[0].subarray(199 * 3, 199 * 3 + 3), 255]);
    const sheet = spriteSheet(s, s.palettes[0]);
    expect(sheet.width).toBeGreaterThanOrEqual(5 * 29);
    const png = encodePng(sheet);
    expect([...png.subarray(1, 4)]).toEqual([80, 78, 71]);
  });
  test('PNG: IDAT распаковывается в нужный размер', () => {
    const png = encodePng({ width: 2, height: 2, rgba: new Uint8Array(16).fill(9) });
    const len = new DataView(png.buffer).getUint32(33);
    expect(inflateSync(png.subarray(41, 41 + len)).length).toBe(2 * (2 * 4 + 1));
  });
});
