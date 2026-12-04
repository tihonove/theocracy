// Этап 53, кусок 1 — вводом на /play.html (stages/53-wide-screen/out/design.md §1, §5): веб-режим — кадр W×600 на всю высоту
// окна (W = frameFit окна, src/app/web-mode.ts), смена размера окна — пересчёт без перезагрузки; экраны 800×600 по центру:
// щелчки по картинке — туда же, что в классике, по заполнителю — ничего; `?classic` — страница и кадр как до этапа.
// Запуск: npx playwright test -c playwright.wide53.config.ts
import { expect, test, type Page } from '@playwright/test';

type Frame = { w: number; k: number };
const frameOf = (page: Page) => page.evaluate(() => (window as never as { __theo: { frame(): Frame } }).__theo.frame());
const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);

/** Точка логического кадра (W×600) → точка страницы. */
async function pt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
/** Щелчок по точке картинки 800×600 (сдвиг на центр широкого кадра) или по точке кадра (raw). */
async function clickAt(page: Page, x: number, y: number, raw = false) {
  const w = await canvasW(page), p = await pt(page, raw ? x : x + (w - 800) / 2, y); // число: картинка 800 по центру
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(250);
}
async function open(page: Page, q: string) {
  await page.goto(`/play.html?mute&${q}`);
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
}

test('веб: 1280×720 → W 1066 на всю высоту; заполнитель не щёлкается; Prophecy; 2560×1080 → 1422 без перезагрузки', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 }); // число: окно
  await open(page, 'web');
  const st = page.locator('#state');
  await expect(st).toHaveAttribute('data-mode', 'web');
  await expect(st).toHaveAttribute('data-frame-w', '1066'); // число: design.md §1
  expect(await canvasW(page)).toBe(1066); // число: то же
  expect(await frameOf(page)).toEqual({ w: 1066, k: 1.2 }); // число: то же
  let b = (await page.locator('#screen').boundingBox())!;
  expect(b.height).toBeCloseTo(720, 0); // число: вся высота окна
  expect(b.width).toBeCloseTo(1279.2, 0); // число: 1066 · 1,2
  expect(b.y).toBeCloseTo(0, 0);
  await page.evaluate(() => { (window as never as { __same: boolean }).__same = true; }); // метка: страница не перезагружалась
  // заполнитель слева и справа на строке Prophecy — ничего (нажатие отброшено)
  await clickAt(page, 20, 261, true); // число: заполнитель слева
  await clickAt(page, 1050, 261, true); // число: заполнитель справа
  await expect(st).toHaveAttribute('data-screen', 'menu');
  await clickAt(page, 60, 261); // Prophecy (точка картинки — как в классике)
  await expect(st).toHaveAttribute('data-screen', 'intro');
  // окно шире: пересчёт без перезагрузки, экран тот же
  await page.setViewportSize({ width: 2560, height: 1080 }); // число: 21:9
  await expect(st).toHaveAttribute('data-frame-w', '1422'); // число: design.md §1
  expect(await canvasW(page)).toBe(1422); // число: то же
  expect(await frameOf(page)).toEqual({ w: 1422, k: 1.8 }); // число: то же
  b = (await page.locator('#screen').boundingBox())!;
  expect(b.height).toBeCloseTo(1080, 0); // число: вся высота
  expect(await page.evaluate(() => (window as never as { __same?: boolean }).__same)).toBe(true);
  await expect(st).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok заставки → провинция
  await expect(st).toHaveAttribute('data-screen', 'game');
  // подписи под кадром — ниже первого экрана
  const p = (await page.locator('#state').boundingBox())!;
  expect(p.y).toBeGreaterThanOrEqual(1080); // число: высота окна
  // квадратное окно: W 800, кадр по ширине, полосы сверху и снизу (кадр по центру высоты окна)
  await page.setViewportSize({ width: 1000, height: 1000 }); // число: окно
  await expect(st).toHaveAttribute('data-frame-w', '800'); // число: нижняя граница W
  expect(await canvasW(page)).toBe(800); // число: то же
  b = (await page.locator('#screen').boundingBox())!;
  expect([b.width, b.height]).toEqual([1000, 750]); // число: k 1,25
  expect(b.y).toBeCloseTo(125, 0); // число: (1000 − 750) / 2
  // точка мыши — по самому canvas (не по блоку #game во всю высоту окна): точка кадра та же
  // (точка не в середине высоты: по #game середина совпала бы — 500 · 600 / 1000 = 300)
  const q = await pt(page, 400, 100); // число: точка кадра
  await page.mouse.move(q.x, q.y); await page.waitForTimeout(150); // число: мс
  expect(await page.evaluate(() => (window as never as { theo: { rawPointer(): { x: number; y: number } } }).theo.rawPointer())).toEqual({ x: 400, y: 100 }); // число: то же; по #game было бы y 150
  // сверхширокое окно 32:9: W 1440 (предел), кадр по центру ширины, полосы по бокам
  await page.setViewportSize({ width: 3840, height: 1080 }); // число: окно
  await expect(st).toHaveAttribute('data-frame-w', '1440'); // число: предел W
  b = (await page.locator('#screen').boundingBox())!;
  expect(b.width).toBeCloseTo(2592, 0); // число: 1440 · 1,8
  expect(b.x).toBeCloseTo(624, 0); // число: (3840 − 2592) / 2
  await expect(st).toHaveAttribute('data-screen', 'game');
});

test('?classic — кадр 800×600, страница как до этапа', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 }); // число: окно
  await open(page, 'classic');
  const st = page.locator('#state');
  await expect(st).toHaveAttribute('data-mode', 'classic');
  await expect(st).toHaveAttribute('data-frame-w', '800'); // число: кадр оригинала
  expect(await canvasW(page)).toBe(800); // число: то же
  const b = (await page.locator('#screen').boundingBox())!;
  expect([b.width, b.height]).toEqual([800, 600]); // число: CSS прежний
  // раскладка до этапа: отступ #wrap 8 пикс., canvas сразу под полосой файлов (#game в классике — без своего CSS)
  const boot = (await page.locator('#boot').boundingBox())!;
  expect(boot.y).toBe(8); // число: padding #wrap
  expect(b.y).toBeCloseTo(boot.y + boot.height, 1);
  await page.setViewportSize({ width: 1920, height: 1080 }); // число: окно больше — ничего не меняется
  await page.waitForTimeout(300); // число: мс
  expect(await canvasW(page)).toBe(800); // число: то же
  await clickAt(page, 60, 261); // Prophecy
  await expect(st).toHaveAttribute('data-screen', 'intro');
  // заход 2 (валидатор, V53-6/27): кнопок страницы нет; Alt+Enter — игре (как до этапа), полный экран не включается
  await expect(page.locator('#page-buttons')).toBeHidden();
  await expect(page.locator('#btn-fs')).toBeHidden();
  await expect(page.locator('#btn-lock')).toBeHidden();
  expect(await page.evaluate(() => document.body.className)).toBe('classic');
  await page.evaluate(() => {
    const w = window as never as { theo: { input(e: { kind: string; code?: number }): void }; __in: { kind: string; code?: number }[] };
    const o = w.theo.input.bind(w.theo); w.__in = [];
    w.theo.input = e => { w.__in.push(e); o(e); };
  });
  await page.keyboard.press('Alt+Enter');
  await page.waitForTimeout(300); // число: мс
  const keys = await page.evaluate(() => (window as never as { __in: { kind: string; code?: number }[] }).__in.filter(e => e.kind === 'key' || e.kind === 'keyup'));
  expect(keys.filter(e => e.code === 0x48).map(e => e.kind)).toEqual(['key', 'keyup']); // число: eKeyCode Enter — игре
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
});

// заход 2 (валидатор, V53-29): ширина окна — клиентская область без полосы прокрутки (documentElement.clientWidth), высота —
// innerHeight. В headless полосы прокрутки скрыты (clientWidth = innerWidth), поэтому полосу изображает подмена clientWidth:
// кадр считается по ней и не вылезает за видимую область.
test('веб: ширина окна — без вертикальной полосы прокрутки (documentElement.clientWidth)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 }); // число: окно
  await open(page, 'web');
  const st = page.locator('#state');
  await expect(st).toHaveAttribute('data-frame-w', '1066'); // число: design.md §1
  expect(await page.evaluate(() => document.body.className)).toBe('web');
  await expect(page.locator('#page-buttons')).toBeVisible();
  await page.evaluate(() => {
    const d = document.documentElement;
    Object.defineProperty(d, 'clientWidth', { configurable: true, get: () => 1100 }); // число: окно 1280 минус «полоса» 180
    Object.defineProperty(d, 'clientHeight', { configurable: true, get: () => 500 }); // число: высоту берём не отсюда (innerHeight)
    window.dispatchEvent(new Event('resize'));
  });
  await expect(st).toHaveAttribute('data-frame-w', '916'); // число: чётное ⌊600 · 1100 / 720⌋
  expect(await frameOf(page)).toEqual({ w: 916, k: 1.2 }); // число: k = 720 / 600
  const b = (await page.locator('#screen').boundingBox())!;
  expect(b.width).toBeLessThanOrEqual(1100); // число: видимая ширина
  expect(b.height).toBeCloseTo(720, 0); // число: вся высота окна
  await page.evaluate(() => {
    const d = document.documentElement as never as Record<string, unknown>;
    delete d.clientWidth; delete d.clientHeight;
    window.dispatchEvent(new Event('resize'));
  });
  await expect(st).toHaveAttribute('data-frame-w', '1066'); // число: снова всё окно
});
