// Этап 106: сайт на Cloudflare — в корне домена, на одном адресе с сервером облачных сохранений.
//   E2E_PORT=5590 npx playwright test -c playwright.cf106.config.ts   — порты: E2E_PORT — новый сайт (`wrangler dev`: тот же движок, что
//     у Cloudflare, вход не нужен; пути /v1/* и /healthz он пересылает серверу), +1 — старый под /theocracy/ с пересылкой на новый,
//     +2 — сервер облака этапа 65 (база в памяти), +3 — подставной Google;
//   CF_URL=https://theocracy.tihonove.dev/ npx playwright test -c playwright.cf106.config.ts --project 'root-*'   — живой сайт.
// root-* — спек сайта этапа 58, тот же, что под /theocracy/ (playwright.pages58.config.ts); moved — пересылка и архив сохранений;
// cloud — вход и слоты через адрес сайта.
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5590), old = port + 1, api = port + 2, idp = port + 3;
const live = process.env.CF_URL;
const root = live ? (live.endsWith('/') ? live : live + '/') : `http://localhost:${port}/`;
const dir = 'dist-cf106'; // своя сборка: адрес облака — здешний, выкладывать её нельзя
const site = /[\\/]tests[\\/]e2e[\\/]pages-site\.spec\.ts$/;
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 180_000,
  workers: 1,
  use: { viewport: { width: 1000, height: 800 } },
  projects: [
    ...(['chromium', 'firefox', 'webkit'] as const).map(b => ({ name: `root-${b}`, testMatch: site, use: { browserName: b, baseURL: root } })),
    { name: 'moved', testMatch: /[\\/]tests[\\/]e2e[\\/]pages-moved106\.spec\.ts$/, use: { browserName: 'chromium' as const, baseURL: `http://localhost:${old}/theocracy/` } },
    { name: 'cloud', testMatch: /[\\/]tests[\\/]e2e[\\/]pages-cloud106\.spec\.ts$/, use: { browserName: 'chromium' as const, baseURL: root } },
  ],
  webServer: live ? undefined : [
    { command: 'node tests/lib/test-idp.ts', env: { DEV_IDP_PORT: String(idp) }, url: `http://127.0.0.1:${idp}/certs`, timeout: 30_000 },
    { command: 'node src/main.ts', cwd: '../server', url: `http://127.0.0.1:${api}/healthz`, timeout: 30_000,
      env: { PORT: String(api), HOST: '127.0.0.1', DB_PATH: ':memory:', GOOGLE_JWKS_URL: `http://127.0.0.1:${idp}/certs` } },
    // --host — куда уходит fetch() из Worker: здесь — здешний сервер, на Cloudflare — запись DNS
    { command: `npm run build:cloudflare -- --outDir ${dir} && npx --yes wrangler@4.177.0 dev --port ${port} --assets ${dir} --host localhost:${api} --upstream-protocol http`,
      env: { VITE_CLOUD_API: `http://localhost:${port}`, WRANGLER_SEND_METRICS: 'false', CI: '1' }, url: root, timeout: 240_000 },
    { command: `npx vite build --outDir dist-moved && node scripts/pages-preview.ts --port ${old} --dir dist-moved --base /theocracy/`,
      env: { VITE_GAME_FILES: 'user', VITE_PAGES: '1', VITE_BASE: '/theocracy/', VITE_MOVED_TO: root }, url: `http://localhost:${old}/theocracy/`, timeout: 180_000 },
  ],
});
