// node --import ./register.mjs script.ts — алиас '@loaders/…' как в port/vite.config.ts.
import { register } from 'node:module';
register('./alias-hook.mjs', import.meta.url);
