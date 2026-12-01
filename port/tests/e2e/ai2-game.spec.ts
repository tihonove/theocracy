// Этап 43: переключатель ИИ новой партии на /play.html (под экраном, вне canvas) и параметр ?ai=own. Выбор действует на
// New → Prophecy: партия идёт с ai=own (отладочный крючок __theo.modules()); не трогали — ai=original.
import { expect, test, type Page } from '@playwright/test';

async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  const px = b.x + (x + 0.5) * b.width / 800, py = b.y + (y + 0.5) * b.height / 600;
  await page.mouse.move(px, py); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(150);
}
const modules = (page: Page) => page.evaluate(() => (window as never as { __theo: { modules(): Record<string, string> | null } }).__theo.modules());
const screen = (page: Page) => page.locator('#state');

async function prophecy(page: Page) {
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
}
async function menu(page: Page, url: string) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(url);
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  return errors;
}

test('play.html: переключатель «свой» → Prophecy — партия с ai=own', async ({ page }) => {
  const errors = await menu(page, '/play.html');
  const sel = page.locator('#ai-select');
  await expect(sel).toBeVisible();
  await expect(sel).toHaveValue('original');
  await sel.selectOption('own');
  await prophecy(page);
  expect((await modules(page))!.ai).toBe('own');
  expect((await modules(page))!.economy).toBe('original'); // остальное — как у страницы
  expect(errors).toEqual([]);
});

test('play.html без переключателя — ai=original; ?ai=own — свой', async ({ page }) => {
  await menu(page, '/play.html');
  await prophecy(page);
  expect((await modules(page))!.ai).toBe('original');
  await menu(page, '/play.html?ai=own');
  await expect(page.locator('#ai-select')).toHaveValue('own');
  await prophecy(page);
  expect((await modules(page))!.ai).toBe('own');
});

// Этап 44 («Входящие» п. 1): опция «набор страницы» — через Option (текст как есть); неизвестный ?ai= — предупреждение.
test('play.html: ИИ набора страницы не из списка — опция «(набор страницы)»; неизвестный ?ai= — предупреждение в консоли', async ({ page }) => {
  const warnings: string[] = [];
  page.on('console', m => { if (m.type() === 'warning') warnings.push(m.text()); });
  await menu(page, '/play.html?modules=economy=original,realm=original,ai=toy&ai=nope');
  const sel = page.locator('#ai-select');
  await expect(sel).toHaveValue('toy');
  await expect(sel.locator('option[value="toy"]')).toHaveText('toy (набор страницы)');
  expect(await sel.locator('option').count()).toBe(3);
  expect(warnings.some(w => w.startsWith('?ai=nope: нет такой реализации ИИ'))).toBe(true);
});

// Этап 44 (assumptions.md Б-3): в партии со своим ИИ карты его провинций грузятся при старте — свой ИИ строит и здесь
// (событие buildingPlaced: игрок в этом тесте ничего не строит, оригинальный ИИ командой не строит никогда).
test('play.html?ai=own: Prophecy → Realm → пуск — свой ИИ ставит постройки', async ({ page }) => {
  const errors = await menu(page, '/play.html?ai=own');
  await prophecy(page);
  expect((await modules(page))!.ai).toBe('own');
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await page.keyboard.press('Backspace'); // пуск
  await page.waitForFunction(() => (window as never as { __theo: { log(): string[] } }).__theo.log().includes('buildingPlaced'), undefined, { timeout: 120_000 });
  await page.keyboard.press('Backspace'); // пауза
  expect(errors).toEqual([]);
});
