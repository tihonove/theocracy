// Этап 53, кусок 2 — широкая провинция вводом на /play.html (stages/53-wide-screen/out/design.md §2–3, §8–9): окно 1920×1080 →
// кадр 1066×600; в провинции выделение рамкой и приказ в добавленной области (x > 800), кнопка полосы и боковой панели у правого
// края, прокрутка у правого края (столбец W − 1, не 799), смена размера окна в провинции (центр окна карты держится).
// Запуск: npx playwright test -c playwright.wide53.config.ts wide-province
import { expect, test, type Page } from '@playwright/test';

type Pt = { x: number; y: number };
interface Prov { view: Pt; fw?: number; panel: boolean; selectedMen: number[]; viewId: number; panels?: { placing: number | null } }
const shell = (page: Page) => page.evaluate(() => (window as never as { __theo: { shell(): { screen: string; prov: Prov | null } } }).__theo.shell());
const prov = async (page: Page) => (await shell(page)).prov!;
const commands = (page: Page) => page.evaluate(() => (window as never as { __theo: { log(): string[] } }).__theo.log().filter(t => t === 'command').length);
const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);

/** Точка логического кадра (W×600) → точка страницы. */
async function pt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function move(page: Page, x: number, y: number) { const p = await pt(page, x, y); await page.mouse.move(p.x, p.y); }
/** Щелчок по точке кадра; `center` — точка картинки 800×600 (сдвиг к центру). */
async function clickAt(page: Page, x: number, y: number, o: { center?: boolean; button?: 'left' | 'right' } = {}) {
  const w = await canvasW(page);
  await move(page, o.center ? x + (w - 800) / 2 : x, y); await page.waitForTimeout(150); // число: картинка 800 по центру; мс
  await page.mouse.down({ button: o.button ?? 'left' }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button: o.button ?? 'left' }); await page.waitForTimeout(250); // число: мс
}

test('1920×1080: провинция во всю ширину — рамка и приказ справа от 800, кнопки у правого края, край прокрутки W − 1, смена размера', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 }); // число: окно
  await page.goto('/play.html?mute&web');
  const st = page.locator('#state');
  await expect(st).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await expect(st).toHaveAttribute('data-frame-w', '1066'); // число: design.md §1
  await clickAt(page, 60, 261, { center: true }); // Prophecy
  await expect(st).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537, { center: true }); // Ok заставки
  await expect(st).toHaveAttribute('data-screen', 'game');
  await expect.poll(async () => (await shell(page)).prov?.fw, { timeout: 60_000 }).toBe(1066); // число: камера провинции — ширина кадра
  await move(page, 533, 300); // число: середина кадра
  await page.waitForTimeout(300); // число: мс

  // камера влево: люди у храма уезжают в добавленную область (x > 800)
  const v0 = (await prov(page)).view;
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(600); await page.keyboard.up('ArrowLeft'); // число: мс
  await page.waitForTimeout(600); // число: затухание, мс
  const v1 = (await prov(page)).view;
  expect(v1.x).toBeLessThan(v0.x - 250); // число: пикс. — люди сдвинулись вправо
  // рамка выделения целиком справа от 800
  const a = await pt(page, 805, 120), b = await pt(page, 1060, 560); // число: углы рамки
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(100); // число: мс
  await page.mouse.down(); await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 5 }); await page.mouse.move(b.x, b.y, { steps: 5 }); // число: шаги протяжки
  await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(400); // число: мс
  const sel = (await prov(page)).selectedMen;
  expect(sel.length).toBeGreaterThan(0);
  // приказ правой кнопкой справа от 800
  const n0 = await commands(page);
  await clickAt(page, 1000, 300, { button: 'right' }); // число: точка приказа
  await expect.poll(() => commands(page)).toBeGreaterThan(n0);

  // кнопка sp правой части верхней полосы (0x26f + dx): панель выезжает
  expect((await prov(page)).panel).toBe(false);
  await clickAt(page, 0x26f + 266 + 8, 10); // число: кнопка sp, dx = 1066 − 800
  await expect.poll(async () => (await prov(page)).panel).toBe(true);
  // B — панель построек; кнопка постройки в правом столбце сетки (классика (750, 40) 44×39 → +dx) у правого края
  await page.keyboard.press('b'); await page.waitForTimeout(1200); // число: выезд, мс
  expect((await prov(page)).panels?.placing ?? null).toBeNull();
  await clickAt(page, 772 + 266, 59); // число: центр кнопки + dx
  await expect.poll(async () => (await prov(page)).panels?.placing ?? null).not.toBeNull();
  await clickAt(page, 850, 300, { button: 'right' }); // число: снять постройку из руки — карта справа от 800 (панель с 906)
  await expect.poll(async () => (await prov(page)).panels?.placing ?? null).toBeNull();

  // край прокрутки: 799 — нет, W − 1 — вправо
  await move(page, 533, 300); await page.waitForTimeout(600); // число: середина; затухание
  let v = (await prov(page)).view;
  await move(page, 799, 300); await page.waitForTimeout(500); // число: бывший край; мс
  expect((await prov(page)).view.x).toBe(v.x);
  await move(page, 1065, 300); await page.waitForTimeout(500); // число: W − 1; мс
  expect((await prov(page)).view.x).toBeGreaterThan(v.x + 50); // число: пикс.
  await move(page, 533, 300); await page.waitForTimeout(600); // число: мс

  // смена размера окна в провинции: W 1422, центр окна карты на месте (view.x − (1422 − 1066)/2), игра та же
  v = (await prov(page)).view;
  const day = await page.evaluate(() => (window as never as { __theo: { day(): number } }).__theo.day());
  await page.setViewportSize({ width: 2560, height: 1080 }); // число: окно
  await expect(st).toHaveAttribute('data-frame-w', '1422'); // число: W
  await expect.poll(async () => (await prov(page)).fw).toBe(1422); // число: то же
  const p = await prov(page);
  expect(p.view).toEqual({ x: v.x - 178, y: v.y }); // число: (1422 − 1066) / 2
  expect(p.selectedMen).toEqual(sel);
  expect(await page.evaluate(() => (window as never as { __theo: { day(): number } }).__theo.day())).toBeGreaterThanOrEqual(day);
  await expect(st).toHaveAttribute('data-screen', 'game');
});
