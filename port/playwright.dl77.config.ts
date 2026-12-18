// Этап 77, критерий 4 («скачать сохранение» на странице игры): точечный прогон Chromium на своём дев-сервере, порт E2E_PORT
// (по умолчанию 5303), VITE_PLAY_MODE=classic — как проект dev общего конфига (спек входит и в него).
//   E2E_PORT=5303 npx playwright test -c playwright.dl77.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5303);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]save-download-77-game\.spec\.ts$/,
  timeout: 240_000,
  workers: 1,
  use: { baseURL: url, viewport: vp, acceptDownloads: true },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp, acceptDownloads: true } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
