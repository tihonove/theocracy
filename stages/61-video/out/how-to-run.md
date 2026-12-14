# Этап 61 — ролики: как запустить и посмотреть

Все команды — из `port/`. Ролики — файлы игры: не в git и не в сборке. Локально дев-сервер берёт их из
`~/workspace/theocracy/raw/video` (другой каталог — `THEO_VIDEO_DIR=…`).

## Посмотреть глазами

**Локально (дев-сервер, «файлы с сервера»):**
```sh
npx vite --port 5192
```
- `http://localhost:5192/play.html` — игра. При первом открытии ролики тянутся с дев-сервера (`/video/manifest.json`,
  `/video/<имя>.mpg`) и перекодируются фоном в самом браузере (≈ 70 с на все 10 в Chromium); строка над кадром
  «ролики: i из 10 — имя, n %», потом «ролики: готово 10 из 10». Пока не готовы — игра без них. **Перезагрузите страницу** —
  ubi_logo → logo → intro до меню; Prophecy → josda → заставка; ролики миссий — в свои моменты. Пропуск — отпустить Escape
  (щелчок, пробел, Enter — не пропускают). Звук ролика — после первого щелчка, если браузер не дал автозапуск.
- `?classic` — классический режим: ролик в кадре 800×600 (×1,25, как экран 640×480 оригинала); без параметра — веб-режим:
  ролик вписан в окно, `Alt+Enter` — полный экран.
- `?novideo` — без роликов (как до этапа).
- Под Playwright ролики с дев-сервера тянутся только с `?videos` (иначе каждый e2e перекодировал бы 100 МБ).
- `http://localhost:5192/video-lab.html?name=logo&src=fixture&autoplay` — лаборатория «ролик»: проигрыватель отдельно от игры.
  `&mode=web` — веб-режим; источник «библиотека страницы» — ролики, перекодированные для `/play.html`; «файл WebM…» — свой
  файл; «очередь старта» — ubi_logo → logo → intro. Esc (отпускание) — пропуск.
- `http://localhost:5192/video-spike.html?clip=intro` — спайк: один ролик `.mpg` → WebM → `<video>` с замером времени
  (файл ролика отдаёт Playwright; руками — «выбрать файл»).

**Сборка «принеси свои файлы»:**
```sh
npm run build:user && npx vite preview --outDir dist-user --port 5192
```
`http://localhost:5192/play.html` → выбрать образ CD2 (`THEOCRACY_DISC2.mdf` + `.mds` или `.iso`) → «готово: сверено …»;
ниже «ролики: найдено 10 из 10; скопировано 10 — перекодируются фоном, игра их не ждёт», строка хода «ролики: i из 10 — имя, n %»
и подсказка про заставки. «Продолжить» сразу — игра без стартовых заставок (они ещё кодируются); подождать ≈ 15 с (строка
дошла до «4 из 10») — заставки будут; или перезагрузить страницу позже. Строка наборов «ролики — файлов 10, … готово i из 10»,
кнопка «забыть ролики». Сайт (Pages): `npm run build:pages && npm run preview:pages` → `http://localhost:5188/theocracy/`.

## Тесты этапа

```sh
# юнит (vitest, два воркера)
npx vitest run --maxWorkers=2 tests/platform/video tests/video61-cues.test.ts tests/video61-session.test.ts \
  tests/build.test.ts tests/pages-build.test.ts tests/e2e-configs.test.ts tests/boundaries.test.ts

# быстрые e2e (синтетика; входят и в общий `npm run e2e`): проигрыватель на дев-сервере (порт 5194)
npx playwright test -c playwright.video61p.config.ts video61-game
# сборка «принеси свои» (порт 5192): импорт роликов + ПОЛНЫЙ ПУТЬ (образ → импорт → меню → josda → заставка → провинция →
# перезагрузка → заставки старта → Load built/m3-eve → scroll → окно М3); нужны файлы игры на машине
npx playwright test -c playwright.video61.config.ts build-user-video61
# то же на сборке для GitHub Pages (база /theocracy/; первый тест — импорт роликов, воркер под подпутём)
VIDEO61_PAGES=1 npx playwright test -c playwright.video61.config.ts build-user-video61

# настоящие образы и ролики (нет файлов — пропуск)
npx playwright test -c playwright.video61.config.ts video61-path-perf     # полный путь на THEOCRACY_DISC2.mdf+.mds (~1,5 мин)
npx playwright test -c playwright.video61.config.ts video61-import-perf   # замер: импорт, копирование, перекодирование, место, память
npx playwright test -c playwright.video61.config.ts video61-perf          # спайк: intro.mpg → WebM → <video> (VIDEO61_CLIP=…)
npx playwright test -c playwright.video61p.config.ts video61-movies-perf  # ролики raw/video с дев-сервера → /play.html

# Firefox и WebKit — те же команды с VIDEO61_ALL=1 (итог: играет или пропускается без ошибки)
VIDEO61_ALL=1 npx playwright test -c playwright.video61.config.ts build-user-video61
VIDEO61_ALL=1 npx playwright test -c playwright.video61p.config.ts video61-game
VIDEO61_ALL=1 npx playwright test -c playwright.video61.config.ts video61-path-perf   # Firefox перекодирует ≈ 6 мин
```
Итоги замеров — `~/workspace/theocracy/work/61-video/{perf-video-mdf,perf-video-iso,path-chromium,path-firefox,path-webkit}.json`.

## Сверка своего декодера с ffmpeg (нужен ffmpeg, только для сверки)

```sh
node ../stages/61-video/src/compare-video.ts intro.mpg logo.mpg   # PSNR кадр за кадром против ffmpeg (yuv420p)
node ../stages/61-video/src/compare-audio.ts intro.mpg            # отсчёты MP2 против ffmpeg (s16le)
node ../stages/61-video/src/probe-codecs.ts                        # кодировщики WebCodecs и canPlayType в трёх браузерах
```
Из корня репозитория:
```sh
node stages/61-video/src/probe.ts ~/workspace/theocracy/raw/video > ~/workspace/theocracy/work/61-video/probe.json  # разбор роликов
node stages/61-video/src/gen-video-manifest.ts     # пересчитать out/video-manifest.json (и сверить с таблицей в коде)
sh stages/61-video/src/make-fixture.sh             # синтетические .mpg для тестов (не данные игры)
```
