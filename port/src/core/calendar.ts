// Календарь cTomyTime (stages/1-code-map/out/game/time.md §4; decomp theocracy.real/cTomyTime.c).
// 📖 Единицы FUN_080b7b00 (множитель DAT_084c7c54 = 1): минута 60, час 3600, сутки 86 400, неделя 604 800,
// месяц 1 728 000 (20 суток), год 31 536 000 (365 суток) «игровых секунд». Дата — три u32 (год, месяц, день с 0);
// номер дня FUN_081a2060 = год·365 + месяц·20 + день; обратно FUN_081a2000 — беззнаковым делением.
// ✅ старт Prophecy 1419/07/04 = 518058 (init.dat); месяцы 13…19, 1419/19/05 → 1420/01/01 (verified.md п. 4).

export const SECONDS_PER_MINUTE = 60; // число: DAT_085a588c, FUN_080b7b00
export const SECONDS_PER_HOUR = 3600; // число: DAT_085a5888 = 0xe10, FUN_080b7b00
export const SECONDS_PER_DAY = 86400; // число: DAT_085a5884 = 0x15180, FUN_080b7b00
export const SECONDS_PER_WEEK = 604800; // число: DAT_085a5880 = 0x93a80, FUN_080b7b00
export const SECONDS_PER_MONTH = 1728000; // число: DAT_085a587c = 0x1a5e00, FUN_080b7b00
export const SECONDS_PER_YEAR = 31536000; // число: DAT_085a5878 = 0x1e13380, FUN_080b7b00
export const DAYS_PER_WEEK = SECONDS_PER_WEEK / SECONDS_PER_DAY;
/** DAT_085a587c / DAT_085a5884 = 20. */
export const DAYS_PER_MONTH = SECONDS_PER_MONTH / SECONDS_PER_DAY;
/** DAT_085a5878 / DAT_085a5884 = 365 (так игра и пишет «год в сутках», напр. cApplication.c:520). */
export const DAYS_PER_YEAR = SECONDS_PER_YEAR / SECONDS_PER_DAY;

/** Дата: год, месяц и день — с 1, как на экране. */
export interface GameDate { year: number; month: number; day: number }

/** Дата пустого мира без сохранения (FUN_081fb5b0: cTomyTime::SetDays с годом 0x52b, месяцем 6 и днём 3 с нуля) 📖
 *  time.md §4; Prophecy берёт дату из init.dat (1419/07/04 ✅), в Prophecy не используется. */
export const EMPTY_WORLD_DATE: Readonly<GameDate> = { year: 1323, month: 7, day: 4 }; // число: FUN_081fb5b0, 0x52b/6/3

/** FUN_081a2000: номер дня → дата (u32: отрицательное — как беззнаковое). */
export function dayToDate(n: number): GameDate {
  const u = n >>> 0;
  const year = Math.floor(u / DAYS_PER_YEAR);
  const rest = u % DAYS_PER_YEAR;
  return { year, month: Math.floor(rest / DAYS_PER_MONTH) + 1, day: (rest % DAYS_PER_MONTH) + 1 };
}

/** FUN_081a2060: дата → номер дня (int32). */
export function dateToDay(d: GameDate): number {
  return (d.year * DAYS_PER_YEAR + (d.month - 1) * DAYS_PER_MONTH + (d.day - 1)) | 0;
}

/** cTomyTime(?, y, m, d) @081a1fa0 и FUN_081a21d0/FUN_081a2230: длительность «годы, месяцы, сутки» → сутки. */
export function spanDays(years: number, months: number, days: number): number {
  return (years * DAYS_PER_YEAR + months * DAYS_PER_MONTH + days) | 0;
}

/** FUN_081a21d0 (+) и FUN_081a2230 (−): сдвиг даты; FUN_081a2180 — «+ cTomyTime(0,0,1)» — следующие сутки. */
export function addDays(day: number, delta: number): number { return dayToDayNumber(day + delta); }

/** Номер дня после круга через (год, месяц, день) — u32, как хранит cTomyTime. */
function dayToDayNumber(n: number): number { return n >>> 0; }

/** FUN_081a2110 / FUN_081a2150: разность дат в сутках (int32). */
export function daysBetween(from: number, to: number): number { return (to - from) | 0; }

/** «Игровые секунды» между датами — (дата − прошлая дата) × 86 400 в u32 с переносом
 *  (FUN_081db7e0 cProvince.c:30494 `uVar9 = (param_2 - iVar5) * DAT_085a5884`, uint; cProvince::vslot57) 📖. */
export function gameSecondsBetween(from: number, to: number): number { return Math.imul(to - from, SECONDS_PER_DAY) >>> 0; }

/** Параметры *_HOURS из selap.txt → игровые секунды (×3600, FUN_081bde70) 📖. */
export function hoursToGameSeconds(h: number): number { return h * SECONDS_PER_HOUR; }

/** FUN_081a22c0: даты равны. */
export function sameDay(a: number, b: number): boolean { return dayToDayNumber(a) === dayToDayNumber(b); }

/** FUN_081a22f0: a ≥ b (поля сравниваются беззнаково по порядку год, месяц, день = сравнение u32 номеров). */
export function dayAtLeast(a: number, b: number): boolean { return dayToDayNumber(a) >= dayToDayNumber(b); }

/** FUN_081a2290: «1419/07/04» (sprintf "%04d/%02d/%02d", месяц и день +1). */
export function formatDay(n: number): string {
  const d = dayToDate(n);
  const p = (x: number, w: number) => String(x).padStart(w, '0');
  return `${p(d.year, 4)}/${p(d.month, 2)}/${p(d.day, 2)}`; // число: ширина полей формата «%04d/%02d/%02d»
}
