// Этап 106: проверка копии игры (из Steam) — своя сборка «принеси свои файлы» (как `npm run build:user`, каталог dist-steam106) и
// vite preview на порту E2E_PORT (по умолчанию 5594). Копия — папка, zip или образ:
//   STEAM106_COPY=~/steam-game npx playwright test -c playwright.steam106.config.ts   — без переменной тест пропускается
// Обычно его зовёт node stages/106-release-prep/src/check-steam.ts (STEAM106_RESULT — куда писать пройденные шаги).
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5594);
const baseURL = `http://localhost:${port}`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]pages-steam106\.spec\.ts$/, // по имени файла в tests/e2e (путь worktree — не в счёт)
  timeout: 900_000,
  workers: 1,
  use: { ...devices['Desktop Chrome'], viewport: { width: 1000, height: 800 }, baseURL },
  projects: [{ name: 'chromium' }],
  webServer: process.env.STEAM106_COPY ? [{ command: `npx vite build --outDir dist-steam106 && npx vite preview --outDir dist-steam106 --port ${port} --strictPort`,
    url: baseURL, reuseExistingServer: false, timeout: 300_000, env: { VITE_GAME_FILES: 'user' } }] : undefined,
});
