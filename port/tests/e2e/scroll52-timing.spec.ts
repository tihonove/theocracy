// Этап 52 (плавная прокрутка): замер прокрутки провинции на /play.html — по каждому вызову цикла rAF (main.ts).
// Повтор (из port/): E2E_PORT=5193 npx playwright test -c playwright.scroll52.config.ts
//   SCROLL_TAG — метка сводки (по умолчанию before): stages/52-smooth-scroll/out/browser-<TAG>.json; сырые строки —
//   THEO_WORK/52-smooth-scroll/<TAG>/*.json. SCROLL_RUNS — повторов каждого сценария (3), SCROLL_MS — длительность (3000).
// В общий `npm run e2e` не входит (ни один проект playwright.config.ts не берёт этот файл).
// Крючков в приложении не нужно: init-скрипт оборачивает requestAnimationFrame, app.tick / frameVersion / render
// (window.theo) и CanvasRenderingContext2D.putImageData — только меряют время. Камера перед сценарием ставится в (0, 0)
// записью window.theo.shell (первый кадр прокрутки вводит её в границы вида — этот шаг из разбора выброшен).
// Строка на вызов rAF: ts — метка rAF (мс), work — время всего вызова цикла main.ts, tick / ver / render / put — части
// (остальное — frameToRgba + сравнение пикселей), cx/cy — камера (ShellState.prov.view) после вызова, pf — кадров провинции.
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir, loadavg, cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyse, type Row } from '../../../stages/52-smooth-scroll/src/scroll-analyse.ts';

const TAG = process.env.SCROLL_TAG ?? 'before';
const RUNS = Number(process.env.SCROLL_RUNS ?? 3);
const MS = Number(process.env.SCROLL_MS ?? 3000);
const OUT = fileURLToPath(new URL(`../../../stages/52-smooth-scroll/out/browser-${TAG}.json`, import.meta.url));
const RAW = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '52-smooth-scroll', TAG);
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const hook = () => {
  type R = [number, number, number, number, number, number, number, number, number, number];
  const w = window as unknown as { __s52: { rows: R[]; on: boolean }; theo?: Record<string, unknown> & { shell: { prov: { view: { x: number; y: number }; viewId: number } | null }; game?: { state: { screen: { frames?: number } } } } };
  w.__s52 = { rows: [], on: false };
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
    if (!w.__s52.on || !app) return;
    const c = app.shell.prov;
    w.__s52.rows.push([ts, t1 - t0, tick, ver, render, put, c?.view.x ?? NaN, c?.view.y ?? NaN, app.game?.state.screen.frames ?? -1, c?.viewId ?? -1]);
  });
};

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
const st = (page: Page) => page.locator('#state');

async function openP25(page: Page) {
  await page.goto('/play.html?mute');
  await expect(st(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(st(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(st(page)).toHaveAttribute('data-screen', 'game');
}
/** Состояние каталога → .tsg (лаборатория, «Сохранить») → слот 1 страницы игры → Load → Realm → правый щелчок по 25. */
async function openBuilt(page: Page, info: TestInfo, id: string) {
  await page.goto(`/?view=play&state=built/${id}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: built/${id}`, { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  await page.goto('/play.html?mute');
  await expect(st(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await clickAt(page, 400, 156); // слот 1
  await expect(st(page)).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await clickAt(page, 421, 352, 'right'); // 25
  await expect(st(page)).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
}

const summary: Record<string, unknown> = { tag: TAG, date: new Date().toISOString(), cpus: cpus().length, runs: RUNS, ms: MS };
const STATES = ['p25', 't40-team-lonely'] as const;

test.describe.configure({ mode: 'serial' });
for (const id of STATES) {
  test(`прокрутка: ${id}`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(hook);
    if (id === 'p25') await openP25(page); else await openBuilt(page, info, id);
    await page.waitForFunction(() => !!(window as never as { theo: { shell: { prov: unknown } } }).theo.shell.prov, null, { timeout: 60_000 });
    await page.waitForTimeout(2000);
    const center = await pt(page, 400, 300);
    const corner = await pt(page, 799, 599);
    const vp = page.viewportSize()!;
    const beyond = { x: Math.min(vp.width - 1, corner.x + 30), y: Math.min(vp.height - 1, corner.y + 30) }; // за углом — точка прижата к (799, 599)
    const rec: Record<string, unknown> = { load: loadavg().map(x => Math.round(x * 100) / 100) };
    for (const view of ['near', 'far'] as const) {
      await page.mouse.move(center.x, center.y); await page.waitForTimeout(300);
      if (view === 'far') { await page.keyboard.press('F2'); await page.waitForTimeout(800); }
      for (const kind of ['arrows', 'edge'] as const) {
        const runs = [];
        for (let k = 0; k < RUNS; k++) {
          await page.mouse.move(center.x, center.y);
          await page.evaluate(() => { const t = (window as never as { theo: { shell: { prov: Record<string, unknown> } } }).theo; t.shell = { ...t.shell, prov: { ...t.shell.prov, view: { x: 0, y: 0 } } }; });
          await page.waitForTimeout(300);
          await page.evaluate(() => { const s = (window as never as { __s52: { rows: unknown[]; on: boolean } }).__s52; s.rows = []; s.on = true; });
          const l0 = loadavg()[0];
          if (kind === 'arrows') { await page.keyboard.down('ArrowRight'); await page.keyboard.down('ArrowDown'); }
          else await page.mouse.move(beyond.x, beyond.y);
          await page.waitForTimeout(MS);
          if (kind === 'arrows') { await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowDown'); }
          else await page.mouse.move(center.x, center.y);
          await page.waitForTimeout(600); // затухание скорости (деление на 2 за кадр провинции)
          const rows = await page.evaluate(() => { const s = (window as never as { __s52: { rows: unknown[]; on: boolean } }).__s52; s.on = false; return s.rows; }) as Row[];
          mkdirSync(RAW, { recursive: true });
          writeFileSync(join(RAW, `${id}-${view}-${kind}-${k + 1}.json`), JSON.stringify(rows));
          runs.push({ load1: Math.round(l0 * 100) / 100, ...analyse(rows) });
        }
        rec[`${view}-${kind}`] = runs;
        const s = runs.map(r => `кадр med ${r.frameMs.median} p95 ${r.frameMs.p95} (с render med ${r.frameOnRenderMs.median} p95 ${r.frameOnRenderMs.p95}) шаг0 ${r.scroll.zeroStepRaf}/${r.scroll.rafInSpan} v ${JSON.stringify(r.scroll.steadyPxPerSec)}`);
        console.log(`${id} ${view}-${kind}:\n  ${s.join('\n  ')}`);
      }
    }
    summary[id] = rec;
    mkdirSync(fileURLToPath(new URL('.', `file://${OUT}`)), { recursive: true });
    writeFileSync(OUT, JSON.stringify(summary, null, 1));
    expect(errors).toEqual([]);
  });
}
