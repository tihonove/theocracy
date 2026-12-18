// Этап 75, критерий 5: страж шага времени Realm страницы (app/realm-pace.ts) на подставных часах — суток в секунду на шкалах
// 1, 12, 50, 100 при кадре монитора 16,667 / 6,9 / 33,3 мс; бюджет кадра; запертое время. Таймер и правило суток — настоящие
// функции ядра (core/time.ts: timerAdvance, daysForFrame — FUN_081f97e0, timerReset — FUN_081f5860), как в step.ts realmFrame.
// Оригинал (stages/75-realm-speed/out/research.md §1 ✅): шкала 100 — 93–97 суток/с, 50 — 47–50, 1 — 1,0; кадр Realm ≈ 1 мс.
import { describe, expect, it } from 'vitest';
import { daysForFrame, msPerDayForScale, newTimer, timerAdvance, timerElapsedMs, timerReset, type GameTimer } from '../src/core/index.ts';
import { paceRealm, realmSlice, PACE_STOP } from '../src/app/realm-pace.ts';
import { REALM_PACE } from '../src/app/web-mode.ts';

/** Мини-ядро: такт = timerAdvance + realmFrame (n суток, сброс); сутки стоят costMs подставных часов. */
function fakeCore(scale: number, costMs = 0) {
  const t: GameTimer = newTimer();
  const c = { timer: t, msPerDay: msPerDayForScale(scale), days: 0, clock: 0, steps: 0, events: [] as { type: string }[] };
  const step = (dtUs: number) => {
    c.steps++;
    timerAdvance(t, dtUs);
    const n = daysForFrame(timerElapsedMs(t), c.msPerDay);
    if (!n) return [];
    c.days += n; c.clock += n * costMs; timerReset(t);
    return [{ type: 'days' }, ...c.events.splice(0)];
  };
  return { c, step };
}

/** Секунда кадрами монитора по frameMs: старый шаг страницы (один такт на кадр) или шаг этапа 75. */
function run(scale: number, frameMs: number, paced: boolean, costMs = 0, seconds = 10) {
  const { c, step } = fakeCore(scale, costMs);
  const frames = Math.round(seconds * 1000 / frameMs);
  const perFrame: number[] = [];
  for (let k = 0; k < frames; k++) {
    const d0 = c.days, dt = Math.round(frameMs * 1000);
    if (!paced) step(dt);
    else paceRealm(dt, { step, timer: () => ({ elapsedUs: c.timer.elapsedUs, msPerDay: c.msPerDay }), going: () => !c.timer.locks, now: () => c.clock });
    perFrame.push(c.days - d0);
  }
  return { perSec: c.days / seconds, maxPerFrame: Math.max(...perFrame) };
}

describe('этап 75: кусок кадра монитора (realmSlice)', () => {
  it('кусок с сутками кончается ровно на границе суток, иначе остаток — таймеру', () => {
    expect(realmSlice(16667, 0, 10)).toEqual({ dtUs: 10000, day: true });
    expect(realmSlice(6667, 0, 10)).toEqual({ dtUs: 6667, day: false });
    expect(realmSlice(16667, 6667, 10)).toEqual({ dtUs: 3333, day: true });
    expect(realmSlice(5000, 12000, 10)).toEqual({ dtUs: 0, day: true }); // таймер уже за сутками (шкала сменилась) — сутки сразу
    expect(realmSlice(5000, 0, 0)).toEqual({ dtUs: 5000, day: false }); // мс_на_сутки 0 — ядро суток не считает
  });
});

describe('этап 75: суток в секунду на шкалах (подставные часы, сутки бесплатны)', () => {
  // [шкала, суток/с у шага этапа 75 при кадре 16,667 / 6,9 / 33,3 мс] — 1000 / мс_на_сутки (мс_на_сутки = 1000 / шкала целочисленно)
  const want: [number, number][] = [[1, 1], [12, 1000 / 83], [50, 50], [100, 100]];
  for (const [scale, perSec] of want) {
    for (const frameMs of [1000 / 60, 6.9, 100 / 3]) {
      it(`шкала ${scale}, кадр ${frameMs.toFixed(1)} мс: ${perSec.toFixed(2)} суток/с`, () => {
        const r = run(scale, frameMs, true);
        expect(Math.abs(r.perSec - perSec)).toBeLessThanOrEqual(0.15); // число: допуск — неполные сутки на краю 10 с
      });
    }
  }
  it('старый шаг (такт на кадр монитора) терял остаток: шкала 100 — 60/с, 50 — 30/с (причина, research.md §2)', () => {
    expect(run(100, 1000 / 60, false).perSec).toBeCloseTo(60, 0);
    expect(run(50, 1000 / 60, false).perSec).toBeCloseTo(30, 0);
    expect(run(12, 1000 / 60, false).perSec).toBeCloseTo(12, 0);
  });
  it('шаг этапа 75 при кадре 33,3 мс на шкале 100 — 3–4 суток за кадр, без раскрутки до 10', () => {
    expect(run(100, 100 / 3, true).maxPerFrame).toBeLessThanOrEqual(4);
  });
});

describe('этап 75: бюджет кадра монитора', () => {
  it('сутки по 12 мс (save02): за кадр — сколько влезает в бюджет, скорость падает плавно', () => {
    // кадр монитора не короче работы: 16,7 мс или (бюджет + сутки на краю) — подставной кадр берём 66,7 мс (4 кадра 60 Гц)
    const r = run(100, 200 / 3, true, 12);
    expect(r.maxPerFrame).toBe(Math.ceil(REALM_PACE.budgetMs / 12)); // 50 мс / 12 → 5-е сутки начаты до края бюджета
    expect(r.perSec).toBeCloseTo(5 * 15, 0);
  });
  it('часы стоят — не больше REALM_PACE.maxSlices тактов за кадр', () => {
    const { c, step } = fakeCore(100);
    const r = paceRealm(10_000_000, { step, timer: () => ({ elapsedUs: c.timer.elapsedUs, msPerDay: c.msPerDay }), going: () => true, now: () => 0 });
    expect(r.steps).toBe(REALM_PACE.maxSlices);
    expect(r.stop).toBe('slices');
  });
});

describe('этап 75: время заперто, события', () => {
  it('время заперто — один такт на кадр и 0 суток', () => {
    const { c, step } = fakeCore(100);
    c.timer.locks = 1;
    let days = 0;
    for (let k = 0; k < 60; k++) {
      const d0 = c.days;
      // страница при запертом времени paceRealm не зовёт (session.ts stepGame), но и paceRealm сам не даёт суток
      const r = paceRealm(16667, { step, timer: () => ({ elapsedUs: c.timer.elapsedUs, msPerDay: c.msPerDay }), going: () => !c.timer.locks, now: () => 0 });
      expect(r.steps).toBe(1);
      days += c.days - d0;
    }
    expect(days).toBe(0);
  });
  it('запирание посреди кадра (нападение) — кусков больше нет, остаток кадра брошен', () => {
    const { c, step } = fakeCore(100);
    let n = 0;
    const r = paceRealm(50_000, { step: d => { const e = step(d); if (e.length && ++n === 2) c.timer.locks = 1; return e; },
      timer: () => ({ elapsedUs: c.timer.elapsedUs, msPerDay: c.msPerDay }), going: () => !c.timer.locks, now: () => 0 });
    expect(c.days).toBe(2);
    expect(r).toMatchObject({ stop: 'stopped', droppedUs: 30_000 });
  });
  it('событие-остановка (окно миссии) — конец кусков кадра; обычные сутки — дальше; своё условие оболочки', () => {
    const { c, step } = fakeCore(100);
    c.events.push({ type: 'born' });
    let r = paceRealm(30_000, { step, timer: () => ({ elapsedUs: c.timer.elapsedUs, msPerDay: c.msPerDay }), going: () => true, now: () => 0 });
    expect(r.daySteps).toBe(3);
    c.events.push({ type: 'missionInfo' });
    r = paceRealm(30_000, { step, timer: () => ({ elapsedUs: c.timer.elapsedUs, msPerDay: c.msPerDay }), going: () => true, now: () => 0 });
    expect(r).toMatchObject({ daySteps: 1, stop: 'event' });
    r = paceRealm(30_000, { step, timer: () => ({ elapsedUs: c.timer.elapsedUs, msPerDay: c.msPerDay }), going: () => true, now: () => 0, stop: () => true });
    expect(r).toMatchObject({ daySteps: 1, stop: 'event' });
    expect(PACE_STOP.has('born')).toBe(false);
  });
});
