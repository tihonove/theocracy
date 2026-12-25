// Этап 101 (замечание 61: подобранный предмет бросить кнопкой предмета панели одного): точечный прогон Chromium на своём
// дев-сервере, порт E2E_PORT (по умолчанию 5540), VITE_PLAY_MODE=classic — режим задаёт адрес (?classic / ?web).
//   E2E_PORT=5540 npx playwright test -c playwright.fb101.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5540);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]drop-101-game\.spec\.ts$/,
  timeout: 420_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
