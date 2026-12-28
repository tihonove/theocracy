// Дев-сервер и сборка порта. Порт: `npm run dev -- --port 5180` или PORT=5180; слушает все адреса (открывается с хоста).
import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { gameFilesPlugin } from './src/platform/node/vite-plugin.ts';
import { musicPlugin } from './src/platform/node/music-plugin.ts';
import { workPlugin } from './src/lab/node/work-plugin.ts';
import { pagesPlugin } from './src/platform/node/pages-plugin.ts';
import { sitePlugin } from './src/platform/node/site-plugin.ts';
import { videoPlugin } from './src/platform/node/video-plugin.ts';

const repo = resolve(import.meta.dirname, '..');
export const loadersSrc = resolve(repo, 'stages/2-resources/out/loaders/src');
// этап 58: VITE_BASE — база адресов (на GitHub Pages /theocracy/), без неё — «/».
// этап 106: лаборатория — только на дев-сервере; в сборки она не идёт (src/platform/node/pages-plugin.ts), кроме VITE_LAB=1 — сборки
// для e2e, которые проверяют её саму.
// этап 102: index.html всех сборок и дев-сервера — лаунчер (src/app/launcher/; с параметрами лаборатории — она, src/lab/page.ts,
// если есть); игра — play.html.
const page = (f: string) => resolve(import.meta.dirname, f);

export default defineConfig(({ command }) => ({
  base: process.env.VITE_BASE || '/',
  define: { 'import.meta.env.VITE_LAB': String(command === 'serve' || process.env.VITE_LAB === '1') }, // есть ли лаборатория: в сборках false — её ветка вырезается
  resolve: { alias: { '@loaders': loadersSrc } },
  server: {
    host: true,
    port: Number(process.env.PORT ?? 5173),
    fs: { allow: [repo] }, // загрузчики этапа 2 лежат вне port/
  },
  preview: { host: true, port: Number(process.env.PORT ?? 4173) },
  // страницы: лаунчер и лаборатория (index.html, этап 102), игра (play.html, этап 6) и политика конфиденциальности (privacy.html,
  // этап 64 — статическая, без скриптов, ссылка «в игру» — play.html; текст сверен с кодом — stages/64-privacy/out/assumptions.md)
  build: { target: 'es2022', rolldownOptions: { input: { index: page('index.html'), play: page('play.html'), privacy: page('privacy.html') } } },
  plugins: [gameFilesPlugin(), musicPlugin(), videoPlugin(), workPlugin(), pagesPlugin(), sitePlugin()], // sitePlugin — этап 106: сборка для Cloudflare (VITE_SITE_URL) и пересылка со старого адреса (VITE_MOVED_TO); без них — null; // musicPlugin — музыка /music/ (этап 22); videoPlugin — ролики /video/ для локального режима (этап 61, не в сборку); workPlugin — сохранения эталона из work/ для каталога лаборатории
}));
