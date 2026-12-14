# Этап 61 — валидация

Дата: 2026-12-13. Коммит: `1d710d4d` (ветка `stage/61-video`). Валидатор — свежий контекст; рассуждений реализаторов не знает.

## Сводка

| # | Критерий | Вердикт |
|---|---|---|
| 1 | Разбор (`research.md`) | ✅ |
| 2 | Способ — средствами браузера | ✅ |
| 3 | Проигрывание | ✅ |
| 4 | Импорт | ✅ |
| 5 | Браузеры | ✅ |
| 6 | Игра не меняется, `npm run check`, документы | ❌ — `npm run check` красный: 1 тест (`playthrough-assumptions`, сводка допущений этапа 49 отстала из-за правки этого этапа) |

**Итог: 5 из 6 ✅.** Единственное препятствие — одна несобранная сводка (лечится одной командой, §6).

## 1. Разбор

Проверено самостоятельно:
- **14 вызовов проигрывателя** `call 817bbe0` в `work/4-balance/theocracy.real.objdump` — 14 (grep -c). Адреса call и
  флаг «CD?» (`pushw $0x0/$0x1` перед call) совпадают с таблицей §1.2 все 14. Строки-аргументы прочитаны из
  `raw/installers/linux/theocracy.real` (сегменты ELF): 0x834060c `ubi_logo.mpg`, 0x8340619 `logo.mpg`, 0x8340622 `intro.mpg`
  (и у 0x8144b4a — пункт Intro), 0x83a2b46 `spain.mpg`, 0x83a6f82 `scroll.mpg`, 0x83a7089 `dragon.mpg`, 0x83a7130 `end.mpg`,
  0x83a7865 `armory.mpg`, 0x83a78e2 `tworings.mpg`, 0x83aee05 `josda.mpg`, 0x83b0e21 `start.mpg` — всё как в таблице.
- **Эталон** `work/0-oracle/runs/v61-movies-1`: `game.log` — `Movie (cd):ubi_logo/logo/intro.mpg`, `CD play tracks 3..3`
  после меню, `josda.mpg`, затем `CD play tracks 7..7`; `events.log` — Escape на каждом ролике, следующий открывается через
  ≈ 50 мс. Кадр `logo.png`: окно 640×480 в левом верхнем углу Xvfb, картинка 608×300 по центру (x 16…623, y 90…389) —
  как в §1.1 п. 4 ✅.
- **Форматы** (ffprobe 8.0.1): `josda.mpg` — mpeg1video 608×300, 24/1, 2 000 000 бит/с; mp2 44100 стерео 96 кбит/с;
  контейнер mpeg; 11 212 804 байт. `ubi_logo.mpg` — 480×360, 1 250 000, mp2 96 кбит/с, 1 824 772 байт. Сумма 10 роликов
  Prophecy `du -cb` = 104 417 320 байт — как в §2/§3.3.
- Разбор есть по всем пунктам критерия: какие ролики/когда (§1.2, §2 — 10 нужны Prophecy, с точками вставки), поверх
  чего (экран 640×480, §1.1 п. 3–4), пропуск (только отпускание Escape, мышь/пробел/Enter нет — ✅ v61-movies-1/3), звук
  (п. 9, громкость 📖❓) и музыка (п. 10 ✅), форматы (§3). Не снятое с эталона перечислено («Не выяснено», `assumptions.md` 1–6).

Вердикт ✅.

## 2. Способ

- Путь: свой разборщик PS (`port/src/platform/video/mpeg-ps.ts`), свой декодер MPEG-1 (`mpeg1-video.ts`, 511 строк,
  таблицы `mpeg1-tables.ts`), свой MP2 (`mp2-audio.ts`), ресэмплер (`resample.ts`), WebCodecs `VideoEncoder`/`AudioEncoder`
  (`transcode.ts`), свой упаковщик WebM (`webm-mux.ts`) → IndexedDB → `Blob` → `<video>` (`port/src/app/video-player.ts`:
  `document.createElement('video')`, `video.src = URL.createObjectURL(blob)`). `grep canvas|drawImage|getContext` по
  `video-player.ts` и `platform/video/` — только комментарии: кадры в canvas не рисуются.
- Рантайм-зависимостей нет: в `port/package.json` только `devDependencies` (playwright, types, vitest, sirv, typescript,
  vite); импорты `platform/video/*` — только свои модули.
- **Сверка декодера с ffmpeg воспроизведена** (`node ../stages/61-video/src/compare-video.ts ubi_logo.mpg logo.mpg`):
  ubi_logo — 249/249 кадров, PSNR Y 69,52 (мин. 65,64), макс. отклонение 3; logo — 480/480, PSNR Y 67,69 (мин. 64,52),
  макс. 2; ≈ 190 кадр/с. Звук `compare-audio.ts josda.mpg`: 1 793 664/1 793 664 отсчётов, maxDiff 1, SNR 75,3 дБ. Совпадает
  с `research.md` §5.
- Обоснование выбора (VP8+Opus/WebM против canvas, MediaRecorder, wasm-ffmpeg, MP4/H.264, VP9/AV1) — `research.md` §4.
- «Браузер не умеет кодировать»: `canTranscode()` (`transcode.ts`) → `undefined` без `VideoEncoder`/`VideoFrame` или
  без VP8/VP9; `import-any.ts` тогда не копирует ролики и пишет «браузер не умеет кодировать — игра идёт без них»; юнит
  «нет кодировщика» — в прогоне check (прошёл, §6).

Вердикт ✅.

## 6. `npm run check` (прогон валидатора)

`ORACLE_LOCK_TIMEOUT=10800 …/0-oracle/out/lock sh -c "cd port && npm run check -- --maxWorkers=2"` (блокировка ждала соседа
80 мин; сам прогон 22:48 → 00:08, 4802 с), лог `/tmp/val61-check.log`:
- `tsc` — чисто; **Test Files 1 failed | 476 passed | 1 skipped; Tests 1 failed | 9156 passed | 2 skipped; EXIT=1** — ❌.
- Упал `tests/playthrough-assumptions.test.ts > сводный список допущений > пересборка = файл` («отстал — node
  stages/49-playthrough-3/src/gen-assumptions-all.ts»). Причина — этот этап: коммит `1d710d4d` дописал в
  `stages/6-shell/out/assumptions.md` строку про `port/src/app/video-cues.ts` (❓ громкость), а сводку
  `stages/49-playthrough-3/out/assumptions-all.md` не пересобрал. Разница пересборки и файла (проверено импортом `buildAll()`
  в памяти, файл не трогал): строка 6-shell 99/8 → 100/9, «всего» 1637/648 → 1638/649 и одна строка `video-cues.ts`.
  Лечится одной командой `node stages/49-playthrough-3/src/gen-assumptions-all.ts` + коммит.
- Отчёт покрытия из-за падения не напечатан (vitest не выводит таблицу при упавшем тесте) — порог не проверен этим прогоном.

## 5. Браузеры (прогон валидатора)

`VIDEO61_ALL=1 npx playwright test -c playwright.video61.config.ts video61-path-perf` под блокировкой эталона, настоящий
образ `raw/images/THEOCRACY_DISC2.mdf+.mds`, лог `/tmp/val61-path.log`: **3 passed (8,3 мин)**, EXIT=0.

| Браузер | импорт до «готово» | все 10 перекодированы (от выбора образа) | ролики на пути |
|---|---|---|---|
| Chromium | 9,7 с | 75,9 с | josda 608×300, ubi_logo 480×360, logo, intro, scroll (М3) — все «играл → skipped» (Escape) |
| Firefox | 17,1 с | 301,8 с | то же, все 5 играли и пропущены |
| WebKit | 10,1 с | 85,1 с | то же, все 5 играли и пропущены |

Путь спека: импорт образа → «продолжить» сразу (подсказка видна; заставок в первом меню 0 — не готовы, пропуск молча) →
ожидание 10 готовых → Prophecy → josda → Escape → заставка → провинция → перезагрузка → ubi_logo/logo/intro → Load
`built/m3-eve` → scroll → Escape → окно `mission03_text_s0`; слоя в конце нет, ошибок страницы нет. Это полный путь
критерия 5 (импорт образа → заставка → Prophecy → ролик миссии → пропуск) в Chromium; Firefox и WebKit — играют. Числа
совпадают с `research.md` §5–6 (Chromium 71–79 с после «готово», Firefox ≈ 300 с, WebKit ≈ 78 с).

Быстрые спеки этапа, все три браузера (под блокировкой, `VIDEO61_ALL=1`):
- `playwright.video61p.config.ts video61-game` — **33 passed (3,0 мин)** = 11 тестов × Chromium/Firefox/WebKit (лог `/tmp/val61-game.log`).
- `playwright.video61.config.ts build-user-video61` — **9 passed (2,5 мин)** = 3 теста × 3 браузера: импорт/очередь/перезагрузка/
  битый ролик/«забыть ролики»; **образ без `movie/`** → меню → Prophecy → заставка → провинция, слоя нет, ошибок нет; полный
  путь на собранном образе (лог `/tmp/val61-bu.log`).

Вердикт ✅. (Разделы ниже идут в порядке прогонов: 6, 5, 3, 4.)

## 3. Проигрывание

Код (`port/src/app/video-player.ts`, `video-cues.ts`, `video-page.ts`, правки `session.ts`, `missions/windows.ts`, `main.ts`):
- **Моменты** — `START_VIDEOS` (ubi_logo → logo → intro до меню, ставятся при старте страницы), josda в `case 'startProphecy'`
  (Load сюда не ходит — josda нет, как у оригинала ✅), end — между Ok окна YOU WIN и титрами; ролики миссий из событий ядра
  (`videoCueOf`: scroll/dragon по `missionStarted` без `early`, armory/tworings по `missionResult` успех не `silent`, spain по
  `spainLanding.first`) ставятся в ту же очередь, что окна; tworings — **перед** окном М8 (`insertVideo … beforeWindowOf`).
  Совпадает с таблицей `research.md` §1.2 (порядок «окно/ролик» там ✅ по эталону).
- **Поверх кадра:** слой `#video-layer` (чёрный, `cursor:none`, z-index 1000) в обёртке кадра; классика — на элемент canvas
  кадра, ролик — экран 640×480 растянут на кадр (`classicVideoRect`, ×1,25); веб — `position:fixed` на всё окно,
  `webVideoRect` вписывает с пропорциями. Во время ролика `AppSession.tick` не двигает партию и экран, `input` теряет нажатия.
- **Пропуск:** `skipKey` — только `keyup` Escape; мышь/пробел/Enter забираются и теряются.
- **Музыка:** ролик найден → `music.setMode(4)` (стоп); после — следующий экран берёт свою дорожку; не найден — музыку не трогают.
  **Громкость:** `video.volume = 100/256 × мастер микшера` (Soundfx), каждый кадр.
- **Нет роликов:** в очередь ставятся только готовые (`has`), библиотека пустая → `bootVideoPage` → null, страница как до этапа.

Прогоны, подтверждающие (все зелёные, см. §5): `video61-game` в трёх браузерах — классика: слой = canvas, ubi_logo 480×360 →
600×450 со сдвигом (100, 75), logo → 760×375 по центру (проверка `near` по `getBoundingClientRect`), курсор `none`; щелчок
левой/правой, Space, Enter не пропускают; Escape зажат 300 мс — ролик идёт, отпущен — пропущен ровно один; музыка: в ролике
режим 4, после стартовых — 0 (меню), после josda — 2 (брифинг); Escape ролика не протекает в заставку. Веб: слой 1000×800 =
окно, ролик 1000 × 1000·300/608 по центру; при смене окна на 600×900 — пересчёт; полный экран — слой внутри `#game`. Пустая
библиотека, `?novideo`, битый ролик, сторож, запрет автозапуска (без звука до жеста) — по тесту. Юнит/сценарии
`tests/video61-cues.test.ts`, `tests/video61-session.test.ts` (scroll до окна М3, окно → spain, tworings → окно М8,
YOU WIN → end → титры; партия стоит во время ролика) — прошли в общем check (упал только тест сводки допущений, §6).
`build-user-video61` «образ без movie/» — игра идёт без роликов, без ошибок, в трёх браузерах.

Вердикт ✅. Отличия (масштаб ×1,25 в классике, звук до жеста, пропуск неготового ролика) честно вынесены в `differences.md` 3–8.

## 4. Импорт

- Тот же импорт этапа 59: `port/src/platform/import-any.ts` — уровни цепочки `expandSource` (`onLevel`) → `findVideoSources`
  (`movie/*.mpg` с любого уровня: образ / папка / zip) → `importSources` фоном; `ImportAnyResult.videos` — промис, импорт игры
  его не ждёт. Реестр: `SetKind 'video'`, `videoSetRecord` (`sets.ts`) — файлов, байт (`storedBytes`), сверка по sha256
  исходника, `ready` («готово i из n»), строка `setsLine` «ролики — файлов 10, …, готово i из 10».
- Замеры в `research.md` §5 есть: перекодирование 10 роликов — 66,2 с (Chromium), 71–79 с после «готово» на полном пути;
  место — 99,6 МиБ исходников → 57,4 МиБ WebM; `storage.estimate()`, память. Мой прогон: «все 10 готовы через 75,9 с от выбора
  образа» (Chromium), 301,8 с (Firefox), 85,1 с (WebKit) — в согласии.
- «Импорт игры не ждёт роликов» — видно в моём прогоне `video61-path-perf`: «продолжить» нажата через 9,7 с (Chromium), пока
  ролики копируются («копирую 4 из 10»); импорт игры 9,7–17 с, как у этапа 59 без роликов (≈ 8–10 с по `research.md`).
- Файлы игры/ролики не в git: `git ls-files` по `*.mpg|*.webm` — только синтетика (`tests/platform/video/fixtures/synth*.mpg`
  из `make-fixture.sh` — ffmpeg testsrc; `tests/e2e/fixtures/video61/clip*.webm` — кадр проверен: цветные полосы testsrc).
  Не в сборке: дев-плагин `platform/node/video-plugin.ts` только раздаёт `/video/` из `raw/video`; `dist*/` в `.gitignore`.
  Подпуть `/theocracy/` — `serverBase: BASE + 'video/'`, воркер через `new URL(…, import.meta.url)`; прогон `VIDEO61_PAGES=1`
  я не повторял (в `research.md` §6 — ✅).

Вердикт ✅.

## 6 (продолжение). Игра не меняется, e2e, документы

- **Тот же ввод — то же состояние:** `git diff --stat main...HEAD -- port/src` — правки только в `app/`, `lab/boot.ts`,
  `platform/` (ни `core/`, ни модулей симуляции); `tests/video61-session.test.ts` «с роликами и без — одинаковые байты партии»
  (m3-eve, spain-first-eve, `saveGame` побайтно) — прошёл в check.
- **Общий e2e** под блокировкой (`E2E_PORT=5192 npm run e2e`, лог `/tmp/val61-e2e.log`): **188 passed (22,9 мин)**, EXIT=0
  (включая быстрые спеки этапа в Chromium).
- Границы импортов (`tests/boundaries.test.ts`), сборки (`build.test.ts`, `pages-build.test.ts`), конфиги e2e — прошли в check.
- Константы: числа роликов помечены `// число:` с источником (`video-cues.ts`: 640×480, cVolume 100/256, номера миссий;
  `VIDEO_WATCH`, `DEFAULTS` в `transcode.ts`) — баланса среди них нет.
- Документы: `research.md`, `differences.md` (16 строк), `assumptions.md` (14 пунктов ❓/несверенного), `how-to-run.md` —
  есть; выборочно сверены (§1, §2, §5).
- **`npm run check` — красный (1 тест), см. начало §6.** Вердикт ❌.

## Замечания

**Мешает ✅ (критерий 6):**
1. `stages/49-playthrough-3/out/assumptions-all.md` не пересобран после правки `stages/6-shell/out/assumptions.md` (коммит
   `1d710d4d`) → `tests/playthrough-assumptions.test.ts > пересборка = файл` падает. Починка: `node
   stages/49-playthrough-3/src/gen-assumptions-all.ts`, коммит, повторить хотя бы этот тест (лучше — check целиком, чтобы
   увидеть и таблицу покрытия: при упавшем тесте vitest её не печатает).

**Не блокирует:**
2. Числа этапа (`VIDEO_WATCH.stallMs/pollMs`, `REFRESH_MS` в `video-page.ts`, `DEFAULTS` в `transcode.ts`) лежат не в файле
   настроек веб-режима `app/web-mode.ts`. Это числа платформы для обоих режимов, а не «числа веб-режима» в строгом смысле —
   спорно, но стоит либо перенести, либо одной строкой оговорить в `differences.md` (сейчас там «Где числа» — два файла).
3. Сценарий «tworings перед окном М8» в `video61-session.test.ts` построен на вручную добавленных событиях (`app.log.push`), а
   не на настоящей развязке М8; armory/dragon проверены только юнитом очереди (`video61-cues.test.ts`). Порядок совпадает с
   `research.md` §1.2, но сквозного сценария для них нет.
4. `VIDEO61_PAGES=1` (сборка под `/theocracy/`) я не перезапускал — опираюсь на `research.md` §6 и на `pages-build.test.ts` в check.
5. В классике ролик растянут ×1,25 (у оригинала — без масштаба на экране 640×480): решение этапа, вынесено в `differences.md` п. 3 —
   разумно, но человек может захотеть «пиксель в пиксель».
