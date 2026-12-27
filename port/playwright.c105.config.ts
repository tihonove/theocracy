// Этап 105 (замечание 71: повышенный лучник остаётся в разметке отряда): точечный прогон Chromium на своём дев-сервере, порт E2E_PORT
// (по умолчанию 5584). Спек — свой (commander-105-game: классика, веб-режим, веб на весь экран).
//   E2E_PORT=5584 npx playwright test -c playwright.c105.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5584);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]commander-105-game\.spec\.ts$/,
  timeout: 300_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
