// Этап 25 (копия stages/27-verify-magic/src/register.mjs): node --import ./register.mjs script.ts — алиас '@loaders/…' как в port/vite.config.ts.
import { register } from 'node:module';
register('./alias-hook.mjs', import.meta.url);
