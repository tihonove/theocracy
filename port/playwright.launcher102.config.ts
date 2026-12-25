// Этап 102 (лаунчер — первая страница): точечный прогон Chromium на своих дев-серверах, порты E2E_PORT (по умолчанию 5552) и
// следующий: «файлы с сервера» (проект server: готово → Играть / Продолжить, лаборатория и старые адреса) и «принеси свои»
// (VITE_GAME_FILES=user, проект user: нет файлов, ошибка «не те файлы», показ импорта). VITE_PLAY_MODE=classic — как проект dev
// общего конфига (там этот же спек идёт на дев-сервере «файлы с сервера»; тесты режима user в нём пропускаются).
//   E2E_PORT=5552 npx playwright test -c playwright.launcher102.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5552);
const url = (p: number) => `http://localhost:${p}`;
const vp = { width: 1440, height: 900 };
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]launcher-102-game\.spec\.ts$/,
  timeout: 180_000,
  workers: 1,
  use: { viewport: vp },
  projects: [
    { name: 'server', use: { ...devices['Desktop Chrome'], viewport: vp, baseURL: url(port) } },
    { name: 'user', use: { ...devices['Desktop Chrome'], viewport: vp, baseURL: url(port + 1) } },
  ],
  webServer: [
    { command: `npx vite --port ${port} --strictPort`, url: url(port), reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } },
    { command: `npx vite --port ${port + 1} --strictPort`, url: url(port + 1), reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic', VITE_GAME_FILES: 'user' } },
  ],
});
