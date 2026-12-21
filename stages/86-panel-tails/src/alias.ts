// Этап 86: псевдоним @loaders (как vite.config.ts) для скриптов этапа под node: node --import ./alias.ts скрипт.ts
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve as rp } from 'node:path';

const LOADERS = rp(import.meta.dirname, '../../2-resources/out/loaders/src');
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('@loaders/')) {
      const p = rp(LOADERS, spec.slice('@loaders/'.length));
      return next(pathToFileURL(p.endsWith('.ts') ? p : `${p}.ts`).href, ctx);
    }
    return next(spec, ctx);
  },
});
