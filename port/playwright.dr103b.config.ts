// Этап 103 (замечание 63: дракон М6 рисуется сложением цветов, а не чёрным силуэтом): точечный прогон Chromium на своём
// дев-сервере, порт E2E_PORT (по умолчанию 5564), VITE_PLAY_MODE=classic — режим задаёт адрес (?classic / ?web).
//   E2E_PORT=5564 npx playwright test -c playwright.dr103b.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5564);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]dragon-blend-63-game\.spec\.ts$/,
  timeout: 420_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
