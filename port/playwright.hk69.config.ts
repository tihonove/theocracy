// Этап 69 (замечание 36, клавиши g / u): точечный прогон Chromium на своём дев-сервере, порт E2E_PORT (по умолчанию 5188),
// VITE_PLAY_MODE=classic — как проект dev общего конфига (режим задаёт адрес: ?web / ?classic).
//   E2E_PORT=5188 npx playwright test -c playwright.hk69.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5188);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]hotkeys-69-g-game\.spec\.ts$/,
  timeout: 300_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
