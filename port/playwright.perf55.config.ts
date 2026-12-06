// Этап 55 (кр. 4): замер времени кадра при прокрутке провинции с выводом этапа 55 — только дев-сервер, только
// scale55-perf.spec.ts (метод и состояния — wide53-perf этапа 53):
//   PERF_TAG=after PERF_Q='softgl&scale=area' npx playwright test -c playwright.perf55.config.ts
// Порт E2E_PORT (по умолчанию 5188; поднятый — PERF_REUSE=1). PERF_Q, PERF_TAG, PERF_RUNS, PERF_MS — см. спек. В общий
// `npm run e2e` не входит (tests/e2e-configs.test.ts: *-perf — свой конфиг).
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5188);
const url = `http://localhost:${port}`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]scale55-perf\.spec\.ts$/,
  timeout: 900_000,
  workers: 1,
  use: { baseURL: url },
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.PERF_REUSE }],
});
