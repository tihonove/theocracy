# Этап 56 — как запустить и посмотреть

**Дев-сервер надо перезапустить** (правка плагинов `port/src/platform/node/*`: манифесты с ETag): `cd port && PORT=5180 npm run dev`.

## Посмотреть
1. Открыть `http://localhost:5180/play.html`, дойти до провинции (Prophecy → Ok). Строка `#files-bar` (веб-режим — под кадром,
   `?classic` — над ним): «файлы игры: сервер /game/, N шт. · локальная копия: 34.4 МБ (1067 файлов игры, 3 дорожек) [сбросить]».
2. Перезагрузить страницу: меню и провинция открываются заметно быстрее; в DevTools → Network по `/game/` — один запрос
   `manifest.sha256` (304), тел файлов нет; `/music/` — только `music-manifest.json` (304), дорожки играют как `blob:`.
3. «сбросить» — строка «локальная копия: 0.0 МБ (0 файлов игры, 0 дорожек)» (если играет музыка меню, её дорожка докачивается
   и снова ложится в копию: «1.5 МБ (0 файлов игры, 1 дорожек)» — это правильно); следующая перезагрузка снова качает файлы с сервера.
4. DevTools → Application → IndexedDB → `theocracy-server-copy` (таблицы `index`, `bytes`).

Сборка «файлы с сервера»: `cd port && npx vite build --outDir dist && npx vite preview --outDir dist --port 5189` — то же.
«Принеси свои» (`npm run dev:user`) — как раньше, локальная копия там не используется.

## Тесты
- юнит: `cd port && npx vitest run tests/file-cache.test.ts --maxWorkers=2`
- e2e: `cd port && npx playwright test -c playwright.cache56.config.ts` (свой дев-сервер на 5188; спек входит и в проект dev общего конфига)

## Замер до/после
`node stages/56-file-cache/src/measure.mjs http://localhost:5188 <метка> [повторов]` (нужен запущенный сервер; `THROTTLE=50000,20` —
50 Мбит/с, 20 мс). Профили — `work/56-file-cache/profiles/`, строки JSON — в stdout. Таблица — `research.md`.
