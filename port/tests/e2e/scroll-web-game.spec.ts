// Этап 52, критерий 6 — вводом на /play.html: плавная прокрутка провинции веб-режима (src/app/web-mode.ts, province-input.ts
// provSmoothFrame). Удержание стрелок и курсор у края: камера по кадрам rAF монотонна, шаг за кадр ≤ порога из настроек
// (window.__theo.scroll().maxStep), за отрезок установившегося хода пройдено скорость × время ± допуск, кадров без
// движения почти нет; остановка — без отскока. Всё — в провинции, где время Realm заперто (пауза партии, timer.locks > 0).
// `?classic` — прежняя прокрутка: камера меняется только в кадр провинции (12/с), шаги оригинала.
// Проект `dev` playwright.config.ts (дев-сервер с VITE_PLAY_MODE=classic — режим здесь задан адресом явно).
import { expect, test, type Page } from '@playwright/test';

/** Строка на вызов rAF: метка (мс), камера x, y, кадров провинции. */
type Row = [ts: number, x: number, y: number, pf: number];
const hook = () => {
  const w = window as unknown as { __cam: { rows: [number, number, number, number][]; on: boolean }; theo?: { shell: { prov: { view: { x: number; y: number } } | null }; game?: { state: { screen: { frames?: number } } } } };
  w.__cam = { rows: [], on: false };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb: FrameRequestCallback) => raf((ts: number) => {
    cb(ts);
    const c = w.theo?.shell.prov;
    if (w.__cam.on && c) w.__cam.rows.push([ts, c.view.x, c.view.y, w.theo?.game?.state.screen.frames ?? -1]);
  });
};
type Scroll = { S: number; maxStep: { x: number; y: number }; arrows: { x: number; y: number }; edge: number };

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number) {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(250);
}
async function open(page: Page, mode: 'web' | 'classic') {
  await page.addInitScript(hook);
  await page.goto(`/play.html?mute&${mode}`);
  const st = page.locator('#state');
  await expect(st).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await expect(st).toHaveAttribute('data-mode', mode);
  await clickAt(page, 60, 261); // Prophecy
  await expect(st).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(st).toHaveAttribute('data-screen', 'game');
  await page.waitForFunction(() => !!(window as never as { theo: { shell: { prov: unknown } } }).theo.shell.prov, null, { timeout: 60_000 });
  await page.waitForTimeout(1000);
  const c = await pt(page, 400, 300);
  await page.mouse.move(c.x, c.y);
}
/** Камера в точку (до записи; в покое): прыжок, плавная камера сбрасывает остаток. */
const place = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => {
  const t = (window as never as { theo: { shell: { prov: Record<string, unknown> } } }).theo; t.shell = { ...t.shell, prov: { ...t.shell.prov, view: { x, y } } };
}, [x, y]);
const record = async (page: Page, act: () => Promise<void>): Promise<Row[]> => {
  // первая строка — камера до ввода: иначе первый шаг теряется, если клавиша и кадр провинции попали в первый же rAF записи
  await page.evaluate(() => {
    const w = window as never as { __cam: { rows: unknown[]; on: boolean }; theo: { shell: { prov: { view: { x: number; y: number } } }; game?: { state: { screen: { frames?: number } } } } };
    const v = w.theo.shell.prov.view;
    w.__cam.rows = [[performance.now(), v.x, v.y, w.theo.game?.state.screen.frames ?? -1]]; w.__cam.on = true;
  });
  await act();
  return page.evaluate(() => { const c = (window as never as { __cam: { rows: unknown[]; on: boolean } }).__cam; c.on = false; return c.rows; }) as Promise<Row[]>;
};
const scrollOf = (page: Page) => page.evaluate(() => (window as never as { __theo: { scroll(): unknown } }).__theo.scroll()) as Promise<Scroll>;

/** Разбор хода по оси: шаги по кадрам rAF; установившийся отрезок — [от, до] мс от первого движения. */
function check(rows: Row[], axis: 1 | 2, sign: 1 | -1, max: number, v: number, upAt: number) {
  const steps = rows.slice(1).map((r, i) => ({ d: (r[axis] - rows[i][axis]) * sign, ts: r[0] }));
  for (const s of steps) { expect(s.d, `шаг назад в ${s.ts}`).toBeGreaterThanOrEqual(0); expect(s.d, `шаг больше порога в ${s.ts}`).toBeLessThanOrEqual(max); }
  const first = rows.findIndex((r, i) => i > 0 && r[axis] !== rows[i - 1][axis]);
  expect(first).toBeGreaterThan(0);
  const t0 = rows[first][0];
  // установившийся ход: 0,4 с после начала … отпускание (разгон стрелок ≈ 5τ ≈ 0,4 с)
  const a = rows.find(r => r[0] >= t0 + 400)!, b = [...rows].reverse().find(r => r[0] <= upAt)!; // число: мс
  const speed = ((b[axis] - a[axis]) * sign) / ((b[0] - a[0]) / 1000);
  expect(speed, 'скорость, пикс./с').toBeGreaterThan(v * 0.95); expect(speed, 'скорость, пикс./с').toBeLessThan(v * 1.05); // число: ±5 % — дрожание меток rAF и строк
  const inHold = steps.filter(s => s.ts > t0 + 400 && s.ts <= upAt); // число: мс
  const still = inHold.filter(s => s.d === 0).length;
  expect(still / inHold.length, 'доля кадров без движения').toBeLessThan(0.1); // число: до этапа — 80 %
  // остановка: после отпускания камера встала (последние 0,3 с — без движения) и назад не шла (проверено выше)
  const end = rows.at(-1)!, calm = rows.filter(r => r[0] >= end[0] - 300); // число: мс
  for (const r of calm) expect(r[axis]).toBe(end[axis]);
  return { speed, still, n: inHold.length };
}

test.describe('плавная прокрутка провинции (веб-режим)', () => {
  test('стрелки: каждый кадр, ≤ порога, 588 / 372 пикс./с, стоп без отскока; время Realm заперто (пауза)', async ({ page }) => {
    await open(page, 'web');
    const sc = await scrollOf(page);
    // крючок отдаёт числа web-mode.ts при S партии (новая партия — S = 80): порог шага maxStepPx(80), скорости SCROLL
    expect(sc).toEqual({ S: 80, maxStep: { x: 36, y: 29 }, arrows: { x: 588, y: 372 }, edge: 480 }); // число: web-mode.ts (тест web-mode.test.ts)
    const locks = await page.evaluate(() => (window as never as { theo: { game: { state: { timer: { locks: number } } } } }).theo.game.state.timer.locks);
    expect(locks).toBeGreaterThan(0); // провинция: время Realm заперто — пауза партии
    await place(page, 1700, 1000); await page.waitForTimeout(300); // число: камера ближнего вида далеко от границ
    let up = 0;
    const rows = await record(page, async () => {
      await page.keyboard.down('ArrowRight'); await page.keyboard.down('ArrowDown');
      await page.waitForTimeout(1500); // число: мс
      up = await page.evaluate(() => performance.now());
      await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowDown');
      await page.waitForTimeout(1200); // число: затухание и покой
    });
    const x = check(rows, 1, 1, sc.maxStep.x, sc.arrows.x * sc.S / 80, up); // число: S по умолчанию (web-mode.ts refSpeed)
    const y = check(rows, 2, 1, sc.maxStep.y, sc.arrows.y * sc.S / 80, up); // число: то же
    console.log(`стрелки: x ${x.speed.toFixed(0)} пикс./с, y ${y.speed.toFixed(0)}; без движения ${x.still}/${x.n}`);
  });

  test('курсор у края (за углом окна): 480 пикс./с по обеим осям, стоп без отскока', async ({ page }) => {
    await open(page, 'web');
    const sc = await scrollOf(page);
    await place(page, 1700, 1000); await page.waitForTimeout(300); // число: то же
    const corner = await pt(page, 799, 599), vp = page.viewportSize()!; // число: правый нижний угол
    let up = 0;
    const rows = await record(page, async () => {
      await page.mouse.move(Math.min(vp.width - 1, corner.x + 30), Math.min(vp.height - 1, corner.y + 30)); // число: за углом — точка прижата
      await page.waitForTimeout(1500); // число: мс
      up = await page.evaluate(() => performance.now());
      const c = await pt(page, 400, 300); await page.mouse.move(c.x, c.y);
      await page.waitForTimeout(1200); // число: мс
    });
    for (const axis of [1, 2] as const) check(rows, axis, 1, axis === 1 ? sc.maxStep.x : sc.maxStep.y, sc.edge * sc.S / 80, up); // число: S по умолчанию
  });

  test('дальний вид (F2): стрелка — каждый шаг ≤ порога, монотонно (кадр провинции не добавляет классический шаг), стоп', async ({ page }) => {
    await open(page, 'web');
    const sc = await scrollOf(page);
    await page.keyboard.press('F2'); await page.waitForTimeout(500); // число: мс
    expect(await page.evaluate(() => (window as never as { theo: { shell: { prov: { viewId: number } } } }).theo.shell.prov.viewId)).toBe(1); // вид 1 — дальний
    await place(page, 0, 0); await page.waitForTimeout(300); // граница вида дальнего (поле узкое: ≈ 160 пикс. по x)
    const rows = await record(page, async () => {
      await page.keyboard.down('ArrowRight'); await page.waitForTimeout(400); await page.keyboard.up('ArrowRight'); await page.waitForTimeout(800); // число: мс
    });
    const steps = rows.slice(1).map((r, i) => r[1] - rows[i][1]);
    for (const d of steps) { expect(d).toBeGreaterThanOrEqual(0); expect(d).toBeLessThanOrEqual(sc.maxStep.x); }
    expect(rows.at(-1)![1] - rows[0][1]).toBeGreaterThan(50); // число: пикс. — едет
    const end = rows.at(-1)!, calm = rows.filter(r => r[0] >= end[0] - 300); // число: мс
    for (const r of calm) expect(r[1]).toBe(end[1]);
  });

  test('?classic — прежняя прокрутка: камера меняется только в кадр провинции, шаги оригинала', async ({ page }) => {
    await open(page, 'classic');
    await place(page, 1700, 1000); await page.waitForTimeout(300); // число: то же
    const rows = await record(page, async () => {
      await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowRight'); await page.waitForTimeout(800); // число: мс
    });
    const moves = rows.slice(1).map((r, i) => ({ d: r[1] - rows[i][1], pf: r[3] !== rows[i][3] })).filter(s => s.d !== 0);
    expect(moves.length).toBeGreaterThan(10); // число: шагов
    for (const m of moves) expect(m.pf, 'сдвиг не в кадр провинции').toBe(true);
    expect(moves.slice(0, 6).map(m => m.d)).toEqual([25, 37, 43, 46, 48, 49]); // число: разгон оригинала (S = 80)
    expect(moves.some(m => m.d === 49)).toBe(true); // число: установившийся шаг
  });

  test('без параметра — режим сборки (VITE_PLAY_MODE дев-сервера e2e = classic)', async ({ page }) => {
    await page.goto('/play.html?mute');
    const st = page.locator('#state');
    await expect(st).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    await expect(st).toHaveAttribute('data-mode', 'classic');
  });
});
