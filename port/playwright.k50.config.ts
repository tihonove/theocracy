// Этап 50, реализатор К: e2e на одном дев-сервере (порт E2E_PORT, по умолчанию 5188), без серверов сборок.
// Запуск: cd port && E2E_PORT=5188 npx playwright test -c playwright.k50.config.ts
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5188);
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /feedback-50-(game|n-game|t-game)\.spec\.ts/, // этап 50: К (п. 10), Н (п. 16), Т (п. 12)
  timeout: 120_000,
  use: { viewport: { width: 1000, height: 800 }, baseURL: `http://localhost:${port}` },
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url: `http://localhost:${port}`, reuseExistingServer: false }],
});
