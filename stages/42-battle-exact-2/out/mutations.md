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
| B7 | флаг входа в Man_PlaceOnMap | `combat/patrol.ts` | `hostiles = false` | — | ⚪ эквивалентна на сценах: при флаге 1 кадр 1 начинает бой и заново зовёт Man_GoToWork всем |
| B8 | rsFrom := место патрульного | `combat/patrol.ts` | строка убрана | — | ⚪ эквивалентна: Man_GoToWork патруля сбрасывает rsFrom (`requests.ts` resetTarget); как у оригинала, оставлено |
| B9 | ST := K34 патрульному при входе | `combat/patrol.ts` | строка убрана | `b42-late-rng` m11 | ❌ красный |
| B10 | место из шва ставит расстановка (подклетка, причина 3, +0x100) | `core/placemen.ts` | `put` убран | `b42-hostiles` «шов placeOnMap» | ❌ красный |
| B11 | SetupBattleAI и флаг входа — до подготовки карты (после AISpawnArmy) | `core/step.ts` | вызов — после `mapPrep()`, как было | `b42-late-rng` a-m9; `late-spain` lose-spain | ❌ красные оба (откат в основном дереве, HEAD-версия step.ts) |

Прочее (после B11, дерево ветки — правки А закоммичены): `combat-rng-*`, `placemen`, `ai-tactics-*`, `battle-exact-lab`, `b41-*`, `b42-*`,
`late-*`, `verify-41*`, `feedback-3*`, `magic-exact*`, `tests/sound/`, `playthrough/` (`play-chain`, `p2-*`), `*-play`, кадры `*frame*` —
1767 тестов зелёные.
