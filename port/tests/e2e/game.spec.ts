// Страница игры (этап 6): play.html на дев-сервере. Меню видно и совпадает с кадром menu эталона (sha256 пикселей,
// stages/0-oracle/out/refs.sha256), клик Prophecy → заставка, Back → меню, Prophecy → Ok → экран игры (провинция 25);
// остальные пункты не реагируют. Виды «стартовый экран» и «заставка Prophecy» лаборатории открываются.
import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const refs = readFileSync(fileURLToPath(new URL('../../../stages/0-oracle/out/refs.sha256', import.meta.url)), 'utf8');
const MENU_SHA = /^([0-9a-f]{64}) menu$/m.exec(refs)![1];

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}

/** sha256 пикселей canvas (RGB888 построчно, как refs.sha256 этапа 0). */
async function canvasSha(page: Page, sel: string): Promise<string> {
  const rgb = await page.locator(sel).evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data, out: number[] = [];
    for (let i = 0; i < d.length; i += 4) out.push(d[i], d[i + 1], d[i + 2]);
    return out;
  });
  return createHash('sha256').update(Uint8Array.from(rgb)).digest('hex');
}

/** Клик в точку экрана игры: перемещение, пауза (кадр — фокус кнопки), нажатие, отпускание. */
async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  const px = b.x + (x + 0.5) * b.width / 800, py = b.y + (y + 0.5) * b.height / 600;
  await page.mouse.move(px, py);
  await page.waitForTimeout(150);
  await page.mouse.down();
  await page.waitForTimeout(100);
  await page.mouse.up();
  await page.waitForTimeout(150);
}

const screen = (page: Page) => page.locator('#state');

test('страница игры: меню = кадр эталона; только Prophecy работает; заставка; Back; Ok → игра', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/play.html');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await page.waitForTimeout(200);
  expect(await canvasSha(page, '#screen')).toBe(MENU_SHA); // мышь над canvas не двигали — курсор в 0,0, как в эталоне

  for (const [x, y] of [[59, 200], [59, 230], [59, 360], [44, 430], [50, 460], [44, 490]]) { // Tutorials … Credits (Load работает — кусок Б, realm.spec.ts)
    await clickAt(page, x, y);
    await expect(screen(page)).toHaveAttribute('data-screen', 'menu');
  }
  await clickAt(page, 40, 560); // Exit → окно cConfirmVO «Are you sure…» (этап 14, windows.spec.ts); Escape — No
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu');
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 388, 537); // Back
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu');
  await clickAt(page, 60, 261);
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await expect(screen(page)).toContainText('провинция 25');
  expect(errors).toEqual([]);
});

test('клавиши: Enter на заставке = Ok, Escape = Back', async ({ page }) => {
  await page.goto('/play.html');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261);
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu');
  await clickAt(page, 60, 261);
  await page.keyboard.press('Enter');
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
});

test('лаборатория: виды «стартовый экран» и «заставка Prophecy» открываются; меню = кадр эталона', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?view=menu&state=init');
  await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  expect(await canvasSha(page, 'canvas#frame')).toBe(MENU_SHA);
  await page.goto('/?view=intro&state=init&t=30&dt=100000');
  await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', 'intro', { timeout: 30_000 });
  await expect(page.locator('#frame-status')).toContainText('такт 30');
  expect(errors).toEqual([]);
});
