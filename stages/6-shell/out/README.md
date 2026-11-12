# Этап 6 — оболочка: экраны и ввод. Критерии → чем проверяется

Запуск и адреса — [how-to-run.md](how-to-run.md); сценарии против эталона с числами — [scenarios.md](scenarios.md);
раскладка экранов → источник → тест — [layout.md](layout.md); допущения — [assumptions.md](assumptions.md); манифесты
записей эталона — [manifest-frames.sha256](manifest-frames.sha256) (PNG), [manifest-port-saves.sha256](manifest-port-saves.sha256)
(P.tsg, P.json, gamesettings), [manifest-port-saves-body.sha256](manifest-port-saves-body.sha256) (Q.tsg эталона — байты с 0x40);
`run.json` и `game.log` от прогона к прогону другие — сверяются только по наличию ([how-to-run.md](how-to-run.md), раздел 6),
поэтому `check:full` манифестов не меняет.
Все команды — из `port/`.

## Последний полный прогон (2026-11-12, ветка `stage/6-shell`, после правок захода 1)
Прогоны подряд, по одному: `check` → `check:full` → снова `check`; после `check:full` `git status` чистый — манифесты
пересъёмкой не меняются.
| Команда | Результат |
|---|---|
| `npm run check` | 45 файлов, **549 тестов — все зелёные**; покрытие строк: `src/app` 99,36 %, `src/view` 97,55 %, `src/view/province` 99,49 %, `src/view/realm` 100 %, `src/view/saveload` 100 %, `src/input` 100 %, `src/view/node` 100 % (порог 90 % на каждом) |
| `npm run check:full` | 48 файлов, **554 теста — все зелёные** (201 с; плюс `tests/full/`: живой эталон этапов 5 и 6). Сохранения порта пересняты эталоном заново (`work/6-shell/port-saves`, кадры `port-save-*`): 3 загруженные партии — Loading OK, кадр Realm 480 000 / 480 000, пересохранение 0 байт отличий (с 0x40); новая партия — Loading OK и заставка кампании. Манифесты после пересъёмки те же |
| `npm run check` (сразу после `check:full`) | 45 файлов, **549 — все зелёные**, покрытие то же |
| `E2E_PORT=5195 npm run e2e` | **22 из 22** (из них этапа 6: `game` 3, `realm` 2, `province` 1, `flow` 1, `shell-lab` 2) |

## Критерии
| № | Критерий | Чем проверяется (команда — `npm run check`, если не сказано иное) | Что увидишь |
|---|---|---|---|
| 1 | Своих формул нет; раскладка и порядок отрисовки — по коду вида, у каждой тест со ссылкой на источник | [layout.md](layout.md) (56 строк: экран → функция/файл данных → код → тест); сторож `tests/layout-doc.test.ts` | сторож проверяет: файл порта есть, тест есть и содержит указанное имя, источник — функция/адрес или файл данных, все экраны представлены |
| 2 | Нет констант баланса | `tests/balance-constants.test.ts` (смотрит `view` с подкаталогами, `input`, `app`; тест «смотрит модули этапа 6») | любое число без пометки «число: причина» роняет тест (проверено подкладкой `200` в 4 файла — 4 ошибки); числа баланса — только `params` (`MANA_GRADIENT`, `VRADIUS_PERCENT_IN_FOREST`, `INFO_SCROLL_PIXEL_PER_SEC`) |
| 3 | Сценарии против эталона ≥ 8, расхождения объяснены | [scenarios.md](scenarios.md): 12 сценариев Ш1–Ш12; числа — `npx vitest run tests/province-view.test.ts tests/province-radar.test.ts tests/saveload-view.test.ts tests/port-saves.test.ts --silent=false` | все сошлись; остатки провинции и карты — точные записанные числа (тест требует равенства), каждый объяснён (НЛО, люди без места, идущие люди) |
| 4 | Лаборатория: все экраны этапа, ≥ 10 своих состояний, на заглушках | `tests/shell-lab-matrix.test.ts` (8 видов × все 28 состояний каталога в node; 11 своих состояний с описанием и происхождением); браузер — `E2E_PORT=5195 npm run e2e` → `tests/e2e/shell-lab.spec.ts` (13 адресов × 3 состояния + 12 своих), `lab.spec.ts` | каждое сочетание — кадр 800×600, не пустой, без ошибки; модули — заглушки |
| 5 | `npm run check` зелёный, покрытие ≥ 90 % | `npm run check`; пороги — `port/vitest.config.ts` (модули `src/view`, `src/input`, `src/app` и подкаталоги `src/view/*`) | см. «Последний полный прогон»; исключение `src/app/main.ts` (страница: DOM, canvas) обосновано в [how-to-run.md](how-to-run.md), его проходит e2e |
| 6 | `assumptions.md` полон | [assumptions.md](assumptions.md): сводка «главное» + разделы по кускам (✅ / 📖 / ❓) + перечень строк кода с ❓ (36); сторож `tests/assumptions.test.ts` (`npm run gen:assumptions`) | перечень ❓ модулей этапа 6 совпадает с кодом; отстанет — тест падает |
| 7 | Стартовый экран попиксельно; работает только Prophecy; Exit. **Решено без человека:** кроме Prophecy работает Load (в оригинале загрузка — только в главном меню, без него не выполнить критерий 12); Tutorials, Chronicles, Multiplay, Help, Credits, Intro, Exit не реагируют ([assumptions.md](assumptions.md), «Главное») | `tests/view-menu.test.ts` «против кадров эталона — попиксельно» (7 кадров, 480 000 / 480 000); `tests/app-shell.test.ts` «меню: работают Prophecy и Load»; e2e `tests/e2e/game.spec.ts` «только Prophecy работает» (sha256 canvas = кадр `menu` этапа 0) | остальные пункты, включая Exit, на клик и горячие клавиши не реагируют (журнал команд пуст); Exit — решение в `assumptions.md`. Load работает (нужен для критерия 10/12) |
| 8 | Realm ≥ 3 состояний, статичные области 100 % | `tests/realm-view.test.ts` «Realm против кадров эталона» | 5 состояний (s0, s2, s4, s6, s7) — 480 000 / 480 000 целиком, без масок; + пуск/возврат 100 %; пауза после хода — всё, кроме даты |
| 9 | Провинция: карта, здания, люди на местах; ≥ 5 состояний 100 % или объяснено | `tests/province-view.test.ts` (25 кадров, 7 состояний: ближний и дальний), `tests/province-radar.test.ts` (6 кадров карты), `tests/province-panel.test.ts` (полосы 100 %) | остаток каждого кадра равен записанному числу (62…3 275 пикс., province-s0-start/far — 0), объяснения — [scenarios.md](scenarios.md) «Провинция: кадр за кадром»; интерфейс в остатке — 0 у всех |
| 10 | Переходы в браузере дают то же состояние | `E2E_PORT=5195 npm run e2e` → `tests/e2e/flow.spec.ts`; в node — `tests/app-flow.test.ts` | старт → Prophecy → провинция 25 → Realm → провинция → выход → Save → меню → Load: байты слота = партия, после загрузки = слот (с точностью до Д-1), кадр Realm до/после попиксельно |
| 11 | Ввод → команды; вид не меняет состояние сам | `tests/input-province.test.ts` «вид не меняет состояние игры сам» (+ прокрутка, смена вида, выделение, пауза, скорость в том же файле), `tests/input.test.ts`, `tests/app-shell.test.ts` | события ввода без команд не меняют `saveGame` ни на байт; меняют только такты с командами ядра |
| 12 | 10 слотов; `.tsg` порта грузится в эталоне (≥ 2) | `tests/saveload-view.test.ts` (10 слотов, кадры 100 %); `tests/port-saves.test.ts` (по записям); `npm run check:full` → `tests/full/oracle-port-saves.test.ts` (живой эталон) | 3 сохранения порта: Loading OK, кадр Realm 480 000 / 480 000, пересохранение эталона — 0 байт отличий; 4-е (новая партия) — Loading OK, падение при входе в провинцию объяснено (старт кампании, [scenarios.md](scenarios.md) Ш12) |
| 13 | Кадр любого вида считается в Node | `tests/shell-lab-matrix.test.ts`, `tests/lab-frame-views.test.ts`, `tests/app-shell.test.ts` «кадр считается в node» | все 8 видов этапа × все состояния каталога — кадр без браузера |
