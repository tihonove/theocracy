// Этап 47, замечание 21: e2e логова лам на одном дев-сервере (порт 5192), без серверов сборок; /play.html?classic.
import { defineConfig } from '@playwright/test';
const port = 5192;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /feedback-47-game\.spec\.ts/,
  timeout: 120_000,
  use: { viewport: { width: 1000, height: 800 }, baseURL: `http://localhost:${port}` },
  webServer: [{ command: `npx vite --port ${port} --strictPort`, env: { VITE_PLAY_MODE: 'classic' }, url: `http://localhost:${port}`, reuseExistingServer: false }],
});
