// Этап 62, замечание 30 (stages/62-feedback-12/out/research-30.md): веб-режим (/play.html?web), окно 1920×1080 (кадр 1066×600) —
// меню, заставка Prophecy и брифинг М1 (свой фон экрана) — чёрные поля; Realm, Save и Load — камень; бока Save — те же, что у
// Realm (между его полосами и углами рамки), при переходе Realm ↔ Save не сдвигаются; стык фона Save с боками (мера seamStep на
// canvas) — не больше, чем у Realm на том же месте. /play.html?classic — кадр 800, полей нет, фон Save/Load — bg.raw в (0, 0).
// Проект `dev` (сервер VITE_PLAY_MODE=classic — режим задан адресом). Ожидания — по состоянию страницы, без пауз по часам.
import { expect as expect0, test, type Page } from '@playwright/test';
import { entered, fillShown, ready, settled } from './helpers/wait.ts';

const expect = expect0.configure({ timeout: 15_000 }); // число: мс
const W = 1066, cx = (W - 800) / 2; // число: кадр окна 1920×1080 (этап 53, design.md §1); половина добавки
const STONE = [120, 515] as const; // число: строки Realm без полос и углов рамки
const BTN = { exit: 0x53, save: 0x6c }; // число: x кнопок верхней полосы Realm (view/realm/realm.ts REALM_BUTTONS)
type Theo = { theo: Record<string, unknown> };

async function pt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function move(page: Page, x: number, y: number) { const p = await pt(page, x, y); await page.mouse.move(p.x, p.y); }
async function clickAt(page: Page, x: number, y: number) { await move(page, x, y); await page.mouse.down(); await page.mouse.up(); }
/** Пиксели RGB вне картинки 800 строк [y0, y1) canvas — строкой (сравнение экранов). */
const outside = (page: Page, y0 = 0, y1 = 600): Promise<string> => page.locator('#screen').evaluate((c, [a, b, y0, y1]) => { // число: высота кадра
  const cv = c as HTMLCanvasElement, d = cv.getContext('2d')!.getImageData(0, y0, cv.width, y1 - y0).data; let h = 0;
  for (let y = 0; y < y1 - y0; y++) for (let x = 0; x < cv.width; x++) if (x < a || x >= b) { const i = (y * cv.width + x) * 4; h = Math.imul(h ^ (d[i] << 16 | d[i + 1] << 8 | d[i + 2]), 16777619) >>> 0; } // число: RGBA; FNV
  return String(h);
}, [cx, cx + 800, y0, y1]); // число: картинка 800
/** Доля не чёрных пикселей вне картинки 800. */
const litOutside = (page: Page): Promise<number> => page.locator('#screen').evaluate((c, [a, b]) => {
  const cv = c as HTMLCanvasElement, d = cv.getContext('2d')!.getImageData(0, 0, cv.width, 600).data; // число: высота кадра
  let n = 0, all = 0;
  for (let y = 0; y < 600; y += 5) for (let x = 0; x < cv.width; x++) if (x < a || x >= b) { all++; const i = (y * cv.width + x) * 4; if (d[i] | d[i + 1] | d[i + 2]) n++; } // число: шаг строк; RGBA
  return n / all;
}, [cx, cx + 800]); // число: картинка 800
/** Мера стыка на canvas (как seamStep, view/realm/wide.ts): средняя по строкам |яркость k столбцов левее x − k правее|. */
const seam = (page: Page, x: number, k = 8) => page.locator('#screen').evaluate((c, [x, y0, y1, k]) => { // число: столбцов
  const cv = c as HTMLCanvasElement, d = cv.getContext('2d')!.getImageData(0, 0, cv.width, 600).data; // число: высота кадра
  const L = (xx: number, y: number) => { const i = (y * cv.width + xx) * 4; return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; }; // число: RGBA, BT.601
  let s = 0;
  for (let y = y0; y < y1; y++) { let a = 0, b = 0; for (let i = 0; i < k; i++) { a += L(x - 1 - i, y); b += L(x + i, y); } s += Math.abs(a - b) / k; }
  return s / (y1 - y0);
}, [x, STONE[0], STONE[1], k]);

test('веб: камень по бокам — только Realm, Save, Load; меню, заставка, брифинг — чёрные поля; стык Save не хуже Realm', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: 1920, height: 1080 }); // число: окно
  await page.goto('/play.html?mute&web');
  await ready(page, 'menu');
  await expect(page.locator('#state')).toHaveAttribute('data-frame-w', String(W));
  await expect.poll(() => page.evaluate(() => ((window as never as Theo).theo.quiltStats as { wallMs: number }).wallMs), { timeout: 60_000 }).toBeGreaterThan(0); // камень собран
  await move(page, cx + 600, 580); await fillShown(page); // число: курсор в картинке
  expect(await litOutside(page), 'меню').toBe(0);

  await clickAt(page, cx + 60, 261); await ready(page, 'intro'); // число: Prophecy
  await move(page, cx + 600, 300); await fillShown(page); // число: курсор в картинке
  expect(await litOutside(page), 'заставка Prophecy').toBe(0);

  await clickAt(page, cx + 464, 537); await ready(page, 'game'); // число: Ok заставки
  await entered(page, 25); // число: провинция 25
  await move(page, W >> 1, 300);
  await page.keyboard.press('Escape');
  await ready(page, 'realm', 60_000);
  await settled(page);
  await move(page, cx + 400, 300); await fillShown(page); // число: середина карты
  const realmStone = await outside(page, ...STONE), realmSeam = [await seam(page, cx), await seam(page, cx + 800)]; // число: картинка 800

  for (let i = 0; i < 2; i++) { // Realm ↔ Save дважды: бока на месте
    await clickAt(page, BTN.save + 10, 14); await ready(page, 'save'); // число: кнопка Save
    await move(page, cx + 400, 560); await fillShown(page); // число: курсор в картинке
    expect(await litOutside(page), 'Save').toBeGreaterThan(0.99); // число: камень на всю высоту
    expect(await outside(page, ...STONE), 'бока Save = бока Realm').toBe(realmStone);
    const s = [await seam(page, cx), await seam(page, cx + 800)]; // число: картинка 800
    for (const j of [0, 1]) expect(s[j], `стык Save ${j ? 'справа' : 'слева'} (Realm ${realmSeam[j].toFixed(2)})`).toBeLessThanOrEqual(realmSeam[j] * 1.05 + 0.5); // число: запас на округление
    await page.keyboard.press('Escape'); await ready(page, 'realm');
    await fillShown(page);
    expect(await outside(page, ...STONE), 'бока Realm после Save').toBe(realmStone);
  }
  await clickAt(page, BTN.save + 10, 14); await ready(page, 'save'); // число: кнопка Save
  await move(page, cx + 400, 560); await fillShown(page); // число: курсор в картинке
  const save = await outside(page);
  await page.keyboard.press('Escape'); await ready(page, 'realm');

  await clickAt(page, BTN.exit + 10, 14); // число: кнопка Exit
  await expect.poll(() => page.evaluate(() => !!((window as never as Theo).theo.shell as { realmPanels?: { exit?: unknown } }).realmPanels?.exit)).toBe(true);
  await page.keyboard.press('Enter'); await ready(page, 'menu');
  await clickAt(page, cx + 60, 291); await ready(page, 'load'); // число: Load
  await move(page, cx + 400, 560); await fillShown(page); // число: курсор в картинке
  expect(await outside(page), 'Load — те же бока, что Save').toBe(save);
  await page.keyboard.press('Escape'); await ready(page, 'menu');

  // брифинг М1: состояние каталога mw-m1-eve (канун брифинга), сутки пущены — окно миссии во весь экран
  await page.evaluate(async () => {
    const t = (window as never as Theo).theo as never as { files: { read(p: string): Promise<Uint8Array> }; startGame(b: Uint8Array): void; settled(): Promise<void>; shell: Record<string, unknown>; game: { runner: { send(c: unknown): void } } };
    const imp = (p: string) => import(/* @vite-ignore */ p);
    const { MISSION_WINDOW_STATES } = await imp('/states/built/mission-windows.ts'), core = await imp('/src/core/index.ts');
    const st = MISSION_WINDOW_STATES.find((x: { id: string }) => x.id === 'mw-m1-eve').build(core.loadGame(await t.files.read('data/campaign/init.dat')));
    t.startGame(core.saveGame(st)); await t.settled();
    t.shell = { ...t.shell, screen: 'realm' }; t.game.runner.send({ type: 'resume' });
  });
  await page.waitForFunction(() => !!((window as never as Theo).theo.missionWins as { info?: unknown }).info, null, { timeout: 120_000 });
  await move(page, cx + 400, 590); await fillShown(page); // число: курсор внизу картинки
  expect(await litOutside(page), 'брифинг М1').toBe(0);
  expect(errors).toEqual([]);
});

test('классика: кадр 800×600, полей нет, фон Load — bg.raw в (0, 0) как у оригинала', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 }); // число: окно
  await page.goto('/play.html?mute&classic');
  await ready(page, 'menu');
  expect(await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width)).toBe(800); // число: кадр оригинала
  await expect(page.locator('#sel-realmfill')).toHaveCount(0);
  await clickAt(page, 60, 291); await ready(page, 'load'); // число: Load
  const same = await page.evaluate(() => {
    const t = (window as never as Theo).theo as never as { render(): { width: number; px: Uint16Array }; res: { image(p: string): { pal: Uint16Array; pixels: Uint8Array } } };
    const f = t.render(), bg = t.res.image('data/save/bg.raw');
    return f.width === 800 && [[3, 10], [50, 300], [790, 590]].every(([x, y]) => f.px[y * 800 + x] === bg.pal[bg.pixels[y * 800 + x]]); // число: точки вне окна
  });
  expect(same).toBe(true);
});
