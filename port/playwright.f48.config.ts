// Этап 48, замечание 25: e2e груза лам на одном дев-сервере (порт 5188), без серверов сборок; /play.html?classic.
import { defineConfig } from '@playwright/test';
const port = 5188;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /feedback-48-game\.spec\.ts/,
  timeout: 120_000,
  use: { viewport: { width: 1000, height: 800 }, baseURL: `http://localhost:${port}` },
  webServer: [{ command: `npx vite --port ${port} --strictPort`, env: { VITE_PLAY_MODE: 'classic' }, url: `http://localhost:${port}`, reuseExistingServer: false }],
});
