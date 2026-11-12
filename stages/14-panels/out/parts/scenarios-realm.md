# Кадры панелей Realm против эталона (кусок Б)

Кадры — `~/workspace/theocracy/work/14-panels/frames/<набор>/` (в git — манифест `out/manifest-frames-realm.sha256`).
Пересоздать (эталон под блокировкой этапа 0, по одному прогону):
```
python3 -I stages/14-panels/src/frames_realm.py shoot realm-s3-built realm-s6-year hotkeys-s2-days settings-s3-built dip-s3-built dipwar-s3-built
```
Проверка — `cd port && npx vitest run tests/realm-panels-frames.test.ts tests/realm-panels-lab.test.ts tests/realm-trade.test.ts`.

**Как сверяем.** Сценарий съёмки набора (`run.json`: клики, клавиши, «shot») прогоняется на `AppSession` порта с того же старта
(Load сохранения каталога `oracle/<s>@X` из слота 0, `.gamesettings` набора) — и кадр порта в каждой точке «shot» сравнивается
с кадром эталона (`tests/lib/realm-replay.ts`). Область — экран без нижней полосы (y < 576): подсказки строки состояния
не реализованы видом этапа 6. Каждая маска объяснена; всё остальное — 100 % пикселей.

| Набор (состояние) | Кадры | Результат |
|---|---|---|
| realm-s3-built (oracle/s3-built) | realm, settings, settings-hover-ok, settings-closed, diplomacy, info-mode, info-closed, info-foreign, info-foreign-then-own-hover, storage-mode, storage, storage-closed | 100 %; info-mode, info-foreign-then-own-hover, storage-mode — маска 69×42 «подсветка провинции под курсором» |
| realm-s6-year (oracle/s6-year) | то же | то же |
| hotkeys-s2-days (oracle/s2-days) | realm, key-o, key-d, key-i, key-p, key-p-storage | 100 %; key-p — та же маска |
| settings-s3-built (oracle/s3-built) | settings, settings-changed, settings-reopen | 100 %; `.gamesettings` порта после тех же кликов = файл эталона байт в байт |
| dip-s3-built (oracle/s3-built) | realm, dip, dip-sel, dip-sure, dip-sure-no, dip-jewel, dip-jewel-3, dip-jewel-cancel, dip-unsel, dip-closed | 100 %; dip-jewel-3 — маска поля суммы 44×20 (эталон: 81 за три клика — разгон за время удержания, cViewedSlider::Process на каждое событие ввода) |
| dipwar-s3-built (save02.tsg — война с Axocopan) | dip-answer, dip-war, dip-peace, dip-war-reopen — вид на сохранении эталона | 100 % (второе состояние Diplomacy: «Wary», Request Peace, JewelBox мира, ответ cDipTextBox с переносом строк) |

`info-limit` — окно Storage поверх Province Info: 100 % окна (маска — 1 прозрачный пиксель pricea.raw, под ним Info куска А).

Не сверяются (не этот кусок или от времени): Province Info (`info`, `info-after-limit`, `key-i-info` —
построитель куска А, его сверка — `tests/panels-frames.test.ts`), список Save (`key-f5`) — этап 6; окно выхода (`quit`, `quit-closed`, `key-escape`, `realm-end`) сверяется здесь же
с куска В — 100 % (см. `scenarios-windows.md`); `run-*`,
`after-*` — время шло по настоящим секундам (это проверка запирания, ниже).

**Время после окон** (тест «время после окон»): `dip-s3-built` — за 2 с хода дата меняется (49 пикс.), после закрытия
Diplomacy за 3 с — нет (0), кнопка Pause — как на паузе ✅. `dipwar-s3-built/after-info-0/3` — то же после Province Info ✅.

**Лаборатория** (`tests/realm-panels-lab.test.ts`): кадр видов `realm-settings`, `realm-storage`, `realm-diplomacy` на
oracle/s3-built и s6-year — окно 100 % против кадров эталона.

## Торговля
`dipwar-s3-built`: консолью Realm `tribe 5` игрок — Teotitlan (отряд на карте (240, 112) — его), два левых клика по отряду
→ **Transportation Panel** (режим Tharm0 — лам нет): кадры `unit-click2`, `unit-click3` — окно 656×509 в (72, 46) **100 %**
без масок (`tests/realm-trade.test.ts`, состояние — save02.tsg того же прогона, отряд 0). Tharm1/Tharm2 (ламы, торговля с провинцией) — кадров нет (нужен отряд с ламами; рецепт —
`src/notes/realm-trade.md`).

**Второе состояние (кусок В):** набор `trade-s5-days` — oracle/s5-days@X (дата 1419/14/18, отряд сдвинут: поля (243, 87),
поле 8 = 75 вместо 78, провинция-адресат «Halls of Souls»); Load → консоль `tribe 5` → два клика по отряду (243, 110) — кадр
`unit-click2`: окно **100 %** (`tests/realm-trade.test.ts`, состояние — X.tsg каталога: Realm после Load на паузе).
Отряд с ламами (Tharm1/2) — не снят: в сохранениях каталога лам нет, рецепт (лагерь, ламы консолью, отправка) дороже часа —
предложение в «Предложенные этапы».
