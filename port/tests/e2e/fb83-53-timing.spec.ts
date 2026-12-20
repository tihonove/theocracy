// Этап 83, замечание человека 53 (stages/83-feedback-20/out/research-53.md): «странно себя ведут клики на добавление, удаление
// юнитов в режиме губернатора — как будто слишком быстрые, слишком медленные». ЗАМЕР (не проверка): путём человека на
// /play.html (мышь), классика и веб-режим, — сколько раз срабатывает зажатая кнопка за удержание и когда.
//   М2 — ящики cVOValueBox ▲/▼ с разгоном: обучение Province Info (доступно только при наместнике — «режим губернатора»):
//        сохранение человека (FB83_SAVE, по умолчанию save01), провинция FB83_PROV (16), строка обучения FB83_EDU (6);
//   М1 — «+» раба cVOBldMIB в школе: состояние каталога built/fb37-school-built (как этап 38).
// Настройки прогона (env): FB83_MODE web|classic, FB83_VP 1920x1080, FB83_THROTTLE (CDP: замедление ЦП в n раз — «нагрузка»),
// FB83_TAG — имя записи; проект fast — Chromium без предела частоты кадров (как монитор 144+ Гц). Сводка —
// THEO_WORK/83-feedback-20/timing-<TAG>.json. Крючки theo — только чтение (обёртки tick/act считают, ничего не меняют).
//   E2E_PORT=5360 E2E_REUSE=1 FB83_MODE=web npx playwright test -c playwright.fb83t.config.ts --project=vsync
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { framePoint, realmPoint } from './helpers/realm.ts';
import { entered, ready, settled, slid, untilFrames, pollFrames } from './helpers/wait.ts';

const MODE = process.env.FB83_MODE === 'classic' ? 'classic' : 'web';
const [VW, VH] = (process.env.FB83_VP ?? (MODE === 'web' ? '1920x1080' : '1000x800')).split('x').map(Number) as [number, number];
const THROTTLE = Number(process.env.FB83_THROTTLE ?? 1);
const FROM = process.env.FB83_FROM === 'realm' ? 'realm' : 'province'; // Province Info — из провинции или из Realm
const HOLDS = (process.env.FB83_HOLDS ?? '30,100,200,300,500,800,1000,1500,2000').split(',').map(Number); // число: мс удержания
const WORK = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '83-feedback-20');
const SAVE = process.env.FB83_SAVE ?? join(homedir(), 'workspace/theocracy/work/human-saves/save01.tsg');
const PROV = Number(process.env.FB83_PROV ?? 16); // число: White Peaks — наместник, обучение включено (save01: строки 3, 6, 7)
const EDU = Number(process.env.FB83_EDU ?? 6); // число: строка обучения (EDU_CASTES[6] = каста 1)
const EDU_CASTES = [0xf, 0x13, 0x14, 8, 0xe, 0x1a, 1, 6]; // число: info-windows.ts EDU_CASTES (FUN_08081310)
// ▲ строки i обучения: cVOEducation (0x2a2, 0x117) + строка i·0x1d + ящик (0x1e, 3) + кнопка (0x31, 0) + середина plus0.raw
const EDU_UP = (i: number) => ({ x: 0x2a2 + 0x1e + 0x31 + 5, y: 0x117 + i * 0x1d + 3 + 4 }); // число: info-windows.ts EDU, VALUE_BOX
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const PLUS = { x: 726, y: 273 }; // число: «+» раба школы (классика; боковая панель с 640) — как feedback-38b-game

type Probe = { rows: [number, number, number, number, number][]; acts: [number, string][]; down: [number, number] | null; up: [number, number] | null };
/** Обёртки (только счёт): такт theo.tick (время, dt, значение FB83 __val, кадр провинции), действия theo.act, моменты мыши. */
const hook = () => {
  const w = window as unknown as { __p: Probe; __val: () => number; theo?: Record<string, unknown> & { game: { state: { screen: { frames?: number } } } | null } };
  w.__p = { rows: [], acts: [], down: null, up: null };
  w.__val = () => -1;
  let wrapped = false;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb: FrameRequestCallback) => raf((ts: number) => {
    const app = w.theo;
    if (app && !wrapped) {
      wrapped = true;
      const tick = (app.tick as (dt: number) => void).bind(app);
      app.tick = (dt: number) => { tick(dt); if (w.__p.rows.length < 200000) w.__p.rows.push([performance.now(), dt, w.__val(), app.game?.state.screen.frames ?? -1, (app.windowFrames as number | undefined) ?? -1]); }; // кадры окна — с этапа 83
      const act = (app.act as (a: { type: string; command?: { type: string } }) => void).bind(app);
      app.act = (a: { type: string; command?: { type: string } }) => { w.__p.acts.push([performance.now(), a.type === 'command' ? a.command!.type : a.type]); act(a); };
    }
    cb(ts);
  });
  const ix = () => w.__p.rows.length;
  window.addEventListener('mousedown', () => { w.__p.down = [performance.now(), ix()]; }, true);
  window.addEventListener('mouseup', () => { w.__p.up = [performance.now(), ix()]; }, true);
};

async function clickFrame(page: Page, p: { x: number; y: number }, button: 'left' | 'right' = 'left') {
  const at = await framePoint(page, p);
  await page.mouse.move(at.x, at.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); await page.mouse.up({ button }); await page.waitForTimeout(250); // число: мс
}
const cx = (page: Page) => page.locator('#screen').evaluate(c => ((c as HTMLCanvasElement).width - 800) / 2); // число: картинка 800 по центру
const focus = (page: Page) => page.evaluate(() => (window as never as { theo: { shell: { buttons: { focus: string | null } } } }).theo.shell.buttons.focus);

async function open(page: Page, file: string) {
  await page.setViewportSize({ width: VW, height: VH });
  await page.addInitScript(hook);
  if (THROTTLE > 1) { const s = await page.context().newCDPSession(page); await s.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE }); }
  await page.goto(`/play.html?mute&${MODE}`);
  await ready(page, 'menu');
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  const x0 = await cx(page);
  await clickFrame(page, { x: x0 + 43, y: 291 }); // Load
  await ready(page, 'load', 30_000);
  await settled(page);
  await clickFrame(page, { x: x0 + 400, y: 156 }); // слот 1
  await ready(page, 'realm', 60_000);
  await settled(page);
}

type Hold = { ms: number; heldMs: number; ticks: number; provFrames: number; winFrames: number; fired: number; delta: number; firstRepeatMs: number | null; periodMs: number | null; firstRepeatTicks: number | null; rafHz: number };
/** Зажать мышь в точке на ms; затем 600 мс покоя. Срабатывания — действия act с именем `cmd` от нажатия до 400 мс после отпускания. */
async function hold(page: Page, p: { x: number; y: number }, ms: number, cmd: string): Promise<Hold> {
  const at = await framePoint(page, p);
  await page.mouse.move(at.x, at.y); await page.waitForTimeout(300); // число: мс — фокус
  await page.evaluate(() => { const p = (window as never as { __p: Probe }).__p; p.rows = []; p.acts = []; p.down = p.up = null; });
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
  await page.waitForTimeout(600); // число: мс — команда последнего кадра исполнится
  const r = await page.evaluate(() => (window as never as { __p: Probe }).__p);
  const [t0, i0] = r.down!, [t1, i1] = r.up!;
  const acts = r.acts.filter(a => a[1] === cmd && a[0] >= t0 - 1 && a[0] <= t1 + 50).map(a => a[0]);
  const rows = r.rows, v0 = rows[i0 - 1]?.[2] ?? rows[0]![2], v1 = rows.at(-1)![2];
  const pf = (i: number) => rows[Math.min(rows.length - 1, Math.max(0, i))]![3];
  const firstRepeat = acts.length > 1 ? acts[1]! - t0 : null;
  const tickOf = (t: number) => rows.findIndex(x => x[0] >= t) - i0;
  const hz = rows.length > 1 ? (rows.length - 1) * 1000 / (rows.at(-1)![0] - rows[0]![0]) : NaN; // число: мс в с
  const wf = (i: number) => rows[Math.min(rows.length - 1, Math.max(0, i))]![4];
  return { ms, heldMs: Math.round(t1 - t0), ticks: i1 - i0, provFrames: pf(i1) - pf(i0), winFrames: wf(i1 - 1) - wf(i0 - 1), fired: acts.length, delta: v1 - v0,
    firstRepeatMs: firstRepeat === null ? null : Math.round(firstRepeat), firstRepeatTicks: acts.length > 1 ? tickOf(acts[1]!) : null,
    periodMs: acts.length > 2 ? Math.round((acts.at(-1)! - acts[1]!) / (acts.length - 2) * 10) / 10 : null, rafHz: Math.round(hz * 10) / 10 };
}

const out: Record<string, unknown> = { mode: MODE, vp: `${VW}x${VH}`, throttle: THROTTLE, date: new Date().toISOString() };
const save = (info: TestInfo) => { mkdirSync(WORK, { recursive: true }); writeFileSync(join(WORK, `timing-${process.env.FB83_TAG ?? `${MODE}-${VW}x${VH}-t${THROTTLE}`}-${info.project.name}.json`), JSON.stringify(out, null, 1)); };
test.describe.configure({ mode: 'serial' });

test('М2: обучение в Province Info при наместнике (сохранение человека)', async ({ page }, info) => {
  test.skip(!existsSync(SAVE) || process.env.FB83_ONLY === 'm1', 'нет сохранения человека');
  test.setTimeout(900_000);
  await open(page, SAVE);
  const town = await page.evaluate(p => {
    const r = (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: { town: number }[] }; crosses: { items: { fields: number[] }[] } } } } } } } }).theo.game.state.save.game.realm;
    const c = r.crosses.items[r.provinces.items[p]!.town]!;
    return { x: c.fields[0]!, y: c.fields[1]! };
  }, PROV);
  if (FROM === 'realm') { // Province Info из Realm (i → щелчок по провинции); шкала времени / пауза до открытия — FB83_SPEED
    for (const k of (process.env.FB83_SPEED ?? '').split(',').filter(Boolean)) { await page.keyboard.press(k); await page.waitForTimeout(300); } // число: мс
    await page.keyboard.press('i'); await page.waitForTimeout(300); // число: мс
    await clickFrame(page, await realmPoint(page, town.x, town.y + 20)); // число: под крестом города
    await page.waitForTimeout(1500); // число: мс
  } else {
    await clickFrame(page, await realmPoint(page, town.x, town.y + 20), 'right'); // число: под крестом города (как nine72-perf)
    await ready(page, 'game', 120_000);
    await entered(page, PROV);
    await untilFrames(page, 24);
    if (process.env.FB83_FS) { await page.keyboard.press('Alt+Enter'); await page.waitForTimeout(1000); } // число: мс — полный экран (веб)
    await page.keyboard.press('i'); await page.waitForTimeout(500); // число: мс
  }
  await page.evaluate(([p, k]) => { const w = window as never as { __val: () => number; theo: { game: { state: { save: { game: { realm: { provinces: { items: { eduQuota: number[] }[] } } } } } } } };
    w.__val = () => w.theo.game.state.save.game.realm.provinces.items[p]!.eduQuota[k] ?? -1; }, [PROV, EDU_CASTES[EDU]!] as const);
  const up = EDU_UP(EDU), x0 = await cx(page), pt = { x: x0 + up.x, y: up.y };
  await page.mouse.move(...Object.values(await framePoint(page, pt)) as [number, number]); await page.waitForTimeout(300);
  expect(await focus(page)).toBe(`info-edu-${EDU}-plus`);
  const rows: Hold[] = [];
  for (const ms of HOLDS) rows.push(await hold(page, pt, ms, 'train'));
  out.m2 = rows;
  for (const r of rows) console.log(`[М2 ${MODE} ${VW}x${VH} t${THROTTLE} ${info.project.name}] ${JSON.stringify(r)}`);
  save(info);
});

test('М1: «+» раба в школе (built/fb37-school-built)', async ({ page }, info) => {
  test.skip(process.env.FB83_ONLY === 'm2');
  test.setTimeout(900_000);
  await page.goto(`/?view=play&state=built/fb37-school-built&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: built/fb37-school-built', { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  await open(page, file);
  await clickFrame(page, await realmPoint(page, 421, 352), 'right'); // 25
  await ready(page, 'game', 90_000);
  await entered(page, 25);
  await untilFrames(page, 18);
  const s = await page.evaluate(() => {
    const t = (window as never as { theo: { frameWidth(): number; shell: { prov: { view: { x: number; y: number } } }; game: { state: { save: { game: { realm: { provinces: { items: { buildings: { index: number; type: number; x: number; y: number }[] }[] } } } } } } } }).theo;
    const b = t.game.state.save.game.realm.provinces.items[25]!.buildings.find(x => x.type === 19)!; // число: School1
    return { index: b.index, x: b.x, y: b.y, view: t.shell.prov.view, W: t.frameWidth() };
  });
  const bx = s.x + 1, by = s.y + 1; // число: клетка следа School1 (3 × 2)
  await clickFrame(page, { x: bx * 96 - (by & 1 ? 48 : 0) + 48 - s.view.x, y: by * 30 - s.view.y + 30 }); // число: центр клетки ближнего вида
  await pollFrames(page, () => page.evaluate(() => (window as never as { theo: { shell: { prov: { selectedBuilding: number | null } } } }).theo.shell.prov.selectedBuilding), v => v === s.index, { what: 'школа выделена', frames: 60 });
  await slid(page);
  const pt = { x: s.W - 160 + (PLUS.x - 640), y: PLUS.y }; // число: боковая панель — у правого края кадра (ширина 160)
  await page.mouse.move(...Object.values(await framePoint(page, pt)) as [number, number]); await page.waitForTimeout(300);
  expect(await focus(page)).toMatch(/^mib-/);
  const rows: Hold[] = [];
  for (const ms of HOLDS) rows.push(await hold(page, pt, ms, 'assignMen'));
  out.m1 = rows;
  for (const r of rows) console.log(`[М1 ${MODE} ${VW}x${VH} t${THROTTLE} ${info.project.name}] ${JSON.stringify(r)}`);
  save(info);
});
