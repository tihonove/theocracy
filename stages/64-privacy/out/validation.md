# Этап 64-privacy — валидация

Валидатор (свежий контекст), 2026-12-16. Дерево: worktree `64-privacy`, ветка `stage/64-privacy`, коммит **`72b7fe61`**
(свежий `main` влит). Мутационное тестирование не проводилось (отменено человеком).

## Критерий 2 — текст правдив и сверен с кодом — ✅ выполнен

Как проверял: прочитал `port/privacy.html` целиком (EN `#en` и RU `#ru`), `out/assumptions.md`; сам грепал `port/src`
и читал места, на которые ссылается `assumptions.md`; сверил раздел об облаке с `sprints/sprint-6.md` «Итог»
(строки 15–17) и `sprints/sprint-7.md` (строки 54–59).

Сверка с кодом (мои команды и результат):
- **Базы IndexedDB** (`grep "'theocracy-…'" port/src`): браузерные — `theocracy-game-files` (`src/platform/idb.ts:15`),
  `theocracy-music` (`src/platform/music-idb.ts:16`), `theocracy-video` (`src/platform/video/idb.ts:36`), `theocracy-sets`
  (`src/platform/sets-idb.ts:21`), `theocracy-saves` (`src/app/main.ts:53`), `theocracy-server-copy`
  (`src/platform/cache.ts:14`). Остальные совпадения (`theocracy-pages`, `-lab-work`, `-web`, имена в `/node/`) — имена
  плагинов Vite / строка муксера, не базы браузера. `theocracy-server-copy` открывается только в ветке `mode === 'server'`
  (`src/lab/boot.ts:301-307`, `pageLocalCopy()`), на сайте (сборка user) — нет; на странице не названа обоснованно. Пять баз
  страницы = пять баз кода в режиме user. ✅
- **localStorage**: только `src/app/main.ts:109-110,123-124`, ключи `SCALE.storageKey = 'theocracy.scale'`
  (`web-mode.ts:135`), `REALM_FILL.storageKey = 'theocracy.realmfill'` (`web-mode.ts:186`). sessionStorage — только
  лаборатория (`src/lab/main.ts`), на Pages лаборатории нет (`vite.config.ts`: вход сборки pages — play + privacy). ✅
- **cookie**: `document.cookie`/`cookieStore` в `port/src` нет. ✅
- **Сеть наружу**: строковых `http(s)://` в браузерном коде — только `REPO_URL` (`src/platform/site.ts:3`, ссылка) и адрес
  сайта в тексте `src/app/intro.ts:1`; `sendBeacon/WebSocket/EventSource/XMLHttpRequest` нет. Все `fetch` — относительно
  `BASE`: в режиме user — `game-manifest.json` (`platform/open.ts:63`), `music-manifest.json` (`platform/music-open.ts:49`,
  `lab/boot.ts:299`); роли «серверного» источника роликов (`video/library-core.ts:94`) в user нет — `serverBase` даётся
  только при `GAME_FILES_MODE === 'server'` (`lab/boot.ts:45`); воркер перекодирования в user читает `q.file`
  (`video/transcode-worker.ts:15`). Утверждение «только свои страницы, скрипты и два манифеста» верно. ✅
- **Файлы читаются в браузере, сверяются по sha256, не отправляются**: экран загрузки `lab/boot.ts:150-172` (File API,
  текст «на сервер ничего не уходит»), источники — образ, папка, zip (+ `setup.exe` с диска — на странице не упомянут,
  неполнота, не ложь). ✅
- **Постоянное хранилище**: `navigator.storage.persist()` — `lab/boot.ts:318`. ✅
- **Кнопки «забыть…»**: `#forget` «забыть файлы» (`boot.ts:168,264`) → `sets.remove(GAME_SET_ID)`; `#forget-video`
  «забыть ролики» (`boot.ts:139-142`); `#music-forget` «забыть музыку» (`app/music-page.ts:66`); `setRegistry.remove`
  чистит хранилище-владельца и запись в `theocracy-sets` (`platform/sets.ts:81-86`). Кнопок удаления сохранений и
  localStorage в коде нет — страница честно отсылает к очистке данных сайта. ✅
- **Запись `theocracy-sets`** (вид, источник, число файлов, размер, дата): `SetRecord` `platform/sets.ts:26-42`
  (kind, source{kind,name}, files, bytes, match, date). ✅
- **Хостинг GitHub Pages, IP видит GitHub, ссылка на политику** — есть (EN и RU), ссылка на GitHub General Privacy Statement. ✅
- **Облако** помечено «not available yet / ещё не включены» (EN и RU, плашка `.note`); вход через Google; сервер `tihonove.dev`
  хранит идентификатор аккаунта Google и файлы сохранений; цель — вернуть сохранения владельцу; третьим лицам не передаётся;
  выход и удаление — в игре (в будущем), отзыв доступа в аккаунте Google, просьба через issue. Сверено с планом:
  sprint-6 «Итог» — Google, `tihonove.dev`, «свой токен сервера, без cookie», ограничение частоты, локальное хранилище
  главное — совпадает. ✅
- **Контакт** — `github.com/tihonove/theocracy/issues`. **Имени и личной почты нет**: адресов почты на странице 0
  (regex); части имени автора коммита вне логина `tihonove` — 0 вхождений; почта автора — 0. ✅
- **Дата редакции** 2026-12-16 (EN «Last updated», RU «Редакция от»). ✅
- **EN и RU совпадают по смыслу**: прошёл попунктно — состав разделов и утверждений один и тот же (сейчас / хостинг /
  облако / связь / изменения), списки баз и ключей одинаковы.
- **`assumptions.md`**: каждое утверждение страницы — строкой с источником; выборочно открыл ссылки на строки
  (`idb.ts:15`, `music-idb.ts:16`, `video/idb.ts:36`, `sets-idb.ts:21`, `main.ts:53,109-110,123-124`, `web-mode.ts:135,186`,
  `boot.ts:318`, `boot.ts:247-259,267`, `sets.ts:81-86`, `cache.ts:14`, `open.ts:63`, `transcode-worker.ts:15`) — указывают
  на то, что сказано. Непроверяемое (журналы GitHub, `myaccount.google.com/permissions`, «не продаётся») честно помечено ❓.

### Мелкие расхождения / замечания к тексту (не ломают критерий)
1. Среди источников файлов игры на странице нет `setup.exe` с диска (экран загрузки его принимает, `boot.ts:153`) — неполнота.
2. Облако: «server will store **only** your Google account identifier and the save files» и рядом «may keep minimal
   technical records… rate limit» — лёгкое внутреннее напряжение («only» + ещё записи); по смыслу честно, но формулировку
   «only» стоит смягчить, когда сервер появится.
3. Страница одна на все сборки и говорит о сайте `tihonove.github.io/theocracy/` («Game files are not on this site»);
   в локальной сборке «файлы с сервера» это о ней не верно — но страница явно описывает публичный сайт, приемлемо.
4. «Тип браузера, запрошенный адрес» в журналах GitHub — общее знание, GitHub его не перечисляет (в assumptions помечено ❓).

## Полный check (для критерия 4)
`ORACLE_LOCK_TIMEOUT=10800 …/0-oracle/out/lock sh -c "cd port && npm run check -- --maxWorkers=2"` на `72b7fe61`
(блокировка получена 22:45:46 после 103 с ожидания): `tsc` чисто, **Test Files 485 passed | 1 skipped (486), Tests 9206
passed | 2 skipped (9208)**, Duration 4961 с, `EXIT=0`. Покрытие: All files — строки 98.95 %, ни один модуль симуляции не
ниже 90 % строк.

## E2E (под блокировкой эталона, после check, по одному)
- `E2E_PORT=5188 npm run e2e` — **210 passed, 6 skipped, EXIT=0** (24 мин). Пропуски — заставки 64×48 (`josda`, `logo`,
  `intro`, `scroll` «играл 64×48 → skipped»), к этапу не относятся. Тесты этапа зелёные:
  `[dev] privacy64-game.spec.ts` (страница 360 px; ?web и ?classic ↔ privacy), `[build-server] build-server.spec.ts:14`,
  `[build-user] build-user.spec.ts:114` (превью обеих обычных сборок: игра → privacy → игра, на privacy 0 `<script>`,
  единственный запрос — сама страница).
- `npx playwright test -c playwright.pages58.config.ts` (сборка `build:pages`, превью под `/theocracy/`, chromium, firefox,
  webkit) — **16 passed, 2 skipped, EXIT=0**; privacy-тесты (`pages-site.spec.ts:72,89` — страница 360 px, веб и
  `?classic` ↔ privacy) прошли во всех трёх браузерах; пропуски — загрузка папки в firefox/webkit (не этап 64).
- `npx playwright test -c playwright.privacy64.config.ts` — **3 passed, EXIT=0**.

## Критерий 1 — страница открывается, самодостаточна, ссылки туда-обратно — ✅ выполнен
- Дев-сервер `/privacy.html` и превью обеих обычных сборок с базой `/` — e2e выше.
- Сборка для Pages (`build:pages` = user + `/theocracy/`): `dist-pages/` содержит `privacy.html`; на ней «в игру» —
  `href="./"` (корень сайта — игра), на `index.html` ссылка `<a id="privacy-link" href="privacy.html">` рядом с
  `repo-link`. E2E pages58 — в трёх браузерах.
- **Обе сборки под подпутём** — проверил сам: `VITE_BASE=/theocracy/ VITE_GAME_FILES=server|user npx vite build` в свой
  каталог, `vite preview --port 5188`, свой Playwright-тест (chromium): `/theocracy/privacy.html` на 360 px — без
  горизонтальной прокрутки, 0 `<script>`, единственный запрос — сама страница; с `/theocracy/play.html` и
  `/theocracy/play.html?classic` ссылка «privacy» видна → `/theocracy/privacy.html` → «в игру» → `/theocracy/play.html`;
  запросов на чужие хосты 0. **Обе прошли** (1 passed ×2). В этих сборках «в игру» = `play.html` (страница игры там есть),
  на Pages — `./`.
- Самодостаточность исходника и выходов: в `privacy.html` нет `<script>`, `<link>`, `<img>`, `url()`, `@import`; CSS
  встроен; есть `<meta viewport>`; все `href` — якоря, относительные (`play.html` / `./`) или четыре внешние ссылки `<a>`
  (репозиторий, issues, политика GitHub, доступы Google) — ресурсов не грузят. То же проверяет `tests/lib/privacy.ts`
  в `build.test.ts` / `pages-build.test.ts`.
- Ссылка неброская: текст `privacy` в строке состояния под игрой (`play.html:22`) после «лаборатория» (на сайте — после
  ссылки на репозиторий), одинакова в веб-режиме и `?classic`.

## Критерий 3 — тесты — ✅ выполнен
- «Страница есть в обеих сборках и не тянет файлов игры»: `build.test.ts` (обе обычные сборки: состав выхода теперь включает
  `privacy.html`, `privacyProblems(...) == []`, ссылка с игры), `pages-build.test.ts` (состав Pages +`privacy.html`,
  относительная ссылка с игры, «в игру» `./`, `play.html` на Pages нет; проверки «нет файлов игры» по sha256 остаются) —
  зелёные в полном check. `privacy-page.test.ts` (в CI-наборе `tests/ci-set.ts`) сверяет базы/ключи/сеть с кодом.
- e2e: открывается; игра → privacy → игра в веб и `?classic` (дев-сервер, Pages под подпутём в трёх браузерах; превью обеих
  обычных сборок — без параметра режима). Зелёные (см. «E2E»).
- Правки `build.test.ts` и `pages-build.test.ts` осознанные: ожидаемый состав дополнен ровно `privacy.html`, проверка адресов
  страницы игры допускает ровно относительный `privacy.html` и требует его наличия; в `pagesPlugin` добавлен случай с путём.
  `e2e-configs.test.ts` знает новый конфиг.

## Критерий 4 — игра не меняется; check зелёный; документы — ✅ выполнен
- `git diff b99e5b1c HEAD --stat -- port stages/64-privacy`: в `port/src` тронут только `src/platform/node/pages-plugin.ts`
  (плагин сборки, только node; ветка для privacy.html, прежнее поведение для play.html сохранено и проверено тестом);
  `play.html` — одна ссылка в строке под игрой; `vite.config.ts` — вход `privacy`; остальное — новая страница, тесты,
  конфиг e2e, документы. Симуляция, вид, ввод не тронуты.
- Полный `npm run check -- --maxWorkers=2` — зелёный (см. выше).
- Документы: `out/assumptions.md`, `out/differences.md` (отличия только в HTML вокруг кадра), `out/how-to-run.md` — есть,
  соответствуют сделанному. Мутации не гонялись (отменены человеком).

## Итог
| Критерий | Вердикт |
|---|---|
| 1. Страница открывается, самодостаточна, ссылки | ✅ |
| 2. Текст правдив и сверен с кодом | ✅ |
| 3. Тесты | ✅ |
| 4. Игра не меняется, check, документы | ✅ |

**4 из 4.** Замечания к тексту (не блокируют) — в разделе критерия 2: нет `setup.exe` среди источников; «only» в облачном
разделе рядом с «technical records»; страница описывает публичный сайт и в локальной сборке «с сервера» частично не о ней;
состав журналов GitHub — общее знание (❓ в assumptions).

Наблюдение: превью обычных сборок в e2e (`build-*.spec.ts`) ходят без `?classic`; `?classic` покрыт на дев-сервере и на
Pages — для критерия достаточно.
