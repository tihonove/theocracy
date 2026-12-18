// Этап 72 (замечание человека 42, stages/72-perf/out/research.md): замер /play.html на сцене «провинция с тысячами людей, бой
// с пришедшими испанцами» из сохранения человека — Chromium, веб-режим (окно 1920×1080) и ?classic. Только меряет: init-скрипт
// оборачивает requestAnimationFrame, app.tick / frameVersion / render (window.theo) и putImageData (как wide53-perf этапа 53).
// Провинция: кадры провинции в секунду (cProvince::Do — 12 к/с у оригинала, core/time.ts PROVINCE_FRAME_US), частота rAF,
// время вызова цикла и частей. Realm (сохранение как есть): шкала сохранения и наибольшая (клавиша m — 100), суток в секунду.
// Сцены (.tsg) — из файлов человека, в git их нет: собирает stages/72-perf/src/bench.ts (work/72-perf/scene-*.tsg); нет — тест
// пропущен. Повтор (из port/): E2E_PORT=5250 npx playwright test -c playwright.perf72.config.ts
//   PERF_TAG (before), PERF_MS (10000) — мс замера на сцену; PERF_SCENE — .tsg сцены боя, PERF_PROV — провинция (16),
//   PERF_SAVE — сохранение для Realm. Сводка — THEO_WORK/72-perf/browser-<TAG>.json.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { cpus, homedir, loadavg } from 'node:os';
import { join } from 'node:path';
import { framePoint, realmPoint } from './helpers/realm.ts';
import { entered, provinceFrame, ready, settled } from './helpers/wait.ts';

const TAG = process.env.PERF_TAG ?? 'before';
const MS = Number(process.env.PERF_MS ?? 10_000); // число: мс замера
const WORK = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '72-perf');
const HUMAN = join(homedir(), 'workspace/theocracy/work/human-saves');
const PROV = Number(process.env.PERF_PROV ?? 16); // число: White Peaks — больше всего людей в сохранениях человека
const SCENE = process.env.PERF_SCENE ?? join(WORK, `scene-save02-p${PROV}-f100.tsg`);
const SAVE = process.env.PERF_SAVE ?? join(HUMAN, 'save02.tsg');
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)
type Row = [ts: number, work: number, tick: number, ver: number, render: number, put: number, frames: number, day: number];

const hook = () => {
  const w = window as unknown as { __p72: { rows: number[][]; on: boolean }; theo?: Record<string, unknown> & { game: { state: { screen: { frames?: number }; save: { game: { realm: { day: number } } } } } | null } };
  w.__p72 = { rows: [], on: false };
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
    if (!w.__p72.on || !app) return;
    const st = app.game?.state;
    w.__p72.rows.push([ts, t1 - t0, tick, ver, render, put, st?.screen.frames ?? -1, st?.save.game.realm.day ?? -1]);
  });
};

const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))] : NaN; };
const r2 = (x: number) => Math.round(x * 100) / 100;
const stat = (a: number[]) => ({ n: a.length, median: r2(q(a, 0.5)), p95: r2(q(a, 0.95)), max: r2(a.length ? Math.max(...a) : NaN) });
function analyse(rows: Row[]) {
  const sec = rows.length > 1 ? (rows.at(-1)![0] - rows[0][0]) / 1000 : NaN; // число: мс в с
  const rendered = rows.filter(r => r[4] > 0);
  return {
    seconds: r2(sec), fps: r2((rows.length - 1) / sec), rafIntervalMs: stat(rows.slice(1).map((r, i) => r[0] - rows[i][0])),
    workMs: stat(rows.map(r => r[1])), tickMs: stat(rows.map(r => r[2])), tickWithFrameMs: stat(rows.slice(1).filter((r, i) => r[6] !== rows[i][6]).map(r => r[2])),
    renderMs: stat(rendered.map(r => r[4])), putImageDataMs: stat(rows.filter(r => r[5] > 0).map(r => r[5])),
    provinceFramesPerSec: r2((rows.at(-1)![6] - rows[0][6]) / sec), daysPerSec: r2((rows.at(-1)![7] - rows[0][7]) / sec),
  };
}
async function record(page: Page, ms: number): Promise<ReturnType<typeof analyse>> {
  await page.evaluate(() => { const s = (window as never as { __p72: { rows: unknown[]; on: boolean } }).__p72; s.rows = []; s.on = true; });
  await page.waitForTimeout(ms);
  const rows = await page.evaluate(() => { const s = (window as never as { __p72: { rows: unknown[]; on: boolean } }).__p72; s.on = false; return s.rows; }) as Row[];
  return analyse(rows);
}
async function clickFrame(page: Page, p: { x: number; y: number }, button: 'left' | 'right' = 'left') {
  const at = await framePoint(page, p);
  await page.mouse.move(at.x, at.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); await page.mouse.up({ button }); await page.waitForTimeout(250); // число: мс
}
/** .tsg → слот 1 → Load → Realm (как feedback-71-jeweler-game). */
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
}

const summary: Record<string, unknown> = { tag: TAG, date: new Date().toISOString(), cpus: cpus().length, ms: MS, scene: SCENE, prov: PROV };
const save = () => { mkdirSync(WORK, { recursive: true }); writeFileSync(join(WORK, `browser-${TAG}.json`), JSON.stringify(summary, null, 1)); };
test.describe.configure({ mode: 'serial' });

for (const web of [false, true]) {
  const mode = web ? 'web' : 'classic';
  test(`провинция ${PROV}, бой с испанцами (${mode})`, async ({ page }) => {
    test.skip(!existsSync(SCENE), `нет сцены ${SCENE} (stages/72-perf/src/bench.ts)`);
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await load(page, SCENE, web);
    const town = await page.evaluate(p => { // точка города провинции на карте Realm (Cross.fields 0, 1) — только чтение
      const r = (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: { town: number }[] }; crosses: { items: { fields: number[] }[] } } } } } } } }).theo.game.state.save.game.realm;
      const c = r.crosses.items[r.provinces.items[p].town];
      return { x: c.fields[0], y: c.fields[1] };
    }, PROV);
    await clickFrame(page, await realmPoint(page, town.x, town.y + 20), 'right'); // число: под крестом города (как H43_AT этапа 71)
    await ready(page, 'game', 120_000);
    await entered(page, PROV);
    await page.waitForTimeout(3000); // число: мс — догрузка и прогрев
    const f0 = await provinceFrame(page), l0 = loadavg()[0];
    const a = await record(page, MS);
    const f1 = await provinceFrame(page);
    summary[`province-${mode}`] = { load1: r2(l0), frameW: await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width), framesFrom: f0, framesTo: f1, ...a };
    console.log(`${mode} пр.${PROV}: rAF ${a.fps}/с, кадров провинции ${a.provinceFramesPerSec}/с (у оригинала 12); вызов цикла мед ${a.workMs.median} p95 ${a.workMs.p95} макс ${a.workMs.max}; такт с кадром провинции мед ${a.tickWithFrameMs.median} p95 ${a.tickWithFrameMs.p95}; render мед ${a.renderMs.median} p95 ${a.renderMs.p95}; put мед ${a.putImageDataMs.median}; load ${r2(l0)}`);
    save();
    expect(errors).toEqual([]);
  });
}

test('Realm сохранения человека: шкала сохранения и наибольшая (classic)', async ({ page }) => {
  test.skip(!existsSync(SAVE), 'нет сохранения человека');
  test.setTimeout(600_000);
  await load(page, SAVE, false);
  await clickFrame(page, { x: 277, y: 13 }); // кнопка Pause Realm (как tests/feedback-37.test.ts PAUSE): пуск со шкалой сохранения
  const rec: Record<string, unknown> = {};
  for (const [name, key] of [['save', null], ['max', 'm']] as const) {
    if (key) { await page.keyboard.press(key); await page.waitForTimeout(500); } // число: мс
    const a = await record(page, MS);
    rec[name] = { load1: r2(loadavg()[0]), ...a };
    console.log(`Realm ${name}: rAF ${a.fps}/с, суток ${a.daysPerSec}/с; вызов цикла мед ${a.workMs.median} p95 ${a.workMs.p95} макс ${a.workMs.max}; такт мед ${a.tickMs.median} p95 ${a.tickMs.p95}`);
  }
  summary.realm = rec;
  save();
});
