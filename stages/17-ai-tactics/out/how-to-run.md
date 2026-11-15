# Как посмотреть бой против ИИ (этап 17)

Все команды — из `port/`. Установка и файлы игры — как в [`stages/5-core/out/how-to-run.md`](../../5-core/out/how-to-run.md)
(`npm ci`; каталог игры эталона находится сам, иначе `THEO_GAME_DIR`).

```sh
cd port && PORT=5192 npm run dev     # дев-сервер ветки stage/17-ai-tactics; после слияния — main, порт 5180 (окно play)
```

## 1. Лаборатория: «бой против ИИ в провинции»
Вид `combat` этапа 8 (кадр провинции с боем, боковая панель, таблица людей `#cb-men`, журнал `#cb-events`, приказы правой
кнопкой — [`stages/8-combat/out/how-to-run.md`](../../8-combat/out/how-to-run.md) §1) с модулями
**`modules=combat=original,ai=original`**: бой и ИИ (ИИ державы + боевой ИИ `cBattleAI`) — настоящие, **экономика, магия,
Realm, миссии — заглушки** (`stub`), звук — `mute`. Провинцию открывает команда адреса `cmd=enterProvince:province=N`:
при входе ИИ ставит армию людьми (SpawnArmy), отрабатывает Init боевого ИИ — Comm1, отряды, строй, уход рабочих в убежище
(видно сразу), «пуск» — автомат `Process` ведёт группы ИИ на людей игрока.

`B = /?view=combat&modules=combat=original,ai=original` — общая часть адреса.

| состояние | адрес | что видно |
|---|---|---|
| `ai-small` | B + `&state=built/ai-small&cmd=enterProvince:province=31&play=1&speed=4` | провинция 31 Axocopan: 24 бойца игрока у точки входа (244, 90), армия ИИ 20 → 2 отряда Comm1 в строю идут к игроку, бой (как запись battle/B1) |
| `ai-medium` | B + `&state=built/ai-medium&cmd=enterProvince:province=31&play=1&speed=4` | армия 60: 2 больших отряда, 4 рабочих уходят в убежище (как battle/B2) |
| `ai-full` | B + `&state=built/ai-full&cmd=enterProvince:province=31&play=1&speed=4` | армия 158: 3 отряда, жрецы и шпион в отрядах, 20 рабочих и рабов — в Star Pyramid (как battle/B3, enter-31) |
| `ai-raid` | B + `&state=built/ai-raid&cmd=enterProvince:province=25&play=1&speed=4` | своя провинция 25: отряд Axocopan (20) пришёл к точке входа (250, 408) — нападающий, идёт на людей игрока |
| `ai-surrender` | B + `&state=built/ai-surrender&cmd=enterProvince:province=25&play=1` | один мечник Axocopan против провинции игрока: в первом кадре — «Enemy surrenders.» (событие `surrender` в журнале), враг — раб игрока |
| `ai-patrol` | B + `&state=built/ai-patrol&cmd=enterProvince:province=25&play=1&speed=4` | свой мечник патрулирует (118, 240) ⇄ (125, 234) (mode 8 в таблице, ST 80 % при входе — K34); отряд ИИ (10) приходит — патрульный на ходу вступает в бой |

Без `ai=original` (только `combat=original`) — люди ИИ стоят (боевого ИИ нет). Приказ patrol своим — в `/play.html`
(выделить, кнопка patrol боковой панели, правая кнопка — точка); в виде `combat` — команда адреса
`cmd=<такт>@manPatrol:tribe=0,province=25,men=<номер>.,x=<x>,y=<y>`. Проверяют:
`tests/ai-tactics-lab.test.ts` (каждое состояние × вид на заглушках: открывается, кадр не пуст, после входа — Comm1 и отряд,
ИИ сближается с игроком или бой/сдача), e2e `tests/e2e/ai-tactics-lab.spec.ts`.

## 2. Игра: `/play.html`
<http://localhost:5192/play.html> — набор модулей игры (`PLAY_MODULES`: экономика, бой, магия, Realm, ИИ — настоящие;
`src/registry.ts`). Боевой ИИ включается при **входе игрока** в провинцию, где есть люди одного чужого племени 0…7 (или его
отряд в точке входа). Как дойти в партии: свой отряд Realm идёт в чужую провинцию и встаёт у входа (поход — этап 10), правый
клик по ней на карте — вход: ИИ ставит армию, люди игрока выходят из точки входа, бой; либо отряд ИИ приходит к провинции
игрока (поход ИИ — этап 11, на потолке армий, долго) — вход в свою провинцию. Быстрее смотреть в лаборатории (§1).

## 3. Тесты этапа (без эталона — по срезам `out/records/`; с записями `work/17-ai-tactics/` — полные сценарии)
```sh
npx vitest run tests/ai-tactics-surrender.test.ts   # капитуляция: 6 сценариев (критерий 3)
npx vitest run tests/ai-tactics-rnd.test.ts         # ГСЧ входа по вызывающим, Е1 «+4» (критерий 5)
npx vitest run tests/ai-tactics-enter-rng.test.ts   # подготовка карты при входе (1682 / 1333)
npx vitest run tests/ai-tactics-patrol.test.ts tests/ai-tactics-patrol-demote.test.ts   # патруль, K34, «понизить»
npx vitest run tests/ai-tactics-lab.test.ts         # лаборатория (критерий 4)
E2E_PORT=5310 npx playwright test tests/e2e/ai-tactics-lab.spec.ts --project dev
```
Боевой ИИ (Init, Process, вход побитово — критерии 1, 2; формулы — `formulas.md`, сценарии — `scenarios.md`):
```sh
npx vitest run tests/ai-tactics-enter-oracle.test.ts     # вход enter-31/32: списки побитово, клетки 181/181, люди точек входа 24/24
npx vitest run tests/ai-tactics-clusters-oracle.test.ts  # кластеры (состояния 1–6), ГСЧ по кадрам B1–B3
npx vitest run tests/ai-tactics-process-oracle.test.ts   # Process целиком по кадрам B1–B3 (с жрецами B3)
npx vitest run tests/ai-tactics-attack-oracle.test.ts    # нападающий ИИ и захват — K1 (метки TD, волна, состояние 12)
npx vitest run tests/ai-tactics-formulas.test.ts tests/ai-tactics-teams.test.ts tests/ai-tactics-priests.test.ts   # юнит-тесты формул
npx vitest run tests/ai-tactics-formulas-doc.test.ts     # сторож таблицы formulas.md
npx vitest run tests/ai-tactics-play.test.ts             # дымовой: такт ядра с PLAY_MODULES; запрет боевого ИИ миссией
```
Покрытие своими тестами: `npx vitest run tests/ai-tactics-* --coverage --coverage.include='src/ai/tactics/**'
--coverage.include='src/combat/patrol.ts' --coverage.include='src/combat/tactics-ops.ts'`.

## 4. Записи эталона (под блокировкой `stages/0-oracle/out/lock`; перед запуском — нет ли `~/workspace/theocracy/sprints/STOP`)
```sh
stages/17-ai-tactics/src/rndshim/build.sh                                   # шим ГСЧ (rndshim.so)
python3 -I stages/17-ai-tactics/src/surrender.py setup && … run && … summary  # капитуляция C1–C6
python3 -I stages/17-ai-tactics/src/rnd.py check && … e1 && … battle && … summary  # ГСЧ-шим, Е1, бой B1–B3
python3 -I stages/17-ai-tactics/src/patrol.py run && … summary              # патруль P1–P3
python3 -I stages/17-ai-tactics/src/capture_ai.py run                       # захват зданий отрядом ИИ (K1)
python3 -I stages/17-ai-tactics/src/rnd.py manifest                         # манифест всех записей
```
Форматы — `out/notes-rnd-shim.md`, `out/scenarios.md`.

## 5. Не сделано / ограничения
- Вид «команды ИИ» (таблица Comm1, состав, цель, состояние `Process`) отдельно не сделан: отряды видны в таблице людей вида
  `combat` (касты Comm1, `лидер`), состояние автомата — `state.battleAi` (вид `state`).
- В браузере на высокой скорости (12) вид боя повторно запрашивает файлы анимаций новых каст, пока они грузятся
  (`Resources.load` не помнит загрузки «в полёте», этап 6) — ошибки `ERR_INSUFFICIENT_RESOURCES` в консоли; на скорости ≤ 4
  кадр в порядке.
- Подготовка карты и радар при входе (ГСЧ вида) — в порте не подключены (notes-enter-rng.md, notes-rnd-shim.md).
