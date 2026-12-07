// Этап 57 (кр. 6): время кадра экрана Realm в веб-режиме — широкий Realm против прежних чёрных полей, и первый кадр Realm —
// только дев-сервер, только realm57-perf.spec.ts:
//   npx playwright test -c playwright.perf57.config.ts            (порт E2E_PORT, по умолчанию 5193; поднятый — PERF_REUSE=1)
// PERF_TAG, PERF_RUNS, PERF_MOVES — см. спек. В общий `npm run e2e` не входит (tests/wide-e2e-configs.test.ts).
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5193);
const url = `http://localhost:${port}`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]realm57-perf\.spec\.ts$/,
  timeout: 900_000,
  workers: 1,
  use: { baseURL: url },
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.PERF_REUSE }],
});
