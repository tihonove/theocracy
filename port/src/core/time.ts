// Ход времени (stages/1-code-map/out/game/time.md §2–3; decomp _other/081f0000-081fffff.c, cApplication.c, cVOTime.c).
//
// Таймер партии cGameTimer (realm+0x1410; +0x10 — начало/накоплено, +0x14 — счётчик запираний) 📖:
//   FUN_081f5830 прошло_мс — 0, если заперт, иначе сейчас − начало;
//   FUN_081f5860 сброс     — начало = сейчас (остаток теряется);
//   FUN_081f5890 запереть  — при первом запирании запомнить прошедшее; счётчик +1;
//   FUN_081f58c0 отпереть  — счётчик −1; при переходе в 0 продолжить с запомненного; при 0 — ошибка в журнал;
//   FUN_081f5900 снять все — счётчик = 0, продолжить.
// В порте таймер хранит не отметку настенных часов, а накопленное время в мкс: часы — шов (clock.ts), такт получает
// только приращение dt. Состояние таймера в .tsg не пишется 📖 (FUN_081fb920 пишет мс_на_сутки, не таймер);
// после загрузки — сброс (FUN_081f9370 → FUN_081f5860).

export interface GameTimer {
  /** Прошло с последнего сброса, мкс (пока заперт — не растёт). */
  elapsedUs: number;
  /** Счётчик вложенных запираний (cGameTimer+0x14). */
  locks: number;
}

export const US_PER_MS = 1000; // число: мкс в мс (FUN_081f5760: tv_usec/1000 + tv_sec·1000)
/** Не больше 10 суток за кадр Realm (FUN_081f97e0: `if (10 < (ushort)n) n = 10`). */
export const MAX_DAYS_PER_FRAME = 10; // число: FUN_081f97e0 @081f97e0
/** мс_на_сутки = 1000 / шкала (cVOTime::Notify @081af5a0, FUN_081f9390). */
export const MS_PER_DAY_AT_SCALE_1 = 1000; // число: cVOTime::Notify, FUN_081f9390
/** Пределы ползунка cVOTime (конструктор FUN_081ae4d0). */
export const TIME_SCALE_MIN = 1; // число: ползунок cVOTime FUN_081ae4d0
export const TIME_SCALE_MAX = 100; // число: ползунок cVOTime FUN_081ae4d0
/** Начальная шкала мира без сохранения (FUN_081fb5b0: 0xa6 = 166 мс/сутки) — в Prophecy берётся из init.dat. */
export const DEFAULT_TIME_SCALE = 6; // число: FUN_081fb5b0, ползунок = 6
/** Кадр провинции: cProvince::Do, цель cDayTime::Set(0, 0x14585) = 83 333 мкс (12 кадров/с), фиксированный шаг. */
export const PROVINCE_FRAME_US = 83333; // число: cProvince::Do @081da420, 0x14585
const U16 = 0xffff; // число: (ushort) в FUN_081f97e0

/** Решение «кадр провинции сейчас» для такта длиной dt (одно на всех: люди — ядро, камера — оболочка спрашивает frames).
 *  Оригинал (cProvince::Do 📖) спит до 83 333 мкс с начала прошлого кадра; в браузере такт идёт раз в кадр монитора, поэтому
 *  кадр провинции — в такт, ближайший к его моменту (acc + dt/2 ≥ кадр), а не в первый после: при 60 Гц 83 333 ≈ 5 × 16 667,
 *  и правило «первый после» на краю давало то 4, то 6 тактов (этап 18, out/port-timing.md). Остаток со знаком (не больше
 *  dt/2 в минус); не больше одного кадра за такт, отставание ≥ кадра не догоняется. При dt = кадр — каждый такт кадр,
 *  остаток прежний (сверки с эталоном не меняются). */
export function provinceFrameDue(accUs: number, dtUs: number): { due: boolean; accUs: number } {
  let acc = accUs + dtUs;
  if (acc + (dtUs >> 1) < PROVINCE_FRAME_US) return { due: false, accUs: acc };
  acc -= PROVINCE_FRAME_US;
  if (acc >= PROVINCE_FRAME_US) acc = 0;
  return { due: true, accUs: acc };
}

export function newTimer(locks = 0): GameTimer { return { elapsedUs: 0, locks }; }

export function timerLocked(t: GameTimer): boolean { return t.locks !== 0; } // FUN_081f57b0

/** Приращение настенного времени от часов (вне оригинала: там таймер сам читает gettimeofday). */
export function timerAdvance(t: GameTimer, dtUs: number): void {
  if (!t.locks && dtUs > 0) t.elapsedUs += dtUs;
}

/** FUN_081f5830: прошло мс; заперт — 0. */
export function timerElapsedMs(t: GameTimer): number {
  return t.locks ? 0 : Math.floor(t.elapsedUs / US_PER_MS);
}

/** FUN_081f5860: сброс на «сейчас» — накопленное и остаток теряются. */
export function timerReset(t: GameTimer): void { t.elapsedUs = 0; }

/** FUN_081f5890: запереть (вложенно). */
export function timerLock(t: GameTimer): void { t.locks++; }

/** FUN_081f58c0: отпереть одно запирание. Не заперт — false (оригинал печатает ошибку; см. assumptions). */
export function timerUnlock(t: GameTimer): boolean {
  if (!t.locks) return false;
  t.locks--;
  return true;
}

/** FUN_081f5900: снять все запирания. */
export function timerForceUnlock(t: GameTimer): void { t.locks = 0; }

/** Сутки за кадр Realm (FUN_081f97e0): прошло_мс / мс_на_сутки беззнаково; если младшие 16 бит > 10 — 10;
 *  дальше используются только младшие 16 бит (sVar6 = (short)n). мс_на_сутки = 0 — в оригинале деление на 0;
 *  здесь 0 суток. */
export function daysForFrame(elapsedMs: number, msPerDay: number): number {
  if (msPerDay <= 0) return 0;
  const n = Math.floor((elapsedMs >>> 0) / (msPerDay >>> 0)) & U16;
  return n > MAX_DAYS_PER_FRAME ? MAX_DAYS_PER_FRAME : n;
}

/** cVOTime::Notify @081af5a0 и FUN_081f9390: мс_на_сутки = 1000 / шкала (целочисленно). */
export function msPerDayForScale(scale: number): number {
  return Math.floor(MS_PER_DAY_AT_SCALE_1 / scale);
}

/** Шкала из положения ползунка: ползунок не выходит за 1…100. */
export function clampTimeScale(v: number): number {
  return Math.min(TIME_SCALE_MAX, Math.max(TIME_SCALE_MIN, Math.trunc(v)));
}
