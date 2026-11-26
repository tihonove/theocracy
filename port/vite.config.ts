// Дев-сервер и сборка порта. Порт: `npm run dev -- --port 5180` или PORT=5180; слушает все адреса (открывается с хоста).
import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { gameFilesPlugin } from './src/platform/node/vite-plugin.ts';
import { musicPlugin } from './src/platform/node/music-plugin.ts';
import { workPlugin } from './src/lab/node/work-plugin.ts';

const repo = resolve(import.meta.dirname, '..');
export const loadersSrc = resolve(repo, 'stages/2-resources/out/loaders/src');

export default defineConfig({
  resolve: { alias: { '@loaders': loadersSrc } },
  server: {
    host: true,
    port: Number(process.env.PORT ?? 5173),
    fs: { allow: [repo] }, // загрузчики этапа 2 лежат вне port/
  },
  preview: { host: true, port: Number(process.env.PORT ?? 4173) },
  // две страницы: лаборатория (index.html) и игра (play.html, этап 6)
  build: { target: 'es2022', rolldownOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), play: resolve(import.meta.dirname, 'play.html') } } },
  plugins: [gameFilesPlugin(), musicPlugin(), workPlugin()], // musicPlugin — музыка /music/ (этап 22); workPlugin — сохранения эталона из work/ для каталога лаборатории
});
