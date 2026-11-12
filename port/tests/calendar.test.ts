// Календарь cTomyTime: stages/1-code-map/out/game/time.md §4 (FUN_081a2000, FUN_081a2060, FUN_081a2290).
import { describe, expect, it } from 'vitest';
import { dateToDay, dayToDate, formatDay } from '../src/core/index.ts';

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
  it('туда-обратно на диапазоне', () => {
    for (let n = 517000; n < 520000; n += 7) expect(dateToDay(dayToDate(n))).toBe(n);
  });
});
