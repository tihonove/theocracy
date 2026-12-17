// Этап 72 (замечание 42): замер /play.html на сцене «тысячи людей, бой с испанцами» — только дев-сервер, только
// nine72-perf.spec.ts:
//   E2E_PORT=5250 npx playwright test -c playwright.perf72.config.ts      (поднятый сервер — PERF_REUSE=1)
// PERF_TAG, PERF_MS, PERF_SCENE, PERF_PROV, PERF_SAVE — см. спек. В общий `npm run e2e` не входит (tests/e2e-configs.test.ts: *-perf).
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5250);
const url = `http://localhost:${port}`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]nine72-perf\.spec\.ts$/,
  timeout: 900_000,
  workers: 1,
  use: { baseURL: url },
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.PERF_REUSE }],
});
