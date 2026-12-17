// Этап 67: облачные сохранения на странице игры — Chromium на своём дев-сервере (порт E2E_PORT, по умолчанию 5230; диапазон этапа
// 5230–5237) с адресом облака VITE_CLOUD_API = локальный сервер этапа 65 (порт 5192, база в памяти) и подставной «Google»
// server/scripts/dev-idp.ts (порт 5193). Скрипт Google Identity Services в спеке подменяется заглушкой (page.route), которая
// отдаёт ID-токен подставного idp — проходит настоящий путь кода входа. На боевой сервер и к Google не ходит.
//   npx playwright test -c playwright.cloud67.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5230);
const url = `http://localhost:${port}`;
const API_PORT = 5192, IDP_PORT = 5193;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]cloud67-sync\.spec\.ts$/, // по имени файла в tests/e2e (путь worktree — не в счёт)
  timeout: 240_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [
    { command: 'node scripts/dev-idp.ts', cwd: '../server', env: { DEV_IDP_PORT: String(IDP_PORT), DEV_IDP_HOST: '127.0.0.1' },
      url: `http://127.0.0.1:${IDP_PORT}/certs`, reuseExistingServer: false, timeout: 30_000 },
    { command: 'node src/main.ts', cwd: '../server', url: `http://127.0.0.1:${API_PORT}/healthz`, reuseExistingServer: false, timeout: 30_000,
      env: { PORT: String(API_PORT), HOST: '127.0.0.1', DB_PATH: ':memory:', GOOGLE_JWKS_URL: `http://127.0.0.1:${IDP_PORT}/certs` } },
    { command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000,
      env: { VITE_CLOUD_API: `http://localhost:${API_PORT}` } },
  ],
});
