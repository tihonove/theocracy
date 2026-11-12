// Браузерный дымовой прогон: `npm run e2e` (поднимает дев-сервер сам).
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5199);
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /.*\.spec\.ts/,
  use: { baseURL: `http://localhost:${port}`, viewport: { width: 1000, height: 800 } },
  webServer: { command: `npx vite --port ${port} --strictPort`, url: `http://localhost:${port}`, reuseExistingServer: false },
});
