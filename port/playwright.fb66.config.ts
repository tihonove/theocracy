// Этап 66 (замечание 32, поля экрана итогов боя): точечный прогон Chromium на своём дев-сервере, порт E2E_PORT (по умолчанию
// 5200), VITE_PLAY_MODE=classic — как проект dev общего конфига (режим задаёт адрес: ?web / ?classic). Спеки: свой
// (feedback-66-32-game; снимки — с SHOTS66=<каталог>) и спеки этапов 60/62 о полях кадра.
//   E2E_PORT=5200 npx playwright test -c playwright.fb66.config.ts [спек]
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5200);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/](feedback-66-32|feedback-62-30|feedback-60-2[678])-game\.spec\.ts$/,
  timeout: 300_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
