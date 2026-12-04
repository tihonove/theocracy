// Этап 53, кр. 10: время кадра при прокрутке широкой провинции на /play.html?web (окна 1920×1080 → W 1066 и, справочно,
// 2560×1080 → W 1422) — по образцу замера этапа 52 (stages/52-smooth-scroll/out/research.md п. 6): init-скрипт оборачивает
// requestAnimationFrame, app.tick / frameVersion / render (window.theo) и putImageData — только меряют время.
// Строка на вызов rAF: ts — метка rAF (мс), work — весь вызов цикла main.ts (tick + frameVersion + render + frameToRgba +
// сравнение пикселей + putImageData), tick / ver / render / put — части, cx/cy — камера после вызова.
// Сценарии: ближний и дальний вид × стрелки (→↓) и край (мышь в нижнем правом углу окна) × PERF_RUNS прогонов по PERF_MS мс.
// Повтор (из port/): npx playwright test -c playwright.perf53.config.ts
//   PERF_TAG — метка (по умолчанию run): сводка stages/53-wide-screen/out/perf-<TAG>.json, сырые строки —
//   THEO_WORK/53-wide-screen/perf/<TAG>/*.json; PERF_RUNS (3), PERF_MS (3000).
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, homedir, loadavg } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TAG = process.env.PERF_TAG ?? 'run';
const RUNS = Number(process.env.PERF_RUNS ?? 3); // число: прогонов сценария
const MS = Number(process.env.PERF_MS ?? 3000); // число: мс прокрутки
const OUT = fileURLToPath(new URL(`../../../stages/53-wide-screen/out/perf-${TAG}.json`, import.meta.url));
const RAW = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '53-wide-screen', 'perf', TAG);
type Row = [ts: number, work: number, tick: number, ver: number, render: number, put: number, cx: number, cy: number];

const hook = () => {
  const w = window as unknown as { __p53: { rows: number[][]; on: boolean }; theo?: Record<string, unknown> & { shell: { prov: { view: { x: number; y: number } } | null } } };
  w.__p53 = { rows: [], on: false };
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
    if (!w.__p53.on || !app) return;
    const c = app.shell.prov;
    w.__p53.rows.push([ts, t1 - t0, tick, ver, render, put, c?.view.x ?? NaN, c?.view.y ?? NaN]);
  });
};

const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))] : NaN; };
const r2 = (x: number) => Math.round(x * 100) / 100;
const stat = (a: number[]) => ({ n: a.length, median: r2(q(a, 0.5)), p95: r2(q(a, 0.95)), max: r2(a.length ? Math.max(...a) : NaN) });
/** Разбор строк: интервалы rAF, время вызова цикла (все и с рисованием), части; движение камеры (кадров без шага). */
function analyse(rows: Row[]) {
  const rendered = rows.filter(r => r[4] > 0);
  const steps = rows.slice(1).map((r, i) => [r[6] - rows[i][6], r[7] - rows[i][7]]).filter(([x, y]) => Math.abs(x) <= 200 && Math.abs(y) <= 200); // число: больше — ввод камеры (0, 0) в границы
  return {
    rafCalls: rows.length, rafIntervalMs: stat(rows.slice(1).map((r, i) => r[0] - rows[i][0])),
    frameMs: stat(rows.map(r => r[1])), frameOnRenderMs: stat(rendered.map(r => r[1])),
    tickMs: stat(rows.map(r => r[2])), renderMs: stat(rendered.map(r => r[4])), putImageDataMs: stat(rows.filter(r => r[5] > 0).map(r => r[5])),
    rgbaAndRestMs: stat(rendered.map(r => r[1] - r[2] - r[3] - r[4] - r[5])),
    renders: rendered.length, moved: steps.filter(([x, y]) => x || y).length, camEnd: rows.length ? [rows.at(-1)![6], rows.at(-1)![7]] : null,
  };
}

async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
  await page.mouse.move(b.x + (x + 0.5) * b.width / w, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150); // число: высота кадра; мс
  await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}

const WINDOWS = [{ vw: 1920, vh: 1080, W: 1066 }, { vw: 2560, vh: 1080, W: 1422 }] as const; // число: окна кр. 10 (и справочно 21:9)
const summary: Record<string, unknown> = { tag: TAG, date: new Date().toISOString(), cpus: cpus().length, runs: RUNS, ms: MS };

test.describe.configure({ mode: 'serial' });
for (const V of WINDOWS) {
  test(`прокрутка ${V.vw}×${V.vh} (W ${V.W})`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.setViewportSize({ width: V.vw, height: V.vh });
    await page.addInitScript(hook);
    await page.goto('/play.html?mute&web');
    const st = page.locator('#state');
    await expect(st).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    await expect(st).toHaveAttribute('data-frame-w', String(V.W));
    const cx = (V.W - 800) / 2; // число: картинка 800 по центру
    await clickAt(page, cx + 60, 261); // Prophecy
    await expect(st).toHaveAttribute('data-screen', 'intro');
    await clickAt(page, cx + 464, 537); // Ok заставки → провинция 25
    await expect(st).toHaveAttribute('data-screen', 'game');
    await page.waitForFunction(() => !!(window as never as { theo: { shell: { prov: unknown } } }).theo.shell.prov, null, { timeout: 60_000 });
    await page.waitForTimeout(2000); // число: мс — догрузка
    const center = { x: V.vw / 2, y: V.vh / 2 }, corner = { x: V.vw - 1, y: V.vh - 1 }; // число: середина и угол окна (точка кадра — (W − 1, 599))
    const rec: Record<string, unknown> = { window: `${V.vw}x${V.vh}`, W: V.W, load: loadavg().map(r2) };
    for (const view of ['near', 'far'] as const) {
      await page.mouse.move(center.x, center.y); await page.waitForTimeout(300); // число: мс
      if (view === 'far') { await page.keyboard.press('F2'); await page.waitForTimeout(800); } // число: мс
      for (const kind of ['arrows', 'edge'] as const) {
        const runs = [];
        for (let k = 0; k < RUNS; k++) {
          await page.mouse.move(center.x, center.y);
          await page.evaluate(() => { const t = (window as never as { theo: { shell: { prov: Record<string, unknown> } } }).theo; t.shell = { ...t.shell, prov: { ...t.shell.prov, view: { x: 0, y: 0 } } }; });
          await page.waitForTimeout(300); // число: мс
          await page.evaluate(() => { const s = (window as never as { __p53: { rows: unknown[]; on: boolean } }).__p53; s.rows = []; s.on = true; });
          const l0 = loadavg()[0];
          if (kind === 'arrows') { await page.keyboard.down('ArrowRight'); await page.keyboard.down('ArrowDown'); } else await page.mouse.move(corner.x, corner.y);
          await page.waitForTimeout(MS);
          if (kind === 'arrows') { await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowDown'); } else await page.mouse.move(center.x, center.y);
          await page.waitForTimeout(600); // число: затухание, мс
          const rows = await page.evaluate(() => { const s = (window as never as { __p53: { rows: unknown[]; on: boolean } }).__p53; s.on = false; return s.rows; }) as Row[];
          mkdirSync(RAW, { recursive: true });
          writeFileSync(join(RAW, `${V.W}-${view}-${kind}-${k + 1}.json`), JSON.stringify(rows));
          const a = analyse(rows);
          expect(a.moved).toBeGreaterThan(view === 'near' ? 30 : 0); // число: камера шла (дальний вид: мир лишь немного шире окна — упор быстро)
          runs.push({ load1: r2(l0), ...a });
        }
        rec[`${view}-${kind}`] = runs;
        console.log(`${V.W} ${view}-${kind}:\n  ${runs.map(r => `кадр med ${r.frameMs.median} p95 ${r.frameMs.p95} (с рисованием med ${r.frameOnRenderMs.median} p95 ${r.frameOnRenderMs.p95}; render p95 ${r.renderMs.p95}, put p95 ${r.putImageDataMs.p95}, rgba p95 ${r.rgbaAndRestMs.p95}) rAF p95 ${r.rafIntervalMs.p95} load ${r.load1}`).join('\n  ')}`);
      }
    }
    summary[`W${V.W}`] = rec;
    mkdirSync(fileURLToPath(new URL('.', `file://${OUT}`)), { recursive: true });
    writeFileSync(OUT, JSON.stringify(summary, null, 1));
    expect(errors).toEqual([]);
  });
}
