// Этап 25, критерий 8: замер темпа на сцене с водой (tests/e2e/anim-water-timing.spec.ts) — как playwright.timing.config.ts
// этапа 19, свой спек. Только дев-сервер:  E2E_PORT=5346 npx playwright test -c playwright.anim-timing.config.ts
// В общий `npm run e2e` не входит (прогон долгий: 2 × 35 с).
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5199);
const url = `http://localhost:${port}`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]anim-water-timing\.spec\.ts$/,
  timeout: 600_000,
  workers: 1,
  use: { viewport: { width: 1000, height: 800 }, baseURL: url },
  // этап 52: /play.html без ?web — классический режим (web-mode.ts), как до этапа
  webServer: [{ command: `npx vite --port ${port} --strictPort`, env: { VITE_PLAY_MODE: 'classic' }, url, reuseExistingServer: !!process.env.TIMING_REUSE }],
});
