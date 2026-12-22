// Этап 90 (письмо державы о войне): точечный прогон Chromium
// на своём дев-сервере, порт E2E_PORT (по умолчанию 5430), VITE_PLAY_MODE=classic — как проект dev общего конфига (режим задаёт
// адрес: ?classic / ?web). Спек — свой (power-letter-90-game: классика, веб-режим, полный экран с захватом).
//   E2E_PORT=5430 npx playwright test -c playwright.fb90.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5430);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]power-letter-90-game\.spec\.ts$/,
  timeout: 420_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
