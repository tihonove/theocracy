// Этап 30, критерий 8: титры после YOU WIN в браузере. (1) Вид лаборатории mission-credits открывается (page=1…9).
// (2) /play.html: Prophecy → Ok (провинция 25) → Escape → Realm; окно YOU WIN открывается тем же методом сессии, что и по событию
// outcome ядра (openGameOver(2) — до настоящей победы годы игры); Ok мышью → титры (картинка 1); Space ×8 — картинки 2…9;
// Space — главное меню. Без ошибок консоли. Источник — FUN_08145920, cCreditBitmap (src/app/credits.ts).
import { expect, test, type Page } from '@playwright/test';

async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600);
  await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(250);
}
type T = { openGameOver(code: number): void; settled(): Promise<void>; credits: { index: number } | null; gameOver: { code: number } | null };
const theo = (page: Page) => page.evaluate(() => { const t = (window as never as { theo: T }).theo; return { credits: t.credits?.index ?? null, gameOver: t.gameOver?.code ?? null }; });

test('вид лаборатории mission-credits: картинки 1 и 9', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  for (const p of [1, 9]) { // число: первая и последняя картинки
    await page.goto(`/?view=mission-credits&state=built/missions-day1&modules=missions=original&page=${p}`);
    await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', 'mission-credits', { timeout: 60_000 });
    await expect(page.locator('#frame-status')).toContainText(`картинка ${p} из 9`);
  }
  expect(errors).toEqual([]);
});

test('/play.html: YOU WIN → Ok → 9 картинок титров (Space) → главное меню', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/play.html?mute');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 30_000 });
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm');
  await page.evaluate(async () => { const t = (window as never as { theo: T }).theo; t.openGameOver(2); await t.settled(); }); // число: код YOU WIN
  expect(await theo(page)).toEqual({ credits: null, gameOver: 2 });
  await clickAt(page, 464, 537); // Ok окна YOU WIN (426,515) 76×45
  expect(await theo(page)).toEqual({ credits: 0, gameOver: null });
  for (let i = 1; i < 9; i++) { // число: картинки 2…9
    await page.keyboard.press('Space'); await page.waitForTimeout(200);
    expect((await theo(page)).credits).toBe(i);
  }
  await page.keyboard.press('Space');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 10_000 });
  expect(await theo(page)).toEqual({ credits: null, gameOver: null });
  expect(errors).toEqual([]);
});
