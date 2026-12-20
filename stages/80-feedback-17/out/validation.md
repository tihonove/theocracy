# Этап 80-feedback-17 — валидация (заход 1)

Дата: 2026-12-20. Коммит: `1e0cf17a` (ветка `stage/80-feedback-17`, `main` влит — 9ab442bb). Валидатор — свежий контекст,
по критериям `STAGE.md` и артефактам `out/`, `port/`, `work/80-feedback-17/`. Мутационное тестирование не проводилось
(решение человека).

## Критерий 2 — как у оригинала

**✅ выполнен.**

Сам читал код оригинала:
- Построитель `FUN_08196c70` (`work/4-balance/readable/theocracy.real/_other/08190000-0819ffff.c`): стр. 1317–1351 —
  `cVOSlider` (0x47, 0x16f, 0x1fd, 0xd), сообщение 0x2a, получатель `piVar9+0x11e` (cClient), +0x8c = 0 (горизонтальный),
  +0x8f = 1, +0x90 = 0, страница `piVar9[0xbc] = 0x1fc`, значение 0; бегунок `cVODragBox` с рамкой хода (2, 2, w−4, h−4).
  Стр. 1678–1700: `piVar9[0xb9] = 0` (мин), `piVar9[0xba] = FUN_082d6080(cClient) * DAT_085a9b00` (макс = n·W), ширина бегунка
  `(+0x78 · 0x1fc) / (макс + 1)`, не меньше +0x7c, не больше +0x78. Стр. 1848 — `printf("Slider settings: …")`. Совпадает с
  `research.md` и с `sliderGeom` в `port/src/view/panels/realm/trade.ts`.
- `cVOSlider` (`theocracy.real/cVOSlider.c`): vtable — слот Process (+0x10) = `vslot2` 0x82ceee0, он отвечает только на 0x40
  и только звуком (+0x94/+0x98, у этого ползунка 0) → **щелчок по дорожке и клавиши ничего не делают** 📖. `Notify` 0x82cea60:
  горизонтальный берёт старшее слово (`param_2+6`), значение = мин + XX·((макс−мин)−(страница−1))/0xffff, при изменении —
  сообщение получателю; +0x90 = 0 — бегунок за значением не ходит.
- `cVODragBox::Process` / `GetXX` (`work/1-code-map/decomp/libmvos.so.0.9/cVODragBox.c`, 0x97ed0 / 0x97e70): 4/0 + IsInFocus —
  взят, точка взятия; 4/1 — отпущен; движение — Bound, GetXX = (x−+0x70)·0xffff/(+0x78−+0x30) & 0xffff (ход 0 → 0), сообщение
  на каждое движение. Совпадает с `tradeThumbAt` / `tradeDragTo`.
- Колесо: в оригинале нет (X-драйвер, кнопки 1–3; разобрано этапом 38) — 📖, честно помечено.

Эталон:
- `sha256sum -c out/manifest-50.sha256` из `~/workspace/theocracy`: 29 из 29 OK.
- Журналы оригинала: `game-fb80.log` — `Slider settings: Client.GetNum:15 SVALUE:44 *:660`, `game-h02.log` — `…:3 SVALUE:44 *:132`
  ✅ (диапазон n·W подтверждён в эталоне).
- Кадры: у fb80 `open` = `track` = `keys` = `reopen` (одинаковый sha256 в манифесте) — дорожка и клавиши ничего не делают ✅;
  `d10`, `d20`, `d60`, `d600`, `d560`, `up` — разные (бегунок едет). У h02 (3 касты) все кадры области одинаковы — хода нет ✅.
- Тест `port/tests/feedback-80-50-oracle.test.ts` сравнивает область ползунка и людей порта с кадрами эталона в 10 точках
  каждого сеанса (результат прогона — ниже, в критерии 5).
- Сам смотрел кадр эталона `fb80-d60.png`: бегунок сдвинут вправо, портреты уехали (виден ягуар, а не первый портрет) —
  оригинал действительно прокручивает список перетаскиванием.
- Прогон `npx vitest run tests/feedback-80-50-oracle.test.ts --reporter=verbose`: оба теста **выполнились, не пропущены**.
  fb80: все 10 точек совпали (51918/51918, на шагах с курсором 50318/50318), сдвиг области от открытия: track/keys/reopen 0,
  d10…up 43432–44560. h02: все 10 точек совпали, сдвиг 0 везде.

## Критерий 1 — воспроизведено

**✅ выполнен.**

- Состояние, собранное кодом, в каталоге: `port/states/built/feedback-80-50.ts` (`id: 'fb80-caravan-scroll'`, 15 каст),
  подключено в `states/built/index.ts`; `tests/lab-catalog.test.ts` зелёный (см. критерий 5).
- Снимки воспроизведения `repro50.spec.ts` на `/play.html` есть для обоих режимов: `work/80-feedback-17/repro50/{pre,post,pre-h02,posth02}/…`.
  Смотрел `pre/…веб…/repro-web-1.png` (1920×1080, после перетаскивания/дорожки/клавиш/колеса): бегунок у левого края, список с
  первого портрета — ошибка видна в веб-режиме.
- Сам воспроизвёл «до правки»: временный worktree на `9e93f4f2`, временный тест (AppSession, `.tsg` fb80 из
  `oracle50/saves/save00.tsg` → Load → два щелчка по отряду → взять бегунок и тащить на 10/40/80/117 пикс.) в классике и
  в веб-режиме: `trade.scroll` остался 0, область ползунка и людей побайтно не изменилась — 2 из 2 тестов подтвердили
  ошибку. Worktree удалён (`git worktree remove`), в репозитории ничего не осталось.
- По коду до правки: в `trade.ts` бегунок рисовался по формуле без места (`❓ положение бегунка при прокрутке ≠ 0 не разобрано`),
  в `app/panels/realm.ts` ввода для ползунка не было (diff `9e93f4f2..HEAD`).
- Тонкость, честно описанная в `research.md`: на сохранениях человека (≤ 4 каст) хода нет и у оригинала (кадры h02 ✅), так что
  ошибка проявляется только при 12+ кастах.

## Критерий 3 — починка

**✅ выполнен.**

- Код: `tradeThumbAt` / `tradeDragTo` (`port/src/view/panels/realm/trade.ts`) — IsInFocus, Bound, GetXX, Notify как в оригинале;
  `tradeSlide` (`port/src/app/panels/realm.ts`) — нажатие/движение/отпускание только при окне сверху; дорожка и клавиши не
  обрабатываются. Классика: `AppSession.wheel` выходит при `modeId !== 'web'`.
- Веб-режим: колесо — `realmTradeWheel` → `tradeWheel`; число шага `WHEEL.tradeNotchItems = 1` и `tradeWheelPx` в
  `port/src/app/web-mode.ts` (файл настроек веб-режима); строка в `out/differences.md` есть.
- Тесты: `tests/feedback-80-50.test.ts` (6 тестов: геометрия 388/117/153 по формулам; дорожка и клавиши — ничего; шаги
  перетаскивания по формулам; сохранение побайтно то же — `expect(saveGame(...)).toEqual(save0)`; Exit и снова — сброс;
  классика — колесо не забрано; веб — колесо; save02 человека — хода нет). e2e `tests/e2e/trade-scroll-80-game.spec.ts`
  — путь человека на `/play.html` (классика и веб): после перетаскивания на 40 пикс. `thumb = 40`, `scroll` по GetXX·Notify,
  до упора {153, 117}, веб — колесо −44, Exit — сброс, ошибок страницы нет.
- Сам прогнал: `npx playwright test -c playwright.fb80.config.ts` (порт 5331) — 3 passed (38 с).
- Симуляция не тронута: diff `port/src` затрагивает только `view/panels/realm/trade.ts`, `app/panels/realm.ts`,
  `app/panels/realm-lab.ts`, `app/session.ts`, `app/web-mode.ts`; прокрутка — в `TradeUi` (состояние окна), команд нет.

## Критерий 4 — остальные списки

**✅ выполнен** (с замечанием о месте таблицы).

- Таблица — в `out/research-lists.md` (не в `research.md`, как сказано в критерии; из `research.md` ссылки на неё нет) — см.
  замечания. Колонки: панель, список, у оригинала, чем крутится, вид/ввод порта, работает ли, чем проверено.
- Сам перебрал построители: `grep` по `vtable_cVOSlider | cVODragBox | cVOLittleSlider | cVOLittleDragBox | cVOScrollWindow |
  cViewedSlider` во всём `theocracy.real/`. Нашлись: `FUN_08166950` (cRealmMenu.c, 4 ползунка — Settings), `FUN_081852e0` и
  `FUN_08187050` (TeamHandler), `FUN_081aa540` (cUnitReq), `FUN_08193600` (cUnitMenu, мёртвый), `FUN_081ae4d0` (cVOTime),
  `FUN_0816f7b0` (cViewedSlider — JewelBox), `FUN_080916c0` (ползунки работ), `FUN_0808c640` (Province Info), `FUN_08196c70`
  (караван), cVOManBar/cVOManPanel, cVOMainFrame/cVOTopicFrame (Help), мультиплеерные (cManSelect, cNetGame, cMapSelector,
  cTCPIPSelect, cVOSetMultiGame). Все есть в таблице; пропущенного списка не нашёл.
- Выборочно сверил строки с тестами (`tests/feedback-80-lists.test.ts`, 12 тестов — в моём прогоне зелёные):
  1. cUnitReq — тест: 7 отрядов, щелчок по дорожке — `scroll` 0, тащим — максимум 2, отпущен — не едет; классика и веб 1280. ✓
  2. Settings из Realm — каждый ползунок (Soundfx, Ambient, Scroll, + музыка) туда-обратно, значение меняется, бегунок
     возвращается. ✓
  3. TeamHandler — лидеры `ldrScroll > 100`, «одинокие» до упора 92. ✓
  4. Блок значков каст (cVOManBar) — классика {value 4, thumb 104}, веб — thumb 104 у правого края широкого кадра. ✓
  5. Province Info — значение до max, бегунок до travel. ✓
  Ссылки на прочие тесты (`economy-job-slider`, `feedback-60-26`, `realm-panels` JewelBox) — файлы и названные тесты существуют.
- Той же ошибки, кроме каравана, не найдено; чинить «найденное с той же ошибкой» нечего. Попутные находки (шкала времени Realm:
  щелчок по дорожке ставит бегунок; колесо в веб-режиме только у двух списков) названы с причиной в `research-lists.md` и в
  журнале `STAGE.md` с пометкой «передать менеджеру спринта»; в `sprints/sprint-8.md` их пока нет (передача — за менеджером).

## Критерий 5 — проверки и документы

**✅ выполнен.**

Сам на `1e0cf17a`:
- `npx tsc --noEmit` — без ошибок (exit 0).
- `npx vitest run tests/feedback-80-*.test.ts tests/lab-catalog.test.ts tests/e2e-configs.test.ts tests/balance-constants*.test.ts --maxWorkers=2`
  — 6 файлов, 1012 тестов, все прошли, пропусков нет.
- `npm run check:ci -- --maxWorkers=2` — 105 файлов, 960 прошли, 150 пропущены (штатные пропуски набора ci), красных нет.
- Снимки лаборатории выборочно: `tests/realm-trade-lab.test.ts tests/realm-panels-lab.test.ts` — 480 из 480.
- e2e этапа `playwright.fb80.config.ts` — 3 из 3.

По журналам менеджера (`work/80-feedback-17/logs/`):
- `check-full.log` (`tsc && vitest run --coverage --maxWorkers=2`, на этом дереве): 549 файлов прошли, 1 пропущен; 10995 тестов,
  4 пропущено; покрытие строк All files 99,04 % (порог 90 %). Строк FAIL / × нет.
- `e2e.log` (общий): 272 passed, 6 skipped, ✗/failed — 0. `e2e-fb80.log`: 3 passed.
- После прогонов `port/` не менялся: `git diff --stat 5838e431 HEAD -- port` пусто, `git log 5838e431..HEAD -- port` пусто,
  `git status` — чисто (кроме этого файла).
- `npm run check:sim` (этап 79) в `main` ещё нет; симуляция этапом не задета — не требуется.
- Документы: `research.md`, `research-lists.md`, `assumptions.md`, `differences.md`, `how-to-run.md`, `manifest-50.sha256` на месте.

## Итог

**5 из 5** (✅ 1, ✅ 2, ✅ 3, ✅ 4, ✅ 5).

Замечания (не блокируют):
1. Критерий 4 требует таблицу в `out/research.md`, а она в `out/research-lists.md`, и из `research.md` на неё нет ссылки —
   добавить в `research.md` строку-ссылку.
2. Попутные находки критерия 4 (шкала времени Realm: щелчок по дорожке ставит бегунок; колесо веб-режима только у двух списков)
   пока записаны только в `research-lists.md` и журнале этапа — менеджеру спринта занести их в `sprints/sprint-8.md` /
   `sprints/bugs.md` («Вопросы человеку» для колеса).
