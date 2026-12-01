// Хук разрешения модулей Node: '@loaders/…' → stages/2-resources/out/loaders/src/… (как алиас в port/vite.config.ts).
// Запуск скриптов этапа с кодом порта: node --import ./stages/43-ai2-design/src/register.mjs <скрипт.ts>
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve as res, dirname } from 'node:path';
const repo = res(dirname(fileURLToPath(import.meta.url)), '../../..');
const loaders = res(repo, 'stages/2-resources/out/loaders/src');
export async function resolve(spec, ctx, next) {
  if (spec.startsWith('@loaders/')) return next(pathToFileURL(res(loaders, spec.slice(9))).href, ctx);
  return next(spec, ctx);
}
