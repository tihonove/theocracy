// Стартовый экран (критерий 7) и текст шрифтами игры: раскладка по FUN_0812e980 / FUN_0812e750 / FUN_0812e930
// (theocracy.real), cVOAButton::PaintText 0x465d0, GetTextLength 0x58180, PutText 0x58720 (libmvos); кадры — эталон
// (stages/6-shell/src/frames.py, набор menu; кадр menu этапа 0 — по sha256 пикселей из stages/0-oracle/out/refs.sha256).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buttonTextAt, compareRgba, createFrame, fontHeight, frameToRgba, MENU_ITEMS, menuCfgPoint, putText, renderShell, scrollStart,
  textLength, type ShellView,
} from '../src/view/index.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { oracleFrame, shellRes } from './lib/shell-frames.ts';

const ui = (o: Partial<ShellView>): ShellView =>
  ({ screen: 'menu', pointer: { x: 0, y: 0 }, cursor: { frame: 0, phase: 0 }, pressed: null, scroll: scrollStart(), game: null, ...o });

describe('текст шрифтом .mft (GetTextLength 0x58180, PutText 0x58720)', () => {
  it('ширина: сумма ширин глифов, пробел — ширина «n»; высота шрифта — наибольший глиф', async () => {
    const { res } = await shellRes();
    const f = res.font('data/fonts/menu.mft');
    const w = (c: string) => f.mft.glyphs[c.charCodeAt(0)]!.width;
    expect(f.mft.glyphs[32]).toBeNull();
    expect(textLength(f, 'Load')).toBe(w('L') + w('o') + w('a') + w('d'));
    expect(textLength(f, 'a a')).toBe(2 * w('a') + w('n'));
    expect(fontHeight(f)).toBe(22);
  });
  it('PutText: перевод строки — к началу строки, вниз на высоту «n»; отсечение', async () => {
    const { res } = await shellRes();
    const f = res.font('data/fonts/play.mft');
    const a = createFrame(60, 60), b = createFrame(60, 60);
    putText(a, f, 'O\nO', 2, 2);
    putText(b, f, 'O', 2, 2); putText(b, f, 'O', 2, 2 + f.mft.glyphs[0x6e]!.height);
    expect(a.px).toEqual(b.px);
    const c = createFrame(60, 60);
    putText(c, f, 'O', 2, 2, { x: 0, y: 0, w: 0, h: 0 });
    expect(c.px.every(v => v === 0)).toBe(true);
  });
});

describe('стартовый экран: раскладка по коду (FUN_0812e980)', () => {
  it('menu.cfg «имя x y» (FUN_0812e750): последнее совпадение побеждает, комментарии и строки с пробела пропускаются, нет — 0,0', () => {
    const cfg = new TextEncoder().encode('# single 1 1\n single 2 2\nsingle 20 250\nmulti 5\nsingle 30 260\n');
    expect(menuCfgPoint(cfg, 'single')).toEqual({ x: 30, y: 260 });
    expect(menuCfgPoint(cfg, 'multi')).toEqual({ x: 0, y: 0 });
    expect(menuCfgPoint(cfg, 'nope')).toEqual({ x: 0, y: 0 });
  });

  it('9 пунктов в порядке создания: точка из data/menu/menu.cfg, размер (ширина текста + 8) × 20 (FUN_0812e930), текст в (x+4, y−1)', async () => {
    const { lay } = await shellRes();
    expect(lay.menu.buttons.map(b => b.id)).toEqual(MENU_ITEMS.map(i => i.name));
    const single = lay.menu.buttons.find(b => b.id === 'single')!;
    expect(single.text).toBe('Prophecy');
    expect(single.rect).toEqual({ x: 20, y: 250, w: textLength(single.font, 'Prophecy') + 8, h: 20 });
    expect(buttonTextAt(single, false)).toEqual({ x: 24, y: 249 }); // этап 2 refs.md: (x+4, y−1)
    expect(buttonTextAt(single, true)).toEqual({ x: 26, y: 251 }); // нажата: +2,+2
    expect(Object.fromEntries(lay.menu.buttons.map(b => [b.id, [b.rect.x, b.rect.y]]))).toEqual({
      single: [20, 250], multi: [20, 350], intro: [20, 480], load: [20, 280], credits: [20, 450], help: [20, 420], exit: [20, 550],
      tutorial: [20, 190], scenario: [20, 220],
    });
  });
});

describe('стартовый экран против кадров эталона — попиксельно', () => {
  it('кадр меню = кадр menu этапа 0 (sha256 пикселей RGB888 из refs.sha256) — 100 %', async () => {
    const { res, lay } = await shellRes();
    const f = createFrame();
    renderShell(f, res, lay, ui({}));
    const rgba = frameToRgba(f), rgb = new Uint8Array(800 * 600 * 3);
    for (let i = 0; i < 800 * 600; i++) rgb.set(rgba.subarray(i * 4, i * 4 + 3), i * 3);
    const refs = readFileSync(join(repoRoot, 'stages/0-oracle/out/refs.sha256'), 'utf8');
    const want = /^([0-9a-f]{64}) menu$/m.exec(refs)![1];
    expect(createHash('sha256').update(rgb).digest('hex')).toBe(want);
  });

  // кадр эталона → состояние оболочки (курсор: позиция, кадр cSprClick; нажатая кнопка)
  const CASES: [string, Partial<ShellView>][] = [
    ['menu0', {}],                                                                   // старт: курсор в 0,0
    ['hover', { pointer: { x: 60, y: 261 } }],                                       // над Prophecy: подсветки нет
    ['pressed', { pointer: { x: 60, y: 261 }, cursor: { frame: 4, phase: 0 }, pressed: 'single' }], // нажата: текст +2,+2, курсор — последний кадр
    ['left', { pointer: { x: 400, y: 300 }, cursor: { frame: 4, phase: 0 } }],       // ушли с кнопки, держим: отпущена
    ['up-outside', { pointer: { x: 400, y: 300 } }],                                 // отпустили вне — ничего, курсор вернулся к кадру 0
    ['hover-tutorial', { pointer: { x: 59, y: 200 } }],
  ];
  for (const [name, o] of CASES) it(`набор menu, кадр ${name} — 480000 из 480000`, async () => {
    const { res, lay } = await shellRes();
    const f = createFrame();
    renderShell(f, res, lay, ui(o));
    expect(compareRgba(f, oracleFrame('menu', name))).toEqual({ total: 480000, matched: 480000, firstDiff: undefined });
  });
});
