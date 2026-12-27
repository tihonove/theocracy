// Этап 106: сайт в корне домена (Cloudflare) и «сайт переехал» на старом адресе.
//   E2E_PORT=5590 npx playwright test -c playwright.cf106.config.ts        — сборки и превью (E2E_PORT — новый сайт в корне,
//     E2E_PORT+1 — старый под /theocracy/ с плашкой VITE_MOVED_TO на новый);
//   CF_URL=http://localhost:5592/ npx playwright test -c playwright.cf106.config.ts --project 'root-*' — то, что уже поднято
//     (`wrangler dev`) или живой сайт; серверы не поднимаются.
// Проекты root-* — спек сайта этапа 58 (tests/e2e/pages-site.spec.ts), тот же, что под /theocracy/ (playwright.pages58.config.ts);
// moved — перенос сохранений со старого адреса на новый (tests/e2e/pages-moved106.spec.ts).
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5590), old = port + 1;
const live = process.env.CF_URL;
const root = live ? (live.endsWith('/') ? live : live + '/') : `http://localhost:${port}/`;
const site = /[\\/]tests[\\/]e2e[\\/]pages-site\.spec\.ts$/;
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 180_000,
  workers: 1,
  use: { viewport: { width: 1000, height: 800 } },
  projects: [
    ...(['chromium', 'firefox', 'webkit'] as const).map(b => ({ name: `root-${b}`, testMatch: site, use: { browserName: b, baseURL: root } })),
    { name: 'moved', testMatch: /[\\/]tests[\\/]e2e[\\/]pages-moved106\.spec\.ts$/, use: { browserName: 'chromium' as const, baseURL: `http://localhost:${old}/theocracy/` } },
  ],
  webServer: live ? undefined : [
    { command: `npm run build:cloudflare && node scripts/pages-preview.ts --port ${port} --dir dist-cloudflare --base /`, url: root, timeout: 180_000 },
    { command: `npx vite build --outDir dist-moved && node scripts/pages-preview.ts --port ${old} --dir dist-moved --base /theocracy/`,
      env: { VITE_GAME_FILES: 'user', VITE_PAGES: '1', VITE_BASE: '/theocracy/', VITE_MOVED_TO: root }, url: `http://localhost:${old}/theocracy/`, timeout: 180_000 },
  ],
});
