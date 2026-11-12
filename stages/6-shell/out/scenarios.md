# Этап 6 — сценарии против эталона

## Сохранения порта в эталоне (критерий 12, кусок Г)
Сохранения сделаны **портом через интерфейс** — `AppSession` (тот же код, что страница `/play.html`): события мыши и
клавиш, Save → слот → окно имени → Ok; байты — из хранилища слотов (у страницы — IndexedDB). Код —
`port/tests/lib/port-saves.ts`. Эталону они подкладываются как `save/saveNN.tsg` (в тот же слот), загружаются через
меню **Load**, эталон показывает Realm (кадр) и сам пересохраняет партию в слот 10 (`stages/6-shell/src/port_saves.py`).

| Сохранение | Как сделано портом | Эталон | Кадр Realm эталона = порт | Пересохранение эталона = порт (с 0x40) |
|---|---|---|---|---|
| `s2-days-run` | `oracle/s2-days@X` → Load → Pause (пуск) → 5 суток на заглушках → Pause → Save, слот 3, имя набрано «PORT B 5» | Loading OK, Saving OK | ✅ 480 000 / 480 000 | ✅ 0 байт из 551 036 |
| `s0-slider` | `oracle/s0-start@X` → Load → правый клик — провинция: стрелка (прокрутка), F2, рамка → Escape → бегунок перетащен, клавиша n (speedKey 50, 20 мс/сутки) → Pause → Save, слот 5, имя — дата | Loading OK, Saving OK | ✅ 480 000 / 480 000 (бегунок на 50) | ✅ 0 из 550 831 |
| `s6-year-enter` | `oracle/s6-year@X` → Load → провинция → Escape → Save, слот 9, имя «Year Six» | Loading OK, Saving OK | ✅ 480 000 / 480 000 | ✅ 0 из 548 668 |
| `new-province` | новая партия порта: Prophecy → Ok (провинция 25) → прокрутка, рамка → Escape → Save, слот 1, имя — дата | Loading OK, затем **заставка кампании** («Initializing Campaign Game») | — | — (см. ниже) |

«Пересохранение = порт»: ожидаемое — P после того, что делает загрузка оригинала: члены отрядов в обратном порядке (Д-1,
`loadNormalize`), +0x51 — из `.gamesettings` прогона (Д-20); имя позиции — как записал эталон. Без этих поправок
отличаются ровно 4266 байт (перестановка членов отрядов). Заголовок порта (имя + нули вместо мусора памяти) эталон
принимает: подпись слота в списке Load — имя порта ✅ (кадры `load-list`).

**`new-province` — расхождение, объяснено.** В новой партии порта не сделан старт кампании оригинала (С6 этапа 5:
`playerTribe` 7 → 0, удаление ИИ чужих племён `FUN_081f9bb0`, мана ИИ 0 → 70000, `scenarioFlag` 1 → 0 — ядро грузит
`init.dat` как есть). Поднятый `scenarioFlag` (iScenario +0xc) заставляет оригинал после загрузки снова показать заставку
(`cScenarioCampaign::vslot1` 0x82297b0); Ok → провинция 25 роняет эталон: `Fatal: cAITeam::SetupFormation : Couldn't
calculate formation 2 tribe : 0` (племя 0 при `playerTribe` = 7 считается ИИ). Это не формат файла, а незаделанный старт
партии — дело ядра/миссий (этапы 5/12), записано в `assumptions.md` (кусок Г). Сверяется: Loading OK и заставка.

Пересоздать (живой эталон, блокировку этапа 0 берёт сам, ~4 мин):
```sh
cd port && THEO_FULL=1 npx vitest run tests/full/oracle-port-saves.test.ts   # пишет P, зовёт port_saves.py shoot, сверяет
python3 -I stages/6-shell/src/port_saves.py manifest                          # (shoot пишет манифест сам)
```
Записи: `work/6-shell/port-saves/<имя>/` (P.tsg, P.json, Q.tsg, game.log, gamesettings, run.json) — манифест
[`manifest-port-saves.sha256`](manifest-port-saves.sha256); кадры `work/6-shell/frames/port-save-<имя>/` — в
[`manifest-frames.sha256`](manifest-frames.sha256). Без эталона по записям сверяет `port/tests/port-saves.test.ts`
(в `npm run check`): P пересобирается портом и должен совпасть с записанным по sha256.
