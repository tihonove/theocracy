// Этап 86, часть А (stages/86-panel-tails/out/research-a.md): Province Info из провинции — модальный цикл оригинала без
// cProvince::Do (📖, ✅ эталон: 10 с под окном — ни кадра провинции, ни числа ГСЧ). На /play.html путём человека (клавиша i):
// под окном кадры провинции не идут и картинка без ввода не перерисовывается, после OK провинция снова идёт; классика и веб.
// Замер (время такта и кадра, отклик окна — щелчок Limit → кадр с окном Storage Limit) — новая партия (своя провинция 25) и
// сохранение человека (FB86_SAVE, по умолчанию work/human-saves/save01.tsg, провинция 16 — если есть). Сводка — в
// THEO_WORK/86-panel-tails/e2e-a-<режим>-<сцена>.json. Крючки theo — только счёт (обёртки tick/render ничего не меняют).
//   E2E_PORT=5390 npx playwright test -c playwright.fb86a.config.ts
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { framePoint, realmPoint } from './helpers/realm.ts';
import { entered, ready, settled, untilFrames } from './helpers/wait.ts';

const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (как замер этапа 83)
const HOME = 25; // число: своя провинция новой партии
const SAVE = process.env.FB86_SAVE ?? join(homedir(), 'workspace/theocracy/work/human-saves/save01.tsg');
const PROV = Number(process.env.FB86_PROV ?? 16); // число: большая провинция человека (save01: 1083 человека)
const WORK = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '86-panel-tails');
const LIMIT = { x: 0x1de + 40, y: 2 + 10 }; // число: кнопка Limit Province Info (info.ts info-limit: (0x1de, 2)) + середина

type Probe = { rows: [number, number, number, number][]; renders: [number, number][] };
/** Обёртки: такт theo.tick (время, длительность мс, кадр провинции, кадров окна), кадр theo.render (время, длительность мс). */
const hook = () => {
  const w = window as unknown as { __p: Probe; theo?: Record<string, unknown> & { game: { state: { screen: { frames?: number } } } | null } };
  w.__p = { rows: [], renders: [] };
  let wrapped = false;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb: FrameRequestCallback) => raf((ts: number) => {
    const app = w.theo;
    if (app && !wrapped) {
      wrapped = true;
      const tick = (app.tick as (dt: number) => void).bind(app), render = (app.render as () => unknown).bind(app);
      app.tick = (dt: number) => { const t0 = performance.now(); tick(dt); const t1 = performance.now(); if (w.__p.rows.length < 100000) w.__p.rows.push([t1, t1 - t0, app.game?.state.screen.frames ?? -1, (app.windowFrames as number | undefined) ?? -1]); };
      app.render = () => { const t0 = performance.now(); const f = render(); const t1 = performance.now(); if (w.__p.renders.length < 100000) w.__p.renders.push([t1, t1 - t0]); return f; };
    }
    cb(ts);
  });
};
const reset = (page: Page) => page.evaluate(() => { const p = (window as never as { __p: Probe }).__p; p.rows = []; p.renders = []; });
const probe = (page: Page) => page.evaluate(() => (window as never as { __p: Probe }).__p);
const r2 = (x: number) => Math.round(x * 100) / 100;
/** Окно замера ms: тактов/с, средний такт, кадров (render) и средний кадр, кадров провинции, кадров окна. */
async function window_(page: Page, ms: number) {
  await reset(page); await page.waitForTimeout(ms);
  const p = await probe(page), rows = p.rows;
  const span = rows.length > 1 ? rows.at(-1)![0] - rows[0]![0] : NaN;
  return { ticksPerS: r2((rows.length - 1) * 1000 / span), tickMs: r2(rows.reduce((a, r) => a + r[1], 0) / Math.max(1, rows.length)), // число: мс в с
    renders: p.renders.length, renderMs: r2(p.renders.reduce((a, r) => a + r[1], 0) / Math.max(1, p.renders.length)),
    provFrames: rows.length ? rows.at(-1)![2] - rows[0]![2] : 0, windowFrames: rows.length ? rows.at(-1)![3] - rows[0]![3] : 0 };
}
const cx = (page: Page) => page.locator('#screen').evaluate(c => ((c as HTMLCanvasElement).width - 800) / 2); // число: картинка 800 по центру
async function clickFrame(page: Page, p: { x: number; y: number }, button: 'left' | 'right' = 'left') {
  const at = await framePoint(page, p);
  await page.mouse.move(at.x, at.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); await page.mouse.up({ button }); await page.waitForTimeout(250); // число: мс
}
const panels = (page: Page) => page.evaluate(() => { const p = (window as never as { theo: { shell: { prov?: { panels?: { info?: unknown; storage?: unknown } } } } }).theo.shell.prov?.panels; return { info: !!p?.info, storage: !!p?.storage }; });

/** Отклик окна: щелчок Limit → кадр (render) с открытым Storage Limit, мс от отпускания; затем Escape. */
async function response(page: Page): Promise<number[]> {
  const out: number[] = [];
  for (let k = 0; k < 3; k++) { // число: повторов
    const at = await framePoint(page, { x: (await cx(page)) + LIMIT.x, y: LIMIT.y });
    await page.mouse.move(at.x, at.y); await page.waitForTimeout(300); // число: мс
    await page.mouse.down(); await page.waitForTimeout(80); // число: мс
    await page.evaluate(() => { const w = window as never as { __t: number; __r: number | null; __p: Probe; theo: { shell: { prov?: { panels?: { storage?: unknown } } } } };
      w.__r = null; w.__t = performance.now(); const n0 = w.__p.renders.length;
      const poll = () => { const r = w.__p.renders; if (r.length > n0 && w.theo.shell.prov?.panels?.storage) { w.__r = r.at(-1)![0] - w.__t; return; } requestAnimationFrame(poll); };
      requestAnimationFrame(poll); });
    await page.mouse.up();
    await expect.poll(() => page.evaluate(() => (window as never as { __r: number | null }).__r), { timeout: 10_000 }).not.toBeNull();
    out.push(r2(await page.evaluate(() => (window as never as { __r: number }).__r)));
    await page.keyboard.press('p'); await page.waitForTimeout(500); // число: мс — Storage Limit закрыт, Info открыт (этап 89: Escape закрыл бы оба)
    expect(await panels(page)).toEqual({ info: true, storage: false });
  }
  return out;
}

/** Провинция идёт → i → под окном стоит, без ввода не перерисовывается → отклик → OK → снова идёт. Сводка замера — в work. */
async function check(page: Page, tag: string, web: boolean) {
  await untilFrames(page, 12);
  await page.mouse.move(5, 5); await page.waitForTimeout(500); // число: курсор в угол (не на краю прокрутки веб-режима, не над людьми)
  const province = await window_(page, 2000); // число: мс
  expect(province.provFrames).toBeGreaterThan(10); // число: 2 с — ~24 кадра провинции (под нагрузкой меньше)
  await page.keyboard.press('i'); await page.waitForTimeout(800); // число: мс — окно открылось, догон исполнен
  expect(await panels(page)).toEqual({ info: true, storage: false });
  const info = await window_(page, 3000); // число: мс
  expect(info.provFrames).toBe(0); // эталон: под Province Info кадров провинции нет
  expect(info.renders).toBe(0); // без ввода кадр не меняется — не перерисовывается
  expect(info.windowFrames).toBeGreaterThan(100); // число: часы окна (1/60 с) идут — ~180 за 3 с
  const resp = await response(page);
  await page.keyboard.press('Escape'); await page.waitForTimeout(800); // число: мс — Escape закрывает Province Info (как OK)
  expect(await panels(page)).toEqual({ info: false, storage: false });
  const after = await window_(page, 2000); // число: мс
  expect(after.provFrames).toBeGreaterThan(10);
  const out = { tag, mode: web ? 'web' : 'classic', vp: web ? `${WEB.width}x${WEB.height}` : 'default', date: new Date().toISOString(), province, info, responseMs: resp, after };
  console.log(`[86А] ${JSON.stringify(out)}`);
  if (existsSync(join(WORK, '..'))) { mkdirSync(WORK, { recursive: true }); writeFileSync(join(WORK, `e2e-a-${out.mode}-${tag}.json`), JSON.stringify(out, null, 1)); }
}

for (const web of [false, true]) {
  const mode = web ? 'web' : 'classic';
  test(`${mode}: новая партия, своя провинция — под Province Info провинция стоит`, async ({ page }) => {
    test.setTimeout(300_000);
    if (web) await page.setViewportSize(WEB);
    await page.addInitScript(hook);
    await page.goto(`/play.html?mute&${mode}`);
    await ready(page, 'menu');
    await clickFrame(page, { x: (await cx(page)) + 60, y: 261 }); // Prophecy
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'intro');
    await page.keyboard.press('Enter'); // Ok заставки → провинция 25
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
    await entered(page, HOME);
    await check(page, 'newgame-p25', web);
  });

  test(`${mode}: сохранение человека, большая провинция — под Province Info провинция стоит (замер)`, async ({ page }) => {
    test.skip(!existsSync(SAVE), 'нет сохранения человека');
    test.setTimeout(600_000);
    if (web) await page.setViewportSize(WEB);
    await page.addInitScript(hook);
    await page.goto(`/play.html?mute&${mode}`);
    await ready(page, 'menu');
    await page.locator('#open-tsg').setInputFiles(SAVE);
    await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
    await clickFrame(page, { x: (await cx(page)) + 43, y: 291 }); // Load
    await ready(page, 'load', 30_000); await settled(page);
    await clickFrame(page, { x: (await cx(page)) + 400, y: 156 }); // слот 1
    await ready(page, 'realm', 60_000); await settled(page);
    const town = await page.evaluate(p => {
      const r = (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: { town: number }[] }; crosses: { items: { fields: number[] }[] } } } } } } } }).theo.game.state.save.game.realm;
      const c = r.crosses.items[r.provinces.items[p]!.town]!;
      return { x: c.fields[0]!, y: c.fields[1]! };
    }, PROV);
    await clickFrame(page, await realmPoint(page, town.x, town.y + 20), 'right'); // число: под крестом города (как fb83-53-timing)
    await ready(page, 'game', 120_000);
    await entered(page, PROV);
    await check(page, `${SAVE.split('/').at(-1)!.replace('.tsg', '')}-p${PROV}`, web);
  });
}
