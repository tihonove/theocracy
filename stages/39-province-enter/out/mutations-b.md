# Этап 39, реализатор Б — правки и мутации

Каждая правка поведения откатывалась (мутация) и прогонялся её тест: `npx vitest run tests/feedback-39b.test.ts -t <раздел>`
(13б — ещё AppSession со звуком). «Красный» — тест упал на мутанте; после — правка возвращена, тест зелёный.

| № | Правка (файл) | Мутация (откат) | Тест (tests/feedback-39b.test.ts, если не указано) | Проверена |
|---|---|---|---|---|
| M15a | `realm/province.ts` `setBuildingTribe`: Tent и RoadStone_N/S/W/E — племя 10 (FUN_081b0680) | `b.tribe = tribe` для всех | «setBuildingTribe…», «changeOwner закрытой…», «changeOwner с флагом…», «transferTribe…», «сценарий против эталона b39-owner-tent» — 5 красных | ✅ |
| M15b | `changeOwner`: постройки через `setBuildingTribe` | только в changeOwner `b.tribe = to` | «changeOwner закрытой…», «…с флагом», «b39-owner-tent» — 3 красных | ✅ |
| M15c | `transferTribe`: постройки from через `setBuildingTribe` | только в transferTribe `b.tribe = to` | «transferTribe (Province_TransferTribe)…» — красный | ✅ |
| M15d | `transferTribeChain`: постройки from через `setBuildingTribe` | только там `b.tribe = to` | — **эквивалентна**: transferTribeChain зовётся только из changeOwner, который до неё уже перевёл все постройки в `to` (палатку — в 10), строка постройки там ничего не меняет | эквивалентна (объяснено) |
| M13a1 | `combat/squad.ts unassignWork`: у раба картинка груза `unkB1` := 0 (cMan_Slave::vslot61) | без этой строки | «Stop (s) носильщику…», ««идти» (правая кнопка)…» — 2 красных | ✅ |
| M13a2 | `economy/work.ts think`: раб с командой без места работы — команда, цель сброшены, картинка 0 | без этой строки | «Stop (s)…», ««идти»…» — 2 красных | ✅ |
| M13a3 | `unassignWork`: `if (!m.workBuilding) return` (cProvince::vslot61 — только при месте работы) | — | рефакторинг: все прежние вызовы уже проверяли место работы (`if (m.workBuilding) unassignWork`), новый (`manMove`) — без проверки; у человека без места работы раньше было бы `workBuilding := 0` (то же), сброса картинки у раба без работы не бывает — поведение то же | эквивалентна (объяснено) |
| M13v | `combat/orders.ts manMove`: `unassignWork` каждому «верхнему» выделенному (FUN_081c0fb0) | без вызова | ««идти» (правая кнопка) носильщику…» — красный; `tests/feedback-37.test.ts` «ученик внутри: «идти» — выходит и снят с работы» — красный | ✅ |
| M13b1 | `app/sound.ts soundActions`: по `leaveBuilding` — «select» на каждого внутри (трубы 8 и 0xf) | ветка не срабатывает | «soundActions: leaveBuilding…», «вводом: «+» ×3, «−», tkhg — 4 play button1…» — 2 красных | ✅ |
| M13b2 | `leaveAllSelects`: мёртвому внутри — 1 (только 0xf), живому — 2 | всем 2 | «soundActions: leaveBuilding…» — красный | ✅ |
| M13b3 | `app/session.ts`: `soundActions(actions, state)` — состояние партии для счёта | без состояния | «вводом: …tkhg — 4 play button1…» — красный | ✅ |
| M14 | `combat/requests.ts boxedIn`: без исключения для постройки-цели (FUN_08153360) | вернуть исключение этапа 37 (след цели — не преграда) | «к самой этой постройке — тоже отказ…», «сценарий против эталона b39-boxed…», `feedback-37.test.ts` «+» ×1: 794 … стоит — 3 красных | ✅ |
| N8/N9 (валидатор этапа 37) | — | след первой готовой постройки / всех построек — не преграда и для запроса к точке | «к точке: соседи — люди и след готовой постройки → сразу отказ» — красный на обоих (раньше эквивалентны) | ✅ |

Тесты этапа 37, изменённые по эталону: `tests/feedback-37.test.ts` «ученик внутри (fb37-school-students): «идти» — выходит и снят с
работы (FUN_081c0fb0)» — было ❓ «остаётся назначен»; «+» ×1: 794 зажат, назначен, стоит (✅ b39-boxed) — было «входит» (✅ e37-plus1 по
save01 после выхода); e2e `feedback-37-game` — «+» в новой школе: назначен 1, внутри 0.
