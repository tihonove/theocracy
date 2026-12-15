// Этап 63 (замечание 31, ролик в классике 1:1): точечный прогон Chromium на своём дев-сервере, порт E2E_PORT (по умолчанию
// 5188), VITE_PLAY_MODE=classic — как проект dev общего конфига. Спеки: свой (feedback-63-31-game), снимки (feedback-63-31-shots-game,
// только с SHOTS63=…) и спеки этапов 61/62, которых касается правка (video61-game, feedback-62-29-game, feedback-62-30-game).
//   E2E_PORT=5188 npx playwright test -c playwright.fb63.config.ts [спек]
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5188);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/](feedback-63-31(-shots)?|video61|feedback-62-29|feedback-62-30)-game\.spec\.ts$/,
  timeout: 300_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
