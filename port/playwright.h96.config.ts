// Этап 96 (экран справки, Shift+F1 — провинция и Realm): точечный прогон Chromium на своём
// дев-сервере, порт E2E_PORT (по умолчанию 5490), VITE_PLAY_MODE=classic — как проект dev общего конфига (режим задаёт адрес:
// ?classic / ?web). Спек — свой (help-96-game: классика и веб-режим).
//   E2E_PORT=5490 npx playwright test -c playwright.h96.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5490);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]help-96-game\.spec\.ts$/,
  timeout: 420_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
