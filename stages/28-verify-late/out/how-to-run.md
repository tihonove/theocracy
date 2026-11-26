# Этап 28 — что можно запустить и посмотреть (поздняя игра против эталона)

Всё — из `port/`. Установка и файлы игры — как в [`stages/5-core/out/how-to-run.md`](../../5-core/out/how-to-run.md).
```sh
cd port && npm run dev -- --port 5188 --strictPort   # ветка stage/28-verify-late; после слияния — main, окно play, порт 5180
```
Состояния `late/*` — сохранения эталона «перед событием» (`work/28-verify-late/scenes/<сцена>/before.tsg`). Их раздаёт только
дев-сервер (он видит `work/`); нет файла — лаборатория так и пишет. Вариант `@after` — сохранение эталона после прогона.

## 1. Лаборатория: 21 состояние `late/*`
Префикс (все модули настоящие; один такт = 83 мс, у состояний темп 200 мс/сутки — ≈ 2,4 такта на сутки):
```
P = http://localhost:5188/?modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original
```
Виды: `view=play` — кадр партии (Realm или бой) и сводка; `view=missions` — таблицы обработчика миссий (миссии, таймеры,
`#spain-landed`); `view=mission-info` — кадр последнего окна миссии из журнала сессии; `view=table` — дата, казна, провинции.
`t=` — такты от загрузки (событие — на указанном такте), `play=1&speed=12` — пустить и смотреть, `cmd=enterProvince:province=N` —
вход в провинцию первым тактом. Окна у лаборатории не модальны — время после окна идёт дальше (в игре окно его держит).

| состояние | адрес (P + …) | что видно (такт события) |
|---|---|---|
| `late/m2` | `&view=mission-info&state=late/m2&t=15` | t=13: брифинг М2 «Gardens of Death» `mission02_info` (1424/09/13) ✅ |
| `late/m3` | `&view=play&state=late/m3&t=125` | t=4 окно активации М3; t=124 брифинг и **автовход в 28** — 39 Teotitlan + люди игрока |
| `late/m4` | `&view=play&state=late/m4&t=11` | t=10: нападение отряда 186 (`misi004`), автовход в 28, окно `mission04_text_s0` |
| `late/m5` | `&view=play&state=late/m5&cmd=enterProvince:province=23&t=30` | вход отрядом в 23: окно `mission05_text_s0`, `misi005` (20) встал племенем игрока. Без входа время стоит (осада) |
| `late/m6` | `&view=missions&state=late/m6&t=101` | t=4 Dragon1: 43 разрушена → нейтралам; t=100 брифинг М6 `mission06_text_s0` |
| `late/m6d0` | `&view=mission-info&state=late/m6d0&t=11` | t=7 брифинг М7; t=10 окно таймера Dragon0 `mission06_info` |
| `late/m7` | `&view=mission-info&state=late/m7&t=11` | t=10: брифинг М7 «Arrows of Thunder» `mission07_info` |
| `late/m8` | `&view=play&state=late/m8&cmd=enterProvince:province=11&t=1` | окно `mission08_text_s0`; половины кольца на земле — (141,200), (197,352) как у эталона; без входа — осада |
| `late/m9` | `&view=missions&state=late/m9&cmd=enterProvince:province=38&t=30` | окно s0; к кадру ≈ 26 — развязка М9 (успех: finished) |
| `late/m10` | `&view=play&state=late/m10&t=11` | t=10: нападение 201 Iztahuacan (`misi010`), автовход в 38 |
| `late/m10f` | `&view=missions&state=late/m10f&t=11` | t=10: М10 при 38 не у игрока — 38 → Iztahuacan, 67 человек — рабы |
| `late/m11` | `&view=mission-info&state=late/m11&cmd=enterProvince:province=2&t=28` | вход в 2: окно s0 (`misi011` + герой Skalaki), t=27 окно итога e0 (успех) |
| `late/m12` | `&view=missions&state=late/m12&cmd=enterProvince:province=2&t=5` | WallChecker: перезарядка в сутки, при входе Start — active 1 |
| `late/win` | `&view=play&state=late/win&t=8` | t=7: 6-я высадка испанцев → **YOU WIN** (сводка: исход won; 1519/15/14) ✅ |
| `late/lose-aztec` | `&view=play&state=late/lose-aztec&t=32` | t=31: 25 пуста → нейтралам, **GAME OVER (AZTEC)** 1419/07/15 ✅ |
| `late/lose-spain` | `&view=play&state=late/lose-spain&t=8` | t=7: высадка 1 в 25, время стоит (осада); дальше — `cmd=…` вход в 25 и бой |
| `late/lose-spain-end` | `&view=play&state=late/lose-spain-end&play=1&speed=12` | после бегства из 25: отряд игрока вымирает в пути; t=754 — **GAME OVER (SPAIN)** 1519/17/05 ✅ |
| `late/famine` | `&view=play&state=late/famine&play=1&speed=12` | новая партия без действий: голод в 25; t=2485 — **GAME OVER (AZTEC)** 1421/12/03 ✅ |
| `late/capture-empty` | `&view=play&state=late/capture-empty&t=8` | t=7: отряд Axocopan входит в пустую 25 — 25 → Axocopan без боя и окна ✅ (у игрока остаётся 24) |
| `late/landing2` | `&view=missions&state=late/landing2&t=8` | у игрока 25 и 5: высадка 1 выбирает 25 ✅ (`#spain-landed` = 1) |
| `late/spain-closed` | `&view=table&state=late/spain-closed&t=10` | t=7 высадка в 25; кнопка «сутки» — дата стоит, строка: «осада — … время стоит до входа» ✅ |

Проверено в браузере (`tests/e2e/late-lab.spec.ts`): `late/m2` (t=15 → `mission02_info`), `late/m8` (вход → `mission08_text_s0`),
`late/spain-closed` (высадка, «сутки» — осада); в node открываются все 21 (`tests/late-lab.test.ts`).

## 2. Играть самому с этих мест
В лаборатории — «сохранить .tsg» любого состояния; на `/play.html` — Load (или «открыть свой .tsg» в лаборатории).
Что поменялось для игрока после этапа 28: после высадки испанцев / прихода врага в провинцию игрока **время стоит**, кнопка
Pause не пускает (как у оригинала), пока не войдёшь в провинцию и не выйдешь.

## 3. Тесты этапа
```sh
cd port
npx vitest run tests/late-missions.test.ts tests/late-end.test.ts tests/late-spain.test.ts tests/late-fixes.test.ts tests/late-lab.test.ts
#  late-missions — 13 сцен миссий 2–12 (сутки, окна, входы, предметы М8); late-end — победа/поражение (кадр окна, оболочка → меню);
#  late-spain — испанцы, захват, осада, предметы и люди М5; late-fixes — исправления со ссылками; late-lab — каталог late/*.
#  Без work/ сверка с портом пропускается, факты срезов (out/records/) проверяются всегда.
npx playwright test tests/e2e/late-lab.spec.ts --project dev       # браузер (общий конфиг поднимает ещё две сборки)
```

## 4. Пересоздать записи эталона (под блокировкой эталона — скрипт берёт её сам)
```sh
python3 -I stages/28-verify-late/src/late_oracle.py list                              # сцены
python3 -I stages/28-verify-late/src/late_oracle.py m2 m3 m4 m5 m6 m6d0 m7 m8 m9 m10 m10f m11 m12   # ≈ 3 мин на сцену
python3 -I stages/28-verify-late/src/late_oracle.py win lose-aztec famine capture-empty lose-spain spain-closed landing2
python3 -I stages/28-verify-late/src/late_oracle.py lose-spain-end                    # после lose-spain
python3 -I stages/28-verify-late/src/late_oracle.py slice    # → out/records/<сцена>.json (в git)
python3 -I stages/28-verify-late/src/late_oracle.py loot     # → out/records/m5-loot.json (снимки этапа 12 enter-23-win)
python3 -I stages/28-verify-late/src/late_oracle.py lab      # → port/states/battles/late-*.json
python3 -I stages/28-verify-late/src/late_oracle.py manifest # → out/manifest-late.sha256
```
Что сверено и расхождения — [`scenarios.md`](scenarios.md); допущения — [`assumptions.md`](assumptions.md).
