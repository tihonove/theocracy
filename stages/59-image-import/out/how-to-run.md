# Этап 59 — как запустить: игра из своего образа диска

> С 2026-12-27 основной адрес сайта — https://theocracy.tihonove.dev/ (`stages/106-release-prep/out/cloudflare.md`); ниже — прежний, на GitHub Pages.

## Посмотреть руками
```sh
cd port
VITE_GAME_FILES=user npx vite build --outDir dist-user      # сборка «принеси свои» (= npm run build:user); файлов игры в ней нет
npx vite preview --outDir dist-user --port 5192 --strictPort
```
Открыть `http://localhost:5192/play.html` (на GitHub Pages — `<адрес сайта>/play.html`, адреса относительные).

На экране «Принесите свои файлы игры»:
- **«образ диска или файлы»** — выбрать оба файла `THEOCRACY_DISC2.mdf` и `THEOCRACY_DISC2.mds` (или `.iso`, или `.bin` + `.cue`,
  или `setup.exe`, или zip); можно перетащить их в рамку. Подходят и папка установленной игры, и zip — прежними полями.
- Ход: «раскрываю: образ CD … / iso9660 … / Wise …», затем «файлы игры: i из 7193 — путь», «музыка: i из 7 — дорожка».
  Около 10 с на `.mdf`, 8 с на `.iso`.
- Итог: «готово: сверено 7193 из 7204 (mdf+mds (…) → iso9660 (…) → Wise (setup.EXE))», «обязательные для Prophecy: 601 из 601
  совпали», строка музыки («принято дорожек 7 … совпали побитно 7»; у `.iso` — «музыки в образе нет … игра идёт без неё»),
  внизу — «хранилище: занято … из …; постоянное/не постоянное» и «наборы: игра — файлов 7193, 162 МБ …; музыка — …».
- Файлы другой версии — строка «другая версия: N файл(ов) …», игра запускается. Нет обязательного — «Игра не
  запустится: нет обязательных файлов — N» и список, «продолжить» неактивна.
- «продолжить» → меню; Prophecy — с музыкой (после первого щелчка). Перезагрузка страницы — сразу меню, без импорта.
- «забыть файлы» (и в строке над игрой) — удаляет набор «игра» через реестр; «забыть музыку» в блоке «Музыка» — набор «музыка».

## Тесты
```sh
cd port
npx vitest run tests/platform/import-any.test.ts tests/upload.test.ts tests/platform     # юнит (разбор, мягкая сверка, реестр, квота)
npx playwright test -c playwright.image59.config.ts build-user-image59                  # быстрый e2e (собранные в тесте образы), порт 5192
npx playwright test -c playwright.image59.config.ts image59-perf                         # настоящие образы + замер (≈ 40 с)
npx playwright test -c playwright.image59.config.ts                                      # оба
IMAGE59_ALL_USER=1 npx playwright test -c playwright.image59.config.ts build-user music-user   # прежние спеки сборки на 5192
```
- Каталог образов — `IMAGES_DIR` (по умолчанию `~/workspace/theocracy/raw/images`); нет образов — тесты `image59-perf`
  пропускаются. Порт — `E2E_PORT` (по умолчанию 5192); поднятый сервер — `E2E_REUSE=1`.
- Замер пишет строку в stdout и JSON в `PERF_OUT` (по умолчанию `~/workspace/theocracy/work/59-image-import/perf-{mdf,iso}.json`).
  Метод и числа — `research.md`, § 10. Профиль браузера — временный каталог, удаляется после теста.
- Быстрый спек входит и в общий `npm run e2e` (проект `build-user`); ему не нужны файлы игры: манифесты файлов игры и
  музыки подменяются маленькими (`page.route`).

## Сборка для GitHub Pages (этап 58) под `/theocracy/`
```sh
cd port
npm run build:pages            # VITE_GAME_FILES=user VITE_PAGES=1 VITE_BASE=/theocracy/ → dist-pages/ (страница игры — index.html)
node scripts/pages-preview.ts --port 5194      # как на Pages: файлы только под /theocracy/, корень — 404
```
Открыть `http://localhost:5194/theocracy/` (живой сайт — `https://tihonove.github.io/theocracy/`). Над экраном загрузки —
вводный блок (по-английски). Дальше — как выше: «образ диска или файлы» → оба файла `.mdf` и `.mds` (или `.iso`) → «готово» →
«продолжить» → меню. На сайте режим по умолчанию — веб; классический кадр — `?classic`.

Тесты на сборке Pages (своя сборка `dist-image59-pages`, превью `scripts/pages-preview.ts`, порт `E2E_PORT`, по умолчанию 5194):
```sh
IMAGE59_PAGES=1 npx playwright test -c playwright.image59.config.ts build-user-image59   # быстрый, собранные образы
IMAGE59_PAGES=1 npx playwright test -c playwright.image59.config.ts image59-perf         # настоящие .mdf+.mds и .iso (+ замер → perf-*-pages.json)
```
Спеки открывают корень `./?classic`; под Pages дополнительно проверяется, что все запросы к своему хосту — под `/theocracy/`
и ответов ≥ 400 нет.
