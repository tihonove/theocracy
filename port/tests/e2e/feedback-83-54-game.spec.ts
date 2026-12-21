// Этап 83, замечание 54: «когда добавляешь юнитов или удаляешь их в группу, они как будто 2 раза кликаются, я звук слышу».
// Путь человека на /play.html (мышь): Prophecy → Ok → провинция 25 → рамка по воинам слева от храма (как march.txt эталона) →
// пробел (боковая панель с выделенными) → щелчок по «−» первой касты, удержание, щелчок по значку второй касты → Stop.
// У оригинала «−» (cVOManIcon) и значок касты (cVOManPic) — кнопки без сервера звука: щелчок даёт ОДИН button1 — команду
// выбора на сервере игры (srv 1) ✅ эталон f83-54-drop-1. До правки порт давал второй — звук нажатия на сервере интерфейса (srv 0).
// Контроль: Stop (FUN_080c6dc0, SetSoundSrv) — звук нажатия на srv 0 есть. Классика и веб (широкая провинция, панель справа).
// node-двойник — tests/feedback-83-54.test.ts.
import { expect, test, type Page } from '@playwright/test';
import { entered, ready, slid, untilFrames } from './helpers/wait.ts';

const WEB_WINDOW = { width: 1280, height: 720 }; // число: окно веб-режима (кадр 1066 × 600)
const DROP = { x: 690, y: 281 }, CASTE2 = { x: 720, y: 240 }, STOP = { x: 668, y: 551 }; // число: панель людей (men.ts): «−» 1-й касты, значок 2-й, Stop
const BUTTON1 = /ev=play srv=(\d) .*file=data\/sounds\/events\/button1\.wav/;

const soundLog = (page: Page): Promise<string[]> => page.evaluate(() => (window as never as { __theo: { soundLog(): string[] } }).__theo.soundLog());
const look = (page: Page) => page.evaluate(() => {
  const t = (window as never as { theo: { shell: { screen: string; prov: { panel: boolean; selectedMen: number[] } | null } } }).theo;
  return { screen: t.shell.screen, panel: t.shell.prov?.panel ?? false, sel: t.shell.prov?.selectedMen.length ?? 0 };
});
/** Точка кадра (x — от левого края кадра ширины canvas) → точка страницы. */
async function frame(page: Page, x: number, y: number) {
  const c = page.locator('#screen'), b = (await c.boundingBox())!, w = await c.evaluate(e => (e as HTMLCanvasElement).width);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
/** Точка картинки 800 по центру кадра (меню) / у правого края (панель широкой провинции) / как есть (карта). */
const canvasW = (page: Page) => page.locator('#screen').evaluate(e => (e as HTMLCanvasElement).width);
const centered = async (page: Page, x: number, y: number) => frame(page, x + ((await canvasW(page)) - 800) / 2, y); // число: картинка 800
const right = async (page: Page, x: number, y: number) => frame(page, x + (await canvasW(page)) - 800, y); // число: то же

/** button1 по серверам: [интерфейс (0), игра (1)] среди строк журнала с `from`. */
const count = async (page: Page, from: number) => {
  const ls = (await soundLog(page)).slice(from).map(l => BUTTON1.exec(l)).filter(m => m !== null);
  return [ls.filter(m => m![1] === '0').length, ls.filter(m => m![1] === '1').length];
};
async function pressAt(page: Page, p: { x: number; y: number }, holdMs: number): Promise<void> {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(250); // число: мс
  await page.mouse.down(); await page.waitForTimeout(holdMs);
  await page.mouse.up();
  await untilFrames(page, 6); // число: кадров провинции — команда выбора исполняется в ближайший кадр
}

async function run(page: Page, url: string, mode: 'classic' | 'web'): Promise<void> {
  await page.goto(url);
  await ready(page, 'menu');
  await expect(page.locator('#state')).toHaveAttribute('data-mode', mode);
  const pr = await centered(page, 60, 261); // число: Prophecy
  await page.mouse.move(pr.x, pr.y); await page.waitForTimeout(150); // число: мс — фокус кнопки ставит кадр (cVOAButton, событие 0x40)
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up();
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'intro');
  await page.keyboard.press('Enter'); // Ok заставки → провинция 25
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  await entered(page, 25); // число: провинция 25
  await untilFrames(page, 24); // число: кадров — звуки входа
  // рамка левой кнопкой по воинам слева от храма — как stages/0-oracle/out/scenarios/march.txt
  const pts = [[25, 185], [100, 250], [200, 320], [310, 375]] as const; // число: точки рамки
  const a = await frame(page, pts[0][0], pts[0][1]);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(300); // число: мс
  await page.mouse.down(); await page.waitForTimeout(200); // число: мс
  for (const [x, y] of pts.slice(1)) { const q = await frame(page, x, y); await page.mouse.move(q.x, q.y); await page.waitForTimeout(200); } // число: мс
  await page.mouse.up(); await untilFrames(page, 6); // число: кадров
  expect((await look(page)).sel).toBeGreaterThan(5); // число: выделено несколько воинов
  await page.keyboard.press(' '); // sp — боковая панель
  await slid(page);
  expect((await look(page)).panel).toBe(true);

  let from = (await soundLog(page)).length, n0 = (await look(page)).sel;
  await pressAt(page, await right(page, DROP.x, DROP.y), 50); // число: мс — щелчок
  expect((await look(page)).sel).toBe(n0 - 1);
  expect(await count(page, from), '«−» касты: [srv 0, srv 1]').toEqual([0, 1]); // до правки — [1, 1]: «два раза кликаются»

  from = (await soundLog(page)).length; n0 = (await look(page)).sel;
  await pressAt(page, await right(page, DROP.x, DROP.y), 1000); // число: мс — удержание (повтор cVOManIcon по кадрам)
  const k = n0 - (await look(page)).sel;
  expect(k).toBeGreaterThan(1);
  expect(await count(page, from), 'удержание: звук на каждый повтор, только выбор').toEqual([0, k]);

  from = (await soundLog(page)).length; n0 = (await look(page)).sel;
  await pressAt(page, await right(page, CASTE2.x, CASTE2.y), 50); // число: мс
  expect((await look(page)).sel).toBeLessThan(n0);
  expect(await count(page, from), 'значок касты').toEqual([0, 1]);

  from = (await soundLog(page)).length;
  await pressAt(page, await right(page, STOP.x, STOP.y), 50); // число: мс
  expect((await count(page, from))[0], 'Stop — звук нажатия есть').toBe(1);
}

test('классика (/play.html?classic): «−» касты и значок касты — один щелчок, один звук', async ({ page }) => {
  await run(page, '/play.html?classic', 'classic');
});

test('веб (/play.html?web, окно 1280×720): то же', async ({ page }) => {
  await page.setViewportSize(WEB_WINDOW);
  await run(page, '/play.html?web', 'web');
});
