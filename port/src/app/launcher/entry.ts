/// <reference types="vite/client" />
// Этап 102: вход первой страницы (index.html) — кому её отдать (route.ts): лаборатории (её параметры адреса или ?lab;
// в сборке для Pages лаборатории нет — ветка вырезается сборкой), странице игры (прочие параметры — пересылка на play.html,
// старые ссылки корня Pages живут) или лаунчеру.
import { routeOf } from './route.ts';

const r = routeOf(location.search, import.meta.env.VITE_PAGES !== '1');
if (r.kind === 'redirect') location.replace(r.to + location.hash);
else if (r.kind === 'lab') {
  if (import.meta.env.VITE_PAGES !== '1') void import('../../lab/page.ts');
} else void import('./main.ts');
