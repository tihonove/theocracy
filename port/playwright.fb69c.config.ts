// Этап 69 (замечание 37, тусклые кружки членов отряда): точечный прогон Chromium на своём дев-сервере, порт E2E_PORT (по умолчанию
// 5189), VITE_PLAY_MODE=classic — как проект dev общего конфига (режим задаёт адрес: ?classic / ?web). Спек — свой
// (feedback-69-circles-game: классика и веб-режим).
//   E2E_PORT=5189 npx playwright test -c playwright.fb69c.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5189);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]feedback-69-circles-game\.spec\.ts$/,
  timeout: 420_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
