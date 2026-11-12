// Кадровый буфер 565 и режимы вывода (src/view/frame.ts) — формулы блиттеров cGD_LFB16 (libmvos.so.0.9):
// LFB16_PutBitmap8Add 0x5ca60 / LFB16_PutBitmap8C1_Add 0x5cda0 (Д-35), LFB16_PutBitmap8Sub 0x5caf0,
// LFB16_PutBitmap8Alfa 0x5c9e0, PutBitmapAMask_I 0x68160, PutBitmap_I 0x65c80, Fill_I 0x6b4b0; палитра → 565 — cVVC::SetPalette 0x877c0.
import { describe, expect, it } from 'vitest';
import { decodePng } from '@loaders/node/pngread.ts';
import {
  blendAdd, blendAlfa, blendSub, blit, blit16, compareRgba, createFrame, fill, frameToRgba, intersect, palette565, rgb565,
  SCREEN_H, SCREEN_W,
} from '../src/view/index.ts';
import { framePng } from '../src/view/node/png.ts';

const px = (r: number, g: number, b: number) => (r << 11) | (g << 5) | b;

describe('кадровый буфер', () => {
  it('800×600 RGB565, считается в node без браузера', () => {
    const f = createFrame();
    expect([f.width, f.height, f.px.length, SCREEN_W, SCREEN_H]).toEqual([800, 600, 480000, 800, 600]);
    expect(f.px).toBeInstanceOf(Uint16Array);
  });

  it('палитра → 565 отбрасыванием младших бит (cVVC::SetPalette 0x877c0, Fill_I 0x6b4b0)', () => {
    expect(rgb565(255, 255, 255)).toBe(0xffff);
    expect(rgb565(0xf8, 0xfc, 0xf8)).toBe(0xffff);
    expect(rgb565(7, 3, 7)).toBe(0);
    expect(rgb565(8, 4, 8)).toBe(px(1, 1, 1));
    const p = palette565(new Uint8Array([255, 0, 0, 0, 255, 0]));
    expect([p.length, p[0], p[1], p[2]]).toEqual([256, px(31, 0, 0), px(0, 63, 0), 0]);
  });

  it('вывод: ⌊v·255/31⌋, ⌊v·255/63⌋ — как кадры эталона (этап 2, screen.ts)', () => {
    const f = createFrame(4, 1);
    f.px.set([px(31, 63, 31), px(1, 1, 1), px(16, 32, 16), 0]);
    expect([...frameToRgba(f)]).toEqual([255, 255, 255, 255, 8, 4, 8, 255, 131, 129, 131, 255, 0, 0, 0, 255]);
  });

  it('сложение с насыщением по каналам (LFB16_PutBitmap8Add / C1_Add, Д-35)', () => {
    expect(blendAdd(px(20, 40, 20), px(20, 40, 5))).toBe(px(31, 63, 25));
    expect(blendAdd(px(1, 2, 3), px(4, 5, 6))).toBe(px(5, 7, 9));
  });
  it('вычитание «экран − источник», не меньше 0 (LFB16_PutBitmap8Sub)', () => {
    expect(blendSub(px(20, 40, 5), px(25, 10, 3))).toBe(px(0, 30, 2));
  });
  it('полупрозрачность: (экран + источник) >> 1 (LFB16_PutBitmap8Alfa)', () => {
    expect(blendAlfa(px(31, 63, 31), px(0, 0, 1))).toBe(px(15, 31, 16));
  });

  it('blit: copy рисует индекс 0, key/add/sub/alfa — пропускают; отсечение по clip и краю кадра', () => {
    const pal = new Uint16Array(256);
    pal[0] = px(1, 1, 1); pal[1] = px(10, 10, 10);
    const src = { width: 2, height: 2, pixels: new Uint8Array([0, 1, 1, 0]) };
    const f = createFrame(4, 4);
    f.px.fill(px(5, 5, 5));
    blit(f, src, 0, 0, pal, 'copy');
    expect([f.px[0], f.px[1], f.px[4], f.px[5]]).toEqual([px(1, 1, 1), px(10, 10, 10), px(10, 10, 10), px(1, 1, 1)]);
    blit(f, src, 2, 2, pal, 'key');
    expect([f.px[10], f.px[11], f.px[14], f.px[15]]).toEqual([px(5, 5, 5), px(10, 10, 10), px(10, 10, 10), px(5, 5, 5)]);
    blit(f, src, 2, 0, pal, 'add');
    expect([f.px[2], f.px[3]]).toEqual([px(5, 5, 5), px(15, 15, 15)]);
    blit(f, src, 0, 2, pal, 'sub');
    expect(f.px[9]).toBe(0);
    blit(f, src, 1, 1, pal, 'alfa', { x: 2, y: 1, w: 1, h: 1 }); // только (2,1) — у src это (1,0) = индекс 1
    expect(f.px[6]).toBe(blendAlfa(px(15, 15, 15), px(10, 10, 10))); // (2,1) до этого получил сложение
    expect(f.px[5]).toBe(px(1, 1, 1));
    blit(f, src, -1, -1, pal, 'copy'); // за краем — без ошибок
    expect(f.px[0]).toBe(px(1, 1, 1));
  });

  it('blit16 (16-битный источник, 0 — прозрачный), fill и режимы заливки, intersect', () => {
    const f = createFrame(3, 3), s = createFrame(2, 2);
    s.px.set([0, 7, 8, 0]);
    blit16(f, s, 1, 1);
    expect([...f.px]).toEqual([0, 0, 0, 0, 0, 7, 0, 8, 0]);
    blit16(f, s, 0, 0, { x: 0, y: 0, w: 3, h: 3 }, 1, 1); // со сдвигом источника: только (0,0) ← s(1,1) = 0
    expect(f.px[0]).toBe(0);
    fill(f, px(1, 1, 1), { x: 0, y: 0, w: 1, h: 3 });
    fill(f, px(1, 1, 1), { x: 0, y: 0, w: 1, h: 1 }, 'add');
    expect([f.px[0], f.px[3], f.px[6]]).toEqual([px(2, 2, 2), px(1, 1, 1), px(1, 1, 1)]);
    expect(intersect({ x: 0, y: 0, w: 5, h: 5 }, { x: 3, y: 4, w: 5, h: 5 })).toEqual({ x: 3, y: 4, w: 2, h: 1 });
    expect(intersect({ x: 0, y: 0, w: 1, h: 1 }, { x: 3, y: 4, w: 5, h: 5 })).toEqual({ x: 3, y: 4, w: 0, h: 0 });
  });

  it('PNG кадра читается обратно теми же пикселями; сравнение с RGBA', () => {
    const f = createFrame(3, 2);
    f.px.set([px(31, 0, 0), px(0, 63, 0), px(0, 0, 31), 0, px(1, 2, 3), 0xffff]);
    const img = decodePng(framePng(f));
    expect([img.width, img.height]).toEqual([3, 2]);
    expect(compareRgba(f, img)).toEqual({ total: 6, matched: 6, firstDiff: undefined });
    img.rgba[4] ^= 1;
    expect(compareRgba(f, img)).toMatchObject({ matched: 5, firstDiff: { x: 1, y: 0 } });
    expect(compareRgba(f, img, undefined, x => x === 1).total).toBe(4);
  });
});
