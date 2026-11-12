# Кусок Р: панели Realm и окна — кадры эталона и разбор кода вида

Кадры — `~/workspace/theocracy/work/14-panels/frames/<набор>/` (в git не лежат; sha256 — `out/manifest-frames-realm.sha256`).
В каждом наборе: `state.txt` (какое состояние каталога порта соответствует кадрам), `run.json` (прогон эталона, сценарий),
`gamesettings` (.gamesettings эталона после прогона), `save/save02.tsg` — где эталон сохранил в том же прогоне.
Realm после Load стоит на паузе, поэтому панели наборов `realm-*`, `editrow-*`, `hotkeys-*`, `settings-*` показывают ровно
состояние каталога `oracle/<s>@X` (`work/5-core/saves/<s>/X.tsg`).

Пометки: ✅ сверено с кадром / 📖 по коду / ❓ предположение.

| Панель / окно | Кадры (набор → кадры) | Состояний | Заметка | Раскладка | Открытые вопросы |
|---|---|---|---|---|---|
| Settings (`cOptionsPanel`) | `realm-s3-built`, `realm-s6-year` → `settings`, `settings-hover-ok`; `settings-s3-built` → `settings`, `settings-changed`, `settings-reopen` (+ `gamesettings`, `save/save02.tsg`); `hotkeys-s2-days/key-o` | 3 + смена значений | [realm-settings.md](realm-settings.md) | полностью, ✅ место (119,102) и все элементы; формула ползунка ✅ на 3 значениях; поля `.gamesettings` ✅ | где читается скорость сообщений; перетаскивание cVODragBox; ошибка в комментарии `gamesettings.ts` (чтение/запись перепутаны) |
| Diplomacy (`cVODiplomacy`) | `realm-s3-built`, `realm-s6-year` → `diplomacy`; `hotkeys-s2-days/key-d` | 3 (везде одна держава Axocopan — Neutral) | [realm-diplomacy.md](realm-diplomacy.md) | список, строки, Close ✅; кнопки действий и диалоги 📖 (в Prophecy на кадрах не видны) | timeLock без пары timeUnlock (идёт ли время после закрытия — не проверено); кадров с действиями нет |
| Info (Province Info из Realm) | `realm-*` → `info-mode` (курсор режима), `info`, `info-limit`, `info-after-limit`, `info-foreign` (= Realm), `info-foreign-then-own-hover` (режим снят); `hotkeys-s2-days/key-i`, `key-i-info` | 3 | [realm-info.md](realm-info.md) | вход, режим, курсор `8/provinf.raw` ✅; сама панель — общий построитель 0x807b7e0 (раскладка — у панелей провинции) | открытие догоняет провинцию (Emulate, рождаемость…) — это команда, не вид; timeLock без снятия; сообщение «No information…» на кадре не видно |
| Storage Limit (`cPricesPanel`) | `realm-*` → `storage-mode`, `storage`, `storage-closed`; `info-limit` (поверх Info); `hotkeys-s2-days/key-p`, `key-p-storage` | 3 | [realm-storage.md](realm-storage.md) | полностью ✅ (окно (244,119), Stored, лимиты «1 00», курсор `8/priceinf.raw`) | фильтр складов (vslot 0xa8) не разобран; Cancel за краем окна; Esc сохраняет |
| Торговля (Transportation Panel, `cTradeVOCore`, FUN_08196c70) | `trade-s4-console` — проба: отряд на карте (240,112) чужой, клик ничего не открыл | 0 | [realm-trade.md](realm-trade.md) | 📖 по коду (ядро `panel.raw` 656×509, три вида боковой части) | **не снято**: нужен свой отряд-караван (Caravan Camp, люди, ламы) — в каталоге его нет; обработчики кнопок не разобраны; заготовка `trade` не подходит |
| Выход Realm (`cVOExit`) | `realm-*` → `quit`, `quit-closed`; `hotkeys-s2-days/key-escape` | 3 | [windows-exit.md](windows-exit.md) | ✅ | см. заметку |
| Выход провинции (`cVOProvExit`) | `provexit-new` → `province-hostiles`, `provexit-escape`, `provexit-hover`, `provexit-cancelled`, `provexit-confirm-escape`; `provexit-s3-built` (то же, дальний вид); `provexit-btn-new` → `provexit-button` (кнопка `upper/map.raw` (95,13)), `provexit-confirm-emulate` | 2 | [windows-exit.md](windows-exit.md) | см. заметку | окно только при `hostilesPresent`: чужих создаём консолью `man spearman 1 10` (рабы племени 1 сразу сдаются) |
| Выход из главного меню (`cConfirmVO`) | `menu-exit` → `menu-exit` | 1 (статичное окно) | [windows-exit.md](windows-exit.md) | см. заметку | в порте Exit меню не работает — для полноты |
| Имя сохранения (`cVOInputString` + `cVOEditRow`) | `editrow-s3-built`, `editrow-s6-year` → `save-list`, `name-default`, `name-default-blink-0…7` (через ~0.13 с), `name-left3`, `name-home`, `name-end`, `name-empty`(+`-blink-0…7`), `name-typed` («Panels 14»), `name-typed-left2`, `name-typed-insert` («Panels x14»), `saved`, `save-list-after`; `save/save02.tsg` | 2 | [windows-editrow.md](windows-editrow.md) | см. заметку | курсор строки 2×15 у x≈253, y 285–299 ✅ (кадры) |
| Рамка выделения, курсоры | `drag-new`, `drag-s3-built` → `cur-own-man`, `cur-building`, `cur-ground`, `drag-a`, `drag-b`, `drag-small`, `drag-back`, `drag-released`, `cur-selected-ground`, `cur-selected-building`, `edge-left/right/top/bottom/corner`, `far`, `far-drag`, `far-released`; курсоры режимов Realm — `info-mode`, `storage-mode` | 2 | [windows-cursors.md](windows-cursors.md) | см. заметку | кадры провинции недетерминированы (Д-39): сверять статичные области |

## Как пересоздать кадры
```
python3 -I stages/14-panels/src/frames_realm.py list            # наборы
python3 -I stages/14-panels/src/frames_realm.py shoot [набор…]  # эталон под блокировкой этапа 0, по одному прогону
python3 -I stages/14-panels/src/frames_realm.py manifest        # → out/manifest-frames-realm.sha256
```
Наборы берут сохранения каталога этапа 5 (`work/5-core/saves/<s>/X.tsg`) в слот 1, Load → Realm. Провинция: новая партия
(Ok заставки) или правый клик по своей (421,352). Сбой управления (не дождались строки журнала) — до 3 повторов (Д-40).
Кадры провинции от прогона к прогону различаются (Д-39) — манифест фиксирует снятые, а не «единственно верные».

## Находки во входах
- **Порт (этап 6), кнопка выхода провинции:** `data/realm/5.raw` (0xf2, 3) шлёт 0xb9 — это **Province Info**
  (FUN_0807b7e0), а не выход. Выход — `upper/map.raw` (0x53, 3), сообщение 0xbb, и Escape → FUN_081e72f0 ✅ (первая
  съёмка `provexit-btn-new` кликом (253,13) открыла Province Info; пересъёмка кликом (95,13) — окно выхода).
  В порте: `port/src/app/shell.ts` (`prov-realm` → `leave`), комментарий в `port/src/app/province-input.ts`, `port/src/view/province/panel.ts` («выход в Realm data/realm/5.raw»).
- **Порт (этап 6), рамка выделения** `selRect` (`port/src/app/province-input.ts`) при протяжке влево/вверх даёт w или h = 0;
  в оригинале x = min, w = |разница| (0x81e7d93…) ✅ кадр `drag-*/drag-back`. Рамка — 2 пикс., цвет SELECTBOX из selap.
- `port/src/core/save/gamesettings.ts` (этап 5): в комментарии перепутаны функции — FUN_0817b230 пишет `.gamesettings`,
  FUN_0817b410 читает (📖, разбор Settings). Поля `GameSettings`: `mouse` = Trap Mouse, `value51` = Scroll Speed,
  `volume` = Soundfx, `unk2` = Ambient, `slots[k]` = скорость сообщения k+1, `unkLast` = CD Tracks (✅ по `.gamesettings`
  после кликов, набор `settings-s3-built`).
- Сценарий консоли этапа 0 (`console.txt`) ждёт `^Hide console`; в провинции с боем строка «Hide console.» приходит не с
  начала строки (печать «Frame Left To View Battlestat» без перевода строки) — ждать без `^`.
