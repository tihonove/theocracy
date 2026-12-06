// Этап 55 (сглаживание при увеличении кадра): спеки вывода кадра на /play.html — только дев-сервер:
//   npx playwright test -c playwright.scale55.config.ts            (порт E2E_PORT, по умолчанию 5188; поднятый — SCALE_REUSE=1)
// Берёт scale-*.spec.ts (окна, devicePixelRatio, переключатель, запасной путь — сами спеки). В общий `npm run e2e` не входят.
// VITE_PLAY_MODE=classic — как у wide53: веб-режим спеки просят явно (?web).
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5188);
const url = `http://localhost:${port}`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]scale-[^\\/]*\.spec\.ts$/, // по имени файла в tests/e2e (путь worktree — не в счёт)
  timeout: 180_000,
  workers: 1,
  use: { viewport: { width: 1000, height: 800 }, baseURL: url },
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.SCALE_REUSE, env: { VITE_PLAY_MODE: 'classic' } }],
});
