// Замер темпа кадров провинции на /play.html (этап 18, замечание 1; этап 19). Только дев-сервер, только feedback-timing.spec.ts:
//   E2E_PORT=5320 npx playwright test -c playwright.timing.config.ts
// В общий `npm run e2e` не входит (ни один проект playwright.config.ts не берёт этот файл): прогон долгий (2 × 35 с).
// TIMING_SEC — сколько секунд мерить (по умолчанию 35), TIMING_RUNS — повторов каждого режима (по умолчанию 1).
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5199);
const url = `http://localhost:${port}`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]feedback-timing\.spec\.ts$/,
  timeout: 600_000,
  workers: 1,
  use: { viewport: { width: 1000, height: 800 }, baseURL: url },
  // этап 52: /play.html без ?web — классический режим (web-mode.ts), как до этапа
  webServer: [{ command: `npx vite --port ${port} --strictPort`, env: { VITE_PLAY_MODE: 'classic' }, url, reuseExistingServer: !!process.env.TIMING_REUSE }],
});
