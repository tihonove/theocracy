// Этап 97 (туториал: экран выбора урока, ролик урока с субтитрами): точечный прогон Chromium на своём дев-сервере, порт E2E_PORT
// (по умолчанию 5500; свои порты этапа — 5500–5507), VITE_PLAY_MODE=classic — как проект dev общего конфига (режим задаёт адрес:
// ?classic / ?web). Спек — свой (tutorial-97-game: классика и веб-режим).
//   E2E_PORT=5500 npx playwright test -c playwright.t97.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5500);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]tutorial-97-game\.spec\.ts$/,
  timeout: 300_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
