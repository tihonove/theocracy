// Этап 79: vitest для набора сверок (`npm run check:sim`, scripts/check-sim.ts) — та же настройка, что vitest.config.ts,
// но include — ровно файлы набора из tests/sim-set.ts (вычисляется на лету по признаку сверки; точные пути, не подстроки).
// THEO_SIM_PART=all — долгая часть (SLOW, `check:sim:all`), иначе быстрая. Покрытие не считается (порог — на полный check).
import { defineConfig } from 'vitest/config';
import base from './vitest.config.ts';
import { simSets } from './tests/sim-set.ts';

const sets = simSets();
const files = process.env.THEO_SIM_PART === 'all' ? sets.slow : sets.fast;

export default defineConfig({ ...base, test: { ...base.test, include: files, exclude: [] } });
