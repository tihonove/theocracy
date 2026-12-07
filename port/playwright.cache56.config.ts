// Этап 56 (кр. 7): локальная копия файлов игры — только file-cache56-game.spec.ts на своём дев-сервере (порт E2E_PORT,
// по умолчанию 5188), классический режим. Спек входит и в проект dev общего конфига (имя *-game.spec.ts).
//   npx playwright test -c playwright.cache56.config.ts
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5188);
const url = `http://localhost:${port}`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]file-cache56-game\.spec\.ts$/,
  timeout: 300_000,
  workers: 1,
  use: { baseURL: url, viewport: { width: 1000, height: 800 } },
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: false, env: { VITE_PLAY_MODE: 'classic' } }],
});
