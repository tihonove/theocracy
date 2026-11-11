import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import sirv from 'sirv';

// Данные игры (распакованные из setup.EXE) лежат вне репозитория; путь — GAME_DATA.
const gameData = process.env.GAME_DATA ?? resolve(__dirname, '../install/data');

export default defineConfig({
  build: { target: 'es2022' },
  plugins: [{
    name: 'game-data',
    configureServer(s) { s.middlewares.use('/game', sirv(gameData, { dev: true })); },
  }],
});
