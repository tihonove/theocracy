// Копия stages/88-enemy-tactics/src/alias-hook.mjs (та — копия stages/5-core/src/alias-hook.mjs; чужой src не импортируем).
// Хук разрешения модулей Node: '@loaders/…' → stages/2-resources/out/loaders/src/… (как алиас в port/vite.config.ts).
// Нужен скриптам этапа, которые запускают код порта прямо в Node: node --import ./register.mjs script.ts
import { pathToFileURL } from 'node:url';
import { resolve as res, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const repo = res(dirname(fileURLToPath(import.meta.url)), '../../..');
const loaders = res(repo, 'stages/2-resources/out/loaders/src');
export async function resolve(spec, ctx, next) {
  if (spec.startsWith('@loaders/')) return next(pathToFileURL(res(loaders, spec.slice(9))).href, ctx);
  return next(spec, ctx);
}
