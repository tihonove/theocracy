// Этап 80, критерий 4 — прогон lists80.spec.ts на /play.html (веб-режим, широкое окно) на своём дев-сервере без перезагрузки по
// правкам (в worktree параллельно правят код — vite не должен перезагружать страницу посреди прогона).
//   cd port && E2E_PORT=5333 npx playwright test -c ../stages/80-feedback-17/src/lists80.config.mts
// Снимки — ~/workspace/theocracy/work/80-feedback-17/lists/ (не в git).
import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';
const port = Number(process.env.E2E_PORT ?? 5333);
const url = `http://localhost:${port}`;
const vp = { width: 1920, height: 1080 }; // число: окно веб-режима (как у человека)
const here = import.meta.dirname, portDir = resolve(here, '../../../port');
export default defineConfig({
  testDir: here,
  testMatch: /lists80\.spec\.mts$/,
  timeout: 420_000,
  workers: 1,
  outputDir: `${process.env.HOME}/workspace/theocracy/work/80-feedback-17/lists/pw`,
  use: { baseURL: url, viewport: vp },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: vp } }],
  webServer: [{ command: `npx vite --port ${port} --strictPort --config ${resolve(here, 'vite-nohmr.config.mts')}`, cwd: portDir, url, reuseExistingServer: false, timeout: 120_000 }],
});
