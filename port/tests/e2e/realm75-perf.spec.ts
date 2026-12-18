// Этап 75 (остаток замечания человека 42, stages/75-realm-speed/out/research.md): Realm на /play.html — суток в секунду на
// шкалах времени (клавиши b = 1, n = 50, m = 100 и шкала сохранения), Chromium, ?classic и веб-режим (окно 1920×1080).
// Только меряет: init-скрипт оборачивает requestAnimationFrame, app.tick / render (window.theo) и putImageData (как
// nine72-perf этапа 72). На каждый кадр монитора: метка rAF, время такта/отрисовки/вывода, день Realm, таймер партии.
// Сохранение человека — не в git; нет — тест пропущен. Повтор (из port/):
//   E2E_PORT=5280 npx playwright test -c playwright.perf75.config.ts
//   PERF_TAG (before), PERF_MS (10000) — мс замера на шкалу; PERF_SAVE — сохранение; PERF_ORDER — шкалы по порядку;
//   PERF_RESUME=1 — снимать паузу игры кнопкой Pause; PERF_EXPECT=1 — проверить ≥ 12 отрисовок/с. Сводка — THEO_WORK/75-realm-speed/browser-<TAG>.json.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { cpus, homedir, loadavg } from 'node:os';
import { join } from 'node:path';
import { framePoint } from './helpers/realm.ts';
import { ready, settled } from './helpers/wait.ts';

const TAG = process.env.PERF_TAG ?? 'before';
const MS = Number(process.env.PERF_MS ?? 10_000); // число: мс замера
const WORK = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '75-realm-speed');
const SAVE = process.env.PERF_SAVE ?? join(homedir(), 'workspace/theocracy/work/human-saves/save02.tsg');
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)
type Row = [ts: number, work: number, tick: number, render: number, put: number, day: number, elapsedUs: number, locks: number, msPerDay: number];

const hook = () => {
  type St = { timer: { elapsedUs: number; locks: number }; save: { game: { realm: { day: number; msPerDay: number } } } };
  const w = window as unknown as { __p75: { rows: number[][]; on: boolean; locks: unknown[] }; theo?: Record<string, unknown> & { log: unknown[]; shell: { windows?: unknown; realmPanels?: unknown }; game: { state: St } | null } };
  w.__p75 = { rows: [], on: false, locks: [] };
  let wasLocked = false;
  let tick = 0, render = 0, put = 0, wrapped = false;
  const p0 = CanvasRenderingContext2D.prototype.putImageData;
  CanvasRenderingContext2D.prototype.putImageData = function (this: CanvasRenderingContext2D, ...a: unknown[]) {
    const t = performance.now(); (p0 as (...x: unknown[]) => void).apply(this, a); put += performance.now() - t;
  } as typeof p0;
  const time = (app: Record<string, unknown>, name: string, add: (ms: number) => void) => {
    const f = (app[name] as (...a: unknown[]) => unknown).bind(app);
    app[name] = (...a: unknown[]) => { const t = performance.now(); const r = f(...a); add(performance.now() - t); return r; };
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb: FrameRequestCallback) => raf((ts: number) => {
    const app = w.theo;
    if (app && !wrapped) { wrapped = true; time(app, 'tick', x => tick += x); time(app, 'render', x => render += x); }
    tick = render = put = 0;
    const t0 = performance.now();
    cb(ts);
    const t1 = performance.now();
    if (!w.__p75.on || !app) return;
    const st = app.game?.state, r = st?.save.game.realm;
    const locked = !!st && st.timer.locks !== 0; // что заперло время: хвост журнала событий
    if (locked && !wasLocked) w.__p75.locks.push({ row: w.__p75.rows.length, day: r?.day, locks: st.timer.locks, log: JSON.parse(JSON.stringify((app.log as { type: string }[]).slice(-400).filter(e => !['economyMessage', 'born', 'died', 'days'].includes(e.type)).slice(-12))),
      windows: JSON.stringify(app.shell.windows ?? null).slice(0, 300), panels: JSON.stringify(app.shell.realmPanels ?? null).slice(0, 300) });
    wasLocked = locked;
    w.__p75.rows.push([ts, t1 - t0, tick, render, put, r?.day ?? -1, st?.timer.elapsedUs ?? -1, st?.timer.locks ?? -1, r?.msPerDay ?? -1]);
  });
};

const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))] : NaN; };
const r2 = (x: number) => Math.round(x * 100) / 100;
const stat = (a: number[]) => ({ n: a.length, median: r2(q(a, 0.5)), p95: r2(q(a, 0.95)), max: r2(a.length ? Math.max(...a) : NaN) });
/** Только кадры, где время шло (таймер не заперт ни до, ни после кадра — пауза игры при нападении, окно миссии не в счёт):
 *  суток/с, кадров монитора/с, отрисовок/с (render — кадр сменился), самый длинный промежуток между отрисовками. */
function running(rows: Row[]) {
  let ms = 0, days = 0, frames = 0, draws = 0, gap = 0, maxGap = 0;
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i], p = rows[i - 1];
    if (r[7] !== 0 || p[7] !== 0) { gap = 0; continue; }
    ms += r[0] - p[0]; days += r[5] - p[5]; frames++; gap += r[0] - p[0];
    if (r[3] > 0) { draws++; maxGap = Math.max(maxGap, gap); gap = 0; }
  }
  const sec = ms / 1000; // число: мс в с
  return { run: { seconds: r2(sec), daysPerSec: r2(days / sec), fps: r2(frames / sec), drawsPerSec: r2(draws / sec), maxDrawGapMs: r2(maxGap) } };
}
function analyse(rows: Row[]) {
  const sec = rows.length > 1 ? (rows.at(-1)![0] - rows[0][0]) / 1000 : NaN; // число: мс в с
  const dayRows = rows.slice(1).filter((r, i) => r[5] !== rows[i][5]);
  const sum = (k: number) => rows.reduce((a, r) => a + r[k], 0);
  const hist: Record<string, number> = {};
  rows.slice(1).forEach((r, i) => { const d = String(r[5] - rows[i][5]); hist[d] = (hist[d] ?? 0) + 1; });
  return {
    seconds: r2(sec), fps: r2((rows.length - 1) / sec), rafIntervalMs: stat(rows.slice(1).map((r, i) => r[0] - rows[i][0])),
    daysPerSec: r2((rows.at(-1)![5] - rows[0][5]) / sec), msPerDay: rows.at(-1)![8], locked: rows.filter(r => r[7] !== 0).length,
    daysPerRafHist: hist, // сколько кадров монитора дали 0, 1, 2… суток
    workMs: stat(rows.map(r => r[1])), tickMs: stat(rows.map(r => r[2])), tickWithDayMs: stat(dayRows.map(r => r[2])), tickNoDayMs: stat(rows.slice(1).filter((r, i) => r[5] === rows[i][5]).map(r => r[2])),
    renderMs: stat(rows.filter(r => r[3] > 0).map(r => r[3])), putImageDataMs: stat(rows.filter(r => r[4] > 0).map(r => r[4])),
    share: { tick: r2(sum(2) / (sec * 1000)), render: r2(sum(3) / (sec * 1000)), put: r2(sum(4) / (sec * 1000)), idle: r2(1 - sum(1) / (sec * 1000)) }, // доли времени: такт, отрисовка, вывод, ожидание кадра
    elapsedAfterTickUs: stat(rows.map(r => r[6])),
    ...running(rows),
  };
}
/** PERF_RESUME=1: время заперто (нападение на провинцию игрока — пауза игры, как у оригинала) — снова пустить кнопкой Pause
 *  Realm (опрос раз в 250 мс; кадры с запертым временем в «время шло» не входят). */
const RESUME = process.env.PERF_RESUME === '1';
async function record(page: Page, ms: number, cx: number) {
  await page.evaluate(() => { const s = (window as never as { __p75: { rows: unknown[]; on: boolean } }).__p75; s.rows = []; s.on = true; });
  const end = Date.now() + ms;
  while (Date.now() < end) {
    await page.waitForTimeout(Math.min(250, Math.max(0, end - Date.now()))); // число: мс опроса
    const locked = RESUME && await page.evaluate(() => { const w = window as never as { theo?: { game: { state: { timer: { locks: number } } } | null; missionWins: { modal: boolean } } }; return !!w.theo?.game && w.theo.game.state.timer.locks !== 0 && !w.theo.missionWins.modal; });
    if (locked && Date.now() < end - 500) await clickFrame(page, { x: cx + 277, y: 13 }); // число: мс — не в самом конце окна
  }
  const rows = await page.evaluate(() => { const s = (window as never as { __p75: { rows: unknown[]; on: boolean } }).__p75; s.on = false; return s.rows; }) as Row[];
  const locks = await page.evaluate(() => { const s = (window as never as { __p75: { locks: unknown[] } }).__p75; const l = s.locks; s.locks = []; return l; });
  return { ...analyse(rows), locks, head: rows.slice(0, 40).map(r => r.map(r2)) };
}
async function clickFrame(page: Page, p: { x: number; y: number }) {
  const at = await framePoint(page, p);
  await page.mouse.move(at.x, at.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}
/** .tsg → слот 1 → Load → Realm (как nine72-perf). */
async function load(page: Page, file: string, web: boolean) {
  if (web) await page.setViewportSize(WEB);
  await page.addInitScript(hook);
  await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
  await ready(page, 'menu');
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  const cx = ((await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width)) - 800) / 2; // число: картинка 800 по центру
  await clickFrame(page, { x: cx + 43, y: 291 }); // Load
  await ready(page, 'load', 30_000);
  await clickFrame(page, { x: cx + 400, y: 156 }); // слот 1
  await ready(page, 'realm', 30_000);
  await settled(page);
  return cx;
}

const summary: Record<string, unknown> = { tag: TAG, date: new Date().toISOString(), cpus: cpus().length, ms: MS, save: SAVE };
const save = () => { mkdirSync(WORK, { recursive: true }); writeFileSync(join(WORK, `browser-${TAG}.json`), JSON.stringify(summary, null, 1)); };
test.describe.configure({ mode: 'serial' });

for (const web of [false, true]) {
  const mode = web ? 'web' : 'classic';
  test(`Realm сохранения человека: суток в секунду по шкалам (${mode})`, async ({ page }) => {
    test.skip(!existsSync(SAVE), 'нет сохранения человека');
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    const cx = await load(page, SAVE, web);
    await clickFrame(page, { x: cx + 277, y: 13 }); // кнопка Pause Realm: пуск со шкалой сохранения
    const rec: Record<string, unknown> = {};
    // PERF_ORDER — порядок шкал (по умолчанию save,b1,n50,m100; m100 первой — до нападения на сутках +390 save02)
    const KEYS = { save: null, b1: 'b', n50: 'n', m100: 'm' } as const;
    const order = (process.env.PERF_ORDER ?? 'save,b1,n50,m100').split(',') as (keyof typeof KEYS)[];
    for (const [name, key] of order.map(n => [n, KEYS[n]] as const)) {
      if (key) { await page.keyboard.press(key); await page.waitForTimeout(500); } // число: мс
      const a = await record(page, MS, cx);
      rec[name] = { load1: r2(loadavg()[0]), ...a };
      console.log(`Realm ${mode} ${name}: мс/сутки ${a.msPerDay}, rAF ${a.fps}/с, суток ${a.daysPerSec}/с, суток за кадр ${JSON.stringify(a.daysPerRafHist)}; такт с сутками мед ${a.tickWithDayMs.median} p95 ${a.tickWithDayMs.p95}; доли ${JSON.stringify(a.share)}; время шло ${JSON.stringify(a.run)}`);
      // этап 75, критерий 3: пока время идёт, кадр Realm рисуется не реже 12 раз/с (PERF_EXPECT=1 — проверка, иначе только замер)
      if (process.env.PERF_EXPECT === '1' && a.run.seconds >= 1) expect(a.run.drawsPerSec, `${mode} ${name}: отрисовок/с`).toBeGreaterThanOrEqual(12); // число: кадр провинции оригинала — 12/с
    }
    summary[mode] = rec;
    save();
    expect(errors).toEqual([]);
  });
}
