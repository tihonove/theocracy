// Этап 58: vitest для CI-набора (`npm run check:ci`, scripts/check-ci.ts) — та же настройка, что vitest.config.ts, но
// include — ровно файлы tests/ci-set.ts (точные пути, не подстроки). Покрытие в CI не считается (порог — на полный набор).
import { defineConfig } from 'vitest/config';
import base from './vitest.config.ts';
import { CI_SET } from './tests/ci-set.ts';

export default defineConfig({ ...base, test: { ...base.test, include: [...CI_SET], exclude: [] } });
