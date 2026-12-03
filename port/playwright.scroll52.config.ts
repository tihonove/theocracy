// Замер прокрутки провинции на /play.html (этап 52, «до» и «после»). Только дев-сервер, только scroll52-timing.spec.ts:
//   E2E_PORT=5193 npx playwright test -c playwright.scroll52.config.ts
// Уже поднятый сервер на этом порту — SCROLL_REUSE=1. В общий `npm run e2e` не входит (ни один проект playwright.config.ts
// этот файл не берёт). SCROLL_TAG, SCROLL_RUNS, SCROLL_MS — см. спек.
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5193);
const url = `http://localhost:${port}`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]scroll52-timing\.spec\.ts$/,
  timeout: 900_000,
  workers: 1,
  use: { viewport: { width: 1000, height: 800 }, baseURL: url, acceptDownloads: true },
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.SCROLL_REUSE }],
});
