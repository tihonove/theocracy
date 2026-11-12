# Панели Realm (кусок Б) — перечень, источники, как дополнять

Код: вид — `port/src/view/panels/realm/` (`settings.ts`, `storage.ts`, `diplomacy.ts`, `trade.ts`, общее — `common.ts`:
MoveToCenter, cVOSlider, cTextBox, cTextButton); ввод — `port/src/app/panels/realm.ts`; лаборатория —
`port/src/app/panels/realm-lab.ts`; подключение — `app/shell.ts` (`ShellState.realmPanels`, действие `settings`),
`app/session.ts` (контекст, предзагрузка, запись настроек), `view/shell.ts` (`ShellView.overlay`).
Пометки: ✅ сверено с кадром эталона, 📖 по коду, ❓ своё/не сверено. Разбор кода вида — `src/notes/realm-*.md`.

| Окно | Чем открывается (как в оригинале) | Закрывается | Источник раскладки | Тест | Кадры эталона |
|---|---|---|---|---|---|
| **Game Settings** (cOptionsPanel) | кнопка 3.raw (0x85, 3; сообщение 0xb) / **o**; timeLock | OK / **o** / Escape / Return — запись настроек + timeUnlock | FUN_08166950, Paint 0x816ae10, Notify 0x816a990, Process 0x816a930; cVOSlider 0x82cef60; cVOMessageSet 0x82d2440; таблица DAT_084c95c0 | `realm-panels` (раскладка, открытие, запись), `realm-panels-frames` | ✅ 3 состояния (s3-built, s6-year, s2-days) + смена значений (settings-s3-built: кадры и `.gamesettings` байт в байт) — 100 % |
| **Storage Limit** (cPricesPanel) | кнопка 4.raw (0xc8, 3; 0xa5b4) / **p** → режим карты 1 (курсор `8/priceinf.raw`) → левый клик по **своей** провинции; кнопка Limit в Province Info; timeLock | Ok / **p** / Escape / Return — команда `setStoreLimit`; timeUnlock | FUN_081ac4b0, Paint 0x82d8720, Process 0x82d86a0; cVOValueBox FUN_08080160 (Notify 0x80806a0, автоповтор 0x8080740); cVONumberWindow 0x8080000 | то же | ✅ 3 состояния, окно и курсор режима — 100 % (+ поверх Info) |
| **Info** (Province Info из Realm) | кнопка 5.raw (0xaf, 3; 0xa43a) / **i** → режим карты 2 (курсор `8/provinf.raw`) → левый клик по провинции: timeLock; своя — Province Info (тот же `INFO_PANEL` куска А) + команда `openProvinceInfo`; чужая — только timeLock | OK / Enter / Escape / **i** — `closeProvinceInfo`; **timeUnlock нет** ✅ | FUN_081a9500, cBigMap::vslot2 0x81a96f0, FUN_081a7ec0; построитель FUN_0807b7e0 (кусок А) | то же | ✅ режим и курсор — 3 состояния 100 % (кроме подсветки провинции под курсором); сам Province Info — сверка куска А |
| **Diplomacy** (cVODiplomacy) | кнопка 1.raw (0xe1, 3; 10) / **d**; timeLock | Close (id 0xf) / **d**; **timeUnlock нет** ✅ | FUN_08162220, конструктор 0x815bf30 (место (0xa4, 0x77)), Paint 0x815efe0, FUN_0815f450 (кнопки по отношению); cDipSureBox, cDipJewelBox + cViewedSlider::Process 0x816fda0, cDipTextBox | то же | ✅ 2 разных состояния: нейтралитет (s3-built, s6-year, s2-days) и **война** (dipwar-s3-built, save02.tsg) — список, выбор, кнопки действий, SureBox, JewelBox, ответ — 100 % |
| **Transportation Panel** (cTradeVOCore) | левый клик по своему отряду — выделить, второй — окно (cBigMap 0x1143); timeLock | Exit (сообщение 1) — timeUnlock; в режиме 2 — команда `caravanTrade` | FUN_08196c70, cTradeVOCore Paint 0x82d4ab0 / Notify 0x82d4a80, cClient 0x82d5390, cTradeVOTharm0/1/2 (Paint 0x82d7840), c1NumberVO 0x816c6f0, cVOSumLine 0x8086aa0 | `realm-trade`, `realm-panels` | ✅ Tharm0 — 2 состояния (save02 s3-built после войны; s5-days), 100 % (консолью `tribe 5`); Tharm1/2 — 📖 |

## Время (timeLock / timeUnlock)
Окно открылось — команда ядра `timeLock`, закрылось — `timeUnlock`, **как в коде**: Settings, Storage, торговля — пара;
Diplomacy и Info (и клик по чужой провинции в режиме Info) — только `timeLock`: после них Realm стоит, пока игрок не нажмёт
Pause (`resume` снимает все запирания) ✅ кадры `dip-s3-built/run-*, after-dip-*`, `dipwar-s3-built/after-info-*`.

## Пока окно открыто
Ввод получает только верхнее окно (кнопки, клавиши, перетаскивание): кнопки и клавиши Realm, правый клик по карте молчат ❓
(Settings и Storage в оригинале не модальны — `assumptions-realm.md`). Кнопка, которая была в фокусе, когда поверх
открылось окно, остаётся подсвеченной (`RealmPanelsState.frozen`) ✅ кадры settings, dip-sure.

## Как этапам 7–10 добавить действие
- **Команды-заготовки** (объявлены слиянием интерфейсов в файлах вида, поля — минимум, имена ❓; исполнитель — модуль аспекта
  в такте, панель ничего не исполняет; без исполнителя — событие `unhandled`, `saveGame` не меняется ✅ тесты):
  - `setStoreLimit { tribe, province, limits: number[6] }` — Storage Ok/p/Escape/Return (prov+0x40f4c[i]) → этап 7/10;
  - `diplomacy { tribe, other, action }` (ядро) — SureBox Yes: `declareWar`, `breakAlliance`, `terminateTradeTreaty`, `closeBorders`;
  - `diplomacyOffer { tribe, other, action, jewels }` — JewelBox OK: `requestPeace`, `openBorders`, `offerTradeTreaty`,
    `offerAlliance`, `requestAid` (решение ИИ — cEmpireAI::AcceptPeace/AcceptAlliance) → этап 10/11;
  - `openProvinceInfo` / `closeProvinceInfo { tribe, province }` (объявлены куском А в `app/panels/input.ts`) — догон провинции → этап 7;
  - торговля (`view/panels/realm/trade.ts`): `caravanCargo { tribe, unit, resource, amount }` (▲▼ Tharm1), `caravanDump { tribe, unit, resource }`, `caravanTrade { tribe, unit, from, to, loadHere[6], loadThere[6], feedHere, feedThere }` (Exit в режиме 2) → этап 10.
- **Ответ ИИ на предложение** (accept/reject → окно cDipTextBox с `diplomacy_<действие>_accept_N` / `_reject_N`): нужен
  результат — событие исполнителя (предложение: `diplomacyResult { tribe, other, action, accepted }` ❓); тогда в
  `app/panels/realm.ts` по событию поставить `diplomacy.answer = ключ`. Ответы без согласия (Declare War и др.) уже
  показываются (`answerKey`, ✅ кадр dip-answer).
- **Новая строка/кнопка в окне**: `extendPanel(settingsPanel(u), c => [...])` (каркас, `out/panels.md` §1); новое окно —
  файл в `view/panels/realm/`, место в стеке `realmPanelStack` и ветка в `realmTopButton`/`firedUi`.
- **Настройки** (`settings` — не правила игры): пишет приложение (`Action { type: 'settings' }` → `GameState.settings`;
  OK — ещё `save.game.settings51` и файл `.gamesettings` в хранилище; при загрузке/новой партии читается оттуда).
  Где влияет скорость сообщений (+0x40 таблицы) — этапу, который делает письма/сообщения (❓ не разобрано).

## Лаборатория
Виды `realm-settings`, `realm-storage` (`mode=1` — режим выбора), `realm-diplomacy` (`sel=`, `dialog=`, `jewels=`),
`realm-info` (`open=1` — Province Info, `limit=1` — Storage поверх), `realm-trade` (`unit=`, `dest=`); адрес `prov`, `px`, `py`. Кадр — в node
(`tests/realm-panels-lab.test.ts`, каждый вид × каждое состояние каталога). Свои состояния: `built/realm-storage-limits`,
`realm-relations`, `realm-allied`, `realm-war`, `realm-no-contact`, `realm-caravan` (свой отряд), `realm-settings` (`states/built/realm-panels.ts`).
