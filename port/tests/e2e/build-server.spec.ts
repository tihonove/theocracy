// Сборка «файлы с сервера» (dist/, VITE_GAME_FILES=server) под vite preview: файлы игры раздаёт плагин, в dist/ их нет.
import { expect, test } from '@playwright/test';
import { privacyRoundTrip } from './helpers/privacy.ts';

test('сборка «с сервера»: /game/ → вид table, init.dat → дата 1419/07/04, казна 450', async ({ page }) => {
  await page.goto('/?view=table&state=init');
  await expect(page.locator('#date')).toHaveText('1419/07/04', { timeout: 30_000 });
  await expect(page.locator('#summary')).toContainText('казна 450');
  await expect(page.locator('#files-bar')).toContainText('сервер /game/');
  await expect(page.locator('#uploader')).toHaveCount(0);
});

// этап 64: privacy.html в сборке под превью — ссылка с игры и обратно
test('privacy.html: со страницы игры и обратно (превью сборки)', async ({ page, baseURL }) => { await privacyRoundTrip(page, baseURL!); });
