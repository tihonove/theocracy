// Замечание 64 (этап 102, критерий 6): сохранения переживают выкладку. Старая сборка Pages (коммит DEPLOY64_OLD, по умолчанию
// dd4a6d84 — до лаунчера) и новая (текущее дерево) под одним адресом http://localhost:E2E_PORT/theocracy/ (scripts/deploy64-sites.ts);
// спек переключает сборку под открытой вкладкой. Chromium (CDP — квота хранилища). Нужна папка игры (~/workspace/theocracy/raw/installed).
//   E2E_PORT=5554 npx playwright test -c playwright.deploy64.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5554);
const baseURL = `http://localhost:${port}/theocracy/`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]deploy64-saves\.spec\.ts$/,
  timeout: 600_000,
  workers: 1,
  use: { ...devices['Desktop Chrome'], viewport: { width: 1000, height: 800 }, baseURL },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1000, height: 800 }, baseURL } }],
  webServer: [{ command: `node scripts/deploy64-sites.ts --port ${port}`, url: baseURL, reuseExistingServer: false, timeout: 600_000 }],
});
