// Дев-сервер просмотрщика ресурсов (`npm run viewer`, страница — index.html, код — viewer/):
// файлы игры — /game/<путь от каталога игры>, CD — /cd/…, кадры эталона — /refs/…, отчёт и пометки — /api/… (viewer/server.ts).
// Данные в репозиторий не кладутся; пути — THEO_GAME_DIR / THEO_CD_DIR / THEO_REFS_DIR / THEO_MARKS_FILE.
import { defineConfig } from 'vitest/config';
import { viewerPlugin } from './viewer/server.ts';

export default defineConfig({
  build: { target: 'es2022' },
  server: { watch: { ignored: ['**/marks.json', '**/marks.json.tmp', '**/node_modules/**'] } },
  plugins: [viewerPlugin()],
  test: { include: ['tests/**/*.test.ts'] },
});
