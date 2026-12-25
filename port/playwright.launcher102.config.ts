// Этап 102 (лаунчер — первая страница): точечный прогон Chromium на своих серверах, порты от E2E_PORT (по умолчанию 5552):
//   server      — дев-сервер «файлы с сервера» (E2E_PORT): готово → Играть / Продолжить (широкий и телефон), имя сохранения из игры,
//                 лаборатория и старые адреса;
//   user        — дев-сервер «принеси свои» (VITE_GAME_FILES=user, E2E_PORT+1), широкий экран: нет файлов → настоящий импорт папки
//                 игры (~/workspace/theocracy/raw/installed, LAUNCHER102_FOLDER) → готово → Играть → меню; ошибка → ещё раз →
//                 импорт; «Удалить файлы игры»; образ диска (LAUNCHER102_IMAGE=1 — долгий, гонять отдельно; нет образа — пропуск);
//   user-phone  — тот же сервер, телефон 390×844;
//   cloud       — дев-сервер «файлы с сервера» с VITE_CLOUD_API (E2E_PORT+2) + сервер облака этапа 65 в памяти (E2E_PORT+3) +
//                 подставной «Google» dev-idp (E2E_PORT+4); скрипт Google — заглушка в спеке (как cloud67-sync.spec.ts).
// VITE_PLAY_MODE=classic — как проект dev общего конфига (там этот же спек идёт на дев-сервере «файлы с сервера»; тесты других
// режимов в нём пропускаются). Снимки состояний облака — LAUNCHER102_SHOTS=<каталог> (stages/102-launcher/src/shots.ts).
//   E2E_PORT=5552 npx playwright test -c playwright.launcher102.config.ts
import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5552);
const url = (p: number) => `http://localhost:${p}`;
const vp = { width: 1440, height: 900 };
const API = port + 3, IDP = port + 4;
process.env.LAUNCHER102_API = `http://localhost:${API}`; // спек (тот же процесс) ходит в API и idp как «другое устройство»
process.env.LAUNCHER102_IDP = `http://127.0.0.1:${IDP}`;
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/]launcher-102-game\.spec\.ts$/,
  timeout: 300_000,
  workers: 1,
  use: { viewport: vp },
  projects: [
    { name: 'server', use: { ...devices['Desktop Chrome'], viewport: vp, baseURL: url(port) } },
    { name: 'user', use: { ...devices['Desktop Chrome'], viewport: vp, baseURL: url(port + 1) } },
    { name: 'user-phone', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, baseURL: url(port + 1) } },
    { name: 'cloud', use: { ...devices['Desktop Chrome'], viewport: vp, baseURL: url(port + 2) } },
  ],
  webServer: [
    { command: `npx vite --port ${port} --strictPort`, url: url(port), reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic' } },
    { command: `npx vite --port ${port + 1} --strictPort`, url: url(port + 1), reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000, env: { VITE_PLAY_MODE: 'classic', VITE_GAME_FILES: 'user' } },
    { command: `npx vite --port ${port + 2} --strictPort`, url: url(port + 2), reuseExistingServer: !!process.env.E2E_REUSE, timeout: 120_000,
      env: { VITE_PLAY_MODE: 'classic', VITE_CLOUD_API: `http://localhost:${API}` } },
    { command: 'node scripts/dev-idp.ts', cwd: '../server', env: { DEV_IDP_PORT: String(IDP), DEV_IDP_HOST: '127.0.0.1' },
      url: `http://127.0.0.1:${IDP}/certs`, reuseExistingServer: false, timeout: 30_000 },
    { command: 'node src/main.ts', cwd: '../server', url: `http://127.0.0.1:${API}/healthz`, reuseExistingServer: false, timeout: 30_000,
      env: { PORT: String(API), HOST: '127.0.0.1', DB_PATH: ':memory:', GOOGLE_JWKS_URL: `http://127.0.0.1:${IDP}/certs` } },
  ],
});
