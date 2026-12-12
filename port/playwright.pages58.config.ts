// Этап 58: сайт GitHub Pages — сборка `npm run build:pages` (база /theocracy/, корень — страница игры) в трёх браузерах:
//   npx playwright test -c playwright.pages58.config.ts                 — локально: сборка + превью как на Pages
//     (scripts/pages-preview.ts: файлы только под /theocracy/, корень / — 404) на порту E2E_PORT (по умолчанию 5188);
//   PAGES_URL=https://tihonove.github.io/theocracy/ npx playwright test -c playwright.pages58.config.ts — живой сайт
//     (сервер не поднимается). Поднятое превью — PAGES_REUSE=1. Проекты: chromium (полный путь до Prophecy), firefox, webkit.
// Берёт только tests/e2e/pages-site.spec.ts; в общий `npm run e2e` не входит (e2e-configs.test.ts).
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5188);
const live = process.env.PAGES_URL;
const baseURL = live ? (live.endsWith('/') ? live : live + '/') : `http://localhost:${port}/theocracy/`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]pages-site\.spec\.ts$/, // по имени файла в tests/e2e (путь worktree — не в счёт)
  timeout: 180_000,
  workers: 1,
  use: { viewport: { width: 1000, height: 800 }, baseURL },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: live ? undefined : [{
    command: `npm run build:pages && node scripts/pages-preview.ts --port ${port}`,
    url: baseURL, reuseExistingServer: !!process.env.PAGES_REUSE,
  }],
});
