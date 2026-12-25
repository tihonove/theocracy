// Этап 98 (нижние кнопки стартового меню): точечный прогон Chromium на своём
// дев-сервере, порт E2E_PORT (по умолчанию 5510), VITE_PLAY_MODE=classic — как проект dev общего конфига (режим задаёт адрес:
// ?classic / ?web). Спеки — свои: menu-buttons-98-game (классика и веб-режим) и
// menu-buttons-98-intro-perf (настоящий intro.mpg из raw/video; нет файла — пропуск; перекодирование ≈ 1–3 мин).
//   E2E_PORT=5510 npx playwright test -c playwright.mb98.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5510);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]menu-buttons-98-(game|intro-perf)\.spec\.ts$/,
  timeout: 420_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
