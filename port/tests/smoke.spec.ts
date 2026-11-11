import { expect, test } from '@playwright/test';

test('страница грузит шрифт игры и рисует', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#out')).toContainText('glyphs');
  await page.screenshot({ path: 'test-results/smoke.png' });
});
