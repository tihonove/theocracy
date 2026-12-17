// Этап 69: запуск g_saves_main.ts под node без vite — путь @loaders/* (port/vite.config.ts: stages/2-resources/out/loaders/src).
//   cd port && node ../stages/69-hotkeys/src/g_saves.ts
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const LOADERS = resolve(import.meta.dirname, '../../2-resources/out/loaders/src');
registerHooks({
  resolve(spec, ctx, next) {
    return spec.startsWith('@loaders/') ? next(pathToFileURL(resolve(LOADERS, spec.slice('@loaders/'.length))).href, ctx) : next(spec, ctx);
  },
});
await import('./g_saves_main.ts');
