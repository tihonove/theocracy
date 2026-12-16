// Этап 64: страница политики конфиденциальности — Chromium на своём дев-сервере (файлы с сервера), порт E2E_PORT (по умолчанию
// 5188): tests/e2e/privacy64-game.spec.ts (он же входит в проект dev общего конфига). Сайт под /theocracy/ (сборка для Pages,
// три браузера) — playwright.pages58.config.ts, tests/e2e/pages-site.spec.ts.
//   npx playwright test -c playwright.privacy64.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5188);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]privacy64-game\.spec\.ts$/, // по имени файла в tests/e2e (путь worktree — не в счёт)
  timeout: 120_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000 }],
});
