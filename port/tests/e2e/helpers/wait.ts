// Этап 54: общие ожидания e2e страницы игры (/play.html) — по состоянию игры, а не по настенным часам.
//
// Почему. Часы страницы — requestAnimationFrame; кадр провинции (83 333 мкс, 12 к/с) — не больше одного на вызов rAF
// (src/core/time.ts provinceFrameDue: отставание ≥ кадра отбрасывается). Когда rAF реже 12 Гц (тяжёлая нагрузка, вкладка
// в фоне), провинция идёт медленнее настенных часов. Поэтому для событий провинции (бой, ходьба, касты, выезд панели) мера
// ожидания — кадры провинции (`theo.game.state.screen.frames`, счётчик cProvince::Do с входа), а настенный предел —
// только страховка от зависшей страницы. Разбор и замеры — stages/54-e2e-stable/out/part-b.md.
//
// Крючки — только чтение: `window.theo` (AppSession, src/app/main.ts), `#state[data-screen]` (ставится в конце каждого
// вызова rAF: есть атрибут — обработчики ввода уже навешены).
// Замер: S54_FRAMES=1 — каждое ожидание печатает, сколько кадров провинции и секунд оно заняло (запас пределов).
import { expect, type Page } from '@playwright/test';

/** Страховка по настенным часам, мс: только от зависшей страницы. Пределы ниже — сотни кадров; даже при 2 кадрах
 *  провинции в секунду (в 6 раз медленнее нормы; под замеренной нагрузкой этапа 54 — 12 к/с) 15 мин — ~1800 кадров. Тест,
 *  который ждёт так, ставит себе `test.setTimeout` не меньше суммы своих страховок, либо полагается на тайм-аут теста. */
export const WALL_GUARD_MS = 900_000;

type Theo = { theo: { settled(): Promise<void>; shell: { prov: { slide?: { anim?: boolean } | null } | null };
  game: { state: { screen: { kind: string; province?: number; frames?: number } } } | null } };

/** Строка замера (печатается только при S54_FRAMES=1). */
export const measureLog = (s: string): void => { if (process.env.S54_FRAMES) console.log(`[S54_FRAMES] ${s}`); };
const log = measureLog;

/** Кадр провинции с входа (`screen.frames`); вне провинции (Realm, меню, нет партии) — −1. */
export const provinceFrame = (page: Page): Promise<number> => page.evaluate(() => {
  const s = (window as never as Theo).theo.game?.state.screen;
  return s && s.kind === 'province' ? s.frames! : -1;
});

/** Страница готова к вводу: `#state[data-screen]` = `screen` (первый вызов rAF прошёл — обработчики ввода навешены). */
export async function ready(page: Page, screen = 'menu', timeout = 60_000): Promise<void> {
  await expect(page.locator('#state')).toHaveAttribute('data-screen', screen, { timeout });
}

/** Этап 60: фон во всё окно (камень боков, веб-режим) собран и страница уже вывела кадр с ним. Камень строится кусками между
 *  кадрами (~0,6 с, session.ts startQuilt); готов — версия кадра меняется, и ближайший вызов rAF его рисует. До того canvas и
 *  app.render() могут разойтись на один кадр страницы (готовность пришла между rAF и чтением). Ждём: камень готов (или фон
 *  выключен), затем два вызова rAF — цикл страницы (main.ts loop) успел перерисовать. */
export async function fillShown(page: Page, wallMs = WALL_GUARD_MS): Promise<void> {
  await page.waitForFunction(() => {
    const t = (window as never as { theo: { realmFill: string; frameWidth(): number; quiltStats: { wallMs: number } } }).theo;
    return t.realmFill !== 'wide' || t.frameWidth() === 800 || t.quiltStats.wallMs > 0; // число: кадр оригинала — фона нет
  }, null, { timeout: wallMs, polling: 50 });
  await page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

/** Очередь асинхронных действий страницы пуста (старт партии, вход с загрузкой файлов, Load/Save, слоты, настройки). */
export const settled = (page: Page): Promise<void> => page.evaluate(() => (window as never as Theo).theo.settled());

/** Вошли в провинцию (`i` — в какую; без — в любую): ядро в провинции и у оболочки есть её вид (`shell.prov`). */
export async function entered(page: Page, i?: number, wallMs = WALL_GUARD_MS): Promise<void> {
  await page.waitForFunction(i => {
    const t = (window as never as Theo).theo, s = t.game?.state.screen;
    return !!t.shell.prov && !!s && s.kind === 'province' && (i === null || s.province === i);
  }, i ?? null, { timeout: wallMs, polling: 50 });
}

/** Ждать кадра провинции `f` (абсолютный номер с входа). Возвращает кадр, на котором дождались. */
export async function untilFrame(page: Page, f: number, wallMs = WALL_GUARD_MS): Promise<number> {
  await page.waitForFunction(f => {
    const s = (window as never as Theo).theo.game?.state.screen;
    return !!s && s.kind === 'province' && s.frames! >= f;
  }, f, { timeout: wallMs, polling: 20 });
  return provinceFrame(page);
}

/** Прошло не меньше `n` кадров провинции с вызова — пауза «ради кадров», а не мс. Возвращает кадр после. */
export async function untilFrames(page: Page, n: number, wallMs = WALL_GUARD_MS): Promise<number> {
  const f0 = await provinceFrame(page);
  expect(f0, 'untilFrames: не в провинции').toBeGreaterThanOrEqual(0);
  return untilFrame(page, f0 + n, wallMs);
}

/** Этап 91: кадр страницы после движения мыши прошёл. Кнопка под курсором (`shell.buttons.focus`) ищется в кадре приложения
 *  (src/input/buttons.ts buttonsFrame — как сообщение 0x40 у оригинала), а нажатие берёт готовый фокус: нажали раньше кадра —
 *  нажатие пропало. Пауза в мс этого не гарантирует (кадр под нагрузкой дольше). Два вызова rAF: цикл страницы — между ними. */
export const pointerSeen = (page: Page): Promise<void> =>
  page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

/** Этап 91: кнопка `id` под курсором — следующее нажатие достанется ей. */
export async function focused(page: Page, id: string, wallMs = 60_000): Promise<void> {
  await expect.poll(() => page.evaluate(() => (window as never as { theo: { shell: { buttons: { focus: string | null } } } }).theo.shell.buttons.focus),
    { message: `кнопка ${id} под курсором`, timeout: wallMs, intervals: [50] }).toBe(id);
}

/** Боковая панель провинции доехала (выезд — по кадру провинции, src/app/side-slide.ts: `shell.prov.slide.anim`). */
export async function slid(page: Page, wallMs = WALL_GUARD_MS): Promise<void> {
  await page.waitForFunction(() => {
    const p = (window as never as Theo).theo.shell.prov;
    return !!p && !p.slide?.anim;
  }, null, { timeout: wallMs, polling: 50 });
}

export interface FramePoll {
  /** Что ждём (для замера и сообщения). */
  what: string;
  /** Предел: не больше стольких кадров провинции от начала ожидания (от первого кадра в провинции, если начали вне её). */
  frames: number;
  /** Интервал опроса, мс. */
  interval?: number;
  /** Страховка по настенным часам, мс. */
  wallMs?: number;
}

/**
 * Опрос `read`, пока не `ok(value)`, но не дольше `frames` кадров провинции. Возвращает последнее прочитанное значение:
 * утверждение делает вызывающий своим `expect(...)` с тем же сравнением, что было в `expect.poll(...)` — проверка та же,
 * меняется только мера ожидания (кадры игры вместо секунд). Предел исчерпан — возвращает последнее значение, и утверждение
 * вызывающего падает с ним. Пока провинция не открыта (кадр −1: Realm, загрузка), кадры не считаются — ждёт страховка; новый вход — счёт продолжается.
 */
export async function pollFrames<T>(page: Page, read: () => Promise<T>, ok: (v: T) => boolean, o: FramePoll): Promise<T> {
  const t0 = Date.now(), interval = o.interval ?? 100, wall = o.wallMs ?? WALL_GUARD_MS;
  let used = 0, prev = -1; // кадров провинции прошло за ожидание (новый вход — счёт кадров с нуля, прибавляем с нуля)
  const done = (v: T, why: string) => {
    log(`${o.what}: ${why} за ${used} из ${o.frames} кадров (кадр ${prev}), ${((Date.now() - t0) / 1000).toFixed(1)} с`);
    return v;
  };
  for (;;) {
    const v = await read();
    const f = await provinceFrame(page);
    if (f >= 0) { if (prev >= 0) used += f >= prev ? f - prev : f; prev = f; }
    if (ok(v)) return done(v, 'дождались');
    if (used > o.frames) return done(v, 'НЕ дождались (предел кадров)');
    if (Date.now() - t0 > wall) return done(v, 'НЕ дождались (страховка по часам)');
    await page.waitForTimeout(interval);
  }
}
