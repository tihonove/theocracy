// Браузерные прогоны: `npm run e2e` (серверы поднимает сам). Порты: E2E_PORT (по умолчанию 5199) и два следующих.
//   dev          — дев-сервер (файлы с сервера): smoke.spec.ts, lab.spec.ts (лаборатория), game.spec.ts (страница игры, этап 6);
//   build-server — сборка «файлы с сервера» (dist/) + vite preview: build-server.spec.ts;
//   build-user   — сборка «принеси свои» (VITE_GAME_FILES=user, dist-user/) + vite preview: build-user.spec.ts, music-user.spec.ts,
//                  build-user-image59.spec.ts (этап 59, образ диска на собранных в тесте образах; настоящие — playwright.image59.config.ts),
//                  build-user-video61.spec.ts (этап 61, ролики из собранного образа; замер на настоящих — playwright.video61.config.ts).
// Этап 106: в сборках сайта лаборатории нет; здесь она включена (VITE_LAB=1) — эти спеки ходят и в неё.
// Этап 52: все три сервера — VITE_PLAY_MODE=classic: /play.html без параметра — классический режим (как до этапа), прежние
// спеки не меняются; веб-режим спеки просят явно — /play.html?web (scroll-web-game.spec.ts).
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5199);
const url = (p: number) => `http://localhost:${p}`;
export default defineConfig({
  testDir: 'tests/e2e',
  // этап 54 (кр. 6): шаблоны привязаны к каталогу tests/e2e/ и к концу имени — Playwright сверяет их с абсолютным путём,
  // каталог worktree (…/53-wide-screen/…) не должен совпадать; проверяет tests/e2e-configs.test.ts
  testMatch: /[\\/]tests[\\/]e2e[\\/][^\\/]+\.spec\.ts$/,
  timeout: 120_000,
  use: { viewport: { width: 1000, height: 800 } },
  projects: [
    // этап 53/54: шаблоны заякорены на имя файла в tests/e2e/ (путь worktree сам может содержать «wide-», «lab», «game»);
    // широкие спеки (wide*) и замеры (*-timing, *-perf) — свои конфиги (wide53, perf53, timing…), в dev не входят
    { name: 'dev', testMatch: /[\\/]tests[\\/]e2e[\\/][^\\/]*(smoke|lab|game|realm|province|flow|windows)\.spec\.ts$/, testIgnore: /[\\/]tests[\\/]e2e[\\/](wide[^\\/]*|[^\\/]*-timing|[^\\/]*-perf)\.spec\.ts$/, use: { baseURL: url(port) } },
    { name: 'build-server', testMatch: /[\\/]tests[\\/]e2e[\\/]build-server\.spec\.ts$/, use: { baseURL: url(port + 1) } },
    { name: 'build-user', testMatch: /[\\/]tests[\\/]e2e[\\/](build-user|music-user|build-user-image59|build-user-video61)\.spec\.ts$/, use: { baseURL: url(port + 2) } },
  ],
  webServer: [
    { command: `npx vite --port ${port} --strictPort`, url: url(port), reuseExistingServer: false, env: { VITE_PLAY_MODE: 'classic' } },
    {
      command: `npx vite build --outDir dist && npx vite preview --outDir dist --port ${port + 1} --strictPort`,
      url: url(port + 1), reuseExistingServer: false, env: { VITE_GAME_FILES: 'server', VITE_PLAY_MODE: 'classic', VITE_LAB: '1' },
    },
    {
      command: `npx vite build --outDir dist-user && npx vite preview --outDir dist-user --port ${port + 2} --strictPort`,
      url: url(port + 2), reuseExistingServer: false, env: { VITE_GAME_FILES: 'user', VITE_PLAY_MODE: 'classic', VITE_LAB: '1' },
    },
  ],
});
