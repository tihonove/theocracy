// Этап 77 (замечание 47: командиры застревают при атаке провинции): точечный прогон Chromium на своём дев-сервере, порт E2E_PORT
// (по умолчанию 5301). Спек — свой (commanders-77-game: веб-режим, сохранение человека save07; без файла — пропуск).
//   E2E_PORT=5301 npx playwright test -c playwright.c77.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5301);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]commanders-77-game\.spec\.ts$/,
  timeout: 420_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
