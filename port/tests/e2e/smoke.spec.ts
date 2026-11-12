import { expect, test } from '@playwright/test';

test('лаборатория: файлы игры с сервера → вид table, init.dat → дата 1419/07/04', async ({ page }) => {
  await page.goto('/?view=table&state=init');
  await expect(page.locator('#date')).toHaveText('1419/07/04', { timeout: 30_000 });
  await expect(page.locator('#summary')).toContainText('казна 450');
});
