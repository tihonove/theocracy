# Этап 14 — панели оболочки: перечень и как их дополнять

Код: `port/src/view/panels/` (каркас и панели — слой «вид»), ввод и подключение — `port/src/app/panels.ts`,
`app/shell.ts`, `app/session.ts`. Пометки: ✅ сверено с кадром эталона, 📖 по коду, ❓ своё/не сверено.
Кадры и остатки — [scenarios.md](scenarios.md), допущения — [assumptions.md](assumptions.md).

## 1. Каркас (`view/panels/panel.ts`)
Панель оригинала — дерево `cVObject` (у ребёнка прямоугольник относительно родителя, `vslot1` рисует, `Notify` получает
сообщение кнопки). В порте панель — **данные**: место на экране и список элементов в порядке отрисовки.

```ts
interface Panel { id: string; rect: Rect; source: string /* адрес в оригинале */; elements(c: PanelCtx): Element[] }
// Element: image (mode copy|key|…, clip) | fill (rgb) | text (font, align) | value (место расчётного числа)
//          | button (img/pressedImg, msg, hotkey, extraHotkeys, toggle, label, command, ui, disabled) | custom (своя отрисовка)
paintPanel(frame, panel, ctx)          // нарисовать
panelRegions(panel, ctx)               // кнопки для ввода (прямоугольник = размер картинки)
panelAction(panel, ctx, id)            // что делает кнопка: { command, ui, toggle }
extendPanel(panel, c => [...])         // новая панель = старая + свои элементы (поверх)
```
`PanelCtx` = состояние партии (только чтение), номер провинции, племя игрока, ресурсы, источники расчётных чисел
(`values`), состояние интерфейса (`ui`: выделение, нажатые переключатели, страница). Панель **ничего не исполняет**:
кнопка возвращает команду ядра (`Command`), её отправляет приложение (`Action { type: 'command' }` → `runner.send`), исполняет
модуль аспекта в такте (заглушка отвечает событием `unhandled`).

## 2. Панели провинции (куски А, А2)

| Панель | Чем открывается (как в оригинале) | Источник раскладки | Тест | Кадр эталона |
|---|---|---|---|---|
| боковая панель (фон, выбор ребёнка) | кнопка sp (0x26f, 0; сообщение 0xc0) / **пробел**; при входе — `Province.panelToggle` | cVOSidePanel 0x80fcbb0, vslot2 0x80fd1e0; FUN_080bf160 | `panels-frames` «side» | ✅ 3 состояния, 100 % |
| **постройки, сетка 3×7** + страница пирамид | кнопка build (0x168, 3; 0xb8) / **b** | BuildPanel_Create 0x80d6f20, FUN_080dcf10, cVOBuildings::Notify 0x80da9e0, cVOBuildingFrame::vslot1 0x80de6f0; таблицы — `src/panel_tables.py` | `panels-build`, `panels-frames` «build-pyr» | ✅ 6 + 3 состояния, 100 % |
| выделенная постройка (cVOBldPanel): шапка, счётчики, подпанель класса | щелчок по своей постройке (скрытая боковая открывается) | cVOBldPanel 0x80f85e0, FUN_080f9120 (выбор подпанели — `BLD_CLASSES`), cVOBuildingInfo 0x80c2650 / vslot1 0x80c3a00 / vslot2 0x80c34d0, FUN_080c2ea0, cVOLittleManCounter::vslot1 0x80c2330, FUN_080e3ab0 | `panels-frames` «bld», `panels-building` | ✅ 3 состояния (храм), маска — число дней |
| **дворец = панель обучения** (cVOBldPalace; учит разведчика/торговца) | то же, по дворцу (Bossbld) | cVOBldPalace 0x80ecb10 / vslot6 0x80ed640 / vslot1 0x80edb40 / Notify 0x80edee0, cVOBldMIB 0x80e0b00 / vslot1 0x80e1020 / FUN_080e16f0, cVOBldManPic 0x80e0740, cVOGadgetNumber::vslot1 0x81708b0, cVORadioB 0x82d0530 | `panels-frames` «bld», `panels-building` | ✅ 3 состояния |
| группа людей (2+ выделено) | рамка левой кнопкой | cVOManPanel 0x80cfde0 / vslot2 0x80c18a0, FUN_080cdb10, cVOSelectedMen::vslot1 0x80cf7b0 (kker2), cVOManBar FUN_080cbc40 / FUN_080cd200 / FUN_080cb910, cVOManIcon 0x80d5ea0, cVOManPic::Paint 0x80d6450, cVOManNumber, SelectedMen_CanFormSquad 0x81c4930, FUN_081c4bb0, cVOSelectedSumLine::Paint 0x80d4e00, cVOMotePanel 0x80c77f0, FUN_080c6dc0 — `province/men.ts` | `panels-frames` «men», `panels-group` | ✅ 2 состояния 100 % (с GROUP); s6-year — GROUP ❓ |
| **один человек** (cVOSelectedMan) | щелчок по своему (или рамка вокруг одного) | FUN_080c7f40, vslot6 0x80c9050, cVOManInfo 0x80c5a10 / FUN_080c6080 / vslot1 0x80c6980, cVOManValue::Paint 0x80c47e0, cVOManPicOb::Paint 0x80d6a60, cVOMotePanel, FUN_080c6dc0; касты — `MAN_CLASSES` (vtable cMan_<Класс>) | `panels-frames` «man», «side-after», `panels-man` | ✅ 3 состояния, 100 % |
| доп. панели одного (кусок А5) | то же: по человеку (vslot6 0x80c9050) | `province/man-extra.ts`: UNGROUP одного (0xd, 0xad; сообщение 8, клавиша U), строй cVOFormationPanel FUN_080de8d0 / FUN_080df830 / Notify 0x80df470 (fker, j/b, 1…4gomb), заклинания cVOSpellPanel FUN_080d0060 / SpellPanel_Build 0x80d14c0 / Notify 0x80d1c80 (vker, <сфера>1…6), предметы cVOMagicItemPanel FUN_080d2430 / vslot2 0x80d2a20 / cVOMagicItemButton::Paint 0x80d1e20 (mibor, mitem/small), лама cVOLamaPanel2 0x80d3460 / FUN_080d3e20, погонщик cVOLamaDriverPanel 0x80d3fc0 / FUN_080d4a00 / FUN_080d4980 | `panels-a5-frames`, `panels-a5-commands` | ✅ a5-new 100 %; a5-s6-year — см. scenarios.md |
| **Province Info** (экран 800×600) | кнопка **5.raw** (0xf2, 3; 0xb9) / **i**; закрыть — OK / Enter / Escape / i | FUN_0807b7e0, cVOHeader 0x8086a20, FUN_0808c640, FUN_0808c020, cVOScrollArea::vslot1 0x808c3a0, cVOScrollItem::vslot1 0x808b850, cVONumberWindow::vslot1 0x8080000, FUN_0807f6c0, FUN_0807f4a0, cVOSlider::vslot1 0x82cef60, cVODragBox::Paint, FUN_082cf1b0; окна — `province/info-windows.ts`: здоровье FUN_08086cc0 (cVOSum, cVOSumLine 0x8086aa0), cVOBirthPanel 0x8086610, cVOStatisticPanel 0x8084860 / cVOStatisticWindow 0x80819c0 / FUN_08085480 (cJob 0x80b8830, 0x80b88a0, 0x80b8900), cVOValueBox FUN_08080160, cVOEducation 0x8080f70 / cVOEducationBox 0x8080db0 / FUN_08081380, cVOFoodWindow3 0x808a140 / FUN_08089b20 / cVOFoodLine::Paint 0x80893d0 / FoodWindow_RecalcBalance, cVOStorePanel 0x8085bd0, cVOGovernorEnabler (0x2d, 0xf7), Province_HasGovernor; окно работ наместника cVOJobWindow 0x80833f0 / FUN_08084180 / Notify 0x8084370, cVOLittleSlider::vslot1 0x8083090 (А5) | `panels-frames` «info», «info-button», `panels-info`, `panels-info-windows` | ✅ 3 состояния, 100 % вне полей чисел правил (Births, Monthly, еда) |

**Подпанели классов постройки** (кусок А4, `province/bld-*.ts`; выбор — `subPanelsOf`, FUN_080f9120 по слотам vtable
`BLD_CLASSES`; кнопки базы — `bld-common.ts`, по vslot6 каждой подпанели). Тесты: `panels-bld-classes` (выбор, кнопки,
радио, команды), `panels-bld-frames` (кадры, наборы `tests/lib/bld-sets.ts`), `panels-bld-targets` (точки щелчков).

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
`built/panels-bld-schools`, `panels-bld-work`, `panels-bld-construction-hut` (индексы — в описании).

**Таблицы из кода оригинала** — `src/panel_tables.py` → `province/tables.gen.ts` (руками не править): кнопки сетки, значки и
имена построек, `MAN_CLASSES` (слоты vtable cMan_<Класс>), `BLD_CLASSES` (слоты vtable cBld_<Тип>, ресурс, ключ мест),
`CASTE_ICONS`, `MIB_SLOTS`/`MASTER_BY_RESOURCE`/`DATA_CAPS` (байты .data исполняемого файла), `INFO_MAN_SLOT`, `SCHOOL_CASTE_TEXT`.

**Исправлено у этапа 6** (`view/province/panel.ts`): кнопка 5.raw (0xf2) — Province Info (0xb9), map.raw (0x53) — выход в
Realm (0xbb); было наоборот. Подтверждено: кадр `info-button` (щелчок 253,14) = кадр `info` (клавиша i) ✅.

Province Info для Realm (кнопка Info → клик по провинции) — **та же** панель `INFO_PANEL` (тот же построитель): нужна только
`PanelCtx` с номером провинции.

## 3. Команды панелей (заготовки ядра; поля уточнят этапы 7–11)
| Где | Что | Команда |
|---|---|---|
| сетка построек | кнопка постройки (переключатель) + щелчок по карте (ближний вид) | `build { tribe, province, building: тип, x, y: клетка }` |
| панель постройки | dem.raw (0x2f, 0x1f5; сообщение 0xc3) → окно cConfirmVO «BLDTEXT_DemConfirm» (по центру) → Yes | `demolish { tribe, province, building: Building.index }` (кнопка: ui `confirm:demolish` + command; окно — `WindowsState.confirm`, `app/panels/windows.ts`) |
| Province Info | открыть / закрыть | `openProvinceInfo { tribe, province }` / `closeProvinceInfo { tribe, province }` — объявлены в `app/panels.ts` (догон провинции FUN_0807b7e0 — правила этапа 7) ❓ имена |
| один / группа | stop0 (8, 0x172; 0x10, клавиша 0x1e), holdpos0 (0x28; 0x11, 0x13), повысить promote0 (0x17, 0x85+6; 0xd), понизить demote0 (0x67; 0xe) | `menOrder { tribe, province, men, order: 'stop'\|'holdpos'\|'promote'\|'demote', code }` (код трубы cProvince 0x14/0x16/0x23/0x24) — `province/man.ts`; patrol0 — ui `man-patrol` (режим мыши) ❓ |
| дворец | радио spy/trader (0xe0) | `setEducation { tribe, province, building, caste: 0x1f\|0x20 }` — `province/palace.ts` |
| панель постройки | tkhg.raw (7, 0x1f5; 0xdb) — все выходят | `leaveBuilding { tribe, province, building }` — `province/bld-common.ts` ❓ имя |
| школа / казарма | радио 0xe0 | `setEducation { …, caste }` — `province/bld-school.ts` |
| дворец | Governor (0xdf) / Upgrade (0xe7) | `buyGovernor` / `upgradePalace { tribe, province, building }` |
| люди в постройке (cVOBldMIB) | −/+ касты (0xc6 + 2k / 0xc7 + 2k) | `assignMen { tribe, province, building, caste, add }` |
| группа | GROUP (6) / UNGROUP (7) — cProvince vtable+0x6c / +0x70 | `menGroup { tribe, province, men, group }` — `province/men.ts` |
| группа, блок значков | портрет (0x14 + каста) / «−» (0x45 + каста) | не команда: выделение оболочки (`PanelResult.selection`, ui `men-only:<каста>` / `men-drop:<каста>`) |
| один, UNGROUP | сообщение 8 (клавиша U): член отряда — сам; лидер — каждый подчинённый (труба 0x2c) | `leaveSquad { tribe, province, men }` — `province/man-extra.ts` |
| строй ведущего | 1…4gomb (9…0xc → труба 0x2f, строй 0…3), j / b (4 / 5 → 0x31 / 0x32) | `formation { tribe, province, man, formation? , turn?, code }` |
| заклинания жреца | кнопка заклинания (0x9a + сфера·6 + i → труба 0x20) | `cast { tribe, province, spell }` (команда ядра) |
| предметы | рамка предмета (0xeb / 0xec — бросить, FUN_080a83b0 напрямую, без трубы) | `dropItem { tribe, province, man, slot }` |
| окно работ наместника | ползунок работы (0x400 + k → cJobHandler::SetJobKeepSum; щелчок без сдвига — замок, FUN_080b9020) | не сделано: ползунки рисуются, ввод ползунка — ❓ (место — `jobWindowElements`, info-windows.ts) |
| Province Info | наместник (0x802) | `setGovernor { tribe, province, on }` — `province/info-windows.ts` |
| Province Info | Trash ± строки работы (0x2000 / 0x2001) | `trashResource { tribe, province, resource, delta }` |
| Province Info | обучение ± (при наместнике) | `train { tribe, province, caste, count: квота ± 1 }` (команда ядра) |

## 4. Как этапам 7–10 добавить на панель строку / число / кнопку и команду
1. **Число, которого нет в состоянии** (выработка, «Finish in», рождаемость): на панели уже есть **место** — элемент
   `value` с именем (`PanelValueMap` в `view/panels/values.ts`: `bld.monthlyProduction`, `bld.inStores`, `bld.buildPercent`,
   `bld.finishIn`, `bld.need`, `bld.daysLeft`, `bld.recipe.*`, `bld.storeMonthly.<r>`, `province.jewels`, `info.birthsPerYear`, `info.health.*`, `info.monthly.0…6`,
   `info.food.people|lama|jaguar`; поля этих чисел на экране Province Info — `infoValueRects(c)`). Параметры selap
   панели берут из `PanelCtx.params` (мест в постройке `<ТИП>_ROOM_FOR_PEOPLE`, цены дворца). Этап даёт **источник** — функцию от `PanelCtx`
   (читает `c.state`, `c.province`); правила остаются в модуле этапа, вид их не импортирует:
   ```ts
   // port/src/app/session.ts (или свой файл в app/, который подключает session):
   import { monthlyProduction } from '../economy/index.ts';
   app.panelValues = { ...app.panelValues, 'bld.monthlyProduction': c => monthlyProduction(c.state, c.province, c.ui.selectedBuilding!) };
   ```
   Нового места нет — объявить имя слиянием интерфейсов и поставить элемент (п. 2):
   ```ts
   declare module '../view/panels/values.ts' { interface PanelValueMap { 'bld.upkeep': true } }
   ```
2. **Строка / кнопка на панели**: `extendPanel` — новая панель с вашими элементами поверх (координаты — из кода вида
   оригинала, с адресом в комментарии и пометкой «число: причина» — иначе падает сторож чисел):
   ```ts
   import { extendPanel } from '../view/panels/index.ts';
   app.panels = { ...app.panels, bld: extendPanel(app.panels.bld, c => [
     { kind: 'value', name: 'bld.upkeep', x: 0x3a, y: 0x1a4, font: 'data/fonts/small_black.mft' }, // число: cVOBldX ctor (0x3a, 0x1a4)
     { kind: 'button', id: 'bld-trash', x: 0x57, y: 0x1f5, img: 'data/panel/bldstat/4all/emp.raw', pressedImg: 'data/panel/bldstat/4all/empb.raw',
       msg: 0xd9, command: c => ({ type: 'setJob', tribe: c.tribe, province: c.province, job: 0, value: 0 }) }, // число: FUN_080e3ab0 (0x57, 0x1f5)
   ]) };
   ```
3. **Своя команда**: объявить в своём модуле (`declare module '../core/command.ts' { interface CommandMap { … } }`, как в
   `stages/5-core/out/seams.md`), вернуть её из `command` кнопки. Тест: щелчок → команда в журнале такта
   (`tests/panels-commands.test.ts` — образец), `saveGame` без исполнителя не меняется.
4. Кадр: добавить случай в `tests/panels-frames.test.ts` (снять маску того, что теперь рисуется) и записать остаток.
