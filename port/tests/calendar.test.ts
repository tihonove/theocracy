// Календарь cTomyTime: stages/1-code-map/out/game/time.md §4 (FUN_081a2000, FUN_081a2060, FUN_081a2290).
import { describe, expect, it } from 'vitest';
import { dateToDay, dayToDate, EMPTY_WORLD_DATE, formatDay } from '../src/core/index.ts';

describe('календарь (time.md §4)', () => {
  it('старт Prophecy 1419/07/04 = 518058 (✅ init.dat, эталон)', () => {
    expect(formatDay(518058)).toBe('1419/07/04');
    expect(dateToDay({ year: 1419, month: 7, day: 4 })).toBe(518058);
  });
  it('месяц 13, 19-й месяц из 5 дней, переход года (✅ verified.md п. 4)', () => {
    const d = dateToDay({ year: 1419, month: 18, day: 20 });
    expect(formatDay(d + 1)).toBe('1419/19/01');
    expect(formatDay(dateToDay({ year: 1419, month: 19, day: 5 }) + 1)).toBe('1420/01/01');
    expect(dayToDate(dateToDay({ year: 1419, month: 13, day: 2 }))).toEqual({ year: 1419, month: 13, day: 2 });
  });
  it('пустой мир без сохранения: 1323/07/04 (FUN_081fb5b0, time.md §4 📖)', () => {
    expect(formatDay(dateToDay(EMPTY_WORLD_DATE))).toBe('1323/07/04');
    expect(dateToDay(EMPTY_WORLD_DATE)).toBe(0x52b * 365 + 6 * 20 + 3);
  });
  it('туда-обратно на диапазоне', () => {
    for (let n = 517000; n < 520000; n += 7) expect(dateToDay(dayToDate(n))).toBe(n);
  });
});

import {
  DAYS_PER_WEEK, SECONDS_PER_DAY, SECONDS_PER_HOUR, SECONDS_PER_MINUTE, SECONDS_PER_MONTH, SECONDS_PER_WEEK,
  SECONDS_PER_YEAR, DAYS_PER_MONTH, DAYS_PER_YEAR, addDays, dayAtLeast, daysBetween, gameSecondsBetween,
  hoursToGameSeconds, sameDay, spanDays,
} from '../src/core/index.ts';

describe('единицы времени FUN_080b7b00 (time.md §4)', () => {
  it('минута 60, час 3600, сутки 86 400, неделя 7 суток, месяц 20, год 365 (📖)', () => {
    expect([SECONDS_PER_MINUTE, SECONDS_PER_HOUR, SECONDS_PER_DAY]).toEqual([60, 3600, 86400]);
    expect([SECONDS_PER_WEEK, SECONDS_PER_MONTH, SECONDS_PER_YEAR]).toEqual([0x93a80, 0x1a5e00, 0x1e13380]);
    expect([DAYS_PER_WEEK, DAYS_PER_MONTH, DAYS_PER_YEAR]).toEqual([7, 20, 365]);
    expect(18 * DAYS_PER_MONTH + 5).toBe(DAYS_PER_YEAR); // 18 месяцев по 20 + 19-й из 5 (ацтекский календарь)
  });
});

describe('операции cTomyTime (decomp cTomyTime.c)', () => {
  const d0 = 518058; // 1419/07/04
  it('FUN_081a2180 (+1 сутки) и FUN_081a21d0/FUN_081a2230 (± годы, месяцы, сутки)', () => {
    expect(formatDay(addDays(d0, 1))).toBe('1419/07/05');
    expect(formatDay(addDays(d0, spanDays(1, 2, 3)))).toBe('1420/09/07');
    expect(formatDay(addDays(d0, -spanDays(0, 0, 4)))).toBe('1419/06/20');
  });
  it('FUN_081a2000 делит беззнаково: отрицательный номер — как u32', () => {
    expect(dayToDate(-1)).toEqual(dayToDate(0xffffffff));
    expect(dayToDate(-1).year).toBe(Math.floor(0xffffffff / 365));
    expect(addDays(0, -1)).toBe(0xffffffff);
  });
  it('FUN_081a2110/2150 разность, FUN_081a22c0 равенство, FUN_081a22f0 «не раньше»', () => {
    expect(daysBetween(d0, d0 + 30)).toBe(30);
    expect(daysBetween(d0 + 30, d0)).toBe(-30);
    expect(sameDay(d0, d0)).toBe(true);
    expect(sameDay(d0, d0 + 1)).toBe(false);
    expect(dayAtLeast(d0 + 1, d0)).toBe(true);
    expect(dayAtLeast(d0, d0)).toBe(true);
    expect(dayAtLeast(d0, d0 + 1)).toBe(false);
  });
  it('игровые секунды = (дата − прошлая)·86 400 в u32 (FUN_081db7e0); *_HOURS ×3600 (FUN_081bde70)', () => {
    expect(gameSecondsBetween(d0, d0 + 1)).toBe(86400);
    expect(gameSecondsBetween(d0, d0 + 10)).toBe(864000);
    expect(gameSecondsBetween(d0 + 1, d0)).toBe(2 ** 32 - 86400); // беззнаковый перенос, как uVar9
    expect(gameSecondsBetween(0, 50000)).toBe((50000 * 86400) % 2 ** 32);
    expect(hoursToGameSeconds(8)).toBe(28800);
  });
});
