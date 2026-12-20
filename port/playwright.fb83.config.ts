// Этап 83 (замечание 53: темп зажатых «+/−» и ▲/▼): точечный прогон Chromium на своём дев-сервере, порт E2E_PORT (по умолчанию
// 5361), VITE_PLAY_MODE=classic — как проект dev общего конфига (режим задаёт адрес: ?classic / ?web). Спеки: свой
// (feedback-83-53-game: классика и веб-режим, под нагрузкой) и этапа 38 (feedback-38b-game: М2 считает кадры окна).
//   E2E_PORT=5361 npx playwright test -c playwright.fb83.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5361);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/](feedback-83-53-game|feedback-38b-game)\.spec\.ts$/,
  timeout: 600_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
