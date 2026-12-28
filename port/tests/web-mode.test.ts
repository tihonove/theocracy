// Этап 52: настройки веб-режима и переключатель (src/app/web-mode.ts). Классический режим — по умолчанию у AppSession
// (лаборатория, все тесты); /play.html — веб, `?classic` — классический (main.ts → modeOf).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { maxStepPx, MODES, modeOf, SCROLL, speedScale } from '../src/app/web-mode.ts';
import { PROVINCE_FRAME_US } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';

describe('режим страницы по адресу', () => {
  it('без параметра — веб; ?classic — классический; ?web — веб; запасной режим сборки — classic', () => {
    expect(modeOf('')).toBe('web');
    expect(modeOf('?mute')).toBe('web');
    expect(modeOf('?classic')).toBe('classic');
    expect(modeOf('?mute&classic')).toBe('classic');
    expect(modeOf('?web')).toBe('web');
    expect(modeOf('?web&classic')).toBe('classic'); // оба — классический (проверка classic первой)
    expect(modeOf('', 'classic')).toBe('classic'); // VITE_PLAY_MODE=classic (playwright-конфиги прежних этапов)
    expect(modeOf('?web', 'classic')).toBe('web');
    expect(modeOf('', 'web')).toBe('web');
    expect(modeOf('', 'чепуха')).toBe('web');
  });
  it('классический — без плавной прокрутки, веб — с ней', () => {
    expect(MODES.classic.smoothScroll).toBe(false);
    expect(MODES.web.smoothScroll).toBe(true);
  });
});

describe('числа прокрутки — средняя скорость оригинала (research.md п. 2)', () => {
  it('588 / 372 / 480 пикс./с при S = 80 = установившийся шаг оригинала × 12 кадров провинции в секунду', () => {
    const fps = 1e6 / PROVINCE_FRAME_US; // число: кадров провинции в секунду
    const S = SCROLL.refSpeed, a = Math.trunc((S * 32) / 100), b = Math.trunc(S / 5); // число: FUN_081e75b0 — (S<<5)/100, S/5
    expect(SCROLL.arrowsPxPerSec.x).toBeCloseTo((2 * a - 1) * fps, -1); // число: шаг 2a − 1 (неподвижная точка k = ⌊(k+a)/2⌋)
    expect(SCROLL.arrowsPxPerSec.y).toBeCloseTo((2 * b - 1) * fps, -1); // число: то же
    expect(SCROLL.edgePxPerSec).toBeCloseTo(Math.trunc(S / 2) * fps, -1); // число: край — S/2 за кадр
    expect(SCROLL.tauUs).toBe(PROVINCE_FRAME_US);
  });
  it('масштаб от «скорости прокрутки» игры и порог шага за кадр', () => {
    expect(speedScale(80)).toBe(1); // число: S по умолчанию
    expect(speedScale(40)).toBe(0.5); // число: половина
    expect(maxStepPx(80)).toEqual({ x: 36, y: 29 }); // число: (588 + 480)·1/30 и (372 + 480)·1/30 вверх
    expect(maxStepPx(40)).toEqual({ x: 18, y: 15 }); // число: вдвое меньше, вверх до целого
    expect(maxStepPx(120)).toEqual({ x: 54, y: 43 }); // число: 53,4 и 42,6 — вверх (не до ближайшего)
  });
});

describe('AppSession: режим', () => {
  it('по умолчанию — классический; веб — по просьбе', async () => {
    const files = diskFiles();
    const a = await AppSession.open(files);
    expect(a.modeId).toBe('classic');
    expect(a.mode.smoothScroll).toBe(false);
    expect(a.mode.rules).toEqual({}); // этап 107: правила — как у оригинала (так открывают страницу и виды лаборатории)
    const b = await AppSession.open(files, {}, {}, undefined, undefined, { mode: 'web' });
    expect(b.modeId).toBe('web');
    expect(b.mode.smoothScroll).toBe(true);
    expect(b.mode.rules).toEqual({ cedingAllyKeepsPeace: true });
  });
});
