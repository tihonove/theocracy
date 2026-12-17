// Этап 68 (замечание 35, сообщения о событиях на Realm): точечный прогон Chromium на своём дев-сервере, порт E2E_PORT (по умолчанию
// 5210), VITE_PLAY_MODE=classic — как проект dev общего конфига (режим задаёт адрес: ?web / ?classic). Спеки: свой
// realm-events-game (лаборатория, /play.html ?classic и ?web).
//   E2E_PORT=5210 npx playwright test -c playwright.re68.config.ts [спек]
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5210);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]realm-events-game\.spec\.ts$/,
  timeout: 300_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
