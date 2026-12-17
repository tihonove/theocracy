// Этап 70 (замечание 38, пища): состояния каталога built/food70-* открываются в лаборатории — вид economy (таблицы и кадр)
// и вид food (окно еды Province Info) — на заглушках остальных модулей, без ошибок в консоли.
import { expect, test, type Page } from '@playwright/test';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}
const STATES = ['human', 'human-200', 'human-empty', 'plenty', 'meat-only', 'corn-only', 'lamas-meat', 'lamas-meat-120', 'empty', 'empty-150'];

for (const s of STATES)
  test(`вид economy: built/food70-${s}`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`/?view=economy&state=built/food70-${s}&modules=economy=original&game=pause`);
    await expect(page.locator('#econ-buildings')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('#econ-frame canvas#frame')).toBeVisible();
    await expect(page.locator('#econ-frame #frame-status')).toContainText('провинция', { timeout: 60_000 });
    expect(errors).toEqual([]);
  });

test('вид food: окно еды случая человека', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?view=food&state=built/food70-human&modules=economy=original');
  await expect(page.locator('canvas#frame')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#frame-status')).not.toHaveText('', { timeout: 60_000 });
  expect(errors).toEqual([]);
});
