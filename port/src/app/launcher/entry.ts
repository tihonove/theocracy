/// <reference types="vite/client" />
// Этап 102: вход первой страницы (index.html) — кому её отдать (route.ts): лаборатории (её параметры адреса или ?lab;
// только дев-сервер и сборка с VITE_LAB=1 — из сборок сайта ветка вырезается), странице игры (прочие параметры — пересылка на play.html,
// старые ссылки корня Pages живут) или лаунчеру.
import { routeOf } from './route.ts';

const r = routeOf(location.search, import.meta.env.VITE_LAB);
if (r.kind === 'redirect') location.replace(r.to + location.hash);
else if (r.kind === 'lab') {
  if (import.meta.env.VITE_LAB) void import('../../lab/page.ts');
} else void import('./main.ts');
