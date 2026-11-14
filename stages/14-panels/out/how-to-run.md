# Этап 14 — как запустить и посмотреть панели и окна

Всё — из `port/`. Установка и файлы игры — [`stages/5-core/out/how-to-run.md`](../../5-core/out/how-to-run.md) (`npm ci`;
каталог игры эталона находится сам, иначе `THEO_GAME_DIR`). Кадры эталона для тестов — общий
`~/workspace/theocracy/work/14-panels/` (иначе `THEO_WORK`). Перечень панелей — [panels.md](panels.md).

## 1. Запустить
```sh
PORT=5183 npm run dev
```
- **Игра:** <http://localhost:5183/play.html>. **Лаборатория:** <http://localhost:5183/> (адреса — раздел 3).
- Правила не считаются (заглушки модулей): кнопки действий шлют команды ядра, исполнителя нет — партия не меняется.
  Журнал команд в консоли страницы: `__theo.log()`; состояние оболочки (какая панель открыта) — `__theo.shell()`.

## 2. Что нажать в игре
Меню → **Prophecy** → Ok (Enter) → провинция 25, ближний вид.

| Где | Что нажать | Что будет |
|---|---|---|
| провинция | **пробел** / кнопка sp (справа на верхней полосе) | боковая панель показать / скрыть |
| провинция | **b** / кнопка build (≈ 370, 13) | сетка построек 3×7 (боковая открывается сама); «Pyramids» — страница пирамид; ещё раз b — панель людей |
| провинция | кнопка постройки в сетке, затем щелчок по карте | команда `build` |
| провинция | щелчок по храму (дворец, ≈ 320, 282) | панель постройки = панель обучения дворца: Governor, Upgrade, радио spy/trader, −/+ касты |
| панель постройки | кнопка с огнём внизу (dem) | окно «снести?»: Yes (Enter) — команда `demolish`, No (Escape) — закрыть |
| провинция | рамка левой кнопкой вокруг своих | рамка выделения (пока кнопка нажата), затем панель группы: блок значков каст, GROUP, полосы HP/ST/XP |
| провинция | щелчок по одному своему | панель одного человека (имя, портрет, 5 полос, stop/holdpos/patrol, повысить/понизить) |
| провинция | **i** / кнопка 5.raw (≈ 252, 13) | Province Info (списки людей и построек, здоровье, рождаемость, работы, обучение, еда, склады); закрыть — OK, Enter, Escape, i |
| провинция | **Escape** / кнопка map.raw (≈ 93, 13) | без чужих — сразу Realm; с чужими — окно «Gods do not favour you…» (Escape / Emulate / Cancel) |
| Realm | **o** / кнопка 3.raw | Game Settings; OK / o / Escape / Return — записать и закрыть |
| Realm | **p** / кнопка 4.raw, затем щелчок по своей провинции | Storage Limit (▲▼ лимитов); Ok — команда `setStoreLimit` |
| Realm | **i** / кнопка 5.raw, затем щелчок по провинции | своя — Province Info (кнопка Limit — Storage Limit поверх); чужая — ничего (время стоит) |
| Realm | **d** / кнопка 1.raw | Diplomacy: щелчок по державе → кнопки действий → SureBox / JewelBox; Close / d |
| Realm | **Escape** / кнопка Exit | окно выхода: Yes (Enter) — меню, No (Escape) — назад |
| Realm | диск (F5) → слот | окно имени: строка ввода (←/→, Home/End, BackSpace, Delete, Insert, буквы) |
| меню | Exit | окно «выйти?»: Yes / No / Escape закрывают (выхода из браузера нет) |

**Чего в новой партии нет** (своих отрядов в Realm, построек других классов, жрецов, отрядов с ведущим, наместника) — смотреть
в лаборатории (раздел 3). Торговлю можно открыть и в игре: в консоли страницы, в Realm, положить в партию свой отряд, как
делает e2e `tests/e2e/panels-realm.spec.ts`, и щёлкнуть по нему дважды.

## 3. Лаборатория
Адрес: `/?view=<вид>&state=<состояние>&…`. Каждый вид — на любом состоянии каталога, на заглушках модулей.

| Вид | Параметры адреса | Примеры |
|---|---|---|
| `panel-side` | как у вида `province`: `prov`, `v`, `x`, `y`, `px`, `py` | `/?view=panel-side&state=init` |
| `panel-build` | + `page=1` — пирамиды | `/?view=panel-build&state=built/panels-all-enabled&page=1`; `state=built/panels-none-enabled` |
| `panel-bld` | + `bld=<Building.index>` (нет — дворец или первая своя) | `/?view=panel-bld&state=init`; `state=built/panels-bld-schools&bld=478`; `state=built/panels-bld-work&bld=478` … `484`; `state=built/panels-bld-construction-hut&bld=478`; `state=built/panels-construction` |
| `panel-men` | + `men=<i,i,…>` (нет — до 12 своих) | `/?view=panel-men&state=built/panels-wounded`; `state=oracle/s6-year@X` |
| `panel-man` | + `men=<i>` (нет — первый свой боец) | `/?view=panel-man&state=built/panels-man-squads&men=768`; `state=built/panels-man-priests` |
| `panel-info` | — | `/?view=panel-info&state=oracle/s6-year@X`; `state=built/panels-info-governor` |
| `realm-settings` | `px`, `py` — курсор | `/?view=realm-settings&state=built/realm-settings` |
| `realm-storage` | `prov`; `mode=1` — режим выбора | `/?view=realm-storage&state=built/realm-storage-limits`; `&mode=1` |
| `realm-info` | `prov`; `open=1` — Province Info, `limit=1` — Storage поверх | `/?view=realm-info&state=init&open=1&limit=1` |
| `realm-diplomacy` | `sel=<держава>`, `dialog=<действие>`, `jewels=` | `/?view=realm-diplomacy&state=built/realm-relations&sel=1`; `state=built/realm-war`; `state=built/realm-no-contact` |
| `realm-trade` | `unit=<индекс>`, `dest=<провинция>` (Tharm2) | `/?view=realm-trade&state=built/realm-caravan`; `&dest=25` |
| `win-exit-realm` | — | `/?view=win-exit-realm&state=oracle/s3-built@X` |
| `win-exit-prov` | `prov`; `confirm=escape\|emulate`; `off=1` | `/?view=win-exit-prov&state=built/prov-hostiles&confirm=emulate`; `state=built/prov-hostiles-tribe6` |
| `win-exit-menu` | — | `/?view=win-exit-menu&state=init` |
| `win-editrow` | `text`, `pos`, `first`, `ins=0`, `pulse` | `/?view=win-editrow&state=init&text=Panels%2014&pos=3` |
| `win-cursor` | `sel=<Man.index,…>`, `px`, `py`, `mouse=2\|3` | `/?view=win-cursor&state=init&px=400&py=300` |

### Свои состояния каталога (21, собраны кодом — `port/states/built/`)
| Состояние | Что в нём | Смотреть |
|---|---|---|
| `built/panels-all-enabled` | все постройки разрешены — все рамки сетки заняты | `panel-build` (`page=1`) |
| `built/panels-none-enabled` | ни одна постройка не разрешена | `panel-build` |
| `built/panels-side-open` | боковая панель открыта при входе (`panelToggle`) | `panel-side` |
| `built/panels-construction` | храм — стройка | `panel-bld` |
| `built/panels-many-lumberyards` | ещё 5 лесопилок | `panel-build`, `panel-info` |
| `built/panels-wounded` | свои ранены и устали — полосы группы на половину | `panel-men` |
| `built/panels-bld-schools` | School3, Barracka1 (478, 479) | `panel-bld` |
| `built/panels-bld-work` | Goldsmith1, Store2, Blacksmith, Armourer, Hosp1, Lamal, Mhut1 (478…484) | `panel-bld` |
| `built/panels-bld-construction-hut` | стройка лесопилки (478) | `panel-bld` |
| `built/panels-man-priests` | жрецы пяти сфер (первый — верховный) | `panel-man` |
| `built/panels-man-squads` | герой 768 с лучниками, погонщик с ламами | `panel-man`, `panel-men` |
| `built/panels-info-governor` | наместник включён, работы 20…80 % | `panel-info` |
| `built/realm-storage-limits` | лимиты 0, 7, 250, 1000, 12345, 99999 | `realm-storage` |
| `built/realm-relations` | державы 1…5 с отношениями война…союз | `realm-diplomacy` |
| `built/realm-allied` | союз с Axocopan | `realm-diplomacy` |
| `built/realm-war` | война с Axocopan и Huatepec | `realm-diplomacy` |
| `built/realm-no-contact` | ни одной известной державы | `realm-diplomacy` |
| `built/realm-caravan` | свой отряд у Halls of Freedom | `realm-trade` |
| `built/realm-settings` | свои настройки игрока | `realm-settings` |
| `built/prov-hostiles` | 10 чужих в провинции 25 | `win-exit-prov` |
| `built/prov-hostiles-tribe6` | 3 человека племени 6 (Emulate серая) | `win-exit-prov` |

## 4. Не сделано (подробно — [assumptions.md](assumptions.md), «Не сделано»)
Подпанели Scroll, Monsta, Men (Tent), Sacrifice и кнопки пирамид; панель людей постройки (emp); Tharm1/2 торговли кадрами не
сверены, Caravan Command Panel и список отрядов не сделаны; замок работы окна работ наместника (ввод ползунков сделан этапом 15);
окно подтверждения
«понизить»; patrol (режим мыши); Limit в Province Info провинции.

## 5. Проверки
```sh
npm run check                         # типы, границы импортов, юнит, кадры против эталона (по записям), покрытие ≥ 90 %
E2E_PORT=5220 npx playwright test --project=dev tests/e2e/panels-province.spec.ts tests/e2e/panels-realm.spec.ts tests/e2e/windows.spec.ts
npm run check:full                    # то же с живым эталоном (этапу 14 своих тестов живого эталона не нужно)
```
Тесты этапа: `panels-*.test.ts`, `realm-panels*.test.ts`, `realm-trade.test.ts`, `windows-*.test.ts`; сторожа документов —
`panels-doc.test.ts` (panels.md ↔ код), `panels-manifests.test.ts` (манифесты кадров ↔ work/), `assumptions.test.ts` (❓ в коде).
Тесты кадров пропускаются (`skip`), если в `work/14-panels/` нет кадров (`it.runIf`) — сначала пересоздать или указать `THEO_WORK`.
Пересъёмка кадров — [scenarios.md](scenarios.md), «Как пересоздать».
