# Строка 14 — сценарии против эталона и мутации

## Прогоны эталона (через блокировку `stages/0-oracle/out/lock`)
Запуск: `cd stages/0-oracle && out/run menu prophecy province ../35-feedback-5/src/oracle-b/<сц>.txt [save] --id <id>`.
Жирное — `work/35-feedback-5/b/oracle/<сц>/` (копии кадров, журнала, сохранений), манифест — `manifest-oracle-b.sha256`.

| Прогон | Что делает | Что показал |
|---|---|---|
| `b35-tent-own` (`tent-own.txt`) | новая партия → 25: лагерь (L (250, 450), рамка, правый клик по палатке, 25 с) → Escape → щелчок по отряду (421, 352) → правый клик по 25 (421, 355) → Tent (285, 165) → 3 с → вход в 25 **до Pause** → Escape → Pause, 3 с, Pause → вход → Escape → Save | до Pause: в журнале ни «Arrive», ни «Unit Died» — отряд не дошёл (время стоит); вход — «Tent-Placer: center: (46;79)», палатки нет. После Pause: «The caravan has arrived», «Arrive : there are 24 men in the building after arrive», «Unit Died»; вход — «Tent-Placer: center: (46;79)», « Tent Placed»; выход — «Unit Died» (пустой отряд из палатки); `end.tsg`: в 25 нет палатки и отряда, 110 человек, 24 бойца стоят у центра (клетки x 142…145, y 241…251, +0xfc = 3) |
| `b35-tent-own2` (`tent-own2.txt`) | то же без входа до Pause; Save в слот 1 перед входом (`before.tsg`), Save в слот 2 сразу после выхода (`after.tsg`) | `before.tsg`: палатка 714 в (0, 0), 24 внутри (как М4 этапа 10); `after.tsg`: палатки и отряда нет, 24 — на карте у палатки |

## Сверка порта (`port/tests/feedback-35b.test.ts`, тест «✅ эталон b35-tent-own2»)
`before.tsg` → Load (как человек) → правый клик по 25 → `tentCenter` = (46, 79) = строка журнала; 24 человека:
`[номер, x, y, подклетка +0xf8 & 0xf]` = `after.tsg` **24 из 24**; Escape → отряда нет, палатки нет, людей в 25 — как в
`after.tsg`. Палатка у порта встала в (47, 81) (сама клетка оригиналом не печатается — сверяется через места людей: они
считаются от неё).

## Тесты и мутации
`cd port && npx vitest run tests/feedback-35b.test.ts` — 10 тестов (каталог, лаборатория, сборка состояний, (0) так в
оригинале, (1) вход в 19 / в 25 / Attack на 15 / подчинённые, ✅ эталон). E2E: `tests/e2e/feedback-35b-game.spec.ts` (18,7 с).

Мутации (откат правки — тест краснеет), прогон `tests/feedback-35b.test.ts`:
| Мутация | Красные |
|---|---|
| M1: нет `placeTents` (палатка остаётся в (0, 0)) | 3: вход в 19, вход в 25, эталон |
| M2: нет `evictFromTents` (люди в палатке) | 3: те же |
| M3: нет FUN_081ce810 для причины 2 | 3: те же |
| M4: шаг спирали 6 = +1 вместо −1 | 2: вход в 19 (не у центра), эталон (клетки людей) |
| M5: подчинённые не ставятся за командиром | 1: «подчинённые отряда в палатке» |

## Что ещё прогнано (точечно)
`tsc --noEmit` (чисто, кроме чужого `feedback-35a.test.ts` в момент прогона); vitest: `placemen`, `camp`, `combat-rng-exact`,
`ai-tactics-enter-rng`, `economy-place`, `feedback-landing`, `playthrough/play-chain`, `playthrough/p2-chain`, `magic-exact`,
`missions-province`, `missions-records-province`, `panels-v2-tent`, `tent-hand`, `lab-catalog`, `balance-constants`,
`boundaries`, `assumptions` — зелёные. E2E (`--workers=1`, свой дев-сервер 5192): `feedback-35b-game` (18,7 с), `camp-game`, `landing-game` (3,5 мин, темп 100 %), `win-game` — зелёные; `tests/sound/*`, `province-view`, `tent-frames`, `view-frame` — зелёные.
