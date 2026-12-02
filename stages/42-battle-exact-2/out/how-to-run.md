# Этап 42 — как посмотреть

Запуск: `cd port && npm ci && npx vite --port 5192` (после приёмки — окно `play`, порт 5180) → игра
**http://localhost:5192/play.html**, лаборатория **http://localhost:5192/**. Ниже адреса — от этого корня.

`<все>` — `economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original`.
Состояния `b42/*`, `b42b/*` — сохранения эталона: открываются, если у дев-сервера есть `~/workspace/theocracy/work/42-battle-exact-2/`
(пересоздаются: `python3 -I stages/42-battle-exact-2/src/rng_a.py run b32 c2p && python3 -I stages/42-battle-exact-2/src/lab_slice_a.py`,
`python3 -I stages/42-battle-exact-2/src/rng_late.py run <сцена> && … rng_late.py lab`; эталон — под блокировкой `stages/0-oracle/out/lock`).

**Своё состояние в игре:** `/?view=play&state=<состояние>&modules=<все>` → «сохранить .tsg» → `/play.html` → «открыть .tsg» (под
экраном) → **Load** → слот 1 → Realm (время стоит).

## Бой в 32 до конца, как у оригинала (критерии 9, 10, 12)
1. `b42/b32` → Load → правый щелчок по городу 32 (Axocopan, у нижнего края карты Realm). Внутри: ближний вид, рамки края мира нет
   (бой). Ваши 24 воина стоят у точки входа (стрелкой вверх — к ним), армия Axocopan подходит.
2. Ничего не делать: бой идёт сам ~3 мин 20 с (2358 кадров по 1/12 с). Ваши гибнут все (последний — в кадре 2308), через 50 кадров —
   **окно итогов во весь экран** («Defeat», до/после по категориям) — в тот же кадр, что у оригинала (2358). Звук: фон местности
   в этот кадр чуть меняет громкость (окно 800) и смолкает.
3. **Enter** (или Ok) — Realm, партия идёт.
4. То же короче — `b42/c2p` (армия 6 против 24 воинов, победа, окно итогов в кадре 1458).

## Бой, который держат миссии (критерий 11)
1. `b42b/m11` → Load → правый щелчок по городу 2 (≈ 196, 139). При входе — окна М11 (Ok). Внутри **рамки края мира нет** (камера
   стрелками доходит до края карты), бой начинается сразу (в кадре 1 нажимается кнопка вида — щелчок), хотя врагов нет: М11 держит
   бой. Патрульные (29) сразу на своих путях и ходят между точками.
2. `b42b/m8` → Load → правый щелчок по городу 11 → то же: М8 держит бой, рамки нет, все 60 человек misi008 стоят на карте.
3. `built/dragon-m6` → Load → правый щелчок по городу 43 → пока миссии 43 не завершены, вход — сразу бой (рамки нет), дракон
   заходит на ваших мечников.

## Лаборатория (критерий 4: 11 состояний; тесты `b42-lab`, `b42-lab-b`)
Бой кадр в кадр (вид `battle-exact` сверяет каждый кадр с записью эталона: ГСЧ, позиции, жизни; `t` — кадр момента):
- `/?view=battle-exact&state=b42/b32&modules=<все>&game=pause&cmd=enterProvince:province=32&t=2357` — бой b32 целиком
- `/?view=battle-exact&state=b42/b32-box&modules=<все>&game=pause&cmd=enterProvince:province=32&t=1799` — командир 462 зажат своими: жадный путь, а не отказ (П1)
- `/?view=battle-exact&state=b42/b32-own&modules=<все>&game=pause&cmd=enterProvince:province=32&t=2308` — последний воин игрока
- `/?view=battle-exact&state=b42/b32-end&modules=<все>&game=pause&cmd=enterProvince:province=32&t=2357` — последний кадр отсчёта
- `/?view=battle-exact&state=b42/c2p&modules=<все>&game=pause&cmd=enterProvince:province=32&t=1457` — бой c2 целиком
- `/?view=battle-exact&state=b42/c2p-end&modules=<все>&game=pause&cmd=enterProvince:province=32&t=1457` — c2, последний кадр отсчёта

Сцены поздней игры (вид `missions`; с `&cmd=enterProvince:province=N&t=0` — вход, бой с кадра 1 там, где его держат миссии):
- `/?view=missions&state=b42b/m11&modules=<все>&cmd=enterProvince:province=2&t=0` — Finish М11, патруль при входе
- `/?view=missions&state=b42b/m8&modules=<все>&cmd=enterProvince:province=11&t=0` — М8
- `/?view=missions&state=b42b/a-annex&modules=<все>&cmd=enterProvince:province=33&t=0` — присоединённая 33 (визит = эталону)
- `/?view=missions&state=b42b/a-m9&modules=<все>&cmd=enterProvince:province=38&t=0` — М9 (остаток: 6 человек у входа)
- `/?view=missions&state=b42b/b-m2&modules=<все>&cmd=enterProvince:province=26&t=0` — М2 (остаток: приказ из сохранения)

## Проверки
- node: `cd port && npx vitest run tests/b42-*.test.ts tests/late-missions.test.ts tests/b41-missions.test.ts tests/playthrough/p2-b32.test.ts tests/playthrough/p2-sound.test.ts --maxWorkers=2`
- браузер (кр. 7): `cd port && npx playwright test -c playwright.b42.config.ts` (свой дев-сервер на 5192; под блокировкой эталона)
- манифесты жирного (`work/42-battle-exact-2/`): `tests/b42-manifests.test.ts`
