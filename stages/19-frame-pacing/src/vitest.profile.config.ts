// Профиль app.tick на кадре провинции в node (этап 19, пункт 2): из port/
//   npx vitest run --config ../stages/19-frame-pacing/src/vitest.profile.config.ts
// Не входит в npm run check (свой include). Пишет профиль CPU (.cpuprofile) и числа — в TICK_PROF_OUT (по умолчанию work/19-frame-pacing/profile).
import { fileURLToPath } from 'node:url';
import { loadersSrc } from '../../../port/vite.config.ts';
export default { // без defineConfig: vitest/config отсюда не разрешается (node_modules — в port/)
  root: fileURLToPath(new URL('../../../port/', import.meta.url)),
  resolve: { alias: { '@loaders': loadersSrc } },
  test: { include: ['../stages/19-frame-pacing/src/tick-profile.prof.ts'], testTimeout: 1_800_000, fileParallelism: false },
};
