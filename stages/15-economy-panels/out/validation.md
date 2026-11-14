# Этап 15 — вердикт валидатора, заход 1

Дата: 2026-11-14. Коммит: `718cb04` (ветка `stage/15-economy-panels`). Валидатор — свежий контекст, проверки запускал сам.

| # | Критерий | Вердикт |
|---|---|---|
| 1 | Своих формул нет, число панели = число вида `economy` | ✅ |
| 2 | Нет констант баланса (сторож) | ✅ |
| 3 | Кадры против эталона, ≥ 6, числа совпадают, разница объяснена | ✅ |
| 4 | Playwright на `/play.html`: весь путь | ✅ (с замечаниями) |
| 5 | `npm run check` зелёный, покрытие своих файлов ≥ 90 % | ✅ |
| 6 | `assumptions.md` полон, `how-to-run.md` для человека | ✅ |

**Итог: 6 из 6.**

## 1. Своих формул нет — ✅
- Код: `port/src/app/economy-values.ts` — каждое место `PanelValueMap` (`bld.monthlyProduction`, `bld.inStores`, `bld.buildPercent`,
  `bld.finishIn`, `bld.need`, `bld.daysLeft`, `province.jewels`, `info.birthsPerYear`, `info.monthly.0…6`, `bld.storeMonthly.0…5`,
  `bld.recipe.*`) — вызов функции `port/src/economy/` (`monthlyOf`, `provinceRate`, `finishInOf`, `buildPercent`, `schoolDaysLeft`,
  `birthsPerYear`, `jewelRecipe`, `recount`). Своей арифметики нет; единственная — ±1 стрелки касты в `economy-panels.ts`.
- Тест `tests/economy-panels.test.ts`: для всех построек каждого состояния `built/econ-*` число места панели (`c.values[name](c)`) =
  ячейке таблицы вида `economy` лаборатории (`economyTablesHtml`); Info Monthly / склад / казна = `provinceRate` / `recount`;
  сторож по тексту связки (нет `Math.`, нет `* / %`, ± только `now ± 1`, импорт правил — только `economy/index.ts`). Прошёл в `check`.
- Новые функции (`monthlyRate`, `mineMonthlyRate`, `jewelryMonthlyRate`, `buildingRate`, `provinceRateExact`) добавлены в модуль
  экономики (не в связку) — по правилу этапа, с записью во «Входящие» этапа 7.
- Замечание (не ❌): «Stored» и «Storage capacity» Province Info, n(m) — числа состояния, вид этапа 14 берёт их из ядра
  (`storedInStores`, `storage`), а не из `economy/`; это чтение состояния, не формула. `storage()` ядра (total = `b.capacity`
  из файла) и `storageOf` экономики (`limitOf` по selap) — два источника одного числа; на кадрах совпадают.

## 2. Константы баланса — ✅
`tests/balance-constants.test.ts` смотрит `src/app/` (в т. ч. `economy-values.ts`, `economy-panels.ts`), `src/economy/`, `src/view/`;
каждое число ≠ 0/1 помечено «число: …». Прошёл в `check`. Новые числа этапа (`FULL = 100`, `HALF = 0.5`, геометрия ползунка
0xffff/0x52/100, `LEFT = 0`) помечены с адресом/причиной; значений selap среди них нет.

## 3. Кадры против эталона — ✅
- `npx vitest run tests/economy-panels-frames.test.ts` → `Tests 133 passed (133)`; отчёт (`THEO_ECON_REPORT`): 130 кадров, 120 — остаток 0.
- Тест открыл: экономика настоящая (`PLAY_MODULES`), маски — только места **не** из `ECONOMY_PLACES` (`info.food.*`, `todo:*`),
  бегущая строка и курсор; поля Monthly / Need / Finish in / Days left / Births / Info Monthly открыты. Сравнение — с PNG эталона
  (`work/15-economy-panels/frames`, `work/14-panels/frames`, `work/7-economy/scenarios/*/info-*.png`); остаток должен быть ровно
  записанным (`toBe`), а у панелей построек — лежать в зоне счётчиков людей (x 700…750, y 140…286).
- Глазами сверил:
  - `econ-build-t1/bld-629` (стройка Lumberyard): эталон Need 71, Finish in 99, MIB «4(8)», шапка 0/4/4/8; порт (дамп) — Need 71,
    Finish in 99, «6(8)», шапка 0/6/2/8. Числа экономики совпали; расходится только «кто внутри / носильщики» (сумма та же — 8),
    что согласуется с объяснением (носильщики выходят при входе в провинцию у эталона).
  - `econ-build-t1/bld-475` (казарма, обучение): эталон Days left 79; порт 79, остаток 0 — это панель обучения.
  - `e7-jewel/info-t2`: эталон Births 6, Monthly 4 / 0 / 3 / 0 / 0 / 0 / 11, Storage 2047/2300; порт — те же числа, остаток 0.
  - Отчёт: `econ-jewel-t2/bld-629` Monthly 11, рецепт 2 + 2 → 6 (остаток 0); `econ-quarry-t2/bld-476` Monthly 2; `e7-build/info-t3`
    Monthly дерева 7.
- Остатки (10 кадров) объяснены в `out/scenarios.md`: 8 — «n» в n(m) (люди, не экономика; m совпало), 2 — Days left оружейной
  (цикла Wonderbow нет в экономике, ❓ в assumptions). Манифест кадров проверяется тем же тестом (sha256 совпали).
- Замечание: n в n(m) прямо назван в критерии; совпадает только m, n расходится на 9 кадрах — принято как «разница объяснена».

## 4. Playwright на `/play.html` — ✅ (с замечаниями)
- `E2E_PORT=5250 npm run e2e` → `33 passed (4.2m)`; `economy-panels-game.spec.ts` — ✓ за 44.9 s, «щелчков по людям вместо постройки: 0».
  Шаткости в этом прогоне не было, перезапусков не понадобилось.
- Прочёл тест: всё — щелчки/клавиши по canvas (`page.mouse`, `keyboard.press`); `page.evaluate` только читает (`theo.game.state`,
  `panelCtx().values`, `__theo.*`), правки состояния нет. Покрытие формулировки: новая партия (Prophecy → Ok) → сетка (b) School1 и
  Farm1 на карту → рабы «+» (20 и 8) → Escape → Realm, m / BackSpace → обе стройки готовы → панель Farm1: pct 100, Finish in сменился,
  Monthly > 0 и изменился; Province Info: Monthly кукурузы > 0 и изменился, запас изменился → обучение (ученики школы, Days left,
  выпускник-земледелец) → мастер «+» на Farm1, Monthly вырос → дворец: Governor (каста 7 +1) → Info: кнопка наместника, `governorOn`
  → ползунок (нажать, вести, отпустить) — вес вырос, сумма ≈ 10000 → снос Farm1 (dem → Yes, `unkB9 = 1`). Ошибок консоли нет,
  `unhandled` — только `closeProvinceInfo` (без исполнителя, в assumptions).
- Замечания:
  - мастер назначается не до запуска времени, а на готовую ферму после выпуска из школы — в новой партии мастеров нет, строителя
    учит только School3 (драгоценностей нет); отступление от порядка в формулировке, объяснено в `assumptions.md`, суть (мастер
    щелчком по панели, выработка растёт) проверена;
  - «Stored изменился» тест читает `__theo.province(25).stock` = `provinceStock` (постройки + груз), а панель показывает
    `storedInStores`; число самой панели Stored тестом не проверено (изменение чисел Info доказано через Monthly — места панели).
    Желательно читать то же, что рисует панель.

## 5. `npm run check` и покрытие — ✅
`npm run check` (tsc + vitest --coverage): `Test Files 97 passed (97)`, `Tests 1760 passed | 2 todo (1762)`, `Lines 98.73 %`, код 0.
Пороги 90 % строк на каждом своём файле (`own15` в `vitest.config.ts`: `economy-panels.ts`, `economy-values.ts`) и на каталогах
выполнены: `economy-values.ts` 100 % строк, `economy-panels.ts` — 100 % (в таблице не показан как полностью покрытый),
`app/panels/input.ts` 100 %, `session.ts` 100 %, `info-windows.ts` 100 %.

## 6. Документы — ✅
- `assumptions.md`: сверил с кодом — все ❓ в изменённом коде этапа (рецепт ювелирки по `L.total`, событие замка ползунка, догон
  vtable+0x110) перечислены; команды без исполнителя (`closeProvinceInfo`, `trashResource`, `setStoreLimit`, `leaveBuilding`,
  `menOrder`) — перечислены и подтверждены тестом (`unhandled`); пустые места (`info.food.*`, Days left оружейной) — перечислены;
  несверенное с эталоном (ввод ползунка, нажатие без движения, act, догон при Info) — помечено.
- `how-to-run.md`: запуск (`PORT=5186 npm run dev`, адрес), таблица щелчков по шагам с координатами, чего нет, отладка, проверки.
  Шаги совпадают с e2e (координаты сетки и карты те же). Человеку понятно.

## Что поправить (не блокирует)
1. e2e: проверять «Stored» Province Info через то, что рисует панель (`storedInStores`), а не `provinceStock`.
2. При желании — кадр с «n» в n(m), снятый после того, как носильщики вернулись, чтобы закрыть n кадром, а не объяснением.
