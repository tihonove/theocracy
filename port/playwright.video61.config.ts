// Этап 61 (спайк роликов): дев-сервер на порту E2E_PORT (по умолчанию 5192), страница video-spike.html.
//   npx playwright test -c playwright.video61.config.ts                    — Chromium (полный путь .mpg → <video>)
//   VIDEO61_ALL=1 npx playwright test -c playwright.video61.config.ts      — плюс Firefox и WebKit (итог: играет или пропуск)
// Ролики — из VIDEO_DIR (по умолчанию ~/workspace/theocracy/raw/video); нет — спек пропускается. В сборку не входит.
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5192);
const url = `http://localhost:${port}`;
const all = !!process.env.VIDEO61_ALL;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]video61-perf\.spec\.ts$/, // имя *-perf: в общий конфиг не входит (tests/e2e-configs.test.ts)
  timeout: 600_000,
  workers: 1,
  use: { baseURL: url, viewport: { width: 1000, height: 800 } },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1000, height: 800 }, launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } } },
    ...(all ? [
      { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1000, height: 800 }, launchOptions: { firefoxUserPrefs: { 'media.autoplay.default': 0, 'media.autoplay.blocking_policy': 0 } } } },
      { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1000, height: 800 } } },
    ] : []),
  ],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000 }],
});
