# Этап 14 — панели и окна: перечень, команды, места чисел, как дополнять

Пометки: ✅ сверено с кадром эталона, 📖 только по коду, ❓ своё/не сверено. Кадры и остатки — [scenarios.md](scenarios.md),
допущения и «не сделано» — [assumptions.md](assumptions.md), как посмотреть — [how-to-run.md](how-to-run.md).
Разбор кода вида оригинала — `stages/14-panels/src/notes/` (сводка — `notes/README.md`).

**Где код.** Каркас и панели (слой «вид») — `port/src/view/panels/`: `panel.ts` (каркас), `values.ts` (места чисел),
`province/` (боковая, сетка, постройка и подпанели классов, люди, Province Info и его окна), `realm/` (Settings, Storage,
Diplomacy, торговля), `windows/` (окна выхода и подтверждения, `cVOEditRow`, рамка выделения). Ввод и подключение
(слой «приложение») — `port/src/app/panels.ts`, `port/src/app/panels/` (`input.ts` — провинция, `realm.ts` — окна Realm,
`windows.ts` — окна выхода и подтверждения, `cursors.ts` — указатели провинции, `*lab.ts` — виды лаборатории);
`app/shell.ts`, `app/session.ts` — точки подключения. Таблицы из кода оригинала — `src/panel_tables.py` →
`port/src/view/panels/province/tables.gen.ts` (руками не править).

Сторож документа — `port/tests/panels-doc.test.ts`: каждая строка таблиц §2 и §3 ссылается на существующий тест (в нём есть
указанное имя), на функцию/адрес оригинала, на вид лаборатории из реестра и на e2e; перечни команд (§3) и мест (§4)
совпадают с кодом.

## 1. Каркас (`view/panels/panel.ts`)
Панель оригинала — дерево `cVObject` (у ребёнка прямоугольник относительно родителя, `vslot1` рисует, `Notify` получает
сообщение кнопки). В порте панель — **данные**: место на экране и список элементов в порядке отрисовки.

```ts
interface Panel { id: string; rect: Rect; source: string /* адрес в оригинале */; elements(c: PanelCtx): Element[] }
// Element: image (mode copy|key|…, clip) | fill (rgb) | text (font, align) | value (место расчётного числа)
//          | button (img/pressedImg, msg, hotkey, extraHotkeys, toggle, label, command, ui, disabled, when) | custom (своя отрисовка)
paintPanel(frame, panel, ctx)          // нарисовать
panelRegions(panel, ctx)               // кнопки для ввода (прямоугольник = размер картинки)
panelAction(panel, ctx, id)            // что делает кнопка: { command, ui, toggle }
extendPanel(panel, c => [...])         // новая панель = старая + свои элементы (поверх)
```
`PanelCtx` = состояние партии (только чтение), номер провинции, племя игрока, ресурсы, параметры selap (`params`),
источники расчётных чисел (`values`), состояние интерфейса (`ui`: выделение, нажатые переключатели, страница). Панель
**ничего не исполняет**: кнопка возвращает команду ядра (`Command`), её отправляет приложение (`Action { type: 'command' }` →
`runner.send`), исполняет модуль аспекта в такте; заглушка отвечает событием `unhandled`, `saveGame` не меняется.

## 2. Перечень панелей и окон
Столбцы: чем открывается (как в оригинале) → источник раскладки → тест раскладки по коду → кадры эталона (наборы и итог;
подробно — [scenarios.md](scenarios.md)) → вид лаборатории (адреса — [how-to-run.md](how-to-run.md)) → e2e на `/play.html`
→ команды кнопок (§3).

### 2.1 Провинция

| Панель | Открывается | Источник раскладки | Тест раскладки | Кадры эталона | Лаборатория | e2e | Команды кнопок |
|---|---|---|---|---|---|---|---|
| Боковая панель (фон, выбор ребёнка) | кнопка sp (0x26f, 0; сообщение 0xc0) / **пробел**; при входе — `Province.panelToggle` | cVOSidePanel 0x80fcbb0, vslot2 0x80fd1e0; FUN_080bf160 | `tests/panels-commands.test.ts` «боковая: пробел и кнопка sp» | `tests/panels-frames.test.ts` «'panels-new/side'» — 3 состояния, 100 % ✅ | `panel-side` | `tests/e2e/panels-province.spec.ts` «панели провинции открываются и закрываются» | — |
| Сетка построек 3×7 + страница пирамид | кнопка build (0x168, 3; 0xb8) / **b**; «Pyramids» — страница 1 | BuildPanel_Create 0x80d6f20, FUN_080dcf10, cVOBuildings::Notify 0x80da9e0, cVOBuildingFrame::vslot1 0x80de6f0 | `tests/panels-commands.test.ts` «сетка: b и кнопка build»; `tests/panels-lab.test.ts` «кнопок в сетке 24» | `tests/panels-build.test.ts` «панель построек против кадров build» — 6 состояний; `tests/panels-frames.test.ts` «'panels-new/build-pyr'» — 3; 100 % ✅ | `panel-build` | `tests/e2e/panels-province.spec.ts` «панели провинции открываются и закрываются» | `build` |
| Выделенная постройка: шапка, счётчики, кнопки базы (cVOBldPanel) | щелчок по своей постройке (скрытая боковая открывается) | cVOBldPanel 0x80f85e0, cVOBuildingInfo 0x80c2650 / vslot1 0x80c3a00, FUN_080c2ea0, cVOLittleManCounter::vslot1 0x80c2330, FUN_080e3ab0 | `tests/panels-building.test.ts` «счётчики (FUN_080c2ea0)»; `tests/panels-bld-classes.test.ts` «кнопки базы» | `tests/panels-frames.test.ts` «'panels-new/bld'» — 3 состояния; подпанели — строкой ниже | `panel-bld` | `tests/e2e/panels-province.spec.ts` «панели провинции открываются и закрываются» | `leaveBuilding`, `demolish` |
| Окно подтверждения сноса (cConfirmVO, BLDTEXT_DemConfirm) | dem.raw (0x2f, 0x1f5; сообщение 0xc3); Yes (Return) / No (Escape) | cVOBldPanel::Notify 0x80fab50, cConfirmVO 0x823cda0 | `tests/panels-bld-other.test.ts` «окно по центру экрана, текст BLDTEXT_DemConfirm» | `tests/panels-bld-frames.test.ts` «окно подтверждения сноса против кадров эталона» — см. scenarios.md, §2 | `win-exit-menu` (тот же cConfirmVO) | `tests/e2e/panels-province.spec.ts` «панели провинции открываются и закрываются» | `demolish` |
| Дворец = панель обучения (cVOBldPalace, cVOBldMIB) | щелчок по дворцу (Bossbld) | cVOBldPalace 0x80ecb10 / vslot6 0x80ed640 / vslot1 0x80edb40 / Notify 0x80edee0, cVOBldMIB 0x80e0b00 / FUN_080e16f0, cVOBldManPic 0x80e0740 | `tests/panels-building.test.ts` «MIB (FUN_080e16f0)» | `tests/panels-frames.test.ts` «'panels-s3-built/bld'» — 3 состояния, 100 % вне маски «дни до выпуска» ✅ | `panel-bld` | `tests/e2e/panels-province.spec.ts` «панели провинции открываются и закрываются» | `setEducation`, `buyGovernor`, `upgradePalace`, `assignMen` |
| Подпанели классов постройки (School, Constr, Producer, Processor, Store, Hosp, Weap, HWeap, Animal, Super; Pyramid 📖) | щелчок по постройке класса | FUN_080f9120 (выбор по слотам vtable — `BLD_CLASSES`); адреса подпанелей — §2.4 | `tests/panels-bld-classes.test.ts` «по слотам vtable»; `tests/panels-bld-other.test.ts` «полосы здоровья» | `tests/panels-bld-frames.test.ts` «подпанели классов постройки против кадров эталона» — по 2 состояния на класс (Pyramid — нет), см. scenarios.md | `panel-bld` | `tests/e2e/panels-province.spec.ts` «лаборатория: виды панелей провинции открываются» | `setEducation`, `leaveBuilding`, `demolish` |
| Группа людей (cVOManPanel, блок значков cVOManBar) | рамка левой кнопкой вокруг своих | cVOManPanel 0x80cfde0 / vslot2 0x80c18a0, FUN_080cdb10, cVOSelectedMen::vslot1 0x80cf7b0, FUN_080cbc40, FUN_080cd200, FUN_080cb910, SelectedMen_CanFormSquad 0x81c4930, cVOSelectedSumLine::Paint 0x80d4e00 | `tests/panels-group.test.ts` «касты по возрастанию» | `tests/panels-frames.test.ts` «'panels-s6-year/men'» — 3 состояния; `tests/panels-a5-frames.test.ts` «grp5» — 2; 100 % ✅ | `panel-men` | `tests/e2e/panels-province.spec.ts` «панели провинции открываются и закрываются» | `menOrder`, `menGroup` |
| Один человек (cVOSelectedMan) | щелчок по своему (или рамка вокруг одного) | FUN_080c7f40, vslot6 0x80c9050, cVOManInfo 0x80c5a10 / FUN_080c6080 / vslot1 0x80c6980, cVOManValue::Paint 0x80c47e0, cVOManPicOb::Paint 0x80d6a60, cVOMotePanel 0x80c77f0 | `tests/panels-man.test.ts` «раскладка: полосы бойца» | `tests/panels-frames.test.ts` «'panels-new/man'» и «side-after» — 3 состояния, 100 % ✅ | `panel-man` | `tests/e2e/panels-province.spec.ts` «панели провинции открываются и закрываются» | `menOrder` |
| Доп. панели одного: строй ведущего, заклинания жреца, предметы, лама, погонщик, UNGROUP | то же, по человеку нужной касты | cVOFormationPanel FUN_080de8d0 / Notify 0x80df470, cVOSpellPanel FUN_080d0060 / Notify 0x80d1c80, cVOMagicItemPanel FUN_080d2430 / cVOMagicItemButton::Paint 0x80d1e20, cVOLamaPanel2 0x80d3460, cVOLamaDriverPanel 0x80d3fc0 / FUN_080d4980 | `tests/panels-a5-commands.test.ts` «панель по коду: заклинания, UNGROUP, лама, окно работ» | `tests/panels-a5-frames.test.ts` «А5: доп. панели людей против кадров эталона» — 2 состояния (a5-new, a5-s6-year), 100 % ✅ | `panel-man` | `tests/e2e/panels-province.spec.ts` «лаборатория: виды панелей провинции открываются» | `formation`, `cast`, `dropItem`, `leaveSquad` |
| Province Info (экран 800×600) и его окна: здоровье, рождаемость, работы, обучение, еда, склады | кнопка 5.raw (0xf2, 3; 0xb9) / **i**; закрыть — OK / Enter / Escape / i | FUN_0807b7e0, cVOHeader 0x8086a20, cVOScrollArea::vslot1 0x808c3a0, cVOScrollItem::vslot1 0x808b850, cVONumberWindow::vslot1 0x8080000, FUN_08086cc0, cVOBirthPanel 0x8086610, cVOStatisticPanel 0x8084860, cVOEducation 0x8080f70, cVOFoodWindow3 0x808a140, cVOStorePanel 0x8085bd0 | `tests/panels-info.test.ts` «число по местам»; `tests/panels-info-windows.test.ts` «здоровье: мирные/войско» | `tests/panels-frames.test.ts` «'panels-s3-built/info'» и «info-button» — 3 состояния, 100 % вне полей чисел правил ✅ | `panel-info` | `tests/e2e/panels-province.spec.ts` «панели провинции открываются и закрываются» | `openProvinceInfo`, `closeProvinceInfo`, `trashResource`, `setGovernor`, `train` |
| Окно работ наместника (cVOJobWindow) | кнопка наместника Province Info (сообщение 0x802), при Province_HasGovernor | cVOJobWindow 0x80833f0 / FUN_08084180 / Notify 0x8084370, cVOLittleSlider::vslot1 0x8083090, cVOGovernorEnabler | `tests/panels-a5-commands.test.ts` «окно работ: ползунки включённых работ» | `tests/panels-a5-frames.test.ts` «gov-on» — 2 состояния, 100 % ✅ | `panel-info` | `tests/e2e/panels-province.spec.ts` «лаборатория: виды панелей провинции открываются» | `setGovernor`, `jobSlider` |

### 2.2 Realm

| Панель | Открывается | Источник раскладки | Тест раскладки | Кадры эталона | Лаборатория | e2e | Команды кнопок |
|---|---|---|---|---|---|---|---|
| Game Settings (cOptionsPanel) | кнопка 3.raw (0x85, 3; 0xb) / **o**; закрыть — OK / o / Escape / Return | FUN_08166950, Paint 0x816ae10, Notify 0x816a990, cVOSlider 0x82cef60, таблица DAT_084c95c0 | `tests/realm-panels.test.ts` «MoveToCenter» | `tests/realm-panels-frames.test.ts` «settings-s3-built» — 3 состояния + смена значений (`.gamesettings` = эталону байт в байт), 100 % ✅ | `realm-settings` | `tests/e2e/panels-realm.spec.ts` «окна Realm открываются и закрываются» | `timeLock`, `timeUnlock`, `settings` |
| Storage Limit (cPricesPanel) | кнопка 4.raw (0xc8, 3) / **p** → клик по своей провинции; кнопка Limit в Province Info (Realm); закрыть — Ok / p / Escape / Return | FUN_081ac4b0, Paint 0x82d8720, Process 0x82d86a0, cVOValueBox FUN_08080160, cVONumberWindow 0x8080000 | `tests/realm-panels.test.ts` «ящик лимита cVOValueBox» | `tests/realm-panels-frames.test.ts` «'realm-s6-year'» — 3 состояния, окно и курсор режима 100 % ✅ | `realm-storage` | `tests/e2e/panels-realm.spec.ts` «окна Realm открываются и закрываются» | `setStoreLimit`, `timeLock`, `timeUnlock` |
| Info (режим карты → Province Info) | кнопка 5.raw (0xaf, 3) / **i** → клик по провинции; своя — Province Info; закрыть — OK / Enter / Escape / i | FUN_081a9500, cBigMap::vslot2 0x81a96f0, FUN_081a7ec0; построитель FUN_0807b7e0 | `tests/realm-panels.test.ts` «Info: кнопка 5.raw / i» | `tests/realm-panels-frames.test.ts` «'hotkeys-s2-days'» — режим и курсор, 3 состояния, 100 % ✅ (маска — подсветка провинции под курсором); Province Info — §2.1 | `realm-info` | `tests/e2e/panels-realm.spec.ts` «окна Realm открываются и закрываются» | `openProvinceInfo`, `closeProvinceInfo`, `timeLock` |
| Diplomacy (cVODiplomacy) + cDipSureBox, cDipJewelBox, ответ cDipTextBox | кнопка 1.raw (0xe1, 3; 10) / **d**; закрыть — Close / d | FUN_08162220, конструктор 0x815bf30, Paint 0x815efe0, FUN_0815f450, cViewedSlider::Process 0x816fda0 | `tests/realm-panels.test.ts` «Diplomacy: видимые державы» | `tests/realm-panels-frames.test.ts` «'dip-s3-built'» и «Diplomacy: второе состояние» — нейтралитет и война, 100 % ✅ | `realm-diplomacy` | `tests/e2e/panels-realm.spec.ts` «окна Realm открываются и закрываются» | `diplomacy`, `diplomacyOffer`, `timeLock` |
| Transportation Panel (cTradeVOCore; Tharm0/1/2 ✅ — этап 16) | левый клик по своему выделенному отряду (Tharm0/1); правый по строке списка cUnitReq; Caravan Command Panel → кнопка 3 (Tharm2); закрыть — Exit | FUN_08196c70, cTradeVOCore Paint 0x82d4ab0 / Notify 0x82d4a80, cTradeVOTharm0/1/2 Paint 0x82d7840, Tharm1 Process 0x82d67b0 / Notify 0x82d61e0, Tharm2 Notify 0x82d6cd0, c1NumberVO 0x816c6f0, c2NumberVO 0x816c990 | `tests/realm-trade.test.ts` «место — MoveToCenter»; `tests/realm-trade.test.ts` «режимы 1 и 2» | `tests/realm-trade.test.ts` «dipwar-s3-built, unit-click2» и «trade-s5-days» — Tharm0; `tests/realm-trade-frames.test.ts` «каждый кадр» — наборы trade-c0, trade-r0 (этап 16): Tharm1 (L, T; ящики, c2NumberVO), Tharm2 (T → 31, 19; флаги), Province Info и Storage Limit поверх — 100 % | `realm-trade` | `tests/e2e/trade-realm.spec.ts` «торговля: отряд → Caravan Command Panel» | `caravanCargo`, `caravanDump`, `caravanTrade`, `timeLock`, `timeUnlock` |
| Список отрядов в точке (cUnitReq, этап 16) | левый клик по точке карты с несколькими своими отрядами; строка: левая — выделить (и закрыть), правая — Transportation Panel; Escape — закрыть | FUN_081aa540, cUnitReq Paint 0x82d9710 / Process 0x82d9480, FUN_0812d370, FUN_081a8f60 | `tests/realm-trade-flow.test.ts` «список cUnitReq» | `tests/realm-trade-frames.test.ts` «каждый кадр» — list4, list-after-t1 (trade-c0), list3, list-after-t0 (trade-r0) — 100 % | `realm-unitreq` | `tests/e2e/trade-realm.spec.ts` «лаборатория: виды торговли» | `timeLock`, `timeUnlock` |
| Caravan Command Panel (cUnitCMDReq, этап 16) | выделен свой отряд (режим 3) → правый клик по провинции; кнопки 1–4, Cancel | FUN_081ab710, FUN_081ae3e0, cUnitCMDReq Notify 0x82d8d00, ~cUnitCMDReq 0x82d8c20 | `tests/realm-trade-flow.test.ts` «сообщения 1…5» | `tests/realm-trade-frames.test.ts` «каждый кадр» — cmd-T-31, cmd-W-32, cmd-T-19 (trade-c0), cmd-L-31 (trade-r0) — 100 % | `realm-unitcmd` | `tests/e2e/trade-realm.spec.ts` «торговля: отряд → Caravan Command Panel» | `unitGo`, `unitTent`, `unitEnter`, `timeLock`, `timeUnlock` |
| Письмо державы о войне (cDipTextBox, этап 90) | объявление войны игроку (событие `diplomacyLetter`); закрыть — OK / Enter | FUN_08162390, cDipTextBox 0x8160f00 | `tests/power-letter.test.ts` «закрывает только Return» | `tests/power-letter-oracle.test.ts` «окно, сутки, кадр окна и полосы» — 8 наборов, 100 % ✅ | `realm-letter` | `tests/e2e/power-letter-90-game.spec.ts` «три письма одних суток» | `timeLock` |

### 2.3 Окна и указатели

| Панель | Открывается | Источник раскладки | Тест раскладки | Кадры эталона | Лаборатория | e2e | Команды кнопок |
|---|---|---|---|---|---|---|---|
| Выход Realm (cVOExit) | кнопка Exit верхней полосы (0x53, 3; 0x458) / **Escape**; Yes (Return) — в меню, No (Escape) | cRealmMenu::Notify 0x458, cVOExit 0x823acd0 (vslot1 0x823b250, Notify 0x823b400) | `tests/windows-exit.test.ts` «cVOExit 0x823acd0» | `tests/realm-panels-frames.test.ts` «'realm-s3-built'» (quit, quit-closed, key-escape, realm-end) — 3 состояния, 100 % ✅ | `win-exit-realm` | `tests/e2e/windows.spec.ts` «окна выхода и строка ввода имени открываются и закрываются» | `timeLock`, `timeUnlock`, `quitGame` |
| Выход провинции (cVOProvExit) + подтверждение (cConfirmVO) | **Escape** / кнопка `upper/map.raw` (0x53, 3; 0xbb) — только если в провинции чужие; Escape/Emulate → cConfirmVO; Cancel | FUN_081e72f0, cVOProvExit::Notify 0x823c0d0, hostilesPresent FUN_081d7e40, cConfirmVO 0x823cda0 | `tests/windows-exit.test.ts` «cVOProvExit (FUN_081e72f0)» | `tests/windows-exit.test.ts` «кадры эталона: провинция — cVOProvExit и подтверждения» — 2 состояния (+ кнопка map.raw), 100 % ✅ | `win-exit-prov` | `tests/e2e/windows.spec.ts` «окна выхода и строка ввода имени открываются и закрываются» | `provinceEscape`, `provinceEmulate` |
| Выход из главного меню (cConfirmVO) | пункт Exit (id 7); Yes / No / Escape — закрыть | cConfirmVO 0x823cda0 (Notify 0x823d4b0), cApplication.c:4213 | `tests/windows-exit.test.ts` «cConfirmVO 0x823cda0» | `tests/windows-exit.test.ts` «кадры эталона: главное меню (menu-exit)» — 1 состояние (меню одно), 100 % ✅ | `win-exit-menu` | `tests/e2e/windows.spec.ts` «окна выхода и строка ввода имени открываются и закрываются» | — |
| Строка ввода имени сохранения (cVOEditRow) | Save → слот (окно имени этапа 6); клавиши ←/→, Home/End, BackSpace, Delete, Insert, печатные, Return | libmvos cVOEditRow (Key 0x51190, Paint 0x51750, SetCursorPos 0x513b0, Raw2Char 0x50b40), cEditRow::Action 0x50900, FUN_0819d6e0 | `tests/windows-editrow.test.ts` «operator= — курсор в 0» | `tests/windows-editrow.test.ts` «кадры эталона: окно имени» — 24 кадра × 2 состояния, весь экран 100 % ✅ | `win-editrow` | `tests/e2e/windows.spec.ts` «окна выхода и строка ввода имени открываются и закрываются» | — |
| Рамка выделения | протяжка левой кнопкой в провинции (ближний и дальний вид); исчезает при отпускании | cProvince::Paint 0x81d93b0, FUN_081e76e0 (selRect) | `tests/windows-cursors.test.ts` «две вложенные рамки толщиной 1» | `tests/windows-cursors.test.ts` «кадры эталона: рамка выделения и указатель» — 2 состояния, 100 % ✅ | `win-cursor` | `tests/e2e/panels-province.spec.ts` «панели провинции открываются и закрываются» | — |
| Указатели провинции: move, move2, lens, no, attack (✅); spellcast, patrol (📖) | по ситуации каждый кадр | FUN_081e76e0, FUN_0817e9d0; cMan vslot18/19 | `tests/windows-cursors.test.ts` «курсоры провинции: выбор по ситуации» | `tests/windows-cursors.test.ts` «кадры эталона: особые указатели провинции» — move 2 состояния, no/attack/lens 1 (cursors-new), 100 % ✅ | `win-cursor` | `tests/e2e/windows.spec.ts` «лаборатория: виды окон открываются» | — |
| Указатели режимов карты Realm (Info, Storage) | кнопки/клавиши режимов i, p | FUN_081a7ec0, таблица 0x84c9d90 | `tests/realm-panels.test.ts` «Storage: кнопка 4.raw / p → режим 1» | `tests/realm-panels-frames.test.ts` «'realm-s3-built'» (info-mode, storage-mode) — 3 состояния, 100 % ✅ | `realm-storage` | `tests/e2e/panels-realm.spec.ts` «окна Realm открываются и закрываются» | — |

`settings`, `quitGame` — действия приложения, не команды ядра (настройки — не правила игры, Д-20; выход в меню — оболочка).
`timeLock`/`timeUnlock` — команды ядра: окно открылось — запирает, закрылось — отпирает **как в коде**: Settings, Storage,
торговля, cVOExit — пара; Diplomacy и Info — только `timeLock` (Realm стоит, пока игрок не нажмёт Pause) ✅ кадры
`dip-s3-built/after-dip-*`, `dipwar-s3-built/after-info-*`. cVOProvExit и cConfirmVO не запирают 📖 (провинция под окном живёт ✅).

**Пока окно открыто** ввод получает только верхнее окно (кнопки, клавиши, перетаскивание): Realm, карта и панели под ним
молчат (в оригинале Settings и Storage не модальны — ❓, assumptions.md). Кнопка в фокусе, когда поверх открылось окно,
остаётся подсвеченной ✅ кадры settings, dip-sure.

Province Info из Realm — **та же** панель `INFO_PANEL` (тот же построитель), нужна только `PanelCtx` с номером провинции.
**Исправлено у этапа 6** (`view/province/panel.ts`): кнопка 5.raw (0xf2) — Province Info (0xb9), map.raw (0x53) — выход в
Realm (0xbb); было наоборот ✅ кадр `info-button` = кадр `info`.

### 2.4 Подпанели классов постройки (куски А4, А6)
`province/bld-*.ts`; выбор — `subPanelsOf`, FUN_080f9120 по слотам vtable `BLD_CLASSES`; кнопки базы — `bld-common.ts`, по
vslot6 каждой подпанели. Тесты: `panels-bld-classes` (выбор, кнопки, радио, команды), `panels-bld-other` (полосы, воины,
оружейная, логово, снос с подтверждением), `panels-bld-frames` (кадры, наборы `tests/lib/bld-sets.ts`), `panels-bld-targets`
(точки щелчков).

| Класс (подпанель) | Постройки | Источник | Что рисуется | Кнопки → команда |
|---|---|---|---|---|
| cVOBldSchool — **обучение** | School*, Schoolb*, Barrack* (+0xac / +0xb0) | 0x80eb370, vslot6 0x80ec5f0, vslot1 0x80ec000 | Next <каста>, Days left (место `bld.daysLeft`), emkeret, портрет, MIB [—, —, раб], радио (School3 — 5 каст, Barracka1 — 3; лучник недоступен без Blacksmith) | радио 0xe0 → `setEducation`; tkhg, dem |
| cVOBldConstr — стройка | любая с +0xb8 | FUN_080e8af0, vslot6 0x80ea390, vslot2 0x80ead70 | надписи, MIB [строитель, —, раб], строки дерево/камень/драгоценности (цена selap ≠ 0): значок, полоса cVOBldConstrLine, needLeft; Finish in (`bld.finishIn`) | tkhg, dem |
| cVOBldProducer | шахты, поля, хижина | 0x80e4570, vslot6 0x80e49f0 | надписи (центр), MIB (0, 0x95), выработка со значком ресурса (`bld.monthlyProduction`), запас в складах (`bld.inStores`) | tkhg, dem (у шахт — нет) |
| cVOBldProcessor | Goldsmith1 | 0x80e4ec0, vslot2 0x80e6610 | cTextBox ×2, MIB, выработка, рецепт (`bld.recipe.*`), картинка рецепта (от правила), запас золота/нефрита (provinceStock) | tkhg, dem |
| cVOBldStore | Store1–3, Mstore | 0x80e66f0, vslot2 0x80e8440 | 5 надписей, линия, запас по 6 ресурсам (stock), выработка (`bld.storeMonthly.<r>`), Σ/места | dem |
| cVOBldPalace | Bossbld | palace.ts | (кусок А2) | Governor, Upgrade, радио, tkhg, dem |
| cVOBldHosp | Hosp1–3 | FUN_080ee040, vslot2 0x80ef9a0 | надписи, значки по типу, рождения (`info.birthsPerYear`), полосы здоровья войска и жителей cVOGadgetValueLine (Σ HP / Σ max HP по кастам FUN_080e3ab0) | dem |
| cVOBldWeap | Blacksmith | 0x80f2d00, vslot2 0x80f3720 | полоса здоровья войска, воины по кастам (мечники, копейщики, лучники — подчинённые и одиночки; герои) | dem |
| cVOBldHWeap | Armourer | 0x80f13a0, vslot1 0x80f2040, vslot2 0x80f2be0 | MIB, дни (`bld.daysLeft`), рабов ещё нужно, дерева ещё нужно, дерево провинции, «работает» (vslot62), картинка рецепта w1…w4 | tkhg, dem |
| cVOBldAnimal | Jaguarlair, Lamal | 0x80f3c20, vslot6 0x80f4300, vslot2 0x80f4e60 | Next <каста>, дни, портрет cVOManPic, No_master/No_meat/No_corn, число лам (под MIB) | tkhg, dem |
| cVOBldPyramid | пирамиды | 0x80efe60 | частично: надписи, MIB, портрет, дни; кнопки Ceremony/Sacrifice и число рабов — поля `todo:` | tkhg, emp (ui `bld-men`), dem |
| cVOBldSuper | особые (+0xc8: Mhut*, Oracle, Ring, Vampire, Monsta, Scroll) | 0x80e41e0 | только кнопки базы (без сноса) | tkhg, emp |
| cVOBldScroll, …Monsta, …Men (Tent), …Sacrifice | | | не сделаны ❓ | |

Поля расчётных чисел подпанели (для масок и этапов 7–10) — `bldValueRects(c)`; новый gadget с местом правил — `gadget({ …, value:
'<место>' })` (поле регистрируется само, `ruleField`). Лаборатория: вид `panel-bld` с `bld=<Building.index>`; состояния
`built/panels-bld-schools`, `panels-bld-work`, `panels-bld-construction-hut` (индексы — в описании состояния).

## 3. Команды-заготовки, заведённые этапом
Объявлены слиянием интерфейсов `CommandMap` / `TribeCommands` ядра (`declare module '…/core/command.ts'`) в файле панели;
команды ядра (`build`, `demolish`, `train`, `diplomacy`, `cast`, `timeLock`, `timeUnlock`) — из `core/command.ts`. Имена и
поля — минимум, ❓ (уточнят исполнители). Без исполнителя — событие `unhandled`, `saveGame` не меняется (проверяет каждый тест
столбца «Тест»: щелчок или клавиша → команда в журнале такта).

| Команда | Поля | Кто шлёт (кнопка) | Исполнит | Тест (щелчок → команда в такте) |
|---|---|---|---|---|
| `build` | tribe, province, building (тип), x, y (клетка) | сетка построек: кнопка постройки + щелчок по карте (ближний вид) | этап 7 | `tests/panels-commands.test.ts` «сетка: кнопка постройки + щелчок по карте → build» |
| `demolish` | tribe, province, building (Building.index) | dem.raw → окно cConfirmVO → Yes (Return) | этап 7 | `tests/panels-bld-classes.test.ts` «dem → окно → Return (Yes) → demolish» |
| `leaveBuilding` | tribe, province, building | tkhg.raw (7, 0x1f5; 0xdb) — все выходят | этап 7 | `tests/panels-bld-classes.test.ts` «tkhg → leaveBuilding» |
| `setEducation` | tribe, province, building, caste | радио дворца spy/trader и школ/казарм (0xe0) | этап 7 | `tests/panels-building.test.ts` «buyGovernor, upgradePalace, setEducation» |
| `buyGovernor` | tribe, province, building | дворец: Governor (0xdf) | этап 7 | `tests/panels-building.test.ts` «buyGovernor, upgradePalace, setEducation» |
| `upgradePalace` | tribe, province, building | дворец: Upgrade (0xe7) | этап 7 | `tests/panels-building.test.ts` «buyGovernor, upgradePalace, setEducation» |
| `assignMen` | tribe, province, building, caste, add | cVOBldMIB: −/+ касты (0xc6 + 2k / 0xc7 + 2k) | этап 7 | `tests/panels-buttons.test.ts` «+ касты в cVOBldMIB → assignMen» |
| `menOrder` | tribe, province, men, order: stop / holdpos / promote / demote, code (0x14 / 0x16 / 0x23 / 0x24) | один и группа: stop0, holdpos0, promote0, demote0 | этап 8 (stop, holdpos), 7 (promote, demote) | `tests/panels-man.test.ts` «stop и holdpos шлют команду» |
| `menGroup` | tribe, province, men, group | группа: GROUP (6) / UNGROUP (7) | этап 8 | `tests/panels-buttons.test.ts` «GROUP → menGroup» |
| `leaveSquad` | tribe, province, men | один: UNGROUP (сообщение 8, клавиша U) | этап 8 | `tests/panels-buttons.test.ts` «UNGROUP → leaveSquad» |
| `manPatrol` | tribe, province, men, x, y (клетка людей) | один / группа: patrol0 (0x12 → mouseState 1) + правая по карте (FUN_081e0510, труба 0x18) — этап 16, В1 | этап 17 | `tests/panels-v1.test.ts` «на AppSession (копейщик новой партии)» |
| `formation` | tribe, province, man, formation?, turn? ('j' / 'b'), code (0x2f / 0x31 / 0x32) | строй ведущего: 1…4gomb, j, b | этап 8 | `tests/panels-a5-commands.test.ts` «щелчок по переключателю строя 2» |
| `cast` | tribe, province, spell | заклинания жреца (0x9a + сфера·6 + i → труба 0x20) | этап 9 | `tests/panels-buttons.test.ts` «кнопка заклинания → cast» |
| `ceremony` | tribe, province, building (Building.index) | пирамида: кнопка Ceremony (0x12, 0x1b1; 0xe8) — добавлена этапом 9 | этап 9 | `tests/magic-lab.test.ts` «церемония: кнопка Ceremony доступна → ceremony; жрец верховный, −200 драгоценностей; кнопка пропадает» |
| `sacrifice` | tribe, province, building (Building.index) | пирамида: кнопка Sacrifice (0x12, 0x1cf; 0xe9) — добавлена этапом 9 | этап 9 | `tests/magic-lab.test.ts` «жертва: кнопка Sacrifice на кадре → команда sacrifice; рабы умирают, мана приходит» |
| `dropItem` | tribe, province, man, slot | предметы: рамка предмета (0xeb / 0xec) | этап 9 | `tests/panels-a5-commands.test.ts` «по предмету 1» |
| `itemToggle` | tribe, province, man, slot | окно Character Info: нажатие левой по слоту предмета (cVOOPBitmap 0x5b / 0x5c → cVOCharPanel::Notify 0x80cb0d0, сообщение 3) — добавлена этапом 85 | этап 85 (модуль боя: `combat/pickup.ts` toggleItem) | `tests/feedback-85-charpanel.test.ts` «нажатие левой над слотом — команда itemToggle» |
| `openProvinceInfo` | tribe, province | Province Info открыт (кнопка 5.raw / i; в Realm — клик по своей провинции в режиме Info): догон провинции FUN_0807b7e0 | этап 7 | `tests/panels-commands.test.ts` «Province Info: клавиша i и кнопка 5.raw» |
| `closeProvinceInfo` | tribe, province | Province Info закрыт (OK / Enter / Escape / i) | этап 7 | `tests/panels-commands.test.ts` «Province Info: клавиша i и кнопка 5.raw» |
| `setGovernor` | tribe, province, on | Province Info: кнопка наместника (0x802) | этап 7 | `tests/panels-buttons.test.ts` «кнопка наместника → setGovernor» |
| `jobSlider` | tribe, province, job, value (вес ×100) | Province Info, окно работ наместника: нажатие и ведение бегунка (cVOJobWindow::Notify 0x8084370) — ввод этапа 15 | этап 7 | `tests/economy-job-slider.test.ts` «нажатие и ведение → две команды jobSlider в такте → веса изменились, сумма сохранена, бегунок по состоянию» |
| `jobLock` | tribe, province, jobs[] (работы, которым переключить Job.flag) | Province Info, окно работ: правая кнопка по ползунку (cVOLittleSlider::vslot2 0x8083360 → cVOJobWindow::Notify 0xffff) — этап 16, В1 | этап 7 (экономика) | `tests/panels-v1.test.ts` «правая кнопка: команда jobLock исполнена экономикой» |
| `trashResource` | tribe, province, resource, amount | Province Info: при закрытии — Trash строки работы (± 0x2000 / 0x2001 меняют только окно; FUN_080853f0 → Province_SubResource) | экономика (этап 16, В2) | `tests/panels-info-windows.test.ts` «Trash +/− меняют только окно» |
| `train` | tribe, province, caste, count (квота ± 1) | Province Info: обучение ± (при наместнике и улучшенном дворце) | этап 7 | `tests/panels-buttons.test.ts` «обучение + → train» |
| `setStoreLimit` | tribe, province, limits[6] | Storage Limit: Ok / p / Escape / Return | этап 7 / 10 | `tests/realm-panels.test.ts` «Storage: кнопка 4.raw / p → режим 1» |
| `diplomacy` | tribe, other, action: declareWar / breakAlliance / terminateTradeTreaty / closeBorders | Diplomacy: SureBox Yes | этап 10 / 11 | `tests/realm-panels.test.ts` «Declare War → SureBox → Yes — diplomacy» |
| `diplomacyOffer` | tribe, other, action: requestPeace / openBorders / offerTradeTreaty / offerAlliance / requestAid, jewels | Diplomacy: JewelBox OK | этап 10 / 11 | `tests/realm-panels.test.ts` «Diplomacy: кнопка 1.raw / d» |
| `caravanCargo` | tribe, unit, resource, delta (±1) | торговля Tharm1: ▲▼ ящика груза (0x2000 / 0x2001) | этап 16 (Realm) | `tests/panels-buttons.test.ts` «caravanCargo, caravanDump» |
| `caravanDump` | tribe, unit, resource | торговля Tharm1: «выбросить» (0x6f + i) | этап 10 | `tests/panels-buttons.test.ts` «caravanCargo, caravanDump» |
| `caravanTrade` | tribe, unit, from, to, loadHere[6], loadThere[6], feedHere, feedThere | торговля Tharm2: Exit (деструктор cTradeVOTharm2) | этап 10 | `tests/panels-buttons.test.ts` «Tharm2 Exit → caravanTrade» |
| `unitGo` | tribe, unit, province | Caravan Command Panel (cUnitCMDReq, этап 16): кнопка 1 «Go There And Wait» | этап 10 | `tests/realm-trade-flow.test.ts` «заглушка Realm» |
| `unitTent` | tribe, unit, province | Caravan Command Panel: кнопка 2 «Go There And Enter» | этап 10 | `tests/realm-trade-flow.test.ts` «заглушка Realm» |
| `unitEnter` | tribe, unit, province | Caravan Command Panel: кнопка 4 «Attack» | этап 10 | `tests/realm-trade-flow.test.ts` «заглушка Realm» |
| `provinceEscape` | tribe, province | cVOProvExit → Escape → cConfirmVO Yes (Province_EmulatedEscape 0x81eb0f0) | этап 8 | `tests/windows-exit.test.ts` «Emulate → Yes — команда provinceEmulate» |
| `provinceEmulate` | tribe, province | cVOProvExit → Emulate → cConfirmVO Yes (Province_EmulatedBattle 0x81eb450) | этап 8 | `tests/windows-exit.test.ts` «Emulate → Yes — команда provinceEmulate» |
| `timeLock` | — | окно открылось (Settings, Storage, Info, Diplomacy, торговля, cVOExit) | ядро (этап 5 — есть) | `tests/realm-panels.test.ts` «Settings: кнопка 3.raw и клавиша o; timeLock/timeUnlock» |
| `timeUnlock` | — | окно закрылось (Settings, Storage, торговля, cVOExit) | ядро (этап 5 — есть) | `tests/realm-panels.test.ts` «Settings: кнопка 3.raw и клавиша o; timeLock/timeUnlock» |

Кнопки, которые **не команды**: портрет касты / «−» в блоке значков группы — выделение оболочки (`PanelResult.selection`);
patrol0 — режим мыши (ui `man-patrol`, в порте ничего не делает ❓); emp / 0xea — панель людей постройки (ui `bld-men`, не
сделана ❓); Limit в Province Info провинции — в провинции не подключён ❓ (в Realm открывает Storage Limit); ползунки окна
работ наместника — ввод сделал этап 15 (`app/panels/input.ts` `jobSliderInput`, геометрия `jobKnobAt` / `jobSliderPercent`
в `info-windows.ts`: нажатие и ведение бегунка → команда `jobSlider`, cJobHandler::SetJobKeepSum экономики); замок работы
(+0x11, FUN_080b9020) — нет ❓ (этап 16). Ответ ИИ на предложение Diplomacy (accept/reject)
ждёт события исполнителя (`diplomacyResult { tribe, other, action, accepted }` ❓) — тогда в `app/panels/realm.ts` по событию
поставить `diplomacy.answer = ключ`. Tharm2 (`caravanTrade`) в игре открывает Caravan Command Panel — она не сделана: в порте
режим 2 достижим только адресом лаборатории (`realm-trade&dest=…`) и тестом.

## 4. Места расчётных чисел
Число, которого нет в состоянии, панель берёт из источника по имени места (`PanelValueMap`, `view/panels/values.ts` и
слиянием в файлах панелей). По умолчанию источника нет (`STUB_VALUES`) — место пустое, на кадре эталона — маска ровно на
поле числа (`bldValueRects(c)`, `infoValueRects(c)`).

| Место | Где на экране | Что в оригинале | Наполнит | Объявлено |
|---|---|---|---|---|
| `bld.monthlyProduction` | cVOBldProducer, cVOBldProcessor: «Monthly Production» | выработка постройки за месяц | этап 7 | `values.ts` |
| `bld.inStores` | cVOBldProducer: «In province stores» | запас ресурса постройки в провинции | этап 7 | `values.ts` |
| `bld.buildPercent` | шапка постройки: готовность стройки, % | cBuilding::vslot21 (цена из selap) | этап 7 | `values.ts` |
| `bld.finishIn` | cVOBldConstr: «Finish in N days» | Building_FinishInDays | этап 7 | `values.ts` |
| `bld.need` | cVOBldConstr: «Need N» | needLeft | этап 7 | `values.ts` — элемента нет: needLeft берётся из состояния ✅, место не используется |
| `bld.daysLeft` | дворец, школы, пирамиды, HWeap, Animal: дни до выпуска | School_DaysLeft (у эталона «----») | этап 7 | `values.ts` |
| `province.jewels` | дворец: доступность Governor / Upgrade | FUN_081d45c0(провинция, 6, 1) — драгоценности казны | этап 7 | `values.ts` (без источника кнопки доступны) |
| `bld.pyramid.ceremony` | cVOBldPyramid: кнопка Ceremony — нет / серая (0) / доступна | Pyramid_CanCeremony 0x81ba0d0 | этап 9 | `app/magic-values.ts` (без источника кнопки нет) |
| `bld.pyramid.sacrifice` | cVOBldPyramid: кнопка Sacrifice — есть ли кого принести в жертву | Pyramid_StartSacrifice 0x81b9e40 | этап 9 | `app/magic-values.ts` (без источника кнопки нет) |
| `man.spellNo` | cVOSpellPanel: нажатая (выбранная) кнопка заклинания | cMan+0x1b4 | этап 9 | `app/magic-values.ts` (без источника — кнопка 0) |
| `info.birthsPerYear` | Province Info, госпиталь: «Births per year» | Province_UpdateBirthRate | этап 7 | `values.ts` |
| `info.health.villagers` | Province Info: полоса здоровья мирных | процент (по умолчанию из состояния ✅) | этап 7 / 8 | `values.ts` |
| `info.health.army` | Province Info: полоса здоровья войска | то же | этап 7 / 8 | `values.ts` |
| `info.monthly.0` … `info.monthly.6` | Province Info, таблица работ: «Monthly» строк 0…6 | Province_RatePerPeriod | этап 7 | `values.ts` |
| `info.food.people`, `info.food.lama`, `info.food.jaguar` | Province Info, окно еды: полоса сытости | FoodWindow_RecalcBalance 0x808a560 | этап 7 | `values.ts` |
| `bld.recipe.gold`, `bld.recipe.jade`, `bld.recipe.jewel` | cVOBldProcessor: рецепт ювелирной (и картинка w1…w4 по нему) | JewelRecipe | этап 7 | `province/bld-work.ts` |
| `bld.storeMonthly.0` … `bld.storeMonthly.5` | cVOBldStore: выработка за месяц по ресурсу | Province_RatePerPeriod | этап 7 | `province/bld-work.ts` |

Параметры selap панели берут не через места, а из `PanelCtx.params` (места в постройке `<ТИП>_ROOM_FOR_PEOPLE`, цены дворца,
пределы полос) — модуль параметров.

## 5. Как этапам 7–10 добавить на панель строку / число / кнопку и команду
Пример ниже выполняет тест `tests/panels-buttons.test.ts` «out/panels.md «как добавить»» — как написан.

1. **Число, которого нет в состоянии.** Место уже есть (§4) — дать **источник**: функцию от `PanelCtx` (читает `c.state`,
   `c.province`, `c.ui`). Правила остаются в модуле этапа, вид их не импортирует; подключает приложение:
   ```ts
   // port/src/app/session.ts (или свой файл в app/, который подключает session):
   import { monthlyProduction } from '../economy/index.ts';
   app.panelValues = { ...app.panelValues, 'bld.monthlyProduction': c => monthlyProduction(c.state, c.province, c.ui.selectedBuilding!) };
   ```
   Нового места нет — объявить имя слиянием интерфейсов и поставить элемент `value` (п. 2):
   ```ts
   declare module '../view/panels/values.ts' { interface PanelValueMap { 'bld.upkeep': true } }
   ```
2. **Строка / кнопка на панели** — `extendPanel`: новая панель = старая + ваши элементы поверх (координаты — из кода вида
   оригинала, с адресом в комментарии и пометкой «число: причина» — иначе падает сторож чисел `balance-constants.test.ts`):
   ```ts
   import { extendPanel } from '../view/panels/index.ts';
   app.panels = { ...app.panels, bld: extendPanel(app.panels.bld, () => [
     { kind: 'value', name: 'bld.upkeep', x: 0x3a, y: 0x1a4, font: 'data/fonts/small_black.mft' }, // число: cVOBldX ctor (0x3a, 0x1a4)
     { kind: 'button', id: 'bld-trash', x: 0x57, y: 0x1f5, img: 'data/panel/bldstat/4all/emp.raw', pressedImg: 'data/panel/bldstat/4all/empb.raw',
       msg: 0xd9, command: c => ({ type: 'setJob', tribe: c.tribe, province: c.province, job: 0, value: 0 }) }, // число: FUN_080e3ab0 (0x57, 0x1f5)
   ]) };
   ```
   Панели провинции — `app.panels` (`men`, `build`, `bld`; ввод берёт их же); Province Info — `INFO_PANEL`; окна Realm —
   файл в `view/panels/realm/`, место в стеке `realmPanelStack` и ветка в `realmTopButton`/`firedUi` (`app/panels/realm.ts`).
3. **Своя команда** — объявить в своём модуле (`declare module '../core/command.ts' { interface CommandMap { … } }`, как в
   `stages/5-core/out/seams.md`), вернуть её из `command` кнопки, исполнить в своём модуле в такте. Тест: щелчок → команда в
   журнале такта, `saveGame` без исполнителя не меняется (образец — `tests/panels-buttons.test.ts`). Поля заготовок §3 можно
   менять: их потребитель — только тесты этапа 14 и исполнитель.
4. **Кадр**: снять маску того, что теперь рисуется, в тесте кадров панели (`panels-frames`, `panels-bld-frames`,
   `panels-a5-frames`, `realm-panels-frames`) и записать остаток.
5. **Настройки** (`settings` — не правила игры): пишет приложение (`Action { type: 'settings' }` → `GameState.settings`;
   OK — ещё `save.game.settings51` и файл `.gamesettings` в хранилище; при загрузке/новой партии читается оттуда). Где влияет
   скорость сообщений (+0x40 таблицы) — этапу, который делает письма/сообщения (❓ не разобрано).
6. **Миссии (этап 12)**: часть hostilesPresent про миссии (провинция 0x2b с невыполненной миссией, MissionList_AnyKeepsBattle) и
   «Emulate серая, пока миссии не выполнены» — в сохранении ядра списка миссий провинции (+0x40aa4) нет; место —
   `view/panels/province/hostiles.ts`. **Магия (этап 9)**: тип цели заклинания жреца — `PointerCtx.spellTarget` (`app/panels/cursors.ts`).
