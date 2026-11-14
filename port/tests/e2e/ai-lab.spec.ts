// Этап 11: дымовой прогон вида лаборатории `ai` (Realm с ходом ИИ по суткам) — кадр на canvas, таблица армий, журнал
// решений; шаг «сутки» с настоящими модулями меняет таблицу и пишет решение в журнал, на заглушках таблица стоит.
import { expect, test } from '@playwright/test';

const REAL = 'modules=economy=original,realm=original,ai=original';

test('вид ai: настоящий ИИ — сутки, переброски Axocopan в журнале, кадр Realm', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`/?view=ai&state=built/ai-transfer-timer&${REAL}`);
  await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', 'ai', { timeout: 60_000 });
  await expect(page.locator('#ai-armies')).toContainText('племя 1');
  await expect(page.locator('#ai-impl')).toHaveText('original');
  await page.locator('#step-day').click();
  await expect(page.locator('#ai-journal')).toContainText('переброска', { timeout: 30_000 });
  await expect(page.locator('#ai-journal')).toContainText('шаги');
  expect(errors).toEqual([]);
});

test('вид ai на заглушках: таблица стоит, журнал пуст', async ({ page }) => {
  await page.goto('/?view=ai&state=built/ai-carry');
  await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', 'ai', { timeout: 60_000 });
  await expect(page.locator('#ai-impl')).toHaveText('stub');
  const before = await page.locator('#ai-armies').innerText();
  await page.locator('#step-day').click();
  await expect(page.locator('#status')).toContainText('сутки за');
  expect(await page.locator('#ai-armies').innerText()).toBe(before);
  await expect(page.locator('#ai-journal tr')).toHaveCount(1); // только заголовок
});

test('вид ai: война на следующих сутках (ai-war) и игрок в провинции ИИ (cmd=enterProvince)', async ({ page }) => {
  await page.goto(`/?view=ai&state=built/ai-war&${REAL}`);
  await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', 'ai', { timeout: 60_000 });
  await page.locator('#step-day').click();
  await expect(page.locator('#ai-journal')).toContainText('объявлена племени 0', { timeout: 30_000 });
  await page.goto(`/?view=ai&state=built/ai-start&${REAL}&cmd=enterProvince:province=31&t=1`);
  await expect(page.locator('#ai-journal')).toContainText('армия → люди', { timeout: 60_000 });
});
