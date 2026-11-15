// Окно конца партии Prophecy (этап 8, критерий 9: GAME OVER «как в эталоне») против кадров эталона
// work/8-combat/gameover/rep1/g-18*.png (stages/8-combat/src/gameover.py, кусок В: s7-days, все свои вымерли — «GAME OVER
// (AZTEC)», код 1). Окно — cVOMissionInfo без Back (view/gameover.ts); свиток на кадре эталона — по настоящему времени,
// поэтому положение свитка подбирается (перебор всех положений, лучшее — по числу совпавших пикселей). Маска — указатель мыши.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { createFrame, frameToRgba, GAME_OVER_SCREENS, rgb565, SCROLL_RECT, gameOverFiles, gameOverLayout, LOCALE_SDB, paintGameOver, scrollStart, type Rect } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { provRes } from './lib/province-frames.ts';
import { dump } from './lib/panel-frames.ts';

const AZTEC = 1; // число: код GAME OVER (AZTEC)
const shot = (n: string) => join(workDir(), `8-combat/gameover/rep1/${n}.png`);
/** Указатель мыши на кадрах (у правого края, ≈(775, 315)) — рисует оболочка. */
const POINTER: Rect = { x: 760, y: 300, w: 40, h: 40 }; // число: место указателя на кадрах gameover
const SHOTS = ['g-187', 'g-189', 'g-191'];
/** Остаток (пикс.) при лучшем положении свитка — прогон 2026-11-14. */
const RESIDUAL: Readonly<Record<string, number>> = { 'g-187': 0, 'g-189': 0, 'g-191': 0 }; // число: записанные остатки

describe('окно конца партии: таблица кодов', () => {
  it('коды 0, 1, 2 — тексты gameover_1/2/0 и свои картинки', async () => {
    expect(Object.keys(GAME_OVER_SCREENS)).toEqual(['0', '1', '2']);
    expect(GAME_OVER_SCREENS[1].text).toBe('gameover_2');
    const { res } = await provRes();
    await res.load([LOCALE_SDB]);
    expect(gameOverFiles(res, 7)).toEqual(gameOverFiles(res, AZTEC)); // неизвестный код — как AZTEC
  });
});

const have = SHOTS.filter(s => existsSync(shot(s)));
describe.skipIf(!have.length)('GAME OVER (AZTEC) против эталона', () => {
  it.each(have)('%s', { timeout: 300_000 }, async name => {
    const { res } = await provRes();
    await res.load([LOCALE_SDB]);
    await res.load(gameOverFiles(res, AZTEC));
    const lay = gameOverLayout(res, AZTEC);
    expect(lay.buttons.map(b => b.id)).toEqual(['ok', 'pause', 'replay']);
    const buf = readFileSync(shot(name));
    const ref = decodePng(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
    const inMask = (x: number, y: number) => x >= POINTER.x && y >= POINTER.y && x < POINTER.x + POINTER.w && y < POINTER.y + POINTER.h;
    const f = createFrame();
    // свиток — только в окне SCROLL_RECT: подбор по окну (кадр текста свитка поверх кадра без текста), проверка — весь экран
    const R = SCROLL_RECT, ref565 = new Uint16Array(800 * 600); // число: экран
    for (let i = 0; i < ref565.length; i++) ref565[i] = rgb565(ref.rgba[i * 4], ref.rgba[i * 4 + 1], ref.rgba[i * 4 + 2]); // число: RGBA
    paintGameOver(f, res, AZTEC, lay, { scroll: -100000, running: false, accUs: 0 }, null); // число: свиток за окном — фон
    const base = f.px.slice();
    let best = { scroll: 0, bad: Infinity };
    for (let sc = scrollStart().scroll; sc <= lay.scrollEnd; sc++) {
      let bad = 0;
      for (let y = R.y; y < R.y + R.h && bad < best.bad; y++) for (let x = R.x; x < R.x + R.w; x++) {
        if (inMask(x, y)) continue;
        const ty = y - R.y + sc, t = ty >= 0 && ty < lay.text.height ? lay.text.px[ty * lay.text.width + x - R.x] : 0;
        if ((t || base[y * 800 + x]) !== ref565[y * 800 + x]) bad++; // число: ширина экрана
      }
      if (bad < best.bad) best = { scroll: sc, bad };
    }
    paintGameOver(f, res, AZTEC, lay, { scroll: best.scroll, running: false, accUs: 0 }, null);
    const a = frameToRgba(f);
    best.bad = 0;
    for (let y = 0; y < 600; y++) for (let x = 0; x < 800; x++) { // число: экран
      const i = (y * 800 + x) * 4; // число: RGBA
      if (!inMask(x, y) && (a[i] !== ref.rgba[i] || a[i + 1] !== ref.rgba[i + 1] || a[i + 2] !== ref.rgba[i + 2])) best.bad++;
    }
    dump(`gameover-${name}`, f);
    const total = 800 * 600 - POINTER.w * POINTER.h; // число: экран без маски
    console.log(`GAME OVER ${name}: свиток ${best.scroll}, совпало ${total - best.bad}/${total} (${(100 * (total - best.bad) / total).toFixed(3)} %)`);
    expect(best.bad).toBeLessThanOrEqual(RESIDUAL[name] ?? 0);
  });
});
