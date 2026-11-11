// Дев-сервер для будущего просмотрщика ресурсов (кусок D): файлы игры раздаются как /game/<путь от каталога игры>.
// Страницы просмотрщика ещё нет. Данные в репозиторий не кладутся; путь — THEO_GAME_DIR (см. src/node/gamedata.ts).
import { defineConfig } from 'vitest/config';
import sirv from 'sirv';
import { gameDir } from './src/node/gamedata.ts';

export default defineConfig({
  build: { target: 'es2022' },
  plugins: [{
    name: 'game-data',
    configureServer(s) { s.middlewares.use('/game', sirv(gameDir(), { dev: true })); },
  }],
  test: { include: ['tests/**/*.test.ts'] },
});
