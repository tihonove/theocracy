# Этап 12 — правки ядра (для «Входящих» этапа 5)

Кусок В1. Каждая — отдельным коммитом «Этап 12: ядро — …». Заглушка `STUBS.missions` не менялась (все новые члены шва
необязательные). Источник порядка — `out/formulas.md` §1.4, §1.7, §5, §8.

| # | файл | что | зачем | адрес оригинала |
|---|---|---|---|---|
| 1 | `core/seams.ts` | `MissionsModule.provinceEnter?(s, prov, ctx)` | список миссий провинции и `MissionList_Start` при входе | `cProvince::vslot1` 0x81c81d0 → `handler.vslot1` 0x8216310, `MissionList_Start` 0x820f370 (вызов 0x81c8f83) |
| 2 | `core/step.ts` | вызов `missions.provinceEnter?` в `enterProvince` — **после** людей без места (`placeVoidMen`) и установки экрана, до события `enteredProvince` | конец входа, как 0x81c8f83; список строится там же (до `Start` его читает только `vslot5` — боевой ИИ, этап 17) | 0x81c8f83 |
| 3 | `core/seams.ts`, `core/step.ts` | `MissionsModule.provinceFrame?` — в кадре провинции после `magic.provinceFrame`, до `ai.provinceFrame` | `MissionList_TickResults`: Check каждый кадр, развязка через `MISSION_END_SHOW_DELAY + 1` кадров | шаг 13 `cProvince::Do` 0x81da420, `MissionList_TickResults` 0x820f300 |
| 4 | `core/seams.ts`, `core/step.ts` | `MissionsModule.provinceLeave?` — **первым** в `leaveProvince` (до магии, экономики, ИИ, Realm) | провал миссий при выходе (OnLeave) и развязка решённых | `FUN_080bb590`: `MissionList_OnLeaveProvince` 0x820f2c0, `MissionList_FinishDecided` 0x820f0c0 до `cProvince::vslot2` 0x81c9110 |
| 5 | `core/seams.ts`, `core/step.ts`, `core/command.ts` | `MissionsModule.ownerChanged?(s, prov, from, to, ctx)`; ядро зовёт его из `ctx.emit` на событии `provinceOwner` (тип события объявлен и в ядре — тот же, что у Realm и боя) | смена владельца к испанцам — молчаливый провал миссий провинции; смену владельца делают Realm и бой, модуль миссий их не видит | `Province_ChangeOwner` 0x81d68c1 → `FUN_0820e7d0` |
| 6 | `core/seams.ts`, `core/step.ts` | `MissionsModule.check` может вернуть `GameEnd` (`{result, code}`); `checkOutcome` кладёт код в событие `outcome` | окно конца игры по коду (`session.ts` берёт `outcome.code`): без кода SPAIN показывался бы как AZTEC | `Realm_CheckGameEnd` 0x81fa4f0 → `cMissionHandler::vslot4` 0x8217bc0 |

## Не сделано (предложения formulas.md §8, остаются на В2/Г или этапы 14, 17)
- §8 п. 5 — запросы для боя и окна выхода (`keepsBattle`, `allowAutoBattle`, `allowSurrender`, `allDone`): функции есть в
  модуле (`src/missions/machine.ts`), в ядро/бой не подключены.
- §8 п. 9 — общий помощник «новый отряд Realm в городе» (сейчас третья копия — `src/missions/spain.ts landUnit`).
- §8 п. 10 — доступ к людям/зданиям/предметам/тайлам провинции для миссий (кусок В2).
- §8 п. 12 — вход в провинцию по требованию миссии (М3, М4, М10) и выброс на Realm (провал М6) — кусок В2.

## Подключение запроса блокировки (общий файл, не ядро)
`src/registry.ts`: `ai: { original: () => originalAi(missionAllows) }` — параметр, который этап 11 оставил для этого
(`AIProvince_IsMissionLocked` 0x8053b70). Модуль `ai` не правился.
