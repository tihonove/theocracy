// Этап 63, замечание 31 (sprints/bugs.md, строка 31): в классическом режиме ролик не растягивать — пиксель ролика = пиксель кадра
// 800×600 (SCREEN_W×SCREEN_H, view/frame.ts), по центру кадра; страница масштабирует кадр — ролик ровно вместе с ним.
// Веб-режим (ролик вписан в окно, этап 61) не меняется: прямоугольники — те же, что до этапа.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { classicVideoRect, webVideoRect, type Rect } from '../src/app/video-cues.ts';
import { SCREEN_H, SCREEN_W } from '../src/view/frame.ts';

const FRAME: Rect = { x: 0, y: 0, w: SCREEN_W, h: SCREEN_H };
const CLIPS = [[608, 300], [480, 360]] as const; // число: размеры роликов Prophecy (stages/61-video/out/research.md §2)

describe('замечание 31: классика — ролик 1:1 в пикселях кадра', () => {
  it('кадр 800×600: 608×300 остаётся 608×300, 480×360 — 480×360, по центру кадра', () => {
    expect(classicVideoRect(FRAME, 608, 300)).toEqual({ x: 96, y: 150, w: 608, h: 300 });
    expect(classicVideoRect(FRAME, 480, 360)).toEqual({ x: 160, y: 120, w: 480, h: 360 });
    // кадр сдвинут на странице — ролик с ним
    expect(classicVideoRect({ ...FRAME, x: 100, y: 53 }, 480, 360)).toEqual({ x: 260, y: 173, w: 480, h: 360 });
  });
  it('страница масштабирует кадр — масштаб ролика тот же, что у кадра (по каждой оси), не больше; центр — центр кадра', () => {
    for (const k of [0.5, 0.875, 1, 1.5, 2]) for (const [vw, vh] of CLIPS) {
      const f: Rect = { x: 7, y: 11, w: SCREEN_W * k, h: SCREEN_H * k };
      const r = classicVideoRect(f, vw, vh);
      expect(r.w / f.w).toBeCloseTo(vw / SCREEN_W, 12);
      expect(r.h / f.h).toBeCloseTo(vh / SCREEN_H, 12);
      expect(r.x + r.w / 2).toBeCloseTo(f.x + f.w / 2, 9);
      expect(r.y + r.h / 2).toBeCloseTo(f.y + f.h / 2, 9);
    }
    // узкое окно классики: canvas сжат только по ширине (max-width: 100vw) до 700×600 — ролик сжат так же
    expect(classicVideoRect({ x: 0, y: 0, w: 700, h: 600 }, 608, 300)).toEqual({ x: 84, y: 150, w: 532, h: 300 });
  });
  it('ролик всегда внутри кадра (поле вокруг — чёрный слой на весь кадр)', () => {
    for (const [vw, vh] of CLIPS) {
      const r = classicVideoRect(FRAME, vw, vh);
      expect(r.x).toBeGreaterThanOrEqual(0); expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(SCREEN_W); expect(r.y + r.h).toBeLessThanOrEqual(SCREEN_H);
    }
  });
  it('размер кадра — из константы вида (SCREEN_W/SCREEN_H), а не своё число', () => {
    const src = readFileSync(new URL('../src/app/video-cues.ts', import.meta.url), 'utf8');
    const fn = src.slice(src.indexOf('export function classicVideoRect'), src.indexOf('export function webVideoRect'));
    expect(fn).toContain('SCREEN_W'); expect(fn).toContain('SCREEN_H');
    expect(fn).not.toMatch(/MOVIE_SCREEN|\b(640|480|800|600)\b/);
  });
});

describe('замечание 31: веб-режим не изменился', () => {
  it('прямоугольники — как до этапа (вписан с пропорциями, по центру)', () => {
    expect(webVideoRect({ x: 0, y: 0, w: 1000, h: 800 }, 608, 300)).toEqual({ x: 0, y: (800 - 1000 * 300 / 608) / 2, w: 1000, h: 1000 * 300 / 608 });
    expect(webVideoRect({ x: 0, y: 0, w: 1000, h: 800 }, 480, 360)).toEqual({ x: 0, y: 25, w: 1000, h: 750 });
    expect(webVideoRect({ x: 0, y: 0, w: 1920, h: 1080 }, 480, 360)).toEqual({ x: 240, y: 0, w: 1440, h: 1080 });
    expect(webVideoRect({ x: 0, y: 0, w: 1920, h: 400 }, 608, 300)).toEqual({ x: (1920 - 608 * 4 / 3) / 2, y: 0, w: 608 * 4 / 3, h: 400 });
    expect(webVideoRect({ x: 0, y: 0, w: 600, h: 900 }, 608, 300)).toEqual({ x: 0, y: (900 - 600 * 300 / 608) / 2, w: 600, h: 600 * 300 / 608 });
  });
});
