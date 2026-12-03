// Этап 52: алиас '@loaders' (как в port/vite.config.ts) для скриптов этапа под голым node: node --import ./loaders-alias.mjs …
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const base = resolve(import.meta.dirname, '../../2-resources/out/loaders/src');
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('@loaders/')) {
      let p = resolve(base, spec.slice('@loaders/'.length));
      if (!/\.[cm]?[jt]s$/.test(p)) p += '.ts';
      return next(pathToFileURL(p).href, ctx);
    }
    return next(spec, ctx);
  },
});
