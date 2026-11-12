// Календарь cTomyTime (stages/1-code-map/out/game/time.md §4) — только перевод номера дня в дату и обратно.
// Ход времени, сутки Realm и такт — следующим куском этапа 5.
// 📖 FUN_080b7b00: месяц 20 суток, год 365 суток; FUN_081a2060: день = год·365 + месяц·20 + день (месяц и день с 0);
// FUN_081a2290: печать «%04d/%02d/%02d» с месяцем и днём +1. ✅ старт Prophecy 1419/07/04 = 518058 (init.dat).

export const DAYS_PER_MONTH = 20; // число: календарь FUN_080b7b00, не параметр selap
export const DAYS_PER_YEAR = 365; // число: календарь FUN_080b7b00, не параметр selap

/** Дата: год, месяц и день — с 1, как на экране. */
export interface GameDate { year: number; month: number; day: number }

/** FUN_081a2000: номер дня → дата. */
export function dayToDate(n: number): GameDate {
  const year = Math.floor(n / DAYS_PER_YEAR);
  const rest = n - year * DAYS_PER_YEAR;
  const month = Math.floor(rest / DAYS_PER_MONTH);
  return { year, month: month + 1, day: rest - month * DAYS_PER_MONTH + 1 };
}

/** FUN_081a2060: дата → номер дня. */
export function dateToDay(d: GameDate): number {
  return d.year * DAYS_PER_YEAR + (d.month - 1) * DAYS_PER_MONTH + (d.day - 1);
}

/** FUN_081a2290: «1419/07/04». */
export function formatDay(n: number): string {
  const d = dayToDate(n);
  const p = (x: number, w: number) => String(x).padStart(w, '0');
  return `${p(d.year, 4)}/${p(d.month, 2)}/${p(d.day, 2)}`; // число: ширина полей формата «%04d/%02d/%02d»
}
