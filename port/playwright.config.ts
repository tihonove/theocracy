// Браузерные прогоны: `npm run e2e` (серверы поднимает сам). Порты: E2E_PORT (по умолчанию 5199) и два следующих.
//   dev          — дев-сервер (файлы с сервера): smoke.spec.ts, lab.spec.ts (лаборатория), game.spec.ts (страница игры, этап 6);
//   build-server — сборка «файлы с сервера» (dist/) + vite preview: build-server.spec.ts;
//   build-user   — сборка «принеси свои» (VITE_GAME_FILES=user, dist-user/) + vite preview: build-user.spec.ts.
// Этап 52: все три сервера — VITE_PLAY_MODE=classic: /play.html без параметра — классический режим (как до этапа), прежние
// спеки не меняются; веб-режим спеки просят явно — /play.html?web (scroll-web-game.spec.ts).
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5199);
const url = (p: number) => `http://localhost:${p}`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /.*\.spec\.ts/,
  timeout: 120_000,
  use: { viewport: { width: 1000, height: 800 } },
  projects: [
    // этап 53: шаблон dev без якоря цеплял wide-province.spec.ts (…province.spec.ts); широкие спеки — только
    // playwright.wide53.config.ts / playwright.perf53.config.ts (по имени файла: путь worktree сам содержит «wide-»)
    { name: 'dev', testMatch: /(smoke|lab|game|realm|province|flow|windows)\.spec\.ts/, testIgnore: /[\\/]wide[^\\/]*\.spec\.ts$/, use: { baseURL: url(port) } },
    { name: 'build-server', testMatch: /build-server\.spec\.ts/, use: { baseURL: url(port + 1) } },
    { name: 'build-user', testMatch: /(build-user|music-user)\.spec\.ts/, use: { baseURL: url(port + 2) } },
  ],
  webServer: [
    { command: `npx vite --port ${port} --strictPort`, url: url(port), reuseExistingServer: false, env: { VITE_PLAY_MODE: 'classic' } },
    {
      command: `npx vite build --outDir dist && npx vite preview --outDir dist --port ${port + 1} --strictPort`,
      url: url(port + 1), reuseExistingServer: false, env: { VITE_GAME_FILES: 'server', VITE_PLAY_MODE: 'classic' },
    },
    {
      command: `npx vite build --outDir dist-user && npx vite preview --outDir dist-user --port ${port + 2} --strictPort`,
      url: url(port + 2), reuseExistingServer: false, env: { VITE_GAME_FILES: 'user', VITE_PLAY_MODE: 'classic' },
    },
  ],
});
