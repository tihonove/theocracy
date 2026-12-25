// Этап 54: e2e на одном дев-сервере (порт E2E_PORT, по умолчанию 5188), классический режим, без серверов сборок —
// для повторов одного спека под нагрузкой. Спек задаётся в командной строке:
//   cd port && npx playwright test -c playwright.s54.config.ts tests/e2e/lab.spec.ts:115 --repeat-each=20 --workers=1
// Уже поднятый сервер на этом порту — S54_REUSE=1. Спеки сборок (build-*, music-user) и замеры (*-timing) сюда не входят:
// им нужны свои серверы и настройки; широкие спеки этапа 53 (wide*), вывод этапа 55 (scale-*), облако этапа 67 (cloud67-*: свои серверы) и замеры *-perf — тоже (свои конфиги). Шаблон привязан к каталогу tests/e2e/ и к имени файла — путь worktree не влияет.
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5188);
const url = `http://localhost:${port}`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/](?!build-|music-user|wide|scale-|pages-|cloud67-|deploy64-)[^\\/]*(?<!-timing|-perf)\.spec\.ts$/,
  timeout: 120_000,
  use: { viewport: { width: 1000, height: 800 }, baseURL: url },
  webServer: [{ command: `npx vite --port ${port} --strictPort`, env: { VITE_PLAY_MODE: 'classic' }, url, reuseExistingServer: !!process.env.S54_REUSE }],
});
