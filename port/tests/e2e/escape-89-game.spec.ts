// Этап 89, замечание человека 58 (stages/89-escape-exit/out/research.md): «в окошках, где есть Exit, — информация о караване,
// переход каравана — Escape не закрывает окно». Путь человека на /play.html: лаборатория built/fb80-caravan-scroll (у города 25
// один отряд) → «сохранить .tsg» → Load → Realm → щелчок по отряду, второй — Transportation Panel → Escape — закрыта, окна
// выхода нет; правый щелчок по провинции — Caravan Command Panel → Escape — закрыта, окна выхода нет; ещё Escape — окно выхода
// (контроль). Классика, веб-режим, веб-режим в полном экране с захватом курсора: Escape как keydown (Chrome с Keyboard Lock) и
// Escape, который забрал браузер (снят захват — игре одно нажатие, app/pointer-lock.ts; Esc браузера синтетической клавишей не
// вызвать — потеря захвата document.exitPointerLock(), как wide-fullscreen.spec.ts). В конце — сохранение человека save02.
import { existsSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { ready, settled } from './helpers/wait.ts';
import { framePoint, realmPoint, type Pt } from './helpers/realm.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const UNIT_FB80 = { x: 423, y: 355 }, UNIT_H02 = { x: 337, y: 357 }; // число: отряд у города 25; отряд 0 save02 (trade-scroll-80-game.spec.ts)
const TOWN31 = { x: 389, y: 379 }; // число: город 31 (stages/16-panels-rest/src/trade_frames.py TOWN)
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)
const HUMAN_SAVE02 = `${process.env.HOME}/workspace/theocracy/work/human-saves/save02.tsg`;

type Lock = { fullscreen: string | null; locked: boolean };
type Hooks = { theo: { shell: { screen: string; realmPanels?: { trade?: unknown; unitCmd?: unknown; exit?: boolean } } }; __theo: { lock(): Lock } };
const windows = (page: Page) => page.evaluate(() => {
  const p = (window as never as Hooks).theo.shell.realmPanels;
  return [p?.trade ? 'trade' : '', p?.unitCmd ? 'unitcmd' : '', p?.exit ? 'exit' : ''].filter(Boolean).join('+');
});
const lock = (page: Page) => page.evaluate(() => (window as never as Hooks).__theo.lock());
async function click(page: Page, p: Pt, button: 'left' | 'right' = 'left') {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button }); await page.waitForTimeout(400); // число: мс
}
/** Точка картинки 800×600 по центру кадра (меню, загрузка) → точка страницы. */
async function picPt(page: Page, x: number, y: number) {
  const w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
  return framePoint(page, { x: x + (w - 800) / 2, y }); // число: картинка 800
}

async function toRealm(page: Page, info: TestInfo, web: boolean, tsg?: string) {
  let file = tsg;
  if (!file) {
    await page.goto(`/?view=play&state=built/fb80-caravan-scroll&modules=${ALL}`);
    await expect(page.locator('#status')).toContainText('открыто: built/fb80-caravan-scroll', { timeout: 180_000 });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
    file = info.outputPath(dl.suggestedFilename());
    await dl.saveAs(file);
  }
  if (web) await page.setViewportSize(WEB);
  await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
  await ready(page, 'menu');
  await expect(page.locator('#state')).toHaveAttribute('data-mode', web ? 'web' : 'classic');
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await click(page, await picPt(page, 43, 291)); // число: Load
  await ready(page, 'load', 30_000);
  await click(page, await picPt(page, 400, 156)); // число: слот 1
  await ready(page, 'realm', 30_000);
  await settled(page);
}

/** Как человек жмёт Escape: клавиша без полного экрана; в полном экране с захватом — keydown или потеря захвата. */
type How = 'plain' | 'fs-key' | 'fs-browser';
async function escape(page: Page, how: How) {
  if (how === 'plain') { await page.keyboard.press('Escape'); await page.waitForTimeout(500); return; } // число: мс
  await page.keyboard.press('Alt+Enter');
  await expect.poll(() => lock(page)).toMatchObject({ fullscreen: 'game', locked: true });
  await page.waitForTimeout(400); // число: мс — раскладка полного экрана
  if (how === 'fs-key') await page.keyboard.press('Escape');
  else await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(900); // число: мс — окно потери захвата 300 мс с запасом
}
/** Вернуться из полного экрана (следующее окно открывается настоящей мышью). */
async function leaveFs(page: Page, how: How) {
  if (how === 'plain') return;
  await page.keyboard.press('Alt+Enter');
  await expect.poll(async () => (await lock(page)).fullscreen).toBeNull();
  await page.waitForTimeout(600); // число: мс — своя просьба: без Escape игре
}

async function humanPath(page: Page, info: TestInfo, tag: string, how: How, unit: Pt) {
  const at = async (p: Pt) => framePoint(page, await realmPoint(page, p.x, p.y));
  const shot = (n: string) => page.screenshot({ path: info.outputPath(`${tag}-${n}.png`) });
  await click(page, await at(unit)); // выделить
  await click(page, await at(unit)); // сведения о караване
  await expect.poll(() => windows(page)).toBe('trade');
  await shot('trade');
  await page.keyboard.press('Enter'); await page.waitForTimeout(300); // число: мс; Return у оригинала — ничего
  expect(await windows(page)).toBe('trade');
  await escape(page, how);
  await shot('trade-escape');
  expect.soft(await windows(page), 'Transportation Panel: Escape закрыл, окна выхода нет').toBe('');
  await leaveFs(page, how);
  if (await windows(page)) { await click(page, await picPt(page, 392, 531)); expect(await windows(page)).toBe(''); } // число: Exit мышью — чтобы проверить и второе окно
  await click(page, await at(TOWN31), 'right'); // переход каравана
  await expect.poll(() => windows(page)).toBe('unitcmd');
  await shot('unitcmd');
  await page.keyboard.press('Enter'); await page.waitForTimeout(300); // число: мс; Return — ничего
  expect(await windows(page)).toBe('unitcmd');
  await escape(page, how);
  await shot('unitcmd-escape');
  expect(await windows(page), 'Caravan Command Panel: Escape закрыл, окна выхода нет').toBe('');
  await leaveFs(page, how);
  await page.keyboard.press('Escape');
  await expect.poll(() => windows(page)).toBe('exit'); // контроль: без окон Escape — окно выхода
}

for (const [tag, web, how] of [['classic', false, 'plain'], ['web', true, 'plain'], ['web-fs-key', true, 'fs-key'], ['web-fs-browser', true, 'fs-browser']] as const) {
  test(`замечание 58 (${tag}): сведения о караване и переход каравана — Escape закрывает`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await toRealm(page, info, web);
    await humanPath(page, info, tag, how, UNIT_FB80);
    expect(errors).toEqual([]);
  });
}

test('замечание 58 (веб-режим, сохранение человека save02)', async ({ page }, info) => {
  test.skip(!existsSync(HUMAN_SAVE02), 'нет сохранения человека');
  await toRealm(page, info, true, HUMAN_SAVE02);
  await humanPath(page, info, 'h02', 'plain', UNIT_H02);
});

// Часть 2 — окна, где порт расходился с оригиналом (stages/89-escape-exit/out/research.md, «Найденные расхождения»): Storage Limit
// поверх Province Info — Escape закрывает оба; окно имени сохранения — Escape не закрывает; Diplomacy — Escape. И удержание
// Escape: каждый повтор keydown — ещё одно нажатие (как cKeyboard оригинала — там же, «Удержание Escape»).
type Hooks2 = { theo: { shell: { screen: string; saveName: string | null; realmPanels?: Record<string, unknown> } } };
const windows2 = (page: Page) => page.evaluate(() => {
  const s = (window as never as Hooks2).theo.shell, p = s.realmPanels ?? {};
  const out = ['info', 'storage', 'settings', 'diplomacy', 'exit'].filter(k => p[k] !== null && p[k] !== undefined && p[k] !== false);
  return [s.screen, ...out, ...(s.saveName !== null ? ['name'] : [])].join('+');
});
for (const [tag, web, how] of [['classic', false, 'plain'], ['web', true, 'plain'], ['web-fs-key', true, 'fs-key'], ['web-fs-browser', true, 'fs-browser']] as const) {
  test(`замечание 58, часть 2 (${tag}): Storage Limit поверх Province Info, Diplomacy, окно имени; удержание Escape`, async ({ page }, info) => {
    await toRealm(page, info, web);
    const province = async () => framePoint(page, await realmPoint(page, 421, 352)); // число: своя провинция 25 (frames_realm.py OWN)
    await page.keyboard.press('i');
    await click(page, await province());
    await expect.poll(() => windows2(page)).toBe('realm+info');
    await click(page, await picPt(page, 520, 14)); // число: кнопка Limit
    await expect.poll(() => windows2(page)).toBe('realm+info+storage');
    await page.screenshot({ path: info.outputPath(`${tag}-info-storage.png`) });
    await escape(page, how);
    expect(await windows2(page), 'Escape закрыл оба окна').toBe('realm');
    await leaveFs(page, how);
    await page.keyboard.press('d');
    await expect.poll(() => windows2(page)).toBe('realm+diplomacy');
    await escape(page, how);
    expect(await windows2(page)).toBe('realm');
    await leaveFs(page, how);
    // удержание: первое нажатие закрывает Settings, повтор — уже без окон — открывает окно выхода, следующий — закрывает его
    await page.keyboard.press('o');
    await expect.poll(() => windows2(page)).toBe('realm+settings');
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) { await page.keyboard.down('Escape'); await page.waitForTimeout(150); seen.push(await windows2(page)); } // число: нажатие и два повтора, мс
    await page.keyboard.up('Escape');
    expect(seen).toEqual(['realm', 'realm+exit', 'realm']);
    await page.keyboard.press('F5');
    await ready(page, 'save', 30_000);
    await click(page, await picPt(page, 400, 156 + 31 * 4)); // число: слот 5
    await expect.poll(() => windows2(page)).toBe('save+name');
    await escape(page, how);
    expect(await windows2(page), 'окно имени Escape не закрывает').toBe('save+name');
    await leaveFs(page, how);
    await click(page, await picPt(page, 430, 330)); // число: Cancel окна имени
    await expect.poll(() => windows2(page)).toBe('save');
    await page.keyboard.press('Escape');
    await ready(page, 'realm', 30_000);
  });
}
