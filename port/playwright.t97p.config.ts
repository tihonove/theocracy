// Этап 97: замер на настоящих роликах уроков туториала (tutorial97-movies-perf; долго — имя *-perf, в общий e2e не входит).
// Дев-сервер на порту E2E_PORT (по умолчанию 5501; свои порты этапа — 5500–5507), ролики — из THEO_VIDEO_DIR дев-сервера
// (по умолчанию ~/workspace/theocracy/raw/video, уроки — tutorial/); нет — пропуск. Chromium.
//   ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock sh -c "E2E_PORT=5501 npx playwright test -c playwright.t97p.config.ts"
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5501);
const url = `http://localhost:${port}`;
const vp = { width: 1000, height: 800 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]tutorial97-movies-perf\.spec\.ts$/,
  timeout: 2_400_000,
  workers: 1,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } }],
});
