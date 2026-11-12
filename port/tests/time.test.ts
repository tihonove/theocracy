// Ход времени: cGameTimer, сутки за кадр Realm, шкала, кадр провинции (stages/1-code-map/out/game/time.md §2–3;
// decomp _other/081f0000-081fffff.c FUN_081f5830…FUN_081f5900, cApplication.c FUN_081f97e0, cVOTime.c Notify).
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TIME_SCALE, MAX_DAYS_PER_FRAME, PROVINCE_FRAME_US, TIME_SCALE_MAX, TIME_SCALE_MIN, clampTimeScale,
  daysForFrame, msPerDayForScale, newTimer, timerAdvance, timerElapsedMs, timerForceUnlock, timerLock, timerLocked,
  timerReset, timerUnlock, manualClock, stoppedClock, clockDeltas,
} from '../src/core/index.ts';
import { realClock } from '../src/platform/clock.ts';

describe('cGameTimer (FUN_081f5830…FUN_081f5900)', () => {
  it('идёт, пока не заперт; прошло — в целых мс', () => {
    const t = newTimer();
    timerAdvance(t, 1999);
    expect(timerElapsedMs(t)).toBe(1);
    timerAdvance(t, 1);
    expect(timerElapsedMs(t)).toBe(2);
    timerAdvance(t, -5);
    expect(timerElapsedMs(t)).toBe(2);
  });
  it('запертый: прошло = 0, время не копится; отпирание продолжает с запомненного (FUN_081f5890/58c0)', () => {
    const t = newTimer();
    timerAdvance(t, 700_000);
    timerLock(t);
    expect(timerLocked(t)).toBe(true);
    expect(timerElapsedMs(t)).toBe(0);
    timerAdvance(t, 5_000_000);
    expect(timerUnlock(t)).toBe(true);
    expect(timerElapsedMs(t)).toBe(700);
  });
  it('вложенные запирания: счётчик; снять все — FUN_081f5900; отпереть незапертый — false', () => {
    const t = newTimer();
    timerLock(t); timerLock(t); timerLock(t);
    timerUnlock(t);
    expect(t.locks).toBe(2);
    timerForceUnlock(t);
    expect(t.locks).toBe(0);
    expect(timerUnlock(t)).toBe(false);
    expect(t.locks).toBe(0);
  });
  it('сброс FUN_081f5860 — остаток теряется', () => {
    const t = newTimer();
    timerAdvance(t, 1_999_000);
    timerReset(t);
    expect(timerElapsedMs(t)).toBe(0);
  });
});

describe('сутки за кадр Realm (FUN_081f97e0)', () => {
  it('прошло / мс_на_сутки, целочисленно', () => {
    expect(daysForFrame(999, 1000)).toBe(0);
    expect(daysForFrame(1000, 1000)).toBe(1);
    expect(daysForFrame(2999, 1000)).toBe(2);
    expect(daysForFrame(500, 166)).toBe(3);
  });
  it('не больше 10 за кадр', () => {
    expect(MAX_DAYS_PER_FRAME).toBe(10);
    expect(daysForFrame(1_000_000, 10)).toBe(10);
  });
  it('сравнение по младшим 16 битам: 65536 суток → 0 (причуда (ushort) в оригинале)', () => {
    expect(daysForFrame(65536 * 10, 10)).toBe(0);
    expect(daysForFrame(65541 * 10, 10)).toBe(5);
  });
  it('мс_на_сутки = 0 — 0 суток (в оригинале деление на 0)', () => { expect(daysForFrame(5000, 0)).toBe(0); });
});

describe('шкала времени (cVOTime::Notify, FUN_081f9390)', () => {
  it('мс_на_сутки = 1000 / шкала целочисленно: 1 → 1000, 6 → 166, 7 → 142, 100 → 10', () => {
    expect([1, 6, 7, 100].map(msPerDayForScale)).toEqual([1000, 166, 142, 10]);
    expect(msPerDayForScale(DEFAULT_TIME_SCALE)).toBe(0xa6); // FUN_081fb5b0
  });
  it('ползунок 1…100', () => {
    expect([TIME_SCALE_MIN, TIME_SCALE_MAX]).toEqual([1, 100]);
    expect([0, 1, 55.7, 100, 1000].map(clampTimeScale)).toEqual([1, 1, 55, 100, 100]);
  });
  it('кадр провинции 83 333 мкс = 0x14585 (12 кадров/с)', () => {
    expect(PROVINCE_FRAME_US).toBe(0x14585);
    expect(Math.round(1e6 / PROVINCE_FRAME_US)).toBe(12);
  });
});

describe('шов часов', () => {
  it('стоящие: всегда 0; управляемые: только advance; приращения', () => {
    const s = stoppedClock();
    expect([s.nowUs(), s.nowUs(), s.impl]).toEqual([0, 0, 'stopped']);
    const m = manualClock(10);
    const d = clockDeltas(m);
    expect(d()).toBe(0);
    m.advance(500.4);
    expect(d()).toBe(500);
    m.advance(-3);
    expect(d()).toBe(0);
  });
  it('настоящие (platform): performance.now в мкс, источник подменяем', () => {
    let ms = 1.5;
    const c = realClock(() => ms);
    expect(c.nowUs()).toBe(1500);
    ms = 2;
    expect(c.nowUs()).toBe(2000);
    expect(realClock().nowUs()).toBeGreaterThan(0);
  });
});
