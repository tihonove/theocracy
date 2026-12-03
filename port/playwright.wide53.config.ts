// Этап 53 (экран во всё окно): спеки широкого кадра на /play.html — только дев-сервер:
//   npx playwright test -c playwright.wide53.config.ts            (порт E2E_PORT, по умолчанию 5192; поднятый — WIDE_REUSE=1)
// Берёт wide-*.spec.ts и, как регресс веб-страницы этапа 52, scroll-web-game.spec.ts (он ждёт VITE_PLAY_MODE=classic и
// окно 1000×800 — как проект dev playwright.config.ts). В общий `npm run e2e` wide-*.spec.ts пока не входят.
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5192);
const url = `http://localhost:${port}`;
export default defineConfig({
  testDir: 'tests/e2e',
  // по имени файла: путь worktree (…/53-wide-screen/…) сам содержит «wide-» — без якоря брались все спеки каталога
  testMatch: /[\\/](wide-[^\\/]*|scroll-web-game)\.spec\.ts$/,
  timeout: 180_000,
  workers: 1,
  use: { viewport: { width: 1000, height: 800 }, baseURL: url },
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: !!process.env.WIDE_REUSE, env: { VITE_PLAY_MODE: 'classic' } }],
});
