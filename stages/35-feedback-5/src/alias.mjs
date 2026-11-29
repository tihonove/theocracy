// Загрузчик для скриптов этапа: node --import ./alias.mjs x.ts — псевдоним @loaders/* → stages/2-resources/out/loaders/src/*
// (как port/vite.config.ts).
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
const base = ${JSON.stringify(new URL('../../2-resources/out/loaders/src/', import.meta.url).href)};
export async function resolve(s, c, next) {
  if (s.startsWith('@loaders/')) return next(new URL(s.slice(9), base).href, c);
  return next(s, c);
}`));
