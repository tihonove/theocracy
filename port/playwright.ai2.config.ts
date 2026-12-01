// Браузерные прогоны своего ИИ (этапы 43–44) отдельно от общего `npm run e2e` (там они тоже идут — проект dev):
//   npx playwright test -c playwright.ai2.config.ts            # дев-сервер на E2E_PORT (по умолчанию 5192 — порт этапа 44)
// Только ai2-*.spec.ts: переключатель ИИ на /play.html, карты своих провинций в партии, вид лаборатории `ai2`.
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5192); // число: дев-порт этапа 44
const url = `http://localhost:${port}`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]ai2-[^\\/]*\.spec\.ts$/, // по имени файла: путь worktree этапа тоже содержит «ai2-»
  timeout: 180_000,
  workers: 1,
  use: { viewport: { width: 1000, height: 800 }, baseURL: url },
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: false, timeout: 180_000 }],
});
