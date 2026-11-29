# Этап 35 — сверка с эталоном (реализатор А)

## Строка 13 — М1 «9 холмов»: жители после Finish
Живой эталон: сценарий `stages/35-feedback-5/src/oracle/capture.txt`, прогон `work/0-oracle/runs/e35-capture`, «до» —
`work/35-feedback-5/e35-capture/save00.tsg` (`src/make-saves.ts`: `arrived.tsg` записи С12 enter-19-win этапа 12 + 5 Lamal
у игрока), манифест `out/manifest-oracle-a.sha256`. Запуск:
`cd stages/35-feedback-5/src && node --import ./alias.mjs make-saves.ts && cd ../../0-oracle && out/run menu load
../35-feedback-5/src/oracle/capture.txt --saves ~/workspace/theocracy/work/35-feedback-5/e35-capture --id e35-capture`.
Касты по сохранениям — `node --import ./alias.mjs census.ts <tsg…>` (из `stages/35-feedback-5/src`).

| Что | Эталон | Порт | Итог |
|---|---|---|---|
| вход в 19 (Load, правый щелчок по 19, Ok окна s1) | `enter-info-19.png`, «Shell Changed to Province Shell» | вводом, `missionWins.modal` | ✅ |
| Check М1 | 5 × «You are captured a mission building.», «Mission complete», окно итога (`outcome.png`, LINES = 21) | 5 × `missionTargetCaptured`, окно итога | ✅ |
| Finish → ChangeOwner(19, 0, 1): жители | `save01.tsg`: у игрока Comm1 2, Spearman_Hero 1, Archer 8, Spearman 7, Swordsman 6, **Slave 118**, Lama 16; племени 7 — нет | `feedback-35a.test.ts`: та же таблица до числа (сравнивается и с файлом эталона) | ✅ после правки; до — Spearman 30, Archer 64, LamaDriver 4, Slave 35 ❌ |
| окно Victory | `battlestat.png`: ваши до 1/0/23/0/0/0/0, после 1/0/23/0/118/16/0; враги до 0/0/79/4/35/16/0, после 0 | `shell.windows.battleStat.cols` — те же 4 × 7 | ✅ |
| конец боя → Realm, 19 у игрока | «Battle situation end.», Ok → «Shell Restored to Realm Shell»; `save01.tsg` owner 0, 18 зданий у игрока | owner 0, Realm | ✅ |

Ещё ✅ (записи этапа 12, без запуска): `work/12-missions/scenarios/enter-19-win/after.tsg` — консоль `win`
(`Province_TransferTribe(…, 1)`) даёт ту же картину (118 рабов, 16 лам) — понижение и тем путём.

## Тесты и мутации
| Тест | Что | Результат |
|---|---|---|
| `port/tests/feedback-35a.test.ts` (7) | вводом от «до» эталона = записи; `built/fb35-m1-won` вводом; шов Realm → бой; каталог; лаборатория (`enterProvince` + 60 тактов → 118 рабов); кадры состояний | 7 из 7 |
| `port/tests/e2e/feedback-35a-game.spec.ts` (1) | `/play.html`, мышь: лаборатория → .tsg → Load → правый щелчок по 19 → Ok окон → 118 рабов, Victory, Realm | 1 из 1 (`E2E_PORT=5188 … --project=dev --workers=1`) |

Мутации (правка откатывалась в рабочей копии, тест запускался, правка возвращалась):
- `realm/province.ts`: шов не зовётся (`ops = null`) → `feedback-35a.test.ts` **4 из 7 красные** (вводом от эталона, вводом от
  fb35-m1-won, шов, лаборатория); e2e `feedback-35a-game` **красный** (`Slave` 35, ждали 118).
- `combat/tactics-ops.ts`: нет `changeOwnerMen` в шве → **3 из 7 красные** (оба прогона вводом, лаборатория).

Не сломаны (точечные прогоны после правки): см. раздел «Проверки» отчёта; записи и снимки существующих сценариев правка не
меняет (захват боем шёл кодом боя и раньше; Realm в закрытой провинции — как было).

## Проверки «нельзя ломать» (реализатор А, 2026-11-28)
- vitest (рабочая копия с правкой А): `combat-rng-exact`, `playthrough/play-chain`, `magic-exact`, `tests/sound/*`,
  `playthrough/p2-chain`, `c2-battle`, `win-path` — 21 файл, 248 из 248; кадровые `tests/*frames*`, `playthrough-lab`,
  `combat-game`, `app-frame-version` — 25 файлов, 467 из 467; `lab-catalog` — 597 из 597; `boundaries`, `balance-constants`,
  `combat-capture*`, `combat-owner-oracle`, `missions-*` (province, records-province, machine, daily), `late-fixes` — 147 из 147.
- e2e (`E2E_PORT=5188 --project=dev --workers=1`): `camp-game` ✅, `win-game` ✅; `landing-game` — ✅ на чистом worktree
  `34351279` (main + правка А, 4,1 мин); в общей рабочей копии вместе с правкой строки 14 (реализатор Б, `98771342` + его
  незакоммиченные `core/placemen.ts`, `economy/place.ts`) — ❌ (страница ушла в меню во время боя за 32, `theo.game` = null) —
  на стороне Б, передано менеджеру.
- `playthrough-assumptions` (сводка `stages/30-playthrough-2/out/assumptions-all.md`) отстаёт — пересобрать
  (`node --import stages/35-feedback-5/src/alias.mjs stages/30-playthrough-2/src/gen-assumptions-all.ts` из `port/`) после
  коммитов обоих реализаторов; сам не пересобирал, чтобы не втянуть незакоммиченное Б.

---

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

## Сдвиг ГСЧ в `late-missions` (m9, m10, m11, m12) — разбор Б по check №1
**Причина — правка строки 13** (`34351279`, `realm/province.ts changeOwner`), не правка строки 14: откат кода Б (`place.ts`,
`placemen.ts`) числа не меняет, откат `realm/province.ts` возвращает прежние. Province_ChangeOwner в **открытой** провинции
(игрок внутри: Start/Finish миссии, бегство) теперь идёт кодом боя (шов `BattleOps.changeOwnerMen`), как у оригинала 📖
0x81d6570 шаг (4): живым людям нового владельца — `Man_CmdStop(1)` (userCmd 0xd → Man_GoToWork, режим «отдых»), остальным
племенам 0…7 — Province_TransferTribe (выход из построек, vslot45). До этапа 35 Realm только переносил людей между списками,
а стоп помечал «не делается». Без стопа (мутация) m9, m11, m12 возвращаются к прежним числам; m10 сдвигает перенос людей.

Сверка по меткам эталона внутри провинции (`replayScene().rngTrace`, порт / эталон):
| Сцена | Было (до 35) | Стало | Вывод |
|---|---|---|---|
| m9 (Start: ChangeOwner(38, игрок, 0), 67 людей игрока) | inside0 −28, после выхода −26 | inside0 +12, после выхода +13 | ближе к эталону |
| m10 (бегство: ChangeOwner(38, 4)) | от exitConfirm до суток порт 27 чисел, эталон 167; итог +74 | порт 147 (эталон 167); итог +194 | на своём отрезке ближе; итог дальше — разрыв +214 копился раньше, в бою |
| m11, m12 (Finish М11: ChangeOwner(2, игрок, 1), 227 людей игрока) | отрезок inside0 → inside1 (35 кадров): порт 1896, эталон 1877 (+19) | порт 2048 (+171) | **дальше** ❓ |

Решено (Б, без человека): код оставлен — он повторяет Province_ChangeOwner оригинала, а откат стопа ради счётчика был бы
подгонкой (и ухудшил бы m9). `known` m9, m10, m11, m12 обновлены с этим объяснением в `port/tests/late-missions.test.ts`.
Остаток m11/m12 ❓: у оригинала тот же вызов; порт после стопа 227 людей тянет на ~0,7 числа на человека больше за 24 кадра —
поведение «стоп → отдых» в бою (combat/orders.ts CMD.stop, FUN_080aa400; Man_GoToWork) — кандидат на разбор с покадровой
записью эталона. Тест на правку — сами `known`: откат `realm/province.ts` к `34351279^` → 4 красных.

## Строка 14 — выжившие мутации валидатора №1 (заход 2, Б)
Код поведения не менялся; в `port/src/economy/place.ts` только `export` у `spiralSteps` и `spiral` (для теста формы спирали).
Новые тесты: `port/tests/feedback-35b-place.test.ts` (по коду оригинала 📖) и тест «Finish М1 … Man_CmdStop» в
`port/tests/feedback-35a.test.ts`. Каждая мутация внесена, прогон `feedback-35b-place` + `feedback-35b` (A1 — `feedback-35a`),
затем откат:
| Мутация | Тест | Откат |
|---|---|---|
| C7 нет `mixLeaveOrder` у Place палатки | «C7: … по одному Rnd на место выхода, на каждую палатку» (FUN_081b0410: n = числу мест выхода Tent; две палатки — 2n) | 1 красный |
| C8 место палатки без следа поставленных | «C8: две палатки встают в разные места» | 1 красный |
| C10 сторона кольца `2r + 1` | «C10, C6: спираль…» — первые 12 клеток FUN_0813be60: r = 1 от c − 1: −W, −W, +(W+1), +(W+1), +W, +W, −(W+1), −(W+1); r = 2 от c − 2; центр не проверяется | 1 красный |
| C6 `i <= last` | тот же тест: клетка с индексом `last` (local_1c) не проверяется | 1 красный |
| B8 нет `skip(tribe)` в выселении | «B8: племя, пропущенное расстановкой, из палатки не выселяется» | 1 красный |
| B11 мёртвые встают | «B11: мёртвый в палатке выселяется, но на карту не встаёт» | 1 красный |
| B5 нет `unk100 = 0` | «B5, B7: … +0x100 0, placed = 24» | 1 красный |
| B7 нет `placed++` | тот же тест (`r.placed`) | 1 красный |
| B12 нет `notFound++` | «B12: встать негде — notFound = 24» | 1 красный |
| A1 (строка 13) нет `Man_CmdStop` своим в `changeOwnerMen` | `feedback-35a`: «Finish М1 … своим людям в 19 — userCmd 0xd в кадре смены владельца» | 1 красный |

Манифест `manifest-oracle-b.sha256`: пути — от `~/workspace/theocracy/work/` (как `workDir()` тестов); тесты его не читают,
`before.tsg`/`after.tsg`/`game.log` берутся из `work/35-feedback-5/b/oracle/tent-own2/`.

Прогнано после: `tsc` (чисто); vitest — `feedback-35a`, `feedback-35b`, `feedback-35b-place`, `placemen`, `economy-place`,
`camp`, `tent-frames`, `tent-hand`, `tent-lab`, `combat-rng-exact`, `playthrough/play-chain`, `magic-exact`, `late-missions`,
`balance-constants`, `boundaries`, `assumptions`, `playthrough-assumptions`: 17 файлов, 199 тестов, зелёные.
