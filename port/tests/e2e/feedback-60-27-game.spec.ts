// Этап 60, замечание 27 (stages/60-feedback-11/out/research.md, «27»): веб-режим — фон вне картинки 800×600 на всех экранах
// тот же, что у широкого Realm (камень), и привязан к окну одинаково: при переходах меню → заставка Prophecy → Realm → Save →
// Realm → меню → Load пиксели вне картинки совпадают (у Realm — между его полосами и углами рамки, строки 120…515). Фон Save
// (bg.raw) — на месте камня Realm. ?realmfill=black — чёрные поля везде; /play.html?classic — кадр 800, полей нет (как было).
// Окно 1280×720 → кадр 1066×600. Проект `dev` playwright.config.ts (сервер VITE_PLAY_MODE=classic — веб-режим задан адресом).
// Снимки — THEO_WORK/60-feedback-11/e2e/ (не в git). Ожидания — по состоянию страницы, без пауз по часам.
// Этап 62 (замечание 30, stages/62-feedback-12/out/research-30.md) — спек обновлён: камень вне картинки только у Realm, Save и
// Load; меню и заставка Prophecy — чёрные поля (свой фон экрана). Эталон боков — Save (было — меню).
import { expect as expect0, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { entered, fillShown, ready, settled } from './helpers/wait.ts';

const expect = expect0.configure({ timeout: 15_000 }); // число: мс
const SHOTS = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '60-feedback-11', 'e2e');
const W = 1066, cx = (W - 800) / 2; // число: кадр окна 1280×720 (этап 53, design.md §1); половина добавки
const STONE = [120, 515] as const; // число: строки Realm без полос и углов рамки f1 (до ~110) и d1 (с 521)
const BTN = { exit: 0x53, save: 0x6c }; // число: x кнопок верхней полосы Realm (view/realm/realm.ts REALM_BUTTONS)
const app = <T>(page: Page, expr: string) => page.evaluate(e => (new Function('t', `return ${e}`))((window as never as { theo: unknown }).theo), expr) as Promise<T>;

async function pt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function move(page: Page, x: number, y: number) { const p = await pt(page, x, y); await page.mouse.move(p.x, p.y); }
async function clickAt(page: Page, x: number, y: number) { await move(page, x, y); await page.mouse.down(); await page.mouse.up(); }
/** sha256 RGB пикселей вне картинки 800 (оба бока) строк [y0, y1) canvas — в странице. */
const outside = (page: Page, y0 = 0, y1 = 600): Promise<string> => page.locator('#screen').evaluate(async (c, [a, b, y0, y1]) => { // число: высота кадра
  const cv = c as HTMLCanvasElement, d = cv.getContext('2d')!.getImageData(0, y0, cv.width, y1 - y0).data, out: number[] = [];
  for (let y = 0; y < y1 - y0; y++) for (let x = 0; x < cv.width; x++) if (x < a || x >= b) { const i = (y * cv.width + x) * 4; out.push(d[i], d[i + 1], d[i + 2]); } // число: RGBA
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(out)))].map(x => x.toString(16).padStart(2, '0')).join('');
}, [cx, cx + 800, y0, y1]); // число: картинка 800
/** Доля не чёрных пикселей вне картинки 800 (строки через 7). */
const litOutside = (page: Page): Promise<number> => page.locator('#screen').evaluate((c, [a, b]) => {
  const cv = c as HTMLCanvasElement, d = cv.getContext('2d')!.getImageData(0, 0, cv.width, 600).data; // число: высота кадра
  let n = 0, all = 0;
  for (let y = 0; y < 600; y += 7) for (let x = 0; x < cv.width; x++) if (x < a || x >= b) { all++; const i = (y * cv.width + x) * 4; if (d[i] | d[i + 1] | d[i + 2]) n++; } // число: шаг строк; RGBA
  return n / all;
}, [cx, cx + 800]); // число: картинка 800
const shot = async (page: Page, name: string) => { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `${name}.png`) }); };

test('веб: камень вне картинки 800 — один и тот же на Realm, Save, Load; меню и заставка — чёрные поля', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: 1280, height: 720 }); // число: окно
  await page.goto('/play.html?mute&web');
  await ready(page, 'menu');
  await expect(page.locator('#state')).toHaveAttribute('data-frame-w', String(W));
  await expect.poll(() => app<number>(page, 't.quiltStats.wallMs'), { timeout: 60_000 }).toBeGreaterThan(0); // камень собран
  await move(page, cx + 600, 580); // число: курсор в картинке, в стороне от пунктов
  await fillShown(page);
  expect(await litOutside(page)).toBe(0); // этап 62: меню — свой фон, чёрные поля
  await shot(page, 'menu');

  await clickAt(page, cx + 60, 261); await ready(page, 'intro'); // число: Prophecy
  await move(page, cx + 600, 300); // число: курсор в картинке
  await fillShown(page);
  expect(await litOutside(page)).toBe(0); // этап 62: заставка — свой фон, чёрные поля
  await shot(page, 'intro');

  await clickAt(page, cx + 464, 537); await ready(page, 'game'); // число: Ok заставки
  await entered(page, 25); // число: провинция 25
  await move(page, W >> 1, 300);
  await page.keyboard.press('Escape');
  await ready(page, 'realm', 30_000);
  await settled(page);
  await move(page, cx + 400, 300); // число: середина карты
  await fillShown(page);
  const realmStone = await outside(page, ...STONE);
  await shot(page, 'realm');

  await clickAt(page, BTN.save + 10, 14); await ready(page, 'save'); // число: кнопка Save (левее разреза полосы — на месте)
  await move(page, cx + 400, 560); // число: курсор в картинке
  await expect.poll(() => litOutside(page)).toBeGreaterThan(0.99); // число: бока Save — камень на всю высоту
  const save = await outside(page);
  expect(await outside(page, ...STONE)).toBe(realmStone);
  await shot(page, 'save');
  await page.keyboard.press('Escape'); await ready(page, 'realm');
  await expect.poll(() => outside(page, ...STONE)).toBe(realmStone);

  await clickAt(page, BTN.exit + 10, 14); // число: кнопка Exit
  await expect.poll(() => app<boolean>(page, '!!t.shell.realmPanels?.exit')).toBe(true);
  await page.keyboard.press('Enter'); await ready(page, 'menu');
  await clickAt(page, cx + 60, 291); await ready(page, 'load'); // число: Load
  await move(page, cx + 400, 560); // число: курсор в картинке
  await expect.poll(() => outside(page)).toBe(save);
  await shot(page, 'load');

  // выключатель black — чёрные поля на всех экранах
  await page.selectOption('#sel-realmfill', 'black');
  await expect.poll(() => litOutside(page)).toBe(0);
  await page.keyboard.press('Escape'); await ready(page, 'menu');
  await expect.poll(() => litOutside(page)).toBe(0);
  expect(errors).toEqual([]);
});

test('классика: кадр 800×600, полей и камня нет — как было', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 }); // число: окно
  await page.goto('/play.html?mute&classic');
  await ready(page, 'menu');
  expect(await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width)).toBe(800); // число: кадр оригинала
  await expect(page.locator('#sel-realmfill')).toHaveCount(0);
  expect(await app<number>(page, 't.frameWidth()')).toBe(800); // число: то же
});
