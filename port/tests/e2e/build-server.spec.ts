// Сборка «файлы с сервера» (dist/, VITE_GAME_FILES=server) под vite preview: файлы игры раздаёт плагин, в dist/ их нет.
import { expect, test } from '@playwright/test';

test('сборка «с сервера»: /game/ → вид table, init.dat → дата 1419/07/04, казна 450', async ({ page }) => {
  await page.goto('/?view=table&state=init');
  await expect(page.locator('#date')).toHaveText('1419/07/04', { timeout: 30_000 });
  await expect(page.locator('#summary')).toContainText('казна 450');
  await expect(page.locator('#files-bar')).toContainText('сервер /game/');
  await expect(page.locator('#uploader')).toHaveCount(0);
});
