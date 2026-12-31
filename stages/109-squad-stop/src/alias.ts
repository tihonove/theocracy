// Этап 109: копия alias.ts этапа 87: псевдоним @loaders (как resolve.alias в port/vite.config.ts) для кода порта в Node:
//   node --import ./stages/109-squad-stop/src/alias.ts <скрипт.ts>
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve as resolvePath } from 'node:path';

const LOADERS = resolvePath(import.meta.dirname, '../../2-resources/out/loaders/src');
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('@loaders/')) return next(pathToFileURL(`${LOADERS}/${spec.slice('@loaders/'.length)}`).href, ctx);
    return next(spec, ctx);
  },
});
