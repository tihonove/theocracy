# Этап 12 — правки ядра (для «Входящих» этапа 5)

Куски В1 (1–6) и В2 (7–10). Каждая — отдельным коммитом «Этап 12: ядро — …». Заглушка `STUBS.missions` не менялась (все новые члены шва
необязательные). Источник порядка — `out/formulas.md` §1.4, §1.7, §5, §8.

| # | файл | что | зачем | адрес оригинала |
|---|---|---|---|---|
| 1 | `core/seams.ts` | `MissionsModule.provinceEnter?(s, prov, ctx)` | список миссий провинции и `MissionList_Start` при входе | `cProvince::vslot1` 0x81c81d0 → `handler.vslot1` 0x8216310, `MissionList_Start` 0x820f370 (вызов 0x81c8f83) |
| 2 | `core/step.ts` | вызов `missions.provinceEnter?` в `enterProvince` — **после** людей без места (`placeVoidMen`) и установки экрана, до события `enteredProvince` | конец входа, как 0x81c8f83; список строится там же (до `Start` его читает только `vslot5` — боевой ИИ, этап 17) | 0x81c8f83 |
| 3 | `core/seams.ts`, `core/step.ts` | `MissionsModule.provinceFrame?` — в кадре провинции после `magic.provinceFrame`, до `ai.provinceFrame` | `MissionList_TickResults`: Check каждый кадр, развязка через `MISSION_END_SHOW_DELAY + 1` кадров | шаг 13 `cProvince::Do` 0x81da420, `MissionList_TickResults` 0x820f300 |
| 4 | `core/seams.ts`, `core/step.ts` | `MissionsModule.provinceLeave?` — **первым** в `leaveProvince` (до магии, экономики, ИИ, Realm) | провал миссий при выходе (OnLeave) и развязка решённых | `FUN_080bb590`: `MissionList_OnLeaveProvince` 0x820f2c0, `MissionList_FinishDecided` 0x820f0c0 до `cProvince::vslot2` 0x81c9110 |
| 5 | `core/seams.ts`, `core/step.ts`, `core/command.ts` | `MissionsModule.ownerChanged?(s, prov, from, to, ctx)`; ядро зовёт его из `ctx.emit` на событии `provinceOwner` (тип события объявлен и в ядре — тот же, что у Realm и боя) | смена владельца к испанцам — молчаливый провал миссий провинции; смену владельца делают Realm и бой, модуль миссий их не видит | `Province_ChangeOwner` 0x81d68c1 → `FUN_0820e7d0` |
| 6 | `core/seams.ts`, `core/step.ts` | `MissionsModule.check` может вернуть `GameEnd` (`{result, code}`); `checkOutcome` кладёт код в событие `outcome` | окно конца игры по коду (`session.ts` берёт `outcome.code`): без кода SPAIN показывался бы как AZTEC | `Realm_CheckGameEnd` 0x81fa4f0 → `cMissionHandler::vslot4` 0x8217bc0 |
| 7 | `core/man.ts` | `createManObject` (cMan::cMan + конструктор касты + Man_RecalcStats, 2 Rnd), `manIndexAllocator`, `addManToList`, `VOID_POS` — тот же конструктор, что `newMan` ИИ и `createMan` экономики (их копии не тронуты; совпадение с копией ИИ — тест `missions-body`) | миссии ставят людей `misiNNN.man`, героев и предметы на землю, модули друг друга не видят | `FUN_081beb10` → `cMan::cMan` 0x8093df0, `FUN_08147b60` |
| 8 | `core/placemen.ts` | `freeCellNear(save, prov, terrain, x, y)` — тот же поиск свободной клетки FUN_08151160, что у людей без места; внутренности `placeVoidMen` вынесены в `cellTools` без изменения поведения (тест `placemen` зелёный) | точка карты из `.man`/героя/предмета → клетка (prov vslot +0x1c, аргумент 0xf ❓) | `ManCfg_PlaceMen` 0x82144c0 |
| 9 | `core/seams.ts`, `core/step.ts` | `World.gameText?(path)` → `SimContext.gameText` — открытый текст файла игры (RSA4096 расшифрован) | `data/mission/mancfg/misiNNN.man` | `ManCfg_Load` 0x8214ac0 |
| 10 | `core/step.ts` | цикл суток кадра Realm прерывается, если экран стал провинцией; кадр провинции не зовёт `ai.provinceFrame`, если миссия вывела игрока на Realm | вход по требованию миссии из суток (М3, М4, М10 `Initialize` → команда `enterProvince`) и выброс на Realm (провал М6 → `leaveProvince`) — formulas §8 п. 12 | `FUN_081fa470` из `Initialize`; `prov+0x40aad` |

## Не сделано (предложения formulas.md §8, остаются на В2/Г или этапы 14, 17)
- §8 п. 5 — запросы для боя и окна выхода (`keepsBattle`, `allowAutoBattle`, `allowSurrender`, `allDone`): функции есть в
  модуле (`src/missions/machine.ts`), в ядро/бой не подключены.
- §8 п. 9 — общий помощник «новый отряд Realm в городе» (сейчас третья копия — `src/missions/spain.ts landUnit`).
- §8 п. 10 — тайлы карты (стена М11/М12): карта провинции в порте статическая (`World.terrain`), смена тайлов не
  моделируется — модуль хранит «стена разрушена» сам и шлёт событие (кусок В2, `assumptions.md`, «Не реализовано»).

## Подключение запроса блокировки (общий файл, не ядро)
`src/registry.ts`: `ai: { original: () => originalAi(missionAllows) }` — параметр, который этап 11 оставил для этого
(`AIProvince_IsMissionLocked` 0x8053b70). Модуль `ai` не правился.

## Кусок Г (окна, лаборатория)
Правок ядра нет. Общие файлы (каждый — отдельным коммитом «Этап 12 (Г): общие файлы — …»): `src/modules.ts` (строки модулей
`src/view/missions`, `src/app/missions`), `src/app/session.ts` + `src/app/shell.ts` (события миссий → окна, вход по требованию
миссии — экран провинции, кнопка/клавиша целей, `missionsFailAll` перед `provinceEscape`), `src/lab/views.ts` (виды этапа),
`states/built/index.ts` (`MISSION_WINDOW_STATES`); в модуле миссий — данные таблицы окон М5 (`src/missions/windows.ts`).

## Кусок Д (сведение)
Правок ядра нет. Общие файлы: `src/lab/world.ts` — лаборатория даёт миссиям `misiNNN.man` (`World.gameText`, как
`app/session.ts`; тест `missions-lab` «лаборатория даёт миссиям misiNNN.man»); `tests/balance-constants.test.ts` — проверка, что
сторож чисел смотрит `src/missions/`, `src/view/missions/`, `src/app/missions/` и состояния этапа.

## Сводка: все файлы вне модуля, тронутые веткой (`git diff main --stat`)
- **Ядро** (`port/src/core/`, правки 1–10 выше): `command.ts`, `man.ts`, `placemen.ts`, `seams.ts`, `step.ts`. Запись во
  «Входящие» `stages/5-core/STAGE.md` — со ссылкой на этот файл.
- **Общие файлы порта**: `src/registry.ts` (`missions=original` в реестре и `PLAY_MODULES`, `originalAi(missionAllows)`),
  `src/modules.ts` (строки `mission-views`, `app-missions`), `src/app/session.ts`, `src/app/shell.ts` (окна миссий в игре),
  `src/lab/views.ts` (виды этапа), `src/lab/world.ts` (`.man` в лаборатории), `states/built/index.ts` (состояния этапа).
- **Общие тесты**: `tests/economy-play.test.ts` (в `PLAY_MODULES` теперь и миссии), `tests/lab-frame-views.test.ts` (вид
  `missions` — таблицы, свой тест), `tests/balance-constants.test.ts` (см. выше).
- Модули других этапов (`src/ai`, `src/realm`, `src/combat`, `src/economy`, `src/magic`) не правились.
