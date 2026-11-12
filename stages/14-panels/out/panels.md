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

## 2. Панели провинции (кусок А)

| Панель | Чем открывается (как в оригинале) | Источник раскладки | Тест | Кадр эталона |
|---|---|---|---|---|
| боковая панель (фон, выбор ребёнка) | кнопка sp (0x26f, 0; сообщение 0xc0) / **пробел**; при входе — `Province.panelToggle` | cVOSidePanel 0x80fcbb0, vslot2 0x80fd1e0; FUN_080bf160 | `panels-frames` «side» | ✅ 3 состояния, 100 % |
| **постройки, сетка 3×7** + страница пирамид | кнопка build (0x168, 3; 0xb8) / **b** | BuildPanel_Create 0x80d6f20, FUN_080dcf10, cVOBuildings::Notify 0x80da9e0, cVOBuildingFrame::vslot1 0x80de6f0; таблицы — `src/panel_tables.py` | `panels-build`, `panels-frames` «build-pyr» | ✅ 6 + 3 состояния, 100 % |
| выделенная постройка (cVOBldPanel) | щелчок по своей постройке (скрытая боковая открывается) | cVOBldPanel 0x80f85e0, cVOBuildingInfo 0x80c2650 / vslot1 0x80c3a00, FUN_080e3ab0 | `panels-frames` «bld» | ✅ шапка 3 состояния; подпанель класса — маска ❓ |
| группа людей (2+ выделено) | рамка левой кнопкой | cVOManPanel 0x80cfde0 / vslot2 0x80c18a0, FUN_080cdb10, cVOSelectedSumLine::Paint 0x80d4e00 | `panels-frames` «men» | ✅ подписи и полосы HP/ST/XP; блок значков — маска ❓ |
| один человек (cVOSelectedMan) | щелчок по своему | FUN_080c7f40 | `panels-frames` «side-after» | ❓ не сделана (маска) |
| **Province Info** (экран 800×600) | кнопка **5.raw** (0xf2, 3; 0xb9) / **i**; закрыть — OK / Enter / Escape / i | FUN_0807b7e0, cVOHeader 0x8086a20, FUN_0808c640, cVOScrollArea::vslot1 0x808c3a0, cVOScrollItem::vslot1 0x808b850, FUN_0807f6c0 | `panels-frames` «info», «info-button» | ✅ фон, заголовок, кнопки, список построек; остаток 3429 (полоса прокрутки), окна ниже — маска ❓ |

**Исправлено у этапа 6** (`view/province/panel.ts`): кнопка 5.raw (0xf2) — Province Info (0xb9), map.raw (0x53) — выход в
Realm (0xbb); было наоборот. Подтверждено: кадр `info-button` (щелчок 253,14) = кадр `info` (клавиша i) ✅.

Province Info для Realm (кнопка Info → клик по провинции) — **та же** панель `INFO_PANEL` (тот же построитель): нужна только
`PanelCtx` с номером провинции.

## 3. Команды панелей (заготовки ядра; поля уточнят этапы 7–11)
| Где | Что | Команда |
|---|---|---|
| сетка построек | кнопка постройки (переключатель) + щелчок по карте (ближний вид) | `build { tribe, province, building: тип, x, y: клетка }` |
| панель постройки | dem.raw (0x2f, 0x1f5; сообщение 0xc3) | `demolish { tribe, province, building: Building.index }` |
| Province Info | открыть / закрыть | `openProvinceInfo { tribe, province }` / `closeProvinceInfo { tribe, province }` — объявлены в `app/panels.ts` (догон провинции FUN_0807b7e0 — правила этапа 7) ❓ имена |

## 4. Как этапам 7–10 добавить на панель строку / число / кнопку и команду
1. **Число, которого нет в состоянии** (выработка, «Finish in», рождаемость): на панели уже есть **место** — элемент
   `value` с именем (`PanelValueMap` в `view/panels/values.ts`: `bld.monthlyProduction`, `bld.inStores`, `bld.buildPercent`,
   `bld.finishIn`, `bld.need`, `info.birthsPerYear`, `info.health.*`). Этап даёт **источник** — функцию от `PanelCtx`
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
