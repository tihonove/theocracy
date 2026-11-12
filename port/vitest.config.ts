// Тесты: `npm run check` — без эталона; `npm run check:full` (THEO_FULL=1) — плюс tests/full/ (нужен живой эталон).
// Покрытие: модули симуляции из таблицы src/modules.ts и модули этапа 5 (platform, lab) — не ниже 90 % строк каждый.
// Исключены (только браузер: DOM, IndexedDB, выбор файлов) — их проходит Playwright (tests/e2e/), список и причины —
// stages/5-core/out/how-to-run.md, «Покрытие».
import { defineConfig } from 'vitest/config';
import { loadersSrc } from './vite.config.ts';
import { existsSync } from 'node:fs';
import { MODULES } from './src/modules.ts';

const full = !!process.env.THEO_FULL;
// заявленные, но не начатые модули (каталога нет) порог не получают
const sim = MODULES.filter(m => m.layer === 'sim' && existsSync(m.dir));
const covered = [...sim.map(m => m.dir), 'src/platform', 'src/lab'];
/** Только браузер — покрывает Playwright. */
export const BROWSER_ONLY = ['src/platform/idb.ts', 'src/platform/pick.ts', 'src/lab/main.ts', 'src/lab/boot.ts'];

export default defineConfig({
  resolve: { alias: { '@loaders': loadersSrc } },
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: full ? [] : ['tests/full/**'],
    testTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: covered.map(d => `${d}/**/*.ts`),
      exclude: BROWSER_ONLY,
      reporter: ['text-summary', 'text'],
      reportsDirectory: 'coverage',
      thresholds: Object.fromEntries(covered.map(d => [`${d}/**/*.ts`, { lines: 90 }])),
    },
  },
});
