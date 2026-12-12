// Этап 59: образ диска в сборке «принеси свои» (VITE_GAME_FILES=user, классический режим) — своя сборка (dist-image59/) и
// vite preview на порту E2E_PORT (по умолчанию 5192):
//   npx playwright test -c playwright.image59.config.ts                         — всё: быстрый спек + настоящие образы с замерами
//   npx playwright test -c playwright.image59.config.ts build-user-image59      — только быстрый (собранные в тесте образы)
//   npx playwright test -c playwright.image59.config.ts image59-perf            — только настоящие образы (IMAGES_DIR, по умолчанию
//                                                                                 ~/workspace/theocracy/raw/images; нет — пропуск)
//   IMAGE59_ALL_USER=1 npx playwright test -c playwright.image59.config.ts build-user music-user — прежние спеки сборки на 5192
//   IMAGE59_PAGES=1 npx playwright test -c playwright.image59.config.ts         — то же на сборке для GitHub Pages (этап 58:
//     VITE_PAGES=1, база /theocracy/, страница игры — корень; превью как на Pages — scripts/pages-preview.ts) на порту
//     E2E_PORT (по умолчанию 5194), адрес http://localhost:5194/theocracy/; спеки открывают корень с ?classic
// Быстрый спек идёт и в общем `npm run e2e` (проект build-user); замер с настоящими образами — только здесь (*-perf).
import { defineConfig } from '@playwright/test';
const pages = !!process.env.IMAGE59_PAGES;
const port = Number(process.env.E2E_PORT ?? (pages ? 5194 : 5192));
const url = pages ? `http://localhost:${port}/theocracy/` : `http://localhost:${port}`;
const env = { VITE_GAME_FILES: 'user', VITE_PLAY_MODE: 'classic' }; // обычная сборка — как build-user общего конфига
export default defineConfig({
  testDir: 'tests/e2e',
  // IMAGE59_ALL_USER=1 — и прежние спеки сборки «принеси свои» (build-user, music-user) на этом же сервере
  testMatch: process.env.IMAGE59_ALL_USER ? /[\\/]tests[\\/]e2e[\\/](build-user-image59|image59-perf|build-user|music-user)\.spec\.ts$/
    : /[\\/]tests[\\/]e2e[\\/](build-user-image59|image59-perf)\.spec\.ts$/,
  timeout: 900_000,
  workers: 1,
  use: { baseURL: url, viewport: { width: 1000, height: 800 } },
  webServer: [pages ? {
    command: `npx vite build --outDir dist-image59-pages && node scripts/pages-preview.ts --port ${port} --dir dist-image59-pages --base /theocracy/`,
    url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 300_000, env: { VITE_GAME_FILES: 'user', VITE_PAGES: '1', VITE_BASE: '/theocracy/' }, // как на сайте: режим по умолчанию — веб, спеки просят ?classic
  } : {
    command: `npx vite build --outDir dist-image59 && npx vite preview --outDir dist-image59 --port ${port} --strictPort`,
    url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 300_000, env,
  }],
});
