// Этап 39, реализатор В: e2e на одном дев-сервере (порт 5187), без серверов сборок (у playwright.config.ts они на E2E_PORT + 1, + 2 — заняты соседями).
import { defineConfig } from '@playwright/test';
const port = 5187;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]feedback-39c-game\.spec\.ts$/,
  timeout: 120_000,
  use: { viewport: { width: 1000, height: 800 }, baseURL: `http://localhost:${port}` },
  // этап 52: /play.html без ?web — классический режим (web-mode.ts), как до этапа
  webServer: [{ command: `npx vite --port ${port} --strictPort`, env: { VITE_PLAY_MODE: 'classic' }, url: `http://localhost:${port}`, reuseExistingServer: false }],
});
