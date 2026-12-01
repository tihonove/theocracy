// Конфиг vitest для скриптов этапа 40 (mk-saves): алиас @loaders порта, без покрытия. Запуск — из port/.
import { resolve } from 'node:path';
const here = import.meta.dirname;
export default { resolve: { alias: { '@loaders': resolve(here, '../../2-resources/out/loaders/src') } }, test: { root: here, include: ['*.test.ts'] } };
