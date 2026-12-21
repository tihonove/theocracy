// Этап 86, часть А (Province Info — провинция под окном стоит, как у оригинала): точечный прогон Chromium на своём дев-сервере,
// порт E2E_PORT (по умолчанию 5390), VITE_PLAY_MODE=classic — как проект dev общего конфига (режим задаёт адрес: ?classic / ?web).
// Спек — свой (info-still-86-game: классика и веб-режим, новая партия и сохранение человека; замер — в work/86-panel-tails).
//   E2E_PORT=5390 npx playwright test -c playwright.fb86a.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5390);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]info-still-86-game\.spec\.ts$/,
  timeout: 600_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
