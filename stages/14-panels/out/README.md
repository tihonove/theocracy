# Этап 14 — панели оболочки. Критерии → чем проверяется

Перечень панелей и окон, команды-заготовки, места чисел, как дополнять — [panels.md](panels.md); сценарии против эталона —
[scenarios.md](scenarios.md); допущения и «не сделано» — [assumptions.md](assumptions.md); запуск — [how-to-run.md](how-to-run.md);
манифесты кадров эталона (`work/14-panels/`) — [manifest-frames-province.sha256](manifest-frames-province.sha256),
[manifest-frames-buildings.sha256](manifest-frames-buildings.sha256), [manifest-frames-realm.sha256](manifest-frames-realm.sha256).
Все команды — из `port/`. Код этапа — модули `src/view/panels` и `src/app/panels` (`src/modules.ts`, этап `14-panels`).

## Критерии
| № | Критерий | Чем проверяется (команда — `npm run check`, если не сказано иное) | Что увидишь |
|---|---|---|---|
| 1 | Своих формул нет; раскладка и порядок отрисовки каждой панели — по коду вида, у каждой тест со ссылкой на источник | [panels.md](panels.md) §2: 23 строки «панель → чем открывается → источник (адрес) → тест раскладки → кадры → вид лаборатории → e2e → команды»; подпанели построек — §2.4; сторож `tests/panels-doc.test.ts` | сторож: у каждой строки адрес/класс оригинала, тесты и e2e существуют и содержат указанное имя, вид есть в реестре лаборатории, все виды этапа в перечне; представлены все панели критериев 7–9 |
| 2 | Нет констант баланса | `tests/balance-constants.test.ts` (смотрит `src/view` и `src/app` с подкаталогами — значит, и `view/panels`, `app/panels`); `tests/panels-doc.test.ts` «сторож чисел баланса смотрит каталоги панелей» | любое число без пометки «число: причина» роняет тест — проверено подкладкой `200` в `app/panels/cursors.ts` и `250` в `view/panels/realm/storage.ts`: 2 ошибки, после отката — зелёный; числа selap — только через `PanelCtx.params` |
| 3 | Сценарии против эталона ≥ 10, расхождения объяснены | [scenarios.md](scenarios.md): 32 набора кадров эталона (26 своих + 6 этапа 6), сводная таблица «панель → наборы → состояния → результат → маски → тест»; тесты `panels-frames`, `panels-build`, `panels-bld-frames`, `panels-a5-frames`, `realm-panels-frames`, `realm-panels-lab`, `realm-trade`, `windows-exit`, `windows-editrow`, `windows-cursors`, `windows-lab` | вне масок 100 %, кроме объяснённых остатков (тест требует ровно записанное число): стройка 155 / 158, пробы группы 3 / 15; каждая маска — с причиной |
| 4 | Лаборатория: каждая панель — отдельный вид на любом состоянии каталога; своих состояний ≥ 10; на заглушках | 16 видов (`panel-*` 6, `realm-*` 5, `win-*` 5) × все состояния каталога — `tests/panels-lab.test.ts`, `realm-panels-lab.test.ts`, `windows-lab.test.ts` (кадр в node через реестр `src/lab/views.ts`, все модули — заглушки); 21 своё состояние (`states/built/panels.ts`, `bld-classes.ts`, `men-extra.ts`, `realm-panels.ts`, `windows.ts`) — `tests/panels-doc.test.ts` «состояния каталога этапа 14» (≥ 10, перечислены в [how-to-run.md](how-to-run.md)); браузер — e2e «лаборатория: виды …» | каждое сочетание — кадр 800×600 без ошибки; окно подтверждения сноса своего вида не имеет (тот же cConfirmVO — `win-exit-menu`) |
| 5 | `npm run check` зелёный, покрытие ≥ 90 % | `npm run check`; порог — `vitest.config.ts` (каталоги `src/view`, `src/app` и каждый подкаталог, в т. ч. `src/view/panels`, `src/app/panels`) | раздел «Прогоны» |
| 6 | `assumptions.md` полон | [assumptions.md](assumptions.md): «Главное», «Не сделано» (таблица), ✅ / 📖 / ❓ по кускам, перечень строк кода с ❓ (`npm run gen:assumptions`) — сторож `tests/assumptions.test.ts` | перечень ❓ модулей этапа совпадает с кодом; отстанет — тест падает |
| 7 | Панели провинции: постройки 3×7, люди, Province Info, выделенная постройка, человек/отряд — кнопкой и клавишей, с данными состояния | [panels.md](panels.md) §2.1, §2.4; `tests/panels-commands.test.ts` (пробел/sp, b/build, i/5.raw, щелчок по постройке), `panels-man`, `panels-group`, `panels-building`, `panels-bld-*`, `panels-info*`, `panels-a5-*` | открываются как в оригинале; кадры — критерий 10. Не сделаны подпанели Scroll/Monsta/Tent/Sacrifice, кнопки пирамид, панель людей постройки ([assumptions.md](assumptions.md), «Не сделано») |
| 8 | Панели Realm: Info, Storage, Diplomacy, Settings (пишет `settings`), торговля | [panels.md](panels.md) §2.2; `tests/realm-panels.test.ts`, `realm-trade.test.ts`, `realm-panels-frames.test.ts` («settings-s3-built: настройки после кликов = .gamesettings эталона») | Settings — 3.raw / o; Storage — 4.raw / p; Info — 5.raw / i; Diplomacy — 1.raw / d; торговля — два щелчка по своему отряду. Tharm1/2 — только по коду, Caravan Command Panel не сделана |
| 9 | Окна: выход (`cConfirmVO`/`cVOProvExit`), `cVOEditRow`, рамка выделения, особые курсоры | [panels.md](panels.md) §2.3; `tests/windows-exit.test.ts`, `windows-editrow.test.ts`, `windows-cursors.test.ts` | spellcast и patrol — только по коду |
| 10 | Кадры: каждая панель ≥ 2 состояний, 100 % или объяснено | [scenarios.md](scenarios.md), «Сводка» (те же тесты, что в 3) | ≥ 2 состояний у всех, кроме: указатели no/attack/lens — 1 (`cursors-new`), выход из меню — 1 (меню одно); без кадров (📖): Tharm1/2, пирамида, особые постройки, spellcast/patrol |
| 11 | Кнопки шлют команды-заготовки (клик → команда в такте; `saveGame` без исполнителя не меняется); место для этапов 7–10 описано | [panels.md](panels.md) §3 (28 команд: поля, кто шлёт, кто исполнит, тест), §4 (места чисел), §5 (как добавить); `tests/panels-doc.test.ts` (перечень §3 = команды в коде, у каждой тест с командой); `tests/panels-buttons.test.ts` (клик в такте для assignMen, setGovernor, train, menGroup, leaveSquad, cast, caravan*; пример §5 выполняется как написан) и тесты из §3 | у каждой команды — щелчок или клавиша → `unhandled` в журнале такта, байты `saveGame` до и после равны |
| 12 | Кадр каждой панели в Node без браузера; Playwright открывает и закрывает каждую панель на `/play.html` | Node — критерий 4 (те же три теста) и тесты кадров; браузер — `E2E_PORT=5220 npx playwright test --project=dev tests/e2e/panels-province.spec.ts tests/e2e/panels-realm.spec.ts tests/e2e/windows.spec.ts` | на `/play.html`: боковая, сетка + пирамиды, постройка (дворец) + окно сноса, группа, один, Province Info, Settings, Storage, Info, Diplomacy, торговля (свой отряд кладёт тест — в новой партии его нет), cVOExit, cVOProvExit + оба подтверждения, меню Exit, строка имени. Подпанели других классов, доп. панели одного, окно работ наместника — в новой партии их нет (их создают команды этапов 7–8): открываются адресом лаборатории (тест «лаборатория: виды панелей провинции») |

## Сторожа документов (добавлены куском Г)
- `tests/panels-doc.test.ts` — panels.md ↔ код (критерии 1, 2, 4, 11, 12).
- `tests/panels-manifests.test.ts` — три манифеста ↔ `work/14-panels/`: sha256 каждого файла; всё, что читают тесты, — под
  манифестом; у каждого кадра — `shot` в `run.json` набора.
- `tests/panels-buttons.test.ts` — клик → команда в такте для команд, у которых раньше был только `panelAction`; пример §5.

## Прогоны
2026-11-13, ветка `stage/14-panels` после слияния `main` (этап 7 принят), коммит 840fe4b.

| Команда | Результат |
|---|---|
| `npm run check` (в `port/`) | зелёный: 91 файл, 1565 тестов прошли (2 todo — этапа 7); покрытие строк всего 98,64 %; `src/app/panels` 98,45 %, `src/view/panels` 96,72 % (порог 90 %) |
| `E2E_PORT=5220 npm run e2e` (все спецификации, три сервера) | 32 прошли, 0 упали |
| `npm run check:full` | не запускался: своих тестов живого эталона у этапа нет (кадры сняты скриптами `src/frames_*.py`, сверяются по записям под манифестами) |

Замечание к повторному прогону: `tests/save.test.ts` («все .tsg из work/») читает общий `work/0-oracle/runs/` — если в этот
момент другой этап гоняет эталон, тест может упасть с ENOENT на исчезнувшем каталоге прогона; повтор — зелёный (записано
во «Входящие» этапа 5).
