// Тесты: `npm run check` — без эталона; `npm run check:full` (THEO_FULL=1) — плюс tests/full/ (нужен живой эталон).
// Покрытие: модули симуляции из таблицы src/modules.ts — не ниже 90 % строк каждый.
import { defineConfig } from 'vitest/config';
import { loadersSrc } from './vite.config.ts';
import { MODULES } from './src/modules.ts';

const full = !!process.env.THEO_FULL;
const sim = MODULES.filter(m => m.layer === 'sim');

export default defineConfig({
  resolve: { alias: { '@loaders': loadersSrc } },
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: full ? [] : ['tests/full/**'],
    testTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: [...sim.map(m => `${m.dir}/**/*.ts`), 'src/platform/**/*.ts'],
      exclude: ['src/platform/node/vite-plugin.ts'],
      reporter: ['text-summary', 'text'],
      reportsDirectory: 'coverage',
      thresholds: Object.fromEntries(sim.map(m => [`${m.dir}/**/*.ts`, { lines: 90 }])),
    },
  },
});
