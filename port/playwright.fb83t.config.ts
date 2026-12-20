// Этап 83 (замечание 53: темп зажатых «+/−»): ЗАМЕР срабатываний автоповтора на /play.html — fb83-53-timing.spec.ts. В общий
// `npm run e2e` не входит (*-timing). Проекты: vsync — Chromium как есть (кадр монитора 60 Гц); fast — без предела частоты
// кадров (как монитор 144+ Гц). Настройки прогона — env спека (FB83_MODE, FB83_VP, FB83_THROTTLE, FB83_TAG).
//   E2E_PORT=5360 npx playwright test -c playwright.fb83t.config.ts --project=vsync     (поднятый сервер — E2E_REUSE=1)
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5360);
const url = `http://localhost:${port}`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]fb83-53-timing\.spec\.ts$/,
  timeout: 900_000,
  workers: 1,
  use: { baseURL: url },
  projects: [
    { name: 'vsync', use: { ...devices['Desktop Chrome'] } },
    { name: 'fast', use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] } } },
  ],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000 }],
});
