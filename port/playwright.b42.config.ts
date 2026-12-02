// Этап 42: e2e на одном дев-сервере (порт 5192), без серверов сборок (у playwright.config.ts они на E2E_PORT + 1, + 2).
import { defineConfig } from '@playwright/test';
const port = 5192;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /b42-game\.spec\.ts/,
  timeout: 120_000,
  workers: 1,
  use: { viewport: { width: 1000, height: 800 }, baseURL: `http://localhost:${port}` },
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url: `http://localhost:${port}`, reuseExistingServer: false }],
});
