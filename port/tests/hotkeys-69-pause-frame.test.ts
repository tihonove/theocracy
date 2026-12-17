// Этап 69: окно паузы провинции (Backspace, cPausePanel FUN_080ff010) против кадра эталона — запись x69_oracle.py, кадр
// work/69-hotkeys/x69/pause.png (sha256 — stages/69-hotkeys/out/manifest-x69.sha256). Окно рисуется поверх карты, фон AMask
// прозрачен там, где индекс 0: сверяются пиксели, которые окно закрывает (рисуем его на чёрном и на белом — где оба кадра
// совпали, это пиксель окна). Записано же: кадры провинции во время окна стоят (meta.json pause.frames: 705 → 705).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '@loaders/node/pngread.ts';
import { createFrame, LOCALE_SDB } from '../src/view/index.ts';
import { paintPanel, panelUiIdle, STUB_VALUES } from '../src/view/panels/index.ts';
import { pauseFiles, pausePanel } from '../src/view/panels/windows/index.ts';
import { workDir } from './lib/data.ts';
import { provRes } from './lib/province-frames.ts';

const DIR = join(workDir(), '69-hotkeys/x69');
const TOL = 8; // число: допуск округления 565 → 888

describe('окно паузы против кадра эталона (x69_oracle.py, pause.png)', () => {
  it('место (301, 242) 199×116; пиксели окна (фон, заголовок, Resume) — как у эталона', async () => {
    const png = join(DIR, 'pause.png');
    expect(existsSync(png), `нет ${png} — stages/69-hotkeys/src/x69_oracle.py run`).toBe(true);
    const ref = decodePng(new Uint8Array(readFileSync(png)));
    const { res, params } = await provRes();
    await res.load([LOCALE_SDB, ...pauseFiles()]);
    const p = pausePanel(), r = p.rect;
    const paint = (bg: number) => { const f = createFrame(); f.px.fill(bg); paintPanel(f, p, { state: null as never, province: 0, tribe: 0, res, values: STUB_VALUES, params, ui: panelUiIdle() }); return f; };
    const black = paint(0), white = paint(0xffff); // число: 565 чёрный / белый
    let own = 0, same = 0, outside = 0;
    for (let y = 0; y < 600; y++) for (let x = 0; x < 800; x++) { // число: кадр 800×600
      const i = y * 800 + x; // число: ширина кадра
      if (black.px[i] !== white.px[i]) continue; // прозрачно — карта
      if (x < r.x || y < r.y || x >= r.x + r.w || y >= r.y + r.h) { outside++; continue; }
      own++;
      const px = black.px[i]!, pr = ((px >> 11) * 255 / 31) | 0, pg = (((px >> 5) & 63) * 255 / 63) | 0, pb = ((px & 31) * 255 / 31) | 0; // число: 565 → 888
      if (Math.abs(pr - ref.rgba[i * 4]!) <= TOL && Math.abs(pg - ref.rgba[i * 4 + 1]!) <= TOL && Math.abs(pb - ref.rgba[i * 4 + 2]!) <= TOL) same++; // число: RGBA
    }
    console.log(`pause: пикселей окна ${own}, как у эталона ${same}`);
    expect(r).toEqual({ x: 301, y: 242, w: 199, h: 116 }); // число: место окна на кадре эталона
    expect(outside).toBe(0);
    expect(own).toBeGreaterThan(r.w * r.h * 0.8); // число: окно почти сплошное
    expect(own - same, 'пиксели окна, не совпавшие с эталоном').toBe(PAUSE_RESIDUAL);
  }, 120_000);
});
/** Несовпавшие пиксели окна — прогон 2026-12-17 (x69_oracle.py). */
const PAUSE_RESIDUAL = 0; // число: записанный остаток
