# Этап 59 — валидация (заход 1)

Дата: 2026-12-12. HEAD: `ac2fec3f` (ветка `stage/59-image-import`, в неё влит `main`). Валидатор — свежий контекст,
по критериям `STAGE.md` и артефактам `out/`; код, тесты и документы этапа не правились. Изменения этапа смотрел как
`git diff main HEAD` (main влит, поэтому это ровно изменения этапа: 42 файла, все в `port/src/{platform,app,lab}`,
`port/tests`, конфигах `port/*.config.ts` и `stages/59-image-import/`).

## Итог

| # | Критерий | Вердикт |
|---|---|---|
| 1 | Контейнеры, чтение кусками, ISO 9660 в браузере | ✅ |
| 2 | Добыча файлов: Wise в браузере, каталог на носителе, цепочка источников | ✅ |
| 3 | Мягкая сверка | ✅ |
| 4 | Музыка из того же образа | ✅ |
| 5 | Хранилище: persist, место, реестр наборов, повторный старт, квота | ✅ |
| 6 | Замеры в Chromium | ✅ |
| 7 | e2e на настоящих образах + юнит на собранных | ✅ |
| 8 | Игра не меняется, тесты, `npm run check` (2 воркера), документы | ✅ |

**8 из 8.** Замечаний, блокирующих приёмку, нет; мелкие наблюдения — в конце.

## Что запускал

| Команда | Результат |
|---|---|
| `ORACLE_LOCK_TIMEOUT=10800 …/lock sh -c "cd port && npm run check -- --maxWorkers=2"` | EXIT=0; `tsc` чисто; 473 файла пройдено, 1 пропущен; 9086 тестов пройдено, 2 пропущено; 4807 с; покрытие всех файлов — строки 98,96 % |
| `npx vitest run tests/platform/{disc-real,source,wise,import-any,disc,inflate}.test.ts tests/upload.test.ts tests/boundaries.test.ts` | 8 файлов, 124 теста — зелёные |
| `npx vitest run tests/platform/disc-real.test.ts --reporter=verbose` (настоящие образы) | `.mdf+.mds`: 7204 файла, sha256 совпало 7204/7204, разбор 201 мс, всего 6,1 с, RSS 97 → 212 МБ; `.iso`: 7204/7204, 5,9 с |
| `lock … npx playwright test -c playwright.image59.config.ts build-user-image59` | 4/4 |
| `PERF_OUT=<scratch> lock … npx playwright test -c playwright.image59.config.ts image59-perf` | 2/2 (настоящие образы, числа — кр. 6) |
| `IMAGES_DIR=/nonexistent IMAGE59_ALL_USER=1 lock … npx playwright test -c playwright.image59.config.ts` | 9 пройдено, 2 пропущено (замеры без образов), включая прежние `build-user.spec.ts` (4) и `music-user.spec.ts` (1) |
| `IMAGE59_PAGES=1 lock … npx playwright test -c playwright.image59.config.ts build-user-image59` | 4/4 под `/theocracy/` |

Команды `out/how-to-run.md` работают как написано. После прогонов серверов на 5192–5195 и временных профилей `theo59-profile-*` не осталось.

---

## 1. Контейнеры — ✅
- Распознаватели (`port/src/platform/source.ts`): `zipUnpacker` (zip), `rawImageUnpacker` (`.mds`+`.mdf`, `.cue`+файлы по
  именам из FILE, `.mdf/.bin/.img` без разметки — по синхрогруппе), `isoUnpacker` (`.iso`), `wiseUnpacker` (`.exe`).
  Папка — `sourceEntriesFromFiles` (webkitRelativePath), перетаскивание и File System Access — `pick.ts`.
- Секторы (`cd-sectors.ts`): 2352/2448 (субканалы в хвосте), Mode 1 — данные с 16, Mode 2 Form 1 — с 24, Form 2 —
  ошибка, 2048 и 2336 — для CUE. Юнит `disc.test.ts` (2352/2448 × Mode 1/2, `.mds`, `.cue` MODE1/2352, MODE2/2352,
  MODE1/2048, MODE2/2336).
- Стартовая страница: поле `#pick-any` (`multiple`, без фильтра) + прежние поля папки/zip и перетаскивание — все идут в
  `importAny` (`port/src/lab/boot.ts`, функция `uploader`). e2e: `.mdf+.mds`, `.iso`, `setup.exe` — через `#pick-any`;
  zip/перетаскивание/папка — прежние спеки `build-user.spec.ts` (пройдены). `.bin+.cue` в браузере — тем же путём, проверен
  юнитом (`source.test.ts` «.bin + .cue (MODE2/2352)…»), отдельным e2e — нет (см. наблюдения).
- Чтение кусками: файл пользователя — `blobSource` (`zip.ts:21`, `Blob.slice(o, o+n).arrayBuffer()`); образ —
  `logicalSource` пачками по 512 секторов, `readAhead` 1 МБ для `.iso`. Полное чтение `blob.arrayBuffer()` есть только в
  `read()` записи пользователя (`source.ts:42`), а цепочка берёт `access()` (`entryAccess`, `source.ts:31-35`); `read()`
  вызывает только `importUpload` для файлов манифеста и разбор `.mds`/`.cue`. Музыка читает срезы дорожек
  (`music-import.ts:113-139`). Подтверждено замером: в Chromium пик кучи JS 16 МБ при образе 765 МБ, прирост RSS
  рендерера 174 МБ (кр. 6); в Node RSS 97 → 212 МБ.
- ISO 9660 + Joliet — `iso9660.ts` (своя реализация, без зависимостей), защита от мусора (глубина, число записей, размеры
  каталогов, петли). На настоящем диске — 873 файла / Joliet (`disc-real` и замер в браузере).

## 2. Добыча файлов — ✅
- `wise.ts` + свой `inflate.ts` (raw deflate с отчётом `used`), CRC32 каждого потока/файла; оверлей по PE, первый поток —
  перебором в первых 4096 байтах, сценарий — следующий поток, база — поток, распаковывающийся в файл с наименьшим `start`.
  Зашитых смещений нет (`wise.test.ts` «другой заголовок, другое число служебных потоков, сжатие stored — без зашитых
  смещений»). На настоящем `setup.EXE` в браузере — 7193 файла манифеста как эталон.
- Каталог на носителе: на каждом уровне сначала `gameRootIn` (корень — `findRoot` по путям манифеста, доля обязательных ≥ 0,5);
  тест `source.test.ts` «каталог игры уже на носителе — берётся он, инсталлятор не распаковывается»; `Addon/data`
  настоящего диска не принимается (тест «Addon/data … не каталог игры»). Имена образов нигде не используются (поиск по
  расширениям и путям манифеста; `.mds` ищет свой `.mdf` по имени, иначе единственный).
- Расширяемость: `Unpacker` (claim/open/order), `DEFAULT_UNPACKERS`, `expandSource(…, { unpackers })`; доказано тестом
  `source.test.ts:158` «новый вид контейнера — одной регистрацией (выдуманный .pak)» — цепочка `pak → iso9660 → Wise`
  без правок остального. `importAny` пробрасывает `unpackers`.
- Риски (порог 0,5, вариант Wise, порядок проб `.exe`) — перечислены в `assumptions.md`.

## 3. Мягкая сверка — ✅
- Без учёта регистра: `m.byLower` в `findRoot`/`gameRootIn`/`importUpload` (прежнее поведение, тест регистра в `upload.test.ts`
  и `build-user.spec.ts` «другой регистр»).
- `softVerdict` (`upload.ts`): `complete` = нет только «нет обязательного»; `exact`, `differs`. `openGameFiles` пускает при
  `complete` (`open.ts`); «продолжить с неполным» — только лаборатория (`allowPartial`, `lab/main.ts`).
- e2e `build-user-image59` «.iso … другая версия» — `#report-version` «другая версия: 1», «продолжить» активна;
  «нет обязательного» — `#report-blocked` «Игра не запустится: нет обязательных файлов — 1», в списке `data/8/Map.raw`,
  «продолжить» выключена. Юнит `upload.test.ts` «мягкая сверка», `import-any.test.ts:110`.
- Решение и риски — `assumptions.md`, часть Б («Мягкая сверка — решено без человека», «только лаборатория»).

## 4. Музыка из того же образа — ✅
- `rawImageUnpacker` отдаёт разметку и файлы образа (`ExpandResult.music`), `importAny` после игры зовёт `music.add` тем же
  действием; страница игры получает `onMusic` → `PageMusic.reload` (`app/main.ts`, `music-page.ts`).
- Свой прогон `image59-perf` (`.mdf+.mds`): «принято дорожек 7 (2, 3, 4, 5, 6, 7, 8), совпали побитно 7»; в провинции
  плеер `playing` (дорожка 2 или 5), в Realm — дорожка 8. `.iso`: «музыки в образе нет … игра идёт без неё», ошибок нет,
  игра идёт. `.bin+.cue` → музыка — юнит (`source.test.ts`), прежний `music-user.spec.ts` (`.bin+.cue` в блоке «Музыка»).

## 5. Хранилище — ✅
- `persist()`: `boot.ts` — `storage.persisted().then(p => p ? true : storage.persist())`; строка `#storage-line`
  «хранилище: занято 325 МБ из 10 ГБ; не постоянное …» (свой прогон; в headless Chromium persist → false — так и сказано).
- Реестр `sets.ts` / `sets-idb.ts` (база `theocracy-sets`): `{ id, kind: game|music|video, source: {kind, name}, manifestId,
  files, bytes, match: {same, other, missing, approx}, complete, date }`; API `list / get / record / remove` (remove стирает
  файлы через владельца вида и запись). Строка `#sets-line` в моём прогоне: «игра — файлов 7193, 162 МБ (как эталон 7193;
  mdf+mds → iso9660 → Wise); музыка — файлов 7, 221 МБ (как эталон 7 …)». Видео — только вид в типе (по «Вне этапа»).
- Повторное открытие без импорта: e2e (оба), перезагрузка → меню за 0,4 с, `#uploader` нет.
- Квота: `ensureSpace` заранее, `QuotaExceededError` при записи → `QuotaError` «Не хватает места … нужно X, свободно Y»;
  мета — только с записанными порциями. Тесты `import-any.test.ts:161, 192`; на странице ошибка выводится в `#progress`
  (`boot.ts`, `take` → `catch`), страница не падает.

## 6. Замеры — ✅
`research.md` § 10 содержит время, пик кучи и RSS, длинные задачи, повторный старт для `.mdf` и `.iso`; метод описан.
Мой прогон (один, по очереди, под блокировкой) — тот же порядок величин:

| | research.md | мой прогон |
|---|---|---|
| `.mdf+.mds` импорт | 8,8–9,8 с | 9,7 с (в странице 9,3) |
| `.mdf` RSS рендерера до → пик | 133–139 → 261–326 МБ | 135 → 309 МБ; куча JS 16 МБ |
| `.iso` импорт | 7,7–7,9 с | 8,2 с (в странице 7,8) |
| `.iso` RSS рендерера | 132–136 → 228–247 МБ | 138 → 230 МБ; куча JS 14 МБ |
| повторный старт | 0,4–0,5 с | 0,4 с / 0,4 с |

Вкладка не падала (`crash` не пришёл), ошибок страницы нет.

## 7. e2e — ✅
- `image59-perf.spec.ts` (настоящие образы): `.mdf+.mds` → «готово», обязательные N из N → меню → Prophecy → провинция с
  музыкой → Realm, время идёт (+3 дня) → перезагрузка → меню без импорта; `.iso` — то же без музыки. Запущено мной — 2/2.
- Испорченный образ (обрезанный `.mdf`) / чужой ISO / не тот exe / битый setup рядом с `Addon/data` — понятные сообщения
  («В выбранном не нашлось файлов игры Theocracy … обрезан», «Wise (TOOL.EXE)…», «Ничего не записано»), страница жива —
  `build-user-image59.spec.ts` на собранных образах, 4/4. Испорченный образ проверяется на собранных, а не на настоящих
  образах — критерий этого не требует.
- Пропуск без образов: `IMAGES_DIR=/nonexistent` → 2 skipped. Юнит-тесты на образах, собранных в тесте
  (`tests/lib/disc-write.ts`: ISO/Joliet, `.mds`, `.cue`, Wise, PE-заглушка); в git файлов игры/образов нет
  (`git ls-files` — ни одного `.mdf/.mds/.iso/.bin/.cue/.exe/.img/.raw/.dat/.wav/.zip`; самый крупный файл в git — 2,4 МБ tsv
  другого этапа). Сборки `dist-image59` (2,4 МБ) и `dist-image59-pages` (1,9 МБ) — только html/js/css/json, файлов больше 2 МБ нет.

## 8. Игра не меняется, тесты, документы — ✅
- `git diff --stat main HEAD`: кода вне `port/src/platform`, `port/src/app` (`main.ts` — проброс `onMusic`, `music-page.ts` —
  `reload` и реестр, `intro.ts` — строка про образ), `port/src/lab` (`boot.ts` — экран загрузки, `main.ts` — `allowPartial`)
  нет; симуляция и вид не тронуты.
- Изменённые ожидания прежних тестов (3 места) перечислены и обоснованы в `research.md` § 8 — следствие критерия 3
  (неполный набор не стартует на странице игры) и того, что zip раскрывает цепочка.
- `npm run check -- --maxWorkers=2` — зелёный (см. таблицу); `tests/boundaries.test.ts` в нём и отдельно — зелёный; новые
  модули платформы импортируют только платформу. Покрытие новых файлов по строкам: cd-sectors, inflate, quota, upload,
  source, sets, import-any, wise — 100 %, iso9660 — 98,7 %.
- Документы: `research.md`, `how-to-run.md`, `assumptions.md` на месте и соответствуют коду (проверял выборочно: пределы
  ISO и Wise, `READ_AHEAD`, `SECTOR_BATCH`, порог 0,5, порции 64 файла / 16 МБ, поля реестра, тексты сообщений — совпадают).

## Наблюдения (не блокируют)
1. `.bin + .cue` через стартовую страницу не прогоняется e2e — только юнитом цепочки (`source.test.ts`) и прежним
   `music-user.spec.ts` (музыка). Путь в браузере тот же (`#pick-any` → `importAny`), риск мал.
2. Порог «каталог игры на носителе» (половина обязательных) и вариант Wise — предположения, честно записаны в
   `assumptions.md`; на других раздачах (Steam) не проверены — по «Вне этапа».
3. Сборки `port/dist-image59*` остаются после e2e (в `.gitignore`) — так задуман конфиг.
