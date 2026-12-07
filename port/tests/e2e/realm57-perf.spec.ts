// Этап 57, кр. 6: время кадра экрана Realm на /play.html?web — широкий Realm (realmfill=wide) против прежних чёрных полей
// (realmfill=black), окна 1920×1080 (W 1066) и 2560×1080 (W 1422). Замер — по образцу wide53-perf этапа 53: init-скрипт
// оборачивает requestAnimationFrame и app.tick / frameVersion / render (window.theo) и putImageData — только меряют время.
// Строка на вызов rAF: ts, work (весь вызов цикла main.ts), tick, ver, render, put, экран (1 — Realm).
// 1) Первый кадр Realm: вызов rAF, в котором после Escape из провинции впервые нарисован Realm (камень собран заранее — в
//    меню, кусками между кадрами; quiltStats — сколько кусков и самый долгий).
// 2) Realm под движущимся курсором (каждый кадр — новый): PERF_MOVES движений по карте, по одному на кадр страницы.
// Повтор (из port/): npx playwright test -c playwright.perf57.config.ts
//   PERF_TAG — метка (по умолчанию run): сводка stages/57-realm-wide/out/perf-<TAG>.json, сырые строки —
//   THEO_WORK/57-realm-wide/perf/<TAG>/*.json; PERF_RUNS (3), PERF_MOVES (240).
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, homedir, loadavg } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { entered, ready, settled } from './helpers/wait.ts';

const TAG = process.env.PERF_TAG ?? 'run';
const RUNS = Number(process.env.PERF_RUNS ?? 3); // число: прогонов
const MOVES = Number(process.env.PERF_MOVES ?? 240); // число: движений курсора (кадров) на прогон
const OUT = fileURLToPath(new URL(`../../../stages/57-realm-wide/out/perf-${TAG}.json`, import.meta.url));
const RAW = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '57-realm-wide', 'perf', TAG);
type Row = [ts: number, work: number, tick: number, ver: number, render: number, put: number, realm: number];

const hook = () => {
  const w = window as unknown as { __p57: { rows: number[][]; on: boolean }; theo?: Record<string, unknown> & { shell: { screen: string } } };
  w.__p57 = { rows: [], on: false };
  let tick = 0, ver = 0, render = 0, put = 0, wrapped = false;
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
    if (app && !wrapped) { wrapped = true; time(app, 'tick', x => tick += x); time(app, 'frameVersion', x => ver += x); time(app, 'render', x => render += x); }
    tick = ver = render = put = 0;
    const t0 = performance.now();
    cb(ts);
    const t1 = performance.now();
    if (!w.__p57.on || !app) return;
    w.__p57.rows.push([ts, t1 - t0, tick, ver, render, put, app.shell.screen === 'realm' ? 1 : 0]);
  });
};

const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))] : NaN; };
const r2 = (x: number) => Math.round(x * 100) / 100;
const stat = (a: number[]) => ({ n: a.length, median: r2(q(a, 0.5)), p95: r2(q(a, 0.95)), max: r2(a.length ? Math.max(...a) : NaN) });

async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
  await page.mouse.move(b.x + (x + 0.5) * b.width / w, b.y + (y + 0.5) * b.height / 600); // число: высота кадра
  await page.mouse.down(); await page.mouse.up();
}
const on = (page: Page, v: boolean) => page.evaluate(v => { const s = (window as never as { __p57: { rows: unknown[]; on: boolean } }).__p57; if (v) s.rows = []; s.on = v; return s.rows; }, v) as Promise<Row[]>;
const frame = (page: Page) => page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => r())));

const WINDOWS = [{ vw: 1920, vh: 1080, W: 1066 }, { vw: 2560, vh: 1080, W: 1422 }] as const; // число: окна
const summary: Record<string, unknown> = { tag: TAG, date: new Date().toISOString(), cpus: cpus().length, runs: RUNS, moves: MOVES };

test.describe.configure({ mode: 'serial' });
for (const V of WINDOWS) {
  test(`Realm ${V.vw}×${V.vh} (W ${V.W}): black против wide`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.setViewportSize({ width: V.vw, height: V.vh });
    await page.addInitScript(hook);
    const cx = (V.W - 800) / 2; // число: картинка 800 по центру
    const rec: Record<string, unknown> = { window: `${V.vw}x${V.vh}`, W: V.W };
    for (let k = 0; k < RUNS; k++) for (const fill of ['black', 'wide'] as const) {
      await page.goto(`/play.html?mute&web&realmfill=${fill}`);
      await ready(page, 'menu');
      await expect(page.locator('#state')).toHaveAttribute('data-frame-w', String(V.W));
      await clickAt(page, cx + 60, 261); await ready(page, 'intro'); // число: Prophecy
      await clickAt(page, cx + 464, 537); await ready(page, 'game'); // число: Ok заставки → провинция 25
      await entered(page, 25); // число: провинция 25
      await settled(page);
      const qs = fill === 'wide' ? await page.evaluate(() => (window as never as { theo: { quiltStats: unknown } }).theo.quiltStats) : null;
      // первый кадр Realm
      await on(page, true);
      await page.keyboard.press('Escape');
      await ready(page, 'realm', 30_000);
      for (let i = 0; i < 10; i++) await frame(page); // число: кадров после входа
      const first = (await on(page, false)).find(r => r[6] === 1 && r[4] > 0);
      expect(first, 'кадр Realm нарисован').toBeTruthy();
      // курсор по карте: каждый кадр — новый
      await settled(page);
      const b = (await page.locator('#screen').boundingBox())!, kx = b.width / V.W;
      await on(page, true);
      const l0 = loadavg()[0];
      for (let i = 0; i < MOVES; i++) {
        const a = (i / MOVES) * Math.PI * 4; // число: два круга
        await page.mouse.move(b.x + (cx + 400 + 220 * Math.cos(a)) * kx, b.y + (300 + 160 * Math.sin(a)) * kx); // число: круг по карте
        await frame(page);
      }
      const rows = (await on(page, false)).filter(r => r[6] === 1);
      mkdirSync(RAW, { recursive: true });
      writeFileSync(join(RAW, `${V.W}-${fill}-${k + 1}.json`), JSON.stringify(rows));
      const rendered = rows.filter(r => r[4] > 0);
      expect(rendered.length).toBeGreaterThan(MOVES / 2); // число: кадры шли
      const run = {
        load1: r2(l0), firstRealm: { work: r2(first![1]), render: r2(first![4]) }, quilt: qs,
        frameMs: stat(rows.map(r => r[1])), frameOnRenderMs: stat(rendered.map(r => r[1])), renderMs: stat(rendered.map(r => r[4])),
        putImageDataMs: stat(rows.filter(r => r[5] > 0).map(r => r[5])), renders: rendered.length,
      };
      ((rec[fill] ??= []) as unknown[]).push(run);
      console.log(`${V.W} ${fill} #${k + 1}: первый кадр Realm ${run.firstRealm.work} мс (render ${run.firstRealm.render}); кадр с рисованием med ${run.frameOnRenderMs.median} p95 ${run.frameOnRenderMs.p95}, render p95 ${run.renderMs.p95}; load ${run.load1}`);
    }
    summary[`W${V.W}`] = rec;
    mkdirSync(fileURLToPath(new URL('.', `file://${OUT}`)), { recursive: true });
    writeFileSync(OUT, JSON.stringify(summary, null, 1));
    expect(errors).toEqual([]);
  });
}
