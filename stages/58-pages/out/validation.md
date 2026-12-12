# Этап 58 — валидация, заход 1

Дата: 2026-12-12. Дерево: `stage/58-pages`, HEAD `547f2a43` (чистое). Валидатор — свежий контекст, проверки запускал сам.
Проверяются критерии 1, 2, 3, 4, 6, 7; критерий 5 — после слияния (решение менеджера спринта, `sprints/sprint-6.md`).

## Критерий 1 — выкладка: ✅ выполнен

Как проверял:
- Прочитал `.github/workflows/pages.yml`. Триггеры: `push` в `main` и `stage/**`, `pull_request`, `workflow_dispatch`.
  Jobs: `check` (`npm ci`, `npm run check:ci`), `build` (`npm ci`, `npm run build:pages`, `actions/upload-pages-artifact@v5`,
  `port/dist-pages`), `deploy` (`needs: [check, build]`, `if: github.ref == 'refs/heads/main'`, `actions/deploy-pages@v5`,
  права `pages: write`, `id-token: write`, окружение `github-pages`). У `deploy` в `if` нет функций статуса — по правилам
  Actions неявно добавляется `success()`: красная проверка или сборка → выкладка пропускается.
- Прогоны Actions на ветке (все `pages`, `push`): 48965104224, 48966068615, 48973688789 — `success`.
  По 48966068615 (`gh api .../runs/48966068615/jobs`): `check success`, `build success`, `deploy skipped` — на ветке выкладки нет.
  В логе check: `Test Files 86 passed (86)`, `Tests 624 passed | 140 skipped (764)`; в логе build — `dist-pages/` из 4 файлов
  (index.html 3.46 kB, game-manifest.json 820.70 kB, music-manifest.json 3.08 kB, assets/play-Bosn9572.js 1040.77 kB).
- Pages: `gh api repos/tihonove/theocracy/pages` → `build_type: workflow`, `html_url: https://tihonove.github.io/theocracy/`.
- Локально `npm run check:ci` (скрипт прячет `THEO_*`, `HOME`): tsc + 86 файлов, 624 прошли, 140 пропущены, 24 с.
- Честность CI-набора: список явный (`port/tests/ci-set.ts`), `vitest.ci.config.ts` берёт ровно его. Свой прогон набора с
  JSON-отчётом в тех же условиях: пропуски — в 29 файлах, все — собственные `skipIf`/`runIf` файлов на наличие `work/`
  (кадры эталона, записи, сжатая музыка, `.mds`), напр. `realm-trade` (`hasSet()`), `late-end` (`hasRecord`/`hasScene`),
  `panels-special-frames` (`runIf(existsSync(ref) …)`), `music-formats` (`has(REAL.music)`). Это прежнее поведение тестов без
  `work/`, в `how-to-run.md` названо («~140 тестов … пропускаются их собственным `skipIf`»). Молчаливого пропуска CI-набор не
  добавляет; файлы, которые без игры падают, в набор просто не включены — так и описано.
- `how-to-run.md`, «Проверка в CI»: что входит (tsc, 86 файлов: границы, константы баланса, сборки, документы формул, записи
  партий, ввод, время…), что не входит (файлы игры, `work/`, эталон, покрытие, Playwright) и почему — есть.
- Тест `tests/ci-set.test.ts` (в CI-наборе) сторожит состав набора и структуру workflow.

Замечания (не блокируют):
- Node 26 в CI при «Node 25» в корневом `CLAUDE.md` — объяснено в `assumptions.md` п. 4 (на машине Node 26).
- Новый тест без файлов игры в CI сам не попадает — признано в `assumptions.md` п. 5, есть `check-ci.ts --discover`.

## Критерий 2 — без файлов игры: ✅ выполнен

Как проверял:
- Свой чистый клон ветки (`git clone file://… --branch stage/58-pages` в scratchpad, HEAD `547f2a43`): `raw/`, `work/` нет.
  `npm ci` с пустым `HOME`, затем `npm run build:pages` с `HOME` пустым и `THEO_GAME_DIR`, `THEO_CHROOT`, `THEO_WORK`,
  `THEO_LEVEL2_DIR`, `THEO_REFS_DIR`, `THEO_MUSIC_DIR`, `THEO_CD_DIR` → несуществующий каталог. Сборка прошла; `dist-pages/`
  — 4 файла, размеры и имя чанка (`play-Bosn9572.js`, 1040771 Б) совпадают с прогоном Actions — манифесты берутся из git.
- Своя сверка (не тестом этапа):
  - sha256 четырёх файлов сборки против всех хешей во всех `stages/0-oracle/out/*.sha256` (install 7204, disc2 873, files,
    rootfs, frames, refs) — 0 совпадений;
  - sha256 против всех 7205 файлов настоящей установки `~/workspace/theocracy/raw/installed` (192 МБ) — 0 совпадений;
  - размеры (820709, 3088, 3463, 1040771) — ни одного файла такого размера во всём `~/workspace/theocracy/raw/`;
  - байтов NUL — 0 во всех файлах; начала файлов — `{"f`, `{\n"`, `<!do`, `(fun` (текст); длинных base64-строк (≥ 2000
    символов) в JS нет.
- Тест этапа `tests/pages-build.test.ts` (собирает `build:pages` во временный каталог, сверка sha256 с тремя манифестами
  этапа 0 и дорожками музыки, размеры с `c-files.tsv` и манифестом музыки, имена, UTF-8, сигнатуры, состав) — есть и входит
  в CI-набор (`tests/ci-set.ts`); прошёл и в Actions, и в моём локальном `check:ci`.

## Критерий 3 — путь `/theocracy/`: ✅ выполнен

Как проверял:
- Превью своей чистой сборки (`dist-pages` из клона, `node scripts/pages-preview.ts --port 5188`, как в `how-to-run.md`).
  curl: `/` → 404, `/theocracy` → 301, `/theocracy/` → 200 `text/html`, `/theocracy/game-manifest.json` и
  `/theocracy/music-manifest.json` → 200 `application/json`, `/game-manifest.json` → 404, `/theocracy/assets/play-*.js` → 200.
- `index.html` сайта: адреса — только `src="/theocracy/assets/play-Bosn9572.js"` и ссылка на `https://github.com/tihonove/theocracy`.
  Корень — страница игры (`<canvas id="screen">`, `#intro`, загрузчик), лаборатории нет (вход сборки — только `play.html`,
  в JS нет чанка `main-`; ссылка «лаборатория» заменена ссылкой на репозиторий).
- JS-бандл: `BASE_URL:\`/theocracy/\`` (оба места), `VITE_GAME_FILES:\`user\``; `new Worker`/`serviceWorker` — 0 (воркеров нет);
  строк с путём от корня — одна, `` `/music/ `` (ключ кэша, `musicDir`; запросом не является — подтверждено ниже).
- Свой Playwright-скрипт (chromium, firefox, webkit; запись всех запросов): в каждом браузере свои запросы — ровно 4, все под
  `/theocracy/` (`''`, `assets/play-Bosn9572.js`, `music-manifest.json`, `game-manifest.json`), чужих доменов 0, ответов ≥ 400 — 0,
  ошибок консоли/страницы — 0. В chromium — и после загрузки папки, входа в меню, `?classic`, старта Prophecy до провинции:
  запросов вне подпути 0 (музыка в режиме «принеси свои» берётся из IndexedDB, по сети не запрашивается).
- e2e этапа против моего превью (`PAGES_REUSE=1 npx playwright test -c playwright.pages58.config.ts`): 7 прошли, 2 пропущены
  (полный путь в firefox/webkit — по замыслу), 20 с. Включает «корень хоста — 404» и «манифесты 200 из-под подпути».

## Критерий 6 — браузеры (локально, против превью под `/theocracy/`): ✅ выполнен (живой адрес — в заходе 2)

Как проверял:
- e2e этапа против моего превью: chromium — 3 из 3 (главная, «корень хоста — 404», полный путь: папка
  `raw/installed` → «обязательные для Prophecy: 601 из 601 совпали» → продолжить → меню → Prophecy → провинция →
  перезагрузка: меню из IndexedDB без загрузчика, 10 с); firefox и webkit — по 2 из 2 (главная, 404 вне подпути), полный путь
  пропущен по замыслу критерия.
- Свой скрипт Playwright в трёх браузерах (viewport 1280×900): страница открывается, `#uploader`, выбор папки и zip видны
  (скриншоты прочитаны глазами: chromium «Choose Files» + «выбрать папку…»; firefox «Browse…» — No directory selected;
  webkit «Choose Files»); ошибок и предупреждений консоли 0, ответов ≥ 400 — 0. В chromium свой проход до провинции 25
  (скриншот: классический кадр 800×600 в x=240, провинция с храмом и отрядами, «экран: game, провинция 25»).
- `assumptions.md` п. 7: что проверено в Firefox/WebKit и что нет (полный путь, Safari macOS/iOS, Firefox Windows) — записано.
  Расхождений в браузерах я не нашёл (кнопка «выбрать папку…» — только там, где есть File System Access, т. е. в Chromium;
  в Firefox/WebKit выбор папки — через `<input webkitdirectory>`, виден).

## Критерий 7 — игра не меняется; `npm run check`; документы: ✅ выполнен

Как проверял:
- Дифф `git diff 4f80fa3b HEAD --stat -- port/src`: только `app/intro.ts` (новый, строка HTML), `app/main.ts` (+5 строк: показать
  `#intro` в режиме user и скрыть после загрузки файлов), `lab/boot.ts` (текст загрузчика — список вместо фразы),
  `platform/node/pages-plugin.ts` (новый, только node/сборка), `platform/site.ts` (константа адреса репозитория). Модули
  симуляции (`core`, экономика, бой, магия, Realm, ИИ, миссии) и вид игры (`view/`) не тронуты; `play.html` — `#intro`,
  `id="lab-link"`, стиль. Вне `port/` — workflow, документы, README, «Входящие» этапа 5 (правильное место для ошибки входа).
- `npm run check` — журнал `~/workspace/theocracy/work/58-pages/check1.log` (на `eeaaa4c3`; после него в ветке менялся только
  `stages/58-pages/STAGE.md`, `git diff eeaaa4c3 HEAD --stat` — 1 файл): `tsc && vitest run --coverage --maxWorkers=2`,
  `Test Files 467 passed | 1 skipped (468)`, `Tests 8979 passed | 2 skipped`, покрытие строк `All files … 98.94`, 4835 с.
  Полный прогон сам не повторял (дерево не менялось по коду; одна блокировка эталона на этап).
- Свои точечные прогоны: `npm run check:ci` (tsc + 86 файлов, в т. ч. `pages-build`, `intro`, `ci-set`, `build`,
  `boundaries`, `balance-constants`, `e2e-configs`) — зелёный; e2e сборки «принеси свои» `build-user.spec.ts` (4) и
  `music-user.spec.ts` (1) против своей сборки `dist-user` (classic) — 5 из 5 (вводный блок не ломает загрузчик и старт);
  раскладки страницы игры — см. ниже.
- Кадр 800×600: на сайте с `?classic` холст `800×600` (x=240); веб-режим (по умолчанию) — холст на всё окно 1278×900, меню
  целиком (скриншот прочитан); вводный блок после «продолжить» скрыт (`#intro` hidden — проверено).
- Документы: `out/how-to-run.md` (адрес, как выкладывается, что в CI и почему, локальная проверка, e2e, откат — команды
  `gh run rerun`, `gh workflow disable`, `gh api -X DELETE …/pages`), `out/assumptions.md` (9 пунктов), `out/differences.md`
  (отличия страницы, не игры), README — раздел «Как поиграть в браузере» (адрес, какие файлы, файлы остаются в браузере,
  ссылка на how-to-run). Соответствуют сделанному (сверил с кодом и своими прогонами).

## Критерий 4 — стартовая страница для чужого человека: ✅ выполнен

Как проверял:
- Скриншоты главной в chromium/firefox/webkit (1280×900, полная страница) — прочитал глазами. Наверху блок `#intro`:
  заголовок «Theocracy (2000) — unofficial web port»; «The **Prophecy** mode … fan reimplementation, not affiliated with the
  original authors. Source code and notes: github.com/tihonove/theocracy» (ссылка); «The game files are **not** on this site.
  Bring your own copy»: список — папка установленной игры (с `data/`) / zip-архив с ней; «Your files stay on your computer …
  kept in this browser's storage (IndexedDB). Nothing is uploaded anywhere.»; короткий русский дубль. Ниже — загрузчик
  «Принесите свои файлы игры» со списком тех же источников, выбором папки/zip, перетаскиванием и отчётом «0 из 601».
  Под игрой ссылка на репозиторий вместо «лаборатории». Всё понятно, коротко, в стиле порта (моноширинный, тёмный, жёлтый
  заголовок).
- Список источников соответствует тому, что умеет сборка сейчас (папка, zip; образа CD2 ещё нет — этап 59, «Вне этапа»).
- Тест `tests/intro.test.ts` (в CI-наборе) сторожит содержание; e2e этапа проверяет видимость блока, двух пунктов, «Nothing is
  uploaded», ссылки на репозиторий во всех трёх браузерах — прошли.
- Кадр 800×600 и веб-режим: см. критерий 7 (`?classic` — холст 800×600; веб-режим — во всё окно; блок скрывается после
  загрузки файлов; e2e раскладок).

Замечания (не блокируют):
- На стартовой странице между загрузчиком и строкой состояния ~600 px пустого чёрного места — ещё пустой холст игры
  (`#game` под `#boot`); так было и до этапа. Для чужого человека строка «github…/Музыка» оказывается далеко внизу; можно
  скрывать `#game`, пока файлы не готовы (этап 59 или замечания).
- Ошибка входа, найденная этапом (набор ровно из «обязательных» файлов → «601 из 601 совпали», но страница падает до меню),
  записана во «Входящие» этапа 5 — правильно. Для сайта это значит: zip/папка с неполной установкой может пройти сверку и
  не запуститься. Вводный блок просит целую папку установленной игры, так что для критерия не блокирует, но до исправления
  в этапе 5 стоит держать в виду.

### Дополнение к критериям 4 и 7 — e2e раскладок
Дев-сервер (`VITE_PLAY_MODE=classic`, файлы с сервера) на 5189, спеки `game.spec.ts`, `landing-game.spec.ts`,
`scroll-web-game.spec.ts`, `wide-layout.spec.ts` (в т. ч. «?classic — кадр 800×600, страница как до этапа», «веб: 1280×720 →
W 1066 на всю высоту», «без вертикальной полосы прокрутки», меню = кадр эталона): **12 из 12**, 5,3 мин. Первая попытка упала
из-за моей ошибки стенда (на 5189 ещё работало превью `dist-user`, дев-сервер не поднялся из-за `--strictPort`) — перезапустил
на верном сервере, все прошли.

## Критерий 5 — живой сайт: ⏳ после слияния, заход 2
Не проверялся по решению менеджера спринта (`sprints/sprint-6.md`): возможен только после слияния в `main`. Подготовлено:
`PAGES_URL=https://tihonove.github.io/theocracy/ npx playwright test -c playwright.pages58.config.ts`.

## Итог
**6 из 6** проверяемых в этом заходе критериев выполнены (1, 2, 3, 4, 6, 7 — ✅); критерий 5 — после слияния, заход 2
(там же перепроверить критерий 6 против живого адреса).

Исправлять обязательно — нечего. Необязательные замечания:
1. Пустой холст 800×600 под загрузчиком даёт ~600 px чёрной пустоты на стартовой странице (было и до этапа) — можно скрывать
   `#game`, пока файлы не готовы.
2. Ошибка входа во «Входящих» этапа 5 («обязательные» файлы не покрывают чтения порта) — неполная копия может пройти сверку
   и упасть до меню; на сайте это увидит чужой человек — стоит завести исправление.
3. CI-набор — ручной список: новые тесты без файлов игры в CI сами не попадают (признано в `assumptions.md` п. 5).
4. Node 26 в CI против «Node 25» в корневом `CLAUDE.md` (объяснено в `assumptions.md` п. 4) — стоит обновить правило.

---

# Заход 2 — живой сайт (2026-12-12)
Валидатор в свежем контексте. Worktree HEAD `1da86b18` (ветка `stage/58-pages`, `main` влит; `port/` и `.github/` совпадают с
`main` — `git diff 1da86b18 1a99cfb3 -- port .github` пуст). Слияние этапа — `b3e3607e`, прогон `48975208038`. Пока шла
проверка, в `main` пришёл `1a99cfb3` (только `sprints/sprint-6.md`) и прогон `48975257396` — он и выложен сейчас; проверял оба.
Критерии 1–4, 7 — заход 1 (блок выше), не перепроверялись.

## Критерий 5 — живой сайт: ✅
**Workflow и выкладка.**
- `gh run view 48975208038`: push в `main`, headSha `b3e3607e`; check ✓ 27 с, build ✓ 15 с, deploy ✓ 14 с.
- `gh run view 48975257396`: headSha `1a99cfb3` (= `origin/main`), success; check, build, deploy — success.
- `gh api repos/tihonove/theocracy/pages`: `build_type: workflow`, `html_url https://tihonove.github.io/theocracy/`,
  `public: true`, `https_enforced: true`. Выкладки (`/deployments`, среда `github-pages`): `8495417658` — sha `b3e3607e`,
  `8495426623` — sha `1a99cfb3`, статус `success`, `environment_url https://tihonove.github.io/theocracy/`.
- **Что на сайте — та самая сборка.** Артефакт `github-pages` прогона `48975257396` (`gh run download`, `artifact.tar`):
  4 файла — `index.html`, `assets/play-Bosn9572.js`, `game-manifest.json`, `music-manifest.json`. Те же 4 файла скачаны `curl`
  с живого адреса: sha256 совпали все 4 (`ec53384c…`, `e68cdd30…`, `7f01c480…`, `067095f4…`); корень `/theocracy/` = `index.html`
  побайтно. Собственная сборка `npm run build:pages` дерева `main` (worktree) — те же 4 хеша: сборка воспроизводима.
  (Первая моя сборка дала другой js — из-за моей ошибки: я передал лишнюю переменную `VITE_OUT=x`, Vite вшивает `VITE_*` в
  `import.meta.env`; без неё — побайтно то же.)

**Открывается, Playwright против живого адреса.**
- Спек этапа: `PAGES_URL=https://tihonove.github.io/theocracy/ npx playwright test -c playwright.pages58.config.ts` —
  **4 прошли, 5 пропущены** (по замыслу: «корень хоста» ×3 — только локально; полный путь в firefox/webkit — только Chromium),
  20,2 с. Полный путь chromium (папка → 601 из 601 → меню → Prophecy → провинция → перезагрузка из IndexedDB) — 10,4 с.
- Свой скрипт (`/tmp/claude-1000/s/827781943539/scratchpad/live.mjs`, свой код, не спек этапа), Chromium 158 headless,
  окно 1280×900, **веб-режим по умолчанию** (спек этапа идёт в `?classic`):
  - `GET /theocracy/` → 200 за 2,2 с, title «Theocracy»; видны `#intro`, `#pick-dir`, `#pick-zip`, `#drop`;
    «обязательные для Prophecy: 0 из 601 совпали»;
  - `#pick-dir` ← `~/workspace/theocracy/raw/installed/` (только чтение) → «готово», «601 из 601 совпали» → «продолжить» →
    `#state data-screen=menu` (скриншот: главное меню Theocracy на всё окно, веб-режим);
  - переход на `?classic` — меню сразу, `#uploader` нет (файлы из IndexedDB, «7193 шт.») → Prophecy (60,261) → Ok (464,537) →
    `data-screen=game data-mode=classic data-frame-w=800`; скриншот прочитан глазами: провинция 25, храм, армии, дата
    1419/07/04, панель вверху и внизу — Prophecy стартовала;
  - за весь прогон: ошибок консоли/страницы **0**, ответов ≥ 400 и сбоев запросов **0**, предупреждений консоли 0;
    всего 8 запросов, **все GET**, единственный хост `https://tihonove.github.io`, пути только `/theocracy/`,
    `/theocracy/assets/play-Bosn9572.js`, `/theocracy/game-manifest.json`, `/theocracy/music-manifest.json` — файлы игры
    из папки никуда не уходили (ни одного POST/PUT, ни одного чужого хоста).

**Файлов игры на сайте нет.** `curl` под `https://tihonove.github.io/theocracy/` — **404** у всех 24 проб: файлы из
`game-manifest.json` (`data/8/agyus.sp0`, `data/8/apointer.sp1`), `data/init.dat`, `data/hero.cfg`, `data/mitem.cfg`,
`data/help/bitmaps/units/villagers/miner.raw`, `data/mission/text/english/misi002f_.txt`, корень установки (`mvos.cfg`,
`splsh16.bmp`, `Setup.exe`, `server.exe`), варианты префиксов (`game/…`, `files/…`), дорожки музыки по именам из
`music-manifest.json` (`track02..04.opus`, `music/track02.opus`, `music/track03.opus`, `music/track02.ogg`,
`audio/track02.ogg`), а также `play.html`, `lab.html`, `index-lab.html`, `assets/`. Сайт = 4 файла артефакта (страница,
два манифеста, один js; css встроен).

## Критерий 6 — браузеры: ✅
- **Chromium** — полный путь (крит. 5, спек этапа и свой скрипт).
- **Firefox 159** (Playwright, headless) и **WebKit** (Playwright, Version/27.2) против живого адреса — спек этапа: тест
  страницы прошёл в обоих (2,8 с / 1,2 с). Свой скрипт: 200, title «Theocracy», `#intro`, `#pick-dir`, `#pick-zip`, `#drop`
  видны, «0 из 601», ошибок консоли/страницы 0, ответов ≥ 400 0, 4 запроса — все GET, только `/theocracy/…`.
  Скриншоты прочитаны: вводный блок и экран «Принесите свои файлы игры» целы; Firefox — «Browse… No directory selected»,
  WebKit — «Choose Files».
- Отличие между браузерами одно, и оно по замыслу: кнопки «выбрать папку…» (File System Access, `canPickDirectory()` в
  `port/src/lab/boot.ts`) нет в Firefox и WebKit; папка, zip и перетаскивание там есть. Отмечено в заходе 1. Полный путь
  в Firefox/WebKit не проверялся — критерий его не требует, это записано в `out/assumptions.md` п. 7.
  Новых находок в других браузерах нет — дописывать в assumptions нечего.

## Замечания захода 2 (без обязательных правок)
1. Сайт обновляется любым push в `main` (теперь — каждым коммитом журнала спринта). Это по замыслу, но
   значит, что «выложенная сборка этапа» — уже не `b3e3607e`, а последний коммит `main`; js у них побайтно одинаковый.
2. Пустой холст ~600 px под загрузчиком (замечание 1 захода 1) виден и на живом сайте во всех трёх браузерах.

## Итог этапа
Заход 1: критерии 1, 2, 3, 4, 6, 7 — ✅. Заход 2: критерий 5 — ✅, критерий 6 против живого адреса — ✅ (подтверждён).
**7 из 7.**
