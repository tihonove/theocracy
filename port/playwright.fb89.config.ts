// Этап 89 (замечание 58: Escape закрывает окна каравана — Transportation Panel и Caravan Command Panel): точечный прогон Chromium
// на своём дев-сервере, порт E2E_PORT (по умолчанию 5420), VITE_PLAY_MODE=classic — как проект dev общего конфига (режим задаёт
// адрес: ?classic / ?web). Спек — свой (escape-89-game: классика, веб-режим, полный экран с захватом).
//   E2E_PORT=5420 npx playwright test -c playwright.fb89.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5420);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]escape-89-game\.spec\.ts$/,
  timeout: 420_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
