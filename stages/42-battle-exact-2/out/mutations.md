# Этап 42 — мутации: правка → тест → красный при откате

## Часть A (конец боя, кр. 9, 10, 12)
Проверено откатом в отдельном worktree (HEAD + только правки части А), откат каждой правки по одной.

| правка | файл | откат | тест | результат |
|---|---|---|---|---|
| П1: проверка «зажат» только при check = 1 (`boxCheck`: не у строевого командира с подчинёнными) | `port/src/combat/requests.ts` | `check = true` по умолчанию | `b42-battle-end` «строевой командир … в очередь»; бой b32 (rndshim) | ❌ красные оба: unit; b32 — сервер @1799, люди @1805, ГСЧ @1987, battleEnd нет |
| П2а: `leftProvince.frames` — счётчик кадров при выходе | `port/src/core/step.ts`, `core/command.ts` | событие без `frames` | `b42-battle-end` «ядро: leftProvince несёт счётчик» | ❌ красный |
| П2б: pf звуков такта выхода — из `leftProvince.frames` | `port/src/sound/index.ts` | строка `mx.pf = left.frames` убрана | `b42-battle-end` «звук такта выхода»; `p2-sound` c2 | ❌ красный |
| П3а: фон в такте выхода по концу боя | `port/src/sound/index.ts` | вызов `ambient(…, true)` убран | `b42-battle-end` «такт выхода по концу боя: фон по окну 800»; `p2-sound` c2, b32 | ❌ красный |
| П3б: окно 800 в этом кадре | там же | `w: WIN_W` убрано (окно оболочки 640) | `b42-battle-end` «фон по окну 800» | ❌ красный |
| П3в: карта последнего кадра фона (`ambKey`) | там же | ключ карты по текущему состоянию (после выхода — с рамкой) | `b42-battle-end` «фон по окну 800»; `p2-sound` c2 | ❌ красный |
| П3г: только при `battleEnd` той же провинции | там же | условие → любой выход | `p2-sound` c0, c3 (выход Escape) | ❌ красный |
| тест: номер кадра в `p2-b32` — счётчик кадров провинции | `port/tests/playthrough/p2-b32.test.ts` | — (правка теста) | `p2-b32`: `c2.end − c2.o.end` = 0, `b.end` = 2358 | — |

## Часть Б (флаг боя и вход, кр. 11)
Проверено в отдельном worktree (HEAD + только правки части Б), откат каждой правки по одной (копия файла, замена строки).

| # | правка | файл | откат | тест | результат |
|---|---|---|---|---|---|
| B1 | ИЛИ `keepsBattle` в флаге кадра | `combat/battle.ts` | `b.hostiles = foes && mine` | `b42-hostiles` «слот 15»; `b42-late-rng` m11 | ❌ красные оба |
| B2 | провинция 43 при незавершённых миссиях — как враг | `combat/battle.ts` | строка убрана | `b42-hostiles` «провинция 43» | ❌ красный |
| B3 | ИЛИ `keepsBattle` при входе | `core/step.ts` | `return foe && mine` | `b42-hostiles` «при входе: провинция 2»; `b42-late-rng` m11 | ❌ красные оба |
| B4 | провинция 43 при входе | `core/step.ts` | строка убрана | `b42-hostiles` «при входе: провинция 43» | ❌ красный |
| B5 | шов `placeOnMap` при входе | `core/step.ts` | `placeOnMap: undefined` | `b42-late-rng` m11 | ❌ красный |
| B6 | Man_GoToWork в Man_PlaceOnMap | `combat/patrol.ts` | вызов убран | `b41-missions` b-m2 (ГСЧ) | ❌ красный (в m11/m8 бой с кадра 1 снова зовёт Man_GoToWork) |
| B7 | флаг входа в Man_PlaceOnMap | `combat/patrol.ts` | `battleOf(c).hostiles = false` | `b42-placeonmap` «флаг входа 1 — боец встаёт в охрану» (доводка) | ❌ красный. На сценах эквивалентна (кадр 1 при флаге 1 начинает бой и зовёт Man_GoToWork командирам и одиночкам), поэтому — юнит на шов по Man_GoToWork 0x8097697/FUN_080a0400 |
| B8 | rsFrom := место патрульного | `combat/patrol.ts` | — | `b42-placeonmap` «патрульный: … rsFrom/rsTo сброшены» | **строка убрана доводкой** (и Man_SetPos до Man_GoToWork): у оригинала Man_GoToWork патрульного тут же зовёт FUN_08153f70(…, 1) — from/to := −1 (cMan.c 7697…, 📖), значение не живёт; тест фиксирует итог (−1) |
| B9 | ST := K34 патрульному при входе | `combat/patrol.ts` | строка убрана | `b42-late-rng` m11 | ❌ красный |
| B10 | место из шва ставит расстановка (подклетка, причина 3, +0x100) | `core/placemen.ts` | `put` убран | `b42-hostiles` «шов placeOnMap» | ❌ красный |
| B11 | SetupBattleAI и флаг входа — до подготовки карты (после AISpawnArmy) | `core/step.ts` | вызов — после `mapPrep()`, как было | `b42-late-rng` a-m9; `late-spain` lose-spain | ❌ красные оба (откат в основном дереве, HEAD-версия step.ts) |

Прочее (после B11, дерево ветки — правки А закоммичены): `combat-rng-*`, `placemen`, `ai-tactics-*`, `battle-exact-lab`, `b41-*`, `b42-*`,
`late-*`, `verify-41*`, `feedback-3*`, `magic-exact*`, `tests/sound/`, `playthrough/` (`play-chain`, `p2-*`), `*-play`, кадры `*frame*` —
1767 тестов зелёные.

## Доводка (реализатор В): проводка и попутные куски `git diff main..HEAD -- port/src`
Откат каждого куска по одному в рабочем дереве (замена строки, прогон, возврат файла; скрипт — копия с заменой и `vitest run`).

| # | кусок | файл | откат | тест | результат |
|---|---|---|---|---|---|
| B7 | см. выше | `combat/patrol.ts` | `battleOf(c).hostiles = false` | `b42-placeonmap` | ❌ красный |
| B9 | ST := K34 при входе | `combat/patrol.ts` | строка убрана | `b42-placeonmap` «патрульный» | ❌ красный |
| В1 | Man_GoToWork в шве | `combat/patrol.ts` | вызов убран | `b42-placeonmap` (оба юнита) | ❌ красные |
| В2 | место патрульного — `cells.search` расстановки | `combat/patrol.ts` | `f = null` | `b42-placeonmap` «патрульный» | ❌ красный |
| В3 | хуки расстановки и без шва экономики (`eco.takeWorker \|\| ops?.placeOnMap`) | `core/step.ts` | `eco.takeWorker ? {` | `b42-placeonmap` «m11 с заглушкой экономики» | ❌ красный (до доводки — зелёный: эквивалентно при настоящей экономике) |
| В4 | шов `placeOnMap` в `battleOps` | `combat/tactics-ops.ts` | строка убрана | `b42-late-rng` m11, m8 | ❌ красные |
| В5 | патруль кадра 1 убран из `frame.ts` | `combat/frame.ts` | строка `if (frame === 1) … patrolPlace` возвращена (с импортом) | `b42-late-rng` m11, m11-патрульные, m8, b-m2 | ❌ красные |
| В6 | `keepsBattle` в `allow` модуля боя | `combat/index.ts` | поле убрано | `b42-late-rng` m11 | ❌ красный |
| В7 | `allDone` в `allow` модуля боя | `combat/index.ts` | поле убрано | `b42-hostiles` «провинция 43 … настоящие модули (dragon-m6)» (доводка) | ❌ красный (до доводки — зелёный) |
| В8 | реестр: `keepsBattle` в MissionGate | `registry.ts` | убран | `b42-late-rng` m11 | ❌ красный |
| В9 | реестр: `allDone` в MissionGate | `registry.ts` | убран | `b42-hostiles` dragon-m6 | ❌ красный (до доводки — зелёный) |
| В10 | модуль миссий отдаёт `keepsBattle` | `missions/index.ts` | убран | `b42-late-rng` m11 | ❌ красный |
| В11 | модуль миссий отдаёт `allDone` | `missions/index.ts` | убран | `b42-hostiles` dragon-m6 | ❌ красный (до доводки — зелёный) |
| B2 | провинция 43 в кадре | `combat/battle.ts` | строка убрана | `b42-hostiles` юнит и dragon-m6 | ❌ красные |
| B4 | провинция 43 при входе | `core/step.ts` | строка убрана | `b42-hostiles` юнит и dragon-m6 | ❌ красные |

Без поведения (типы, комментарии, перенос объявления `cells` выше в `placemen.ts`): `core/seams.ts`, `core/command.ts` (тип
`leftProvince.frames` — поведение в П2а), `combat/battle.ts` (интерфейсы `BattleHooks.allow`, `MissionGate`).

**e2e (кр. 7).** `b42-game` (б) с откатом B1–B4 (флаг боя без миссий и без провинции 43, в кадре и при входе): m11 и dragon-m6 —
❌ красные (рамка края есть, начала боя в кадре 1 нет); m8 — зелёный (в 11 при входе есть испанцы: флаг 1 и без слота 15 — это
проверка видимого, а не регрессия правки). (а) b32: конец боя 2358 и фон кадра конца — тот же откат, что П1–П3 в node.
