// Этап 75 (остаток замечания 42): замер /play.html — Realm на шкалах времени, суток в секунду. Только дев-сервер, только
// realm75-perf.spec.ts:
//   E2E_PORT=5280 npx playwright test -c playwright.perf75.config.ts      (поднятый сервер — PERF_REUSE=1)
// PERF_TAG, PERF_MS, PERF_SAVE — см. спек. В общий `npm run e2e` не входит (tests/e2e-configs.test.ts: *-perf).
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5280);
const url = `http://localhost:${port}`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]realm75-perf\.spec\.ts$/,
  timeout: 900_000,
  workers: 1,
  use: { baseURL: url },
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.PERF_REUSE }],
});
