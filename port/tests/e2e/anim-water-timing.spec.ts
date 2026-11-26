// Этап 25, критерий 8: темп кадров провинции на /play.html на сцене с водой (как w25: Prophecy → провинция 25, камера
// (3370, 960) — вода у лодки, рыбы jump1, утки, птицы), спокойно и под CPU ×4 (CDP Emulation.setCPUThrottlingRate) —
// тот же способ, что tests/e2e/feedback-timing.spec.ts этапа 19 (обёртка rAF, app.tick/app.render, накопитель), но без
// ходьбы человека: камера стоит на воде. Повтор: из port/  E2E_PORT=5346 npx playwright test -c playwright.anim-timing.config.ts
// (stages/25-animations/src/timing.sh — вперемешку с кодом до этапа 25). Сводка — TIMING_OUT/<TAG><режим>-<N>.json.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir, loadavg } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FRAME_US = 83333; // число: PROVINCE_FRAME_US ядра — для разбора
const SEC = Number(process.env.TIMING_SEC ?? 35);
const RUNS = Number(process.env.TIMING_RUNS ?? 1);
const TAG = process.env.TIMING_TAG ?? '';
const OUT = process.env.TIMING_OUT ?? fileURLToPath(new URL('../../../stages/25-animations/out/timing/water/', import.meta.url));
const RAW = process.env.TIMING_RAW ?? join(homedir(), 'workspace/theocracy/work/25-animations/timing');
const WATER = { x: 3370, y: 960 }; // число: камера сцены w25 (stages/25-animations/out/scenarios.md)

/** Строка на вызов цикла: ts — метка rAF, t0/t1 — до/после цикла, frames — кадров провинции, tickMs/renderMs, renders. */
type Row = [ts: number, t0: number, t1: number, frames: number, tickMs: number, renderMs: number, renders: number];

const hook = () => {
  const w = window as unknown as { __timing: { rows: Row[]; on: boolean }; theo?: { game?: { state: { screen: { kind: string; frames?: number } } } } };
  type Row = [number, number, number, number, number, number, number];
  w.__timing = { rows: [], on: false };
  let tickMs = 0, renderMs = 0, renders = 0, wrapped = false;
  const wrap = () => {
    const app = w.theo as unknown as Record<string, (...a: unknown[]) => unknown> | undefined;
    if (wrapped || !app) return;
    wrapped = true;
    const tick = app.tick.bind(app), render = app.render.bind(app);
    app.tick = (...a) => { const t = performance.now(); const r = tick(...a); tickMs += performance.now() - t; return r; };
    app.render = (...a) => { const t = performance.now(); const r = render(...a); renderMs += performance.now() - t; renders++; return r; };
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb: FrameRequestCallback) => raf((ts: number) => {
    wrap(); tickMs = 0; renderMs = 0; renders = 0;
    const t0 = performance.now();
    cb(ts);
    const t1 = performance.now();
    const T = w.__timing;
    if (!T.on) return;
    const sc = w.theo?.game?.state.screen;
    T.rows.push([ts, t0, t1, sc?.kind === 'province' ? sc.frames! : -1, tickMs, renderMs, renders] as Row);
  });
};

async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  const px = b.x + (x + 0.5) * b.width / 800, py = b.y + (y + 0.5) * b.height / 600;
  await page.mouse.move(px, py); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(150);
}

/** Prophecy → провинция 25 → камера на воду (как w25), указатель — на нижнюю полосу (камера не едет). */
async function enter(page: Page): Promise<void> {
  await page.goto('/play.html?mute');
  const st = page.locator('#state');
  await expect(st).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(st).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(st).toHaveAttribute('data-screen', 'game');
  await page.waitForFunction(() => !!(window as never as { theo: { shell: { prov: unknown } } }).theo.shell.prov, null, { timeout: 60_000 });
  await page.evaluate(v => {
    const app = (window as never as { theo: { shell: { prov: { view: { x: number; y: number } } } } }).theo;
    app.shell = { ...app.shell, prov: { ...app.shell.prov, view: v } };
  }, WATER);
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + 700 * b.width / 800, b.y + 590 * b.height / 600); // число: нижняя полоса (PARK стенда)
  await expect.poll(() => page.evaluate(() => (window as never as { theo: { shell: { prov: { view: { x: number } } } } }).theo.shell.prov.view.x)).toBe(WATER.x);
}

const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))] : NaN; };
const r1 = (x: number) => Math.round(x * 10) / 10;
const stats = (a: number[]) => ({ n: a.length, mean: r1(a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)), median: r1(q(a, 0.5)), p95: r1(q(a, 0.95)),
  sd: r1(Math.sqrt(a.reduce((x, y) => x + (y - a.reduce((u, v) => u + v, 0) / a.length) ** 2, 0) / Math.max(1, a.length))) });

function analyse(rows: Row[], mode: string) {
  const live = rows.filter(r => r[3] >= 0);
  const fr = live.filter((r, i) => i > 0 && r[3] !== live[i - 1][3]);
  const ivTs = fr.slice(1).map((r, i) => r[0] - fr[i][0]);
  const wallMs = live[live.length - 1][1] - live[0][1];
  const frames = live[live.length - 1][3] - live[0][3];
  const expected = wallMs / (FRAME_US / 1000);
  return {
    mode, wallMs: r1(wallMs), rafCalls: live.length,
    province: { frames, expected: r1(expected), fps: r1(frames / (wallMs / 1000)), lostPct: r1(100 * (1 - frames / expected)), intervalMsRafTs: stats(ivTs) },
    loopWorkMs: stats(live.map(r => r[2] - r[1])), tickOnProvinceFrameMs: stats(fr.map(r => r[4])),
    renderOnCallMs: stats(live.filter(r => r[6] > 0).map(r => r[5])), renderCalls: live.reduce((a, r) => a + r[6], 0),
  };
}

for (const mode of ['calm', 'cpu4'] as const) {
  for (let run = 1; run <= RUNS; run++) {
    test(`темп кадров провинции, сцена с водой: ${mode} #${run}`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.addInitScript(hook);
      await enter(page);
      if (mode === 'cpu4') await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const loadBefore = loadavg().map(r1);
      await page.evaluate(() => { (window as never as { __timing: { on: boolean } }).__timing.on = true; });
      await page.waitForTimeout(SEC * 1000);
      const rows = await page.evaluate(() => { const T = (window as never as { __timing: { rows: Row[]; on: boolean } }).__timing; T.on = false; return T.rows; });
      mkdirSync(OUT, { recursive: true }); mkdirSync(RAW, { recursive: true });
      const s = { ...analyse(rows, mode), load: { before: loadBefore, after: loadavg().map(r1) } };
      writeFileSync(join(OUT, `${TAG}${mode}-${run}.json`), JSON.stringify(s, null, 1) + '\n');
      writeFileSync(join(RAW, `water-${TAG}${mode}-${run}.json`), JSON.stringify(rows));
      console.log(JSON.stringify(s));
      expect(errors).toEqual([]);
      expect(s.province.frames).toBeGreaterThan(0);
    });
  }
}
