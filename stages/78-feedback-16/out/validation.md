# Этап 78 — валидация

Валидатор, свежий контекст, 2026-12-19. Дерево: worktree `stage/78-feedback-16`, HEAD 0b606c8f (слит `main`).
Правки этапа в `port/` — `git diff 0568d208..HEAD -- port` (27 файлов). От дерева полного check 41e0ea21 HEAD отличается в
`port/` одной строкой чужого спека `tests/e2e/promote-46-game.spec.ts` (`git diff --stat 41e0ea21 HEAD -- port`).

## Критерий 1 — воспроизведено (48) ✅

Как проверял:
- Причина прочитана в коде сам: строки окна работ рисуются по `Job.unk10`; до правки команда `provinceInfo`
  (`port/src/economy/commands.ts`) делала только Emulate/EatHealBirth, `Governor_Run` не звала (диф 0568d208..HEAD: правка
  добавляет `if (hasGovernor(p)) governorRun(...)` ×2 и новую команду `provinceInfoClose`).
- Путь человека в браузере: `port/tests/e2e/governor-78-48-game.spec.ts` прочитан — `/play.html?classic` и `?web` (окно
  1920×1080): новая партия → щелчок по дворцу → Governor (купить) → `i` → кнопка наместника → Escape → `b` → Farm1 → щелчок по
  карте → `i`; проверяет `unk10` работы 7 = 1 и что пиксели строки 7 окна работ изменились. Прогнан мной (см. критерий 4) —
  2/2 зелёные. Состояние «до правки» в браузере сам не воспроизводил (откат правок не делаю — мутационное тестирование не
  проводится); воспроизведение ошибки показано в Node: `tests/feedback-78-48.test.ts` тест 1 — после «губернатор → стройка»
  `unk10` работы 7 = 0 до открытия; `tests/feedback-78-48-frames.test.ts` 4-й тест — без `Governor_Run` при открытии кадр
  `info-after-build` расходится с эталоном в строке 7.
- Перебор (`tests/feedback-78-48.test.ts`, 7 тестов, прогнаны зелёными): губернатор → стройка; стройка → губернатор
  (`Governor_Enable` сам зовёт `Governor_Run` — ошибки не было); конец стройки — строки 7 нет при следующем открытии; снос
  всех построек дерева — строка работы 2 пропадает при открытии (та же ошибка у других строк и та же починка); без
  наместника Job не трогается; закрытие — `closeProvinceInfo` → `[closeProvinceInfo, provinceInfoClose]`.
- «Улучшение»: проверил по коду — в экономике порта единственное улучшение — `upgradePalace` (Education Centre, мгновенно,
  `port/src/economy/governor.ts:58`), стройки не создаёт; ступени (School2 и т. п.) — обычная `build`. Значит, отдельного
  пути нет — довод research-48.md принимаю.
- Остальные строки панели: все строки окна работ берутся из одного `unk10` (`UpdateEnabled` в `governorRun`), окна обучения —
  из состояния напрямую; снос (строка 2) проверен тестом. Принимаю.

Замечание: путь «стройка → наместник», конец стройки и снос проверены только в Node (не в браузере и не эталоном) — по
критерию 1 достаточно (перебор), в критерии 2 они честно помечены 📖.

## Критерий 2 — как у оригинала ✅

Как проверял:
- Декомпилят `work/4-balance/readable/theocracy.real/_other/08070000-0807ffff.c` прочитан сам: стр. 2987–2998 — открытие
  Province Info: Emulate (vtable+0xec), `Province_EatHealBirth`, `Province_UpdateBirthRate`, vtable+0x110,
  `Province_HasGovernor` → `Governor_Run`; стр. 3706 — `FUN_08085480(&local_1e4)` после активации экрана; стр. 4007 —
  `FUN_08085480` при сообщении ползунка 0x1000; стр. 4012–4033 — обработчик 0x803 (подключить/снять ползунок k);
  стр. 4206–4231 — закрытие: `FUN_080853f0` (Trash), квоты обучения, `Province_HasGovernor` → `Governor_Run`.
  `_other/08080000-0808ffff.c:613` `FUN_08085480` начинается с `Province_HasGovernor` → `Governor_Run`. Всё, что сказано в
  research-48.md «Как у оригинала», совпадает с кодом.
- Эталон: запись `work/78-feedback-16/oracle48/a/` (`result.json`: id s78-48-a, ok true, graceful_exit true). Кадры
  посмотрел сам: `gov-on.png` — строка 8 окна работ (значок строителя) без ползунка, Capacity 0; `info-after-build.png` —
  та же строка **с ползунком**, Capacity 8. Т. е. у оригинала ползунок есть сразу после постановки стройки при наместнике ✅.
  Манифест кадров — `out/manifest-oracle48.sha256`.
- Сверка порта с эталоном — `port/tests/feedback-78-48-frames.test.ts` (4 теста; прогнаны зелёными, кадры в `work/` есть —
  не пропущены): `gov-on`, `info-after-build`, `info-reopen` против кадров эталона вне полей чисел правил; 4-й — порт без
  `Governor_Run` при открытии расходится.
- 📖 с причиной: порядок «стройка → наместник», конец стройки, снос эталоном не снимались — записано в `out/assumptions.md`
  и research-48.md (конец стройки идёт только в Realm, при открытом Info время заперто).
- Отличие от оригинала, оставленное вне замечания: `Province_UpdateBirthRate` и vtable+0x110 — порядок в `provinceInfo`
  не трогали (записано в `out/assumptions.md`).

## Критерий 3 — починка 48 ✅

Как проверял:
- Код (диф 0568d208..HEAD): `port/src/economy/commands.ts` — `provinceInfo` после Emulate/EatHealBirth зовёт `governorRun`
  при наместнике дважды (построитель + `FUN_08085480`), новая команда `provinceInfoClose` — `governorRun` при закрытии;
  `port/src/app/economy-panels.ts` — `closeProvinceInfo` → `[closeProvinceInfo, provinceInfoClose]`. Вид не менялся.
  В сторону оригинала — совпадает с кодом декомпилята (критерий 2).
- Ползунок сразу: e2e `governor-78-48-game.spec.ts` (путь человека, классика и веб) — **мной прогнан, 2 passed**
  (`E2E_PORT=5311 npx playwright test -c playwright.fb78g.config.ts`, 26,7 с).
- Тесты на правку: `tests/feedback-78-48.test.ts` 7/7, `tests/economy-panels.test.ts` (перевод закрытия) — зелёные.
- Кадры против эталона: `tests/feedback-78-48-frames.test.ts` — мной прогнан: `gov-on`, `info-after-build`, `info-reopen`
  — `463921/463921, маски 16079, остаток 0`; 4-й тест (без `Governor_Run` при открытии) — расходится, как и должно.
- Тот же ввод — то же состояние: добавленное — детерминированный `governorRun` по команде ядра; ГСЧ/время не трогаются.
  Формат сохранений: в `.tsg` ничего нового (новых полей в состоянии нет; `provinceInfoClose` — команда, не данные);
  `tests/lab-catalog.test.ts` (сохранение/чтение всех состояний каталога) — зелёный.

## Критерий 3а — прокрутка списков (49) ✅

Как проверял:
- Воспроизведение: на 0568d208 ввода у списков не было вовсе — `git grep "infoScroll\|infoDrag\|wheel" 0568d208 --
  port/src/app port/src/view/panels/province` пусто; `paintScroll` до правки рисовал бегунок всегда вверху. Снимки
  репро-прогона `work/78-feedback-16/repro49/{pre,post}/` (save02 человека, `/play.html`) посмотрел сам: **pre, веб** —
  после бегунка/колеса список на месте, а колесо прокрутило саму страницу браузера (кадр Info уехал вверх, видны кнопки под
  игрой) — вероятно, это человек и видел; **post, веб** — список построек и людей сдвинут. md5 pre/post `*-1.png` различны,
  `*-0.png` (до действий) совпадают.
- Чем прокручивает оригинал — проверил по декомпиляту сам: `FUN_0808c640` (`_other/08080000-0808ffff.c:1610`) строит
  `cVOScrollWindow` (высота 0x96) → `cVOFuckingWindow` (0x87) → `cVOSlider` → `cVODragBox`, функций-кнопок (стрелок)
  не создаёт; зовётся только из `FUN_0807b7e0` (`_other/08070000-0807ffff.c:3539, 3542`). Значит, только перетаскивание
  бегунка; колеса у оригинала нет (📖, ссылка на этап 38 — X-драйвер берёт кнопки 1–3). Щелчок по дорожке и клавиши —
  у эталона ничего ✅ (кадры `p*-track`, `p*-keys`).
- Сверка с эталоном ✅: запись `work/78-feedback-16/oracle49/` (save02 человека, провинции 25 и 22). Кадр `p25-bld-d20.png`
  посмотрел — список у оригинала прокручен. `tests/feedback-78-49-oracle.test.ts` мной прогнан: в обеих провинциях все 13
  точек (open, track, keys, bld-d10/20/300/15, bld-up, men-d10/20/300/15, men-up) — `51750/51750` (на шагах с курсором над
  списком `50150/50150`, маска курсора 40×40) по обоим спискам.
- Колесо в веб-режиме — модификация: числа в `port/src/app/web-mode.ts` (`WHEEL`, `wheelPx`), строка в
  `out/differences.md` (и `differences-49.md`); `AppSession.wheel` (`port/src/app/session.ts`) в классике возвращает false
  (`modeId !== 'web'`). Работает и в Info из Realm (`realmInfoWheel`).
- Тесты на правку: `tests/feedback-78-49.test.ts` 5/5 (классика — дорожка/клавиши ничего, бегунок по формулам; веб — колесо
  в пределах; Info из Realm; save02 — до конца). e2e `info-scroll-78-game.spec.ts` — **мной прогнан, 3 passed**
  (`E2E_PORT=5313 … playwright.fb78s.config.ts`, 34,6 с): классика, веб (бегунок + колесо), save02 человека в веб-режиме.
- Остальные прокручиваемые списки: таблица в research-49.md. Проверил выборочно: `port/src/view/panels/realm/trade.ts:180`
  — `scroll: 0` всегда, т. е. у людей каравана Transportation Panel та же ошибка (бегунок не берётся); этапом не
  чинилась и названа явно.

Замечание (не влияет на вердикт): найденная ошибка Transportation Panel записана только в research-49.md как
«предложение менеджеру»; в `sprints/bugs.md` / `sprints/sprint-7.md` её нет — стоит записать, чтобы не потерялась.

## Критерий 4 — проверки и документы ✅

Прогнал сам на HEAD 0b606c8f (по одному, перед тяжёлым — `free -m`, стоп-файла нет):
- `npx tsc --noEmit` — чисто (exit 0).
- `npm run check:ci -- --maxWorkers=2` — `Test Files 105 passed (105)`, `Tests 959 passed | 150 skipped`.
- `npx vitest run tests/feedback-78-4*.test.ts tests/economy*.test.ts tests/*-lab.test.ts tests/lab-catalog.test.ts
  tests/perf72-states.test.ts tests/late-*.test.ts tests/playthrough/ --maxWorkers=2` — `Test Files 103 passed | 1 skipped
  (104)`, `Tests 4238 passed | 1 skipped`, 693 с. Тесты этапа 78 отдельно с verbose — 18/18, кадровые сверки не пропущены.
- e2e этапа: fb78g — 2 passed (порт 5311), fb78s — 3 passed (порт 5313). Дев-серверы поднимал сам Playwright и сам же
  гасил; после прогонов портов 5311–5316 никто не слушает.
- Полный `npm run check` повторно **не гонял**: журнал менеджера `work/78-feedback-16/check-41e0ea21/check.log` —
  `tsc && vitest run --coverage --maxWorkers=2`, `Test Files 545 passed | 1 skipped`, `Tests 10933 passed | 4 skipped`,
  покрытие строк 99,01 % (порог 90 %), ошибок нет. Дерево 41e0ea21 — предок HEAD, `main` (5d1618e0) влит в HEAD;
  `git diff --stat 41e0ea21 HEAD -- port` — одна строка комментария в чужом e2e-спеке `promote-46-game.spec.ts` (на vitest
  не влияет), так что это то же дерево `port/` со слитым `main`. Общий e2e там же (`e2e.log`): `264 passed`, 6 skipped
  (ролики), падений 0; провал `e2e-g.log` — занятый порт 5310 (не тест), повтор fb78g я сделал сам — зелёный.
- Документы: `out/research.md`, `research-48.md`, `research-49.md`, `assumptions.md` (+ -48/-49), `differences.md`
  (+ -48/-49; колесо веб-режима — строка есть), `how-to-run.md` (+ -48/-49), манифесты. Манифесты проверены:
  `cd ~/workspace/theocracy && sha256sum -c out/manifest-49.sha256` и `cd ~/workspace/theocracy/work && sha256sum -c
  out/manifest-oracle48.sha256` — OK (у второго пути от `work/`, у первого — от корня; разнобой мелкий). Файлов игры и
  бинарников в git-дифе этапа нет.
- Мутационное тестирование не проводилось (по правилам).

## Итог

**5 из 5** (1 ✅, 2 ✅, 3 ✅, 3а ✅, 4 ✅).

Мелочи без влияния на вердикт: ошибка Transportation Panel (тот же «нарисованный, но не берущийся» бегунок) не записана
в `sprints/`; манифесты этапа задают пути от разных корней (`work/…` и `78-feedback-16/…`).
