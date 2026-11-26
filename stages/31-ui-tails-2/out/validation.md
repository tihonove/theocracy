# Этап 31 — вердикт валидатора №1

- Дата: 2026-11-26. Дерево: `stage/31-ui-tails-2`, коммит **7ad1d33**.
- Валидатор — свежий контекст; журнал этапа не читал. Всё ниже запускал и смотрел сам.
- Логи прогонов (не в git): `~/workspace/theocracy/work/31-ui-tails-2/check-validator1.log` (полный check),
  `val-point.log` (точечные тесты этапа), `val-e2e.log` (e2e).

## Что запускал

1. Полный `npm run check` под блокировкой эталона (`ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock sh -c "cd port && npm run check"`),
   17:07–17:41: `tsc` — без ошибок; **Test Files 301 passed | 1 skipped (302), Tests 6193 passed | 2 skipped (6195)**, 2002 с;
   покрытие: Lines 98.57 % (21346/21655), Statements 95.94 %; ошибок порогов (`ERROR: Coverage … threshold`) нет. SIGKILL не было.
2. Точечно, verbose (чтобы увидеть, что тесты против эталона **не пропущены** `skipIf`): `help-panels`, `help-spells`,
   `info-help-frames`, `ceremony-help-frames`, `food-window-frames`, `warn-session`, `side-slide-frames`, `keysel-oracle`,
   `bldsel-oracle`, `realm-trade-frames`, `tails-saves` — **10 файлов, 73 теста passed, 0 пропущено** (+ help-panels: все сцены ✓);
   `combat-rng-exact` + `playthrough/play-chain` — 2 файла, 15 тестов passed.
3. e2e: `E2E_PORT=5193 npx playwright test landing-game.spec.ts camp-game.spec.ts --project=dev` — **2 passed** (4.2 мин).
4. Манифесты: `sha256sum -c` по всем 7 манифестам `out/manifest-*.sha256` из `~/workspace/theocracy/work/` — 127 файлов, все OK
   (bldsel 13, food 18, help-spells 6, keysel 7, provinfo-help 29, tails 26, teamhandler 28).

## Вердикт по критериям

| № | Критерий | Вердикт | Как проверял (доказательства) |
|---|---|---|---|
| 1 | Формула цены в строке «%s - %d mana - %s» — из параметров, тест со ссылкой | ✅ | `src/app/magic-values.ts` `spellPanelCost`: цена = `P[SPELLS[…].panelCostKey]` (selap `*_MannaCost`), перестановка мест Природы — таблица с пометкой «число:». `tests/help-spells.test.ts`: ссылка на SpellPanel_Build 0x80d14c0 и `stages/4-balance/out/balance/params.tsv`; перебор 5 сфер × 6 кнопок против `P[<Сфера><n>_MannaCost]`; selap игры: Луна 25, 25, 300, 300, 150, 500, Природа 3/4 — 400/300; другая selap (Moon3=777) → 777. Прошли. |
| 2 | Нет констант в коде | ✅ | `tests/balance-constants.test.ts` смотрит весь `src/app/`, `src/view/**`, `src/input/` (модули этапа 6) — новые файлы этапа (`keysel.ts`, `charinfo.ts`, `info-help.ts`, `bld-select.ts`, `info-help-lab.ts` и др.) под ним; тест зелёный в полном check. Числа в новом коде помечены «число: …» (просмотрел `magic-values.ts`, тесты). |
| 3 | Сценарии против эталона; каждое расхождение объяснено | ✅ | `out/scenarios.md` по кускам А–Г: таблицы «что / кадры / тест / результат». Оставшиеся расхождения: значки больницы 2+2 точки (`HELP_MISMATCH` `bld-a4-s6/s3-bld-889`) — объяснены в scenarios.md и assumptions.md (❓, причина в hit-test не найдена); `governor/enter`, `governor2/enter` — остаток боковой панели 18733 (не сверяется тестом, записано в assumptions.md: выделение при загрузке, вне куска). Остальные сценарии — 0 расхождений; подтвердил прогоном (val-point.log). |
| 4 | Лаборатория: каждое новое окно/полоса отдельно; состояний ≥ 10 | ✅ | Новые состояния каталога: `help-spell-moon`, `-sun-high`, `-nature-high`, `help-item-hero`, `keysel-nospy`, `-priests`, `-wounded`, `-rare`, `bldsel-blacksmith`, `-blacksmith-building`, `food-meat`, `food-meat-animals` — **12** (`states/built/*.ts`, подключены в `states/built/index.ts`). Виды: `info-help` (`src/lab/views.ts:272`), `panel-bldsel` (`:240`), `msgbar` с `keysel=`/`men=`/`at=`. Открываемость: `tests/lab-frame-views.test.ts` перебирает все VIEWS (новые не исключены), плюс `info-help.test.ts`, `bldsel.test.ts` («вид panel-bldsel»), `keysel.test.ts`, `help-spells.test.ts` («лаборатория: … полоса под курсором» — 5 адресов со строками) — зелёные. Браузером лабораторию сам не открывал. |
| 5 | `npm run check` зелёный, покрытие ≥ 90 % | ✅ | См. «Что запускал», п. 1: 301/302 файлов passed (1 файл и 2 теста — skipped, не failed), порогов не нарушено; Lines 98.57 %; `src/app` 98.67 %, `src/app/panels` 99.19 %; новые файлы: `charinfo.ts` 100, `keysel.ts` 100, `info-help-lab.ts` 100, `bld-select.ts` 100, `info-help.ts` 100, `man-extra.ts` 99.05 % строк. |
| 6 | `out/assumptions.md` полон | ✅ | 119 строк, разделы по кускам А–Г; каждое не сверенное помечено ❓/📖 (жрец Природы и верховный — 📖, частота Process полосы Info ❓, educenter_* 📖, такт задержки касты постройки ❓, наборы 4/5/9/0xd — 📖, macOS Alt ❓, ягуар из раба ❓, консоль `man governor` в тесте ❓, TeamHandler и клавиши групп — ❌ остаток). Расхождения, найденные в тестах, в assumptions/scenarios есть. |
| 7 | Подсказки заклинаний и предметов: 56 и 44 в `HELP_MISMATCH` сняты | ✅ | `tests/help-panels.test.ts`: записи `a5-new-priest: 56`, `a5-new-items: 44` удалены (diff с main); тест требует `bad === HELP_MISMATCH[scene] ?? 0`, т. е. 0 из 585 точек — прошёл для обеих сцен. Кадры полосы (`help-spells.test.ts`, 5 кадров эталона под `manifest-help-spells.sha256`) — 100 %, есть «… mana …» и «Axe of Flame». Оговорка — в замечаниях (портрет). |
| 8 | Полоса подсказок Province Info: кадр эталона ≥ 2 состояний, полоса 100 %; маска в `realm-trade-frames` снята/сужена | ✅ | `tests/info-help-frames.test.ts`: строка +0x78 из памяти по сетке 50×37 в 3 состояниях — **1850/1850** в new, a5-on, a5-off (`SCAN_MISMATCH` пуст); 25 кадров в 4 сценах (new, a5-on, a5-off, realm) — полоса (0, 0x240, 800×24) residual 0 при +0x84 из меток, строка памяти = строке порта. Маска: в `realm-trade-frames.test.ts` `HELP_BAR` удалена, `PI.masks = []`; t1/t2-pinfo прошли. Кадры — сравнение с PNG эталона (`diffArea`), не с собой. |
| 9 | Окна: TeamHandler, выбор касты постройки, выбор по касте клавишами; остаток — «Жирный этап» | ⚠️ | **Выбор по касте клавишами** (`app/keysel.ts`): `keysel-oracle.test.ts` — 11 шагов: ячейки SelectedMen, флаг 0x80, число = памяти эталона; 6 кадров (spy, spy+hero, priest-none, slaves, soldiers, workers-none) — боковая панель 100 %; warning_nomantype в полосе 100 % (3 кадра). **Выбор касты постройки** (`view/panels/province/bld-select.ts`): `bldsel-oracle.test.ts` — 4 постройки (School1, School2, Barrack1, Barracka2), 12 кадров боковой панели 100 %, подсказки 14 кнопок и фона = памяти, mouseState и +0x224/+0xba = порту; каста ставится командой экономики `setEducation`. **TeamHandler — не сделано**: разобрано (assumptions.md Г3), 28 файлов кадров эталона под манифестом; остаток (+ клавиши групп Alt/Ctrl+цифра, Alt+i, Alt+пробел, ветка Ctrl) записан в `sprints/sprint-4.md`, «Предложенные этапы», с «что/почему/критерии» — правило «Жирный этап» со стороны этапа соблюдено. Но по тому же правилу правку критериев исходного этапа делает менеджер спринта с записью в журнал — в `STAGE.md` критерий 9 пока в исходной формулировке, поэтому «спорно», а не ✅. |
| 10 | Кадры эталона для сверенного по коду: governor1/2, NoJewel/NoXP, ягуары, мясо | ✅ | `warn-session.test.ts` (сеанс порта по строкам сценария эталона): governor — gov-1/gov-2 ключ `warning_governor1`, полоса 19200/19200; governor2 — gov2-0 `warning_governor2`, gov2-1 срок истёк, полоса 100 %. `ceremony-help-frames.test.ts`: noxp и nojewel — панель 85760/85760 (маска курсора 1600), полоса 19200/19200 («Inadequate experience…», «You need 1000 jewels…»). `food-window-frames.test.ts`: f31-meat, f31-jag, f31-jagmeat, f31-all — окно еды и экран residual 0, строки (люди/ламы/ягуары) по сценарию; проверка, что рабы на ранчо (мясо). Все кадры — под манифестами, sha256 сходятся. |
| 11 | Замечания валидатора 24: side-slide после первого несовпадения; `warn_frames.py` сквозным прогоном в сеансе порта | ✅ | `side-slide-frames.test.ts` (diff): кадры пакета без панели теперь проверяются — метка памяти 160, «уехала — не возвращается» (throw), полоса x ≥ 640 похожа на кадр покоя без панели не хуже, чем кадры покоя между собой; `noPanel > 0` — прошёл. `warn-session.test.ts`: `AppSession` получает строки `run.json` (`replayLines`), сообщение берётся из `app.msgBar` сеанса и сравнивается с ожидаемым ключом, полоса — с PNG эталона; noslave/governor этапа 24 и governor2 — прошли. |
| 12 | Не сломаны: `tests/sound/*`, `combat-rng-exact`, `play-chain`, кадровые тесты панелей, e2e высадки | ✅ | Полный check зелёный (в т. ч. `tests/sound/*`, `*-frames`); отдельно verbose: `combat-rng-exact` + `play-chain` — 15/15; e2e `landing-game.spec.ts` и `camp-game.spec.ts` — 2 passed. |

## Обязательные исправления

1. **Критерий 9 (⚠️ → ✅).** Работа этапа по правилу «Жирный этап» сделана (остаток TeamHandler и клавиш групп — в
   `sprints/sprint-4.md`, «Предложенные этапы», с критериями). Нужно, чтобы менеджер спринта завёл предложенный этап
   следующим номером и **поправил критерий 9 в `stages/31-ui-tails-2/STAGE.md`** (TeamHandler и клавиши групп — в новый этап)
   с записью в журнал. После этого — без изменений кода — критерий 9 выполнен (выбор касты и выбор по касте клавишами
   проверены выше). Код и out/ этапа менять не требуется.

## Необязательные замечания

1. `tests/help-panels.test.ts`, сцена `a5-new-items`: имя портрета (20 из 44 бывших расхождений) подставляется тестом
   (`CHARINFO`: «последним наведён второй предмет» — из рецепта сцены), а не вычисляется сеансом по истории курсора. Логика
   буфера (`charinfoStep`) проверена юнитом, а строка портрета — кадром эталона, но сквозного «курсор → сеанс → строка портрета»
   против памяти нет. Стоит добавить прогон рецепта a5_items в `AppSession`.
2. Кадровые тесты полосы (`help-spells`, `keysel-oracle` для warning_nomantype) рисуют полосу по **строке из памяти эталона**
   и сверяют отрисовку; логику строки они не проверяют (её проверяют отдельные тесты памяти — это нормально, но читателю
   scenarios.md стоит знать, что «100 % кадра» там — про отрисовку).
3. Тест «кадры есть» в `info-help-frames`, `keysel-oracle`, `bldsel-oracle` при отсутствии данных только пишет предупреждение и
   проходит; при неполном `work/` сверка с эталоном тихо пропадёт. В этом прогоне данные были, ни один тест не пропущен.
4. `warn-session`: на кадрах `enter` после Load остаток боковой панели 18733 (не сверяется тестом; записано в assumptions.md) —
   кандидат во «Входящие» этапа, владеющего восстановлением выделения при загрузке.
5. Лабораторию в браузере (порт 5189) не открывал — открываемость видов подтверждена только тестами в Node
   (`lab-frame-views` и тесты видов).
