# Этап 80, критерий 4 — остальные списки и ползунки с бегунком

Пометки: ✅ сверено с эталоном / 📖 только по коду / ❓ предположение. Код оригинала — `work/4-balance/readable/theocracy.real/`
(игра), `work/1-code-map/decomp/libmvos.so.0.9/` (libmvos). Ошибка, которую ищем (замечания 19, 49, 50): **бегунок нарисован,
но мышью не берётся**.

## Итог

Найдено у оригинала 17 построителей с ползунками / прокруткой. В Prophecy и в порте — 11 списков и ползунков с бегунком
(`cVOSlider` + `cVODragBox` или `cVOLittleSlider` + `cVOLittleDragBox`) и 2 механизма без бегунка (стрелки, свиток).
**Все, кроме Transportation Panel (замечание 50, чинится в этом этапе), в порте работают** — бегунок берётся и тащится,
значение меняется, отпущенный — остаётся; проверено тестами на пути человека (AppSession) в классике и в веб-режиме
широкого кадра, а Realm-списки, TeamHandler и блок значков каст — ещё и прогоном Playwright на `/play.html?web` в окне
1920×1080. Новых списков с ошибкой 49/50 нет.

Как искал: все функции, пишущие vptr `cVOSlider` / `cVODragBox` / `cVOScrollWindow` / `cVOLittleSlider` / `cViewedSlider`
(пометка «создаёт объекты» в readable), все вызовы `FUN_082cf1b0` (SetRange), классы с «Scroll / Slider / Text» в имени;
в libmvos — `cVOSliderV` / `cVOMultiLine` (`cVOFiler`): игра их не использует (в `theocracy.real` нет ни ссылок, ни строк).

## Таблица

| Панель | Список / ползунок | У оригинала создаётся | Чем крутится у оригинала | В порте: вид / ввод | Работает? | Чем проверено |
|---|---|---|---|---|---|---|
| Province Info (из провинции и из Realm) | постройки и люди (`cVOScrollWindow`) | `FUN_0808c640` ×2 из `FUN_0807b7e0` | только бегунок ✅ (дорожка, клавиши — ничего, колеса нет 📖) | `view/panels/province/info.ts`; `app/panels/input.ts` `infoScrollInput`, `app/panels/realm.ts` `realmInfoScroll` | ✅ да (этап 78) | `tests/feedback-78-49.test.ts` (✅ эталон — `feedback-78-49-oracle.test.ts`); здесь — ещё широкий веб-кадр: `tests/feedback-80-lists.test.ts` «Province Info … в широком кадре» |
| Province Info | ползунки работ наместника (9 × `cVOLittleSlider`) | `FUN_08091820` (окно `cVOJobWindow`) | бегунок (`cVOLittleDragBox::Process` 0x8082b60) 📖 | `view/panels/province/info-windows.ts`; `input.ts` `jobSliderInput` | ✅ да | `tests/economy-job-slider.test.ts` (нажатие и ведение → 2 команды `jobSlider`, веса изменились); только классика |
| Transportation Panel (Realm, караван) | люди каравана | `FUN_08196c70` | бегунок (горизонтальный) 📖 | `view/panels/realm/trade.ts`, `app/panels/realm.ts` | **нет — замечание 50, чинится в этом этапе** (не исследовалось здесь) | — |
| Realm | список отрядов у провинции (`cUnitReq`, > 5 отрядов) | `FUN_081aa540` (`cBigMap.c`) | бегунок ✅ e40-unitreq | `view/panels/realm/unitreq.ts`; `realm.ts` `unitReqSlide` | ✅ да | `tests/tails3-unitreq.test.ts` (✅ кадры эталона в каждой точке); `feedback-80-lists.test.ts` (классика + веб 1280, состояние `built/trade-seven`, дорожка — ничего); прогон `src/lists80.spec.mts` (веб 1920×1080, снимки `unitreq-0/2.png`) |
| Realm | шкала времени (`cVOTime`, 1…100) | `FUN_081ae4d0` (из `cRealm`) | бегунок 📖 | `view/realm/realm.ts` `realmSliderAt`; `app/shell.ts` `sliderDrag` | ✅ да; ⚠️ отличие — см. ниже | `tests/feedback-60-26.test.ts` (классика и веб широкого кадра: протащили туда и обратно — шкала меняется) |
| Settings (Realm — клавиша o / кнопка; провинция — кнопка sound) | Soundfx 0…255, Ambient 0…500, Scroll 50…200 (+ громкость музыки порта, этап 22) | `FUN_08166950` (`cOptionsPanel`), SetRange ×4 | бегунок 📖 (✅ кадры v2-modal — положение бегунка) | `view/panels/realm/settings.ts` `settingsKnobAt` / `settingsDragValue`; `realm.ts`, `app/panels/prov-settings.ts` | ✅ да | `tests/panels-v2-settings.test.ts` (Scroll и Soundfx через `settingsWindowInput`); `feedback-80-lists.test.ts`: Realm — все 4 ползунка туда и обратно, провинция — Soundfx, классика + веб 1280; прогон `lists80.spec.mts` (Soundfx из Realm, веб) |
| Провинция, боковая панель людей | блок значков каст группы (`cVOManBar`, > 3 каст) | `FUN_080cbc40` (`cVOManPanel.c`), SetRange (1, 10) | бегунок ✅ e38-slider (дорожка, стрелки — ничего) | `view/panels/province/men.ts`; `app/panels/men-slider.ts`, `shell.ts` `menSliderInput` | ✅ да (этап 38) | `tests/feedback-38a.test.ts` (значения по кадрам эталона), `tests/tails3-men-scroll.test.ts`; `feedback-80-lists.test.ts` (веб 1280 — панель у правого края); прогон `lists80.spec.mts` (`men.png`) |
| TeamHandler (клавиша t) | окно лидеров (`cVOLdrWindow`, > 7 командиров) | `FUN_081852e0` (`cProvince.c`) | бегунок ✅ e40-team | `view/panels/windows/teamhandler.ts`; `app/teamhandler.ts` | ✅ да (этап 40) | `tests/tails3-team.test.ts` (✅ кадры и память эталона); `feedback-80-lists.test.ts` (`built/t40-team-lonely`, классика + веб); прогон `lists80.spec.mts` (`team.png`) |
| TeamHandler | окно «одиноких» (`cVOInfWindow`, > 170) | `FUN_08187050` (`cProvince.c`) | бегунок ✅ e40-team | то же | ✅ да (этап 40) | то же (значение до упора 92 ✅) |
| Diplomacy → JewelBox | сумма драгоценностей (`cViewedSlider`) | `FUN_0816f7f0` из `cDipJewelBox` | **без бегунка**: ▲/▼ с разгоном удержания 📖 | `view/panels/realm/diplomacy.ts` `jewelTick`; `realm.ts` | ✅ да | `tests/realm-panels.test.ts` «Diplomacy … JewelBox ▲ → OK — diplomacyOffer» (2 щелчка ▲ → 2); кадр `dip-jewel-3` — `realm-panels-frames.test.ts` |
| Заставка миссии / брифинг | свиток текста (`cScrollTextVO`) | `cVOMissionInfo` ctor; `cApplication` | **без бегунка**: сам едет, Pause / Replay 📖 ✅ кадры | `view/intro.ts`, `app/shell.ts` `scrollPause` / `scrollReplay` | ✅ да | `tests/view-intro.test.ts` (кадры эталона) |
| Справка (Help, главное меню / Shift+F1) | текст разделов (`cVOTopicFrame`) | `FUN_08138760` (`cVOMainFrame`) | бегунок 📖 | **экрана Help в порте нет** (этап 69, предложенный П1) | — (нечего проверять) | — |
| Realm, окно команды отряда (`cUnitMenu`) | список (SetRange (0, −1)) | `FUN_08193600` из `FUN_08192080` | — | — | — | мёртвый код 📖: `FUN_08192080` никто не вызывает, адрес встречается в файле только в `.eh_frame` |
| Message History (Realm, l) | список сообщений | `FUN_0818f030` | **прокрутки нет** 📖 (этап 68) | `view/panels/realm/msghist.ts` | — | — |
| Load / Save | слоты | `FUN_0819ea00` | 10 слотов, прокрутки нет 📖 | `view/saveload/saveload.ts` | — | — |
| Мультиплеер / сценарии (не нужны) | выбор карты `cMapSelector`; `cVOSetMultiGame` (`cScrollWindow`, `cManSelect`); `cTCPIPSelect`; `cManaSlider` | `FUN_082bcb30` (из `cGameSettings` ← `cVOSetMultiGame`, `cNetGame`), `FUN_082b17c0`, `FUN_0829e590` | бегунок | нет в порте (не Prophecy) | пропущено | — |
| libmvos | `cVOFiler` (`cVOMultiLine` + `cVOSliderV`) | libmvos | — | — | игра не использует | `strings theocracy.real` — ни одного имени |

## Не работает

Только **Transportation Panel** (замечание 50) — у другого агента этапа. Других списков с ошибкой «бегунок нарисован, но не
берётся» нет.

## Замечено попутно (не та же ошибка, менеджеру — на решение)

1. **Шкала времени Realm: щелчок по дорожке ставит бегунок**, и при перетаскивании под курсор встаёт середина бегунка
   (`view/realm/realm.ts` `realmSliderAt`, допущение ❓ этапа 13: «перетаскивание cVODragBox не разобрано»). У оригинала
   ползунок — тот же `cVOSlider` + `cVODragBox` (`FUN_081ae4d0`), а у них щелчок по дорожке ничего не делает и бегунок держится
   за точку взятия ✅ (эталон этапов 38, 40, 78 на трёх других ползунках). Работает, но не как у оригинала; кадров эталона именно
   этой шкалы нет. Объём: малый (как `unitReqDragTo` — точка взятия + Bound + GetXX; сверка — прогон эталона). Предложение —
   отдельной строкой в замечания, не в этом этапе.
2. **Колесо мыши (веб-режим)** есть только над списками Province Info (этап 78) и, после правки 50, у каравана; у остальных
   списков с бегунком (отряды Realm, TeamHandler, значки каст, Settings) колеса нет. Это не ошибка (у оригинала колеса нет), но
   разнобой для человека в веб-режиме. Объём: малый на список (модификация веб-режима, шаг — `web-mode.ts`). Вопрос человеку
   (вариант по умолчанию — не трогать, пока не попросит).
3. Ползунки работ наместника в веб-режиме широкого кадра отдельным тестом не проверены (только классика); путь ввода — тот же
   слой center, что у списков Info (проверены в широком кадре), риск низкий.

## Тесты и прогоны

- `port/tests/feedback-80-lists.test.ts` (12 тестов, зелёные; ~7 с): классика и веб шириной 1280 — список отрядов cUnitReq
  (7 отрядов, дорожка — ничего, до упора 2, отпущен — остался), Settings из Realm (все ползунки туда и обратно), Settings из
  провинции (Soundfx, окно по центру широкой провинции), TeamHandler (лидеры > 100, «одинокие» 92), Province Info (постройки до
  упора), блок значков каст (ход 104, у правого края широкого кадра). Точка логического кадра — обратным к `AppSession.toScreen`.
- Существующие (прогнаны здесь, все зелёные, 40 тестов): `feedback-78-49`, `feedback-38a`, `tails3-unitreq`, `tails3-team`
  (оба с данными эталона, не пропущены), `economy-job-slider`, `panels-v2-settings`, `feedback-60-26`, `realm-diplomacy`,
  `view-intro`; `realm-panels` (JewelBox) — по коду теста.
- Прогон браузером: `stages/80-feedback-17/src/lists80.spec.mts` + `lists80.config.mts` (дев-сервер 5333 без HMR —
  `vite-nohmr.config.mts`, чтобы правки соседнего агента не перезагружали страницу): `/play.html?mute&web`, окно 1920×1080,
  состояния `built/trade-seven`, `built/t40-team-lonely` → .tsg → Load; 3 теста прошли (48 с). Снимки —
  `~/workspace/theocracy/work/80-feedback-17/lists/` (`unitreq-0.png`, `unitreq-2.png`, `settings-realm.png`, `team.png`,
  `men.png`; не в git). Запуск: `cd port && ln -s ../../../port/node_modules ../stages/80-feedback-17/src/node_modules`
  (спек вне пакета порта), `E2E_PORT=5333 npx playwright test -c ../stages/80-feedback-17/src/lists80.config.mts`, затем
  ссылку удалить.
- Эталон не запускался (не нужно: найденное сверено прежними записями e38-slider, e40-unitreq, e40-team, e78-scroll).
- Тесты прогонялись на рабочем дереве с незакоммиченной правкой 50 соседнего агента (`trade.ts`, `realm.ts`, `session.ts`).
