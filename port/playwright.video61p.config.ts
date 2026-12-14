// Этап 61, проигрыватель роликов (оболочка): дев-сервер на порту E2E_PORT (по умолчанию 5194; 5192–5193 — платформа роликов,
// playwright.video61.config.ts). Ролики — синтетика tests/e2e/fixtures/video61 через крючок window.__theoVideoLibrary.
//   npx playwright test -c playwright.video61p.config.ts                  — Chromium: video61-game (быстрый; он же в dev общего
//                                                                           `npm run e2e`) и video61-movies-perf (настоящие ролики
//                                                                           из VIDEO_DIR, нет — пропуск)
//   VIDEO61_ALL=1 npx playwright test -c playwright.video61p.config.ts    — плюс Firefox и WebKit (итог: играет или пропуск)
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5194);
const url = `http://localhost:${port}`;
const all = !!process.env.VIDEO61_ALL;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]video61-(game|movies-perf)\.spec\.ts$/,
  timeout: 300_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } },
    ...(all ? [
      { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: vp } },
      { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: vp } },
    ] : []),
  ],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
