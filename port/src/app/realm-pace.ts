// Этап 75 (остаток замечания 42): шаг времени Realm на странице игры — сколько тактов ядра дать за кадр монитора.
//
// Оригинал (stages/75-realm-speed/out/research.md §1): цикл Realm FUN_081a67a0 крутится без сна (кадр ≈ 1–5 мс ✅), каждый
// кадр FUN_081f97e0 берёт n = прошло_мс / мс_на_сутки (≤ 10) суток и сбрасывает таймер после их счёта — остаток теряется,
// но он меньше кадра в 1–5 мс, поэтому суток/с ≈ 1000 / мс_на_сутки (✅ 93–97 на шкале 100, 47–50 на 50, 1,0 на 1).
// Страница же даёт такт раз в кадр монитора (16,7 мс): правило ядра (сброс таймера с потерей остатка) превращает шкалу 100
// в 60 суток/с, шкалу 50 — в 30. Правило ядра не трогаем (тот же ввод — то же состояние); страница режет кадр монитора на
// куски так, чтобы каждый кусок с сутками кончался ровно на границе суток: кусок = мс_на_сутки − прошло (сутки, сброс без
// остатка), последний кусок — остаток (копится в таймере ядра). Так сутки идут по настенному времени, как у оригинала.
// Кусков с сутками за кадр монитора — сколько успевает бюджет времени (REALM_PACE.budgetMs): машина не успевает — скорость
// падает плавно, остаток долга теряется (как время счёта суток у оригинала), а кадр рисуется не реже 12 раз/с.
// Шаг — только на странице (AppSession с часами бюджета); тесты, лаборатория и сверки с эталоном — такт на tick, как раньше.

import { US_PER_MS } from '../core/index.ts';
import { REALM_PACE } from './web-mode.ts';

/** Следующий кусок кадра монитора: credit мкс ещё не отдано ядру, elapsedUs — таймер партии, msPerDay — мс на сутки.
 *  day — кусок доводит таймер ровно до суток (ядро посчитает сутки и сбросит таймер без остатка). */
export function realmSlice(creditUs: number, elapsedUs: number, msPerDay: number): { dtUs: number; day: boolean } {
  if (msPerDay <= 0) return { dtUs: creditUs, day: false }; // мс_на_сутки 0 — ядро суток не считает (time.ts daysForFrame)
  const need = Math.max(0, msPerDay * US_PER_MS - elapsedUs);
  return creditUs >= need ? { dtUs: need, day: true } : { dtUs: creditUs, day: false };
}

/** Что шагу нужно от партии (подставное в тестах). */
export interface PaceIo {
  /** Такт ядра на dt мкс; события такта. */
  step(dtUs: number): readonly { type: string }[];
  /** Таймер партии (мкс с последнего сброса) и мс на сутки — сейчас. */
  timer(): { elapsedUs: number; msPerDay: number };
  /** Время идёт: экран Realm, таймер не заперт, партия идёт (иначе — оставшееся время кадра не нужно). */
  going(): boolean;
  /** Часы бюджета, мс (страница — performance.now). */
  now(): number;
  /** Свои события-остановки оболочки (кроме PACE_STOP). */
  stop?(ev: readonly { type: string }[]): boolean;
}

/** Итог кадра монитора: тактов ядра, кусков с сутками, мкс, отданных ядру, и брошенных (бюджет, остановка). */
export interface PaceResult { steps: number; daySteps: number; givenUs: number; droppedUs: number; stop: 'done' | 'budget' | 'stopped' | 'event' | 'slices' }

/** События, после которых куски этого кадра монитора кончаются: на них оболочка что-то открывает или меняет экран (окно
 *  миссии и ролик — missionInfo, missionStarted, missionResult, spainLanding; исход; вход/выход провинции; бой; ответ
 *  дипломатии; запирание времени). Оболочка разбирает событие до следующих суток — как при одних сутках за такт. Прочие
 *  события суток (aiStep, economyMessage, born, realmMessage…) — сутки как сутки: оболочка разбирает их пачкой после кадра,
 *  как и сутки ядра по n ≤ 10 за такт (research.md §3). Оболочка может добавить своё условие (PaceIo.stop). */
export const PACE_STOP: ReadonlySet<string> = new Set(['missionInfo', 'missionStarted', 'missionResult', 'spainLanding', 'outcome',
  'enteredProvince', 'leftProvince', 'battleBegin', 'battleEnd', 'diplomacyResult', 'paused', 'provinceAttacked']);

/** Кадр монитора длиной dtUs: такты ядра кусками realmSlice, пока есть время кадра, бюджет, время не заперто и события
 *  обычные. Первый такт — всегда (команды игрока исполняются в нём, как раньше). */
export function paceRealm(dtUs: number, io: PaceIo, budgetMs: number = REALM_PACE.budgetMs, maxSlices: number = REALM_PACE.maxSlices): PaceResult {
  const t0 = io.now();
  let credit = Math.max(0, Math.trunc(dtUs)), steps = 0, daySteps = 0, given = 0;
  for (;;) {
    const t = io.timer(), s = realmSlice(credit, t.elapsedUs, t.msPerDay);
    const ev = io.step(s.dtUs);
    steps++; given += s.dtUs; credit -= s.dtUs;
    if (s.day) daySteps++;
    if (!s.day) return { steps, daySteps, givenUs: given, droppedUs: 0, stop: 'done' }; // остаток отдан таймеру ядра
    const end = (stop: PaceResult['stop']): PaceResult => ({ steps, daySteps, givenUs: given, droppedUs: credit, stop });
    if (!io.going()) return end('stopped');
    if (ev.some(e => PACE_STOP.has(e.type)) || io.stop?.(ev)) return end('event');
    if (credit <= 0) return end('done');
    if (io.now() - t0 >= budgetMs) return end('budget');
    if (steps >= maxSlices) return end('slices');
  }
}
