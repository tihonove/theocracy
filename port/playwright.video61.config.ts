// Этап 61, ролики. Два сервера: сборка «принеси свои» (VITE_GAME_FILES=user, классика; dist-video61/ + vite preview) на порту
// E2E_PORT (по умолчанию 5192) и дев-сервер для страницы-спайка на E2E_PORT+1.
//   npx playwright test -c playwright.video61.config.ts build-user-video61   — быстрый: собранный в тесте образ с маленькими
//                                                                            роликами → импорт → очередь → <video> (Chromium)
//   npx playwright test -c playwright.video61.config.ts video61-import-perf  — замер на настоящих образах (IMAGES_DIR, по
//                                                                            умолчанию ~/workspace/theocracy/raw/images; нет — пропуск)
//   npx playwright test -c playwright.video61.config.ts video61-path-perf    — полный путь на настоящем образе CD2 (.mdf+.mds):
//                                                                            импорт → заставки → josda → заставка → Load → scroll
//   npx playwright test -c playwright.video61.config.ts video61-perf         — спайк: один ролик .mpg → WebM → <video>
//   VIDEO61_ALL=1 …                                                          — плюс Firefox и WebKit (итог: играет или пропуск)
// Ролики спайка — из VIDEO_DIR (по умолчанию ~/workspace/theocracy/raw/video); нет — пропуск. В сборку ролики не входят.
//   VIDEO61_PAGES=1 npx playwright test -c playwright.video61.config.ts build-user-video61 — первый тест быстрого спека на
//                                                                            сборке для GitHub Pages (VITE_PAGES=1, база /theocracy/,
//                                                                            превью scripts/pages-preview.ts): воркер перекодирования
//                                                                            и все запросы — под /theocracy/, ответов ≥ 400 нет
// Быстрый спек входит и в общий `npm run e2e` (проект build-user); замеры (*-perf) — только здесь.
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5192);
const url = (p: number) => `http://localhost:${p}`;
const all = !!process.env.VIDEO61_ALL;
const pages = !!process.env.VIDEO61_PAGES;
const browsers = [
  { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1000, height: 800 }, launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } } },
  ...(all ? [
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1000, height: 800 }, launchOptions: { firefoxUserPrefs: { 'media.autoplay.default': 0, 'media.autoplay.blocking_policy': 0 } } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1000, height: 800 } } },
  ] : []),
];
const SPIKE = /[\\/]tests[\\/]e2e[\\/]video61-perf\.spec\.ts$/; // имя *-perf: в общий конфиг не входит (tests/e2e-configs.test.ts)
const USER = /[\\/]tests[\\/]e2e[\\/](build-user-video61|video61-import-perf|video61-path-perf)\.spec\.ts$/;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: [SPIKE, USER],
  timeout: 900_000,
  workers: 1,
  use: { viewport: { width: 1000, height: 800 } },
  projects: pages ? browsers.map(b => ({ ...b, name: `${b.name}-pages`, testMatch: USER, use: { ...b.use, baseURL: `${url(port)}/theocracy/` } })) : [
    ...browsers.map(b => ({ ...b, name: `${b.name}`, testMatch: USER, use: { ...b.use, baseURL: url(port) } })),
    ...browsers.map(b => ({ ...b, name: `${b.name}-spike`, testMatch: SPIKE, use: { ...b.use, baseURL: url(port + 1) } })),
  ],
  webServer: pages ? [{
    command: `npx vite build --outDir dist-video61-pages && node scripts/pages-preview.ts --port ${port} --dir dist-video61-pages --base /theocracy/`,
    url: `${url(port)}/theocracy/`, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 300_000, env: { VITE_GAME_FILES: 'user', VITE_PAGES: '1', VITE_BASE: '/theocracy/' },
  }] : [
    {
      command: `npx vite build --outDir dist-video61 && npx vite preview --outDir dist-video61 --port ${port} --strictPort`,
      url: url(port), reuseExistingServer: !!process.env.E2E_REUSE, timeout: 300_000, env: { VITE_GAME_FILES: 'user', VITE_PLAY_MODE: 'classic' },
    },
    { command: `npx vite --port ${port + 1} --strictPort`, url: url(port + 1), reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000 },
  ],
});
