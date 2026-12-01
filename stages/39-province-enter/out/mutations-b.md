# Этап 39, реализатор Б — правки и мутации

Каждая правка поведения откатывалась (мутация) и прогонялся её тест: `npx vitest run tests/feedback-39b.test.ts -t <раздел>`
(13б — ещё AppSession со звуком). «Красный» — тест упал на мутанте; после — правка возвращена, тест зелёный.

| № | Правка (файл) | Мутация (откат) | Тест (tests/feedback-39b.test.ts, если не указано) | Проверена |
|---|---|---|---|---|
| M15a | `realm/province.ts` `setBuildingTribe`: Tent и RoadStone_N/S/W/E — племя 10 (FUN_081b0680) | `b.tribe = tribe` для всех | «setBuildingTribe…», «changeOwner закрытой…», «changeOwner с флагом…», «transferTribe…», «сценарий против эталона b39-owner-tent» — 5 красных | ✅ |
| M15b | `changeOwner`: постройки через `setBuildingTribe` | только в changeOwner `b.tribe = to` | «changeOwner закрытой…», «…с флагом», «b39-owner-tent» — 3 красных | ✅ |
| M15c | `transferTribe`: постройки from через `setBuildingTribe` | только в transferTribe `b.tribe = to` | «transferTribe (Province_TransferTribe)…» — красный | ✅ |
| M15d | (была) `transferTribeChain`: постройки from через `setBuildingTribe` | — | строка была мёртвой (W36 валидатора №2) — **удалена** в 03715265, см. «Сплошной проход» | удалена |
| M13a1 | `combat/squad.ts unassignWork`: у раба картинка груза `unkB1` := 0 (cMan_Slave::vslot61) | без этой строки | «Stop (s) носильщику…», ««идти» (правая кнопка)…» — 2 красных | ✅ |
| M13a2 | `economy/work.ts think`: раб с командой без места работы — команда, цель сброшены, картинка 0 | без этой строки | «Stop (s)…», ««идти»…» — 2 красных | ✅ |
| M13a3 | `unassignWork`: `if (!m.workBuilding) return` (cProvince::vslot61 — только при месте работы) | без проверки (W19) | «раб без места работы: ничего (картинка груза остаётся)» — красный (B20) | ✅ |
| M13v | `combat/orders.ts manMove`: `unassignWork` каждому «верхнему» выделенному (FUN_081c0fb0) | без вызова | ««идти» (правая кнопка) носильщику…» — красный; `tests/feedback-37.test.ts` «ученик внутри: «идти» — выходит и снят с работы» — красный | ✅ |
| M13b1 | `app/sound.ts soundActions`: по `leaveBuilding` — «select» на каждого внутри (трубы 8 и 0xf) | ветка не срабатывает | «soundActions: leaveBuilding…», «вводом: «+» ×3, «−», tkhg — 4 play button1…» — 2 красных | ✅ |
| M13b2 | `leaveAllSelects`: мёртвому внутри — 1 (только 0xf), живому — 2 | всем 2 | «soundActions: leaveBuilding…» — красный | ✅ |
| M13b3 | `app/session.ts`: `soundActions(actions, state)` — состояние партии для счёта | без состояния | «вводом: …tkhg — 4 play button1…» — красный | ✅ |
| M14 | `combat/requests.ts boxedIn`: без исключения для постройки-цели (FUN_08153360) | вернуть исключение этапа 37 (след цели — не преграда) | «к самой этой постройке — тоже отказ…», «сценарий против эталона b39-boxed…», `feedback-37.test.ts` «+» ×1: 794 … стоит — 3 красных | ✅ |
| N8/N9 (валидатор этапа 37) | — | след первой готовой постройки / всех построек — не преграда и для запроса к точке | «к точке: соседи — люди и след готовой постройки → сразу отказ» — красный на обоих (раньше эквивалентны) | ✅ |

Тесты этапа 37, изменённые по эталону: `tests/feedback-37.test.ts` «ученик внутри (fb37-school-students): «идти» — выходит и снят с
работы (FUN_081c0fb0)» — было ❓ «остаётся назначен»; «+» ×1: 794 зажат, назначен, стоит (✅ b39-boxed) — было «входит» (✅ e37-plus1 по
save01 после выхода); e2e `feedback-37-game` — «+» в новой школе: назначен 1, внутри 0.


## Сплошной проход (заход 3, по вердикту валидатора №2)

Скрипт — `stages/39-province-enter/src/mut-b.py <port отдельного worktree> [№…]`: по каждой строке поведения коммитов Б в `port/src`
(`realm/province.ts`, `economy/work.ts think`, `combat/squad.ts unassignWork`, `combat/orders.ts manMove`, `combat/requests.ts boxedIn`,
`app/sound.ts`, `app/session.ts`) — условие наоборот, граница ±1, удаление вызова или присваивания, замена числа/операнда; прогон
`tests/feedback-39b.test.ts` (+ `feedback-37.test.ts` у боя) `--maxWorkers=2 --bail=1`, возврат файла со сверкой. Мутировалось во
временном worktree `/tmp/claude-1000/wt39b` (удалён), итог — `work/39-province-enter/b/mut-b.jsonl`.

**44 мутации — 44 убиты, эквивалентных 0.** Выжившая первого прогона B18 (сброс картинки груза в экономике) — не мёртвая: снос
постройки (Building_Demolish → `economy/men.ts unassign`) снимает носильщика с работы мимо модуля боя; добавлен тест «снос стройки».

Мёртвый код убран вместо «эквивалентностей» (03715265):
- W36 валидатора: перевод построек в `transferTribeChain` — его единственный вызывающий `changeOwner` уже перевёл все постройки в
  `to` (палатки и камни — в 10), строка ничего не меняла ни в каком состоянии — удалена;
- `app/session.ts repeatActions`: состояние в `soundActions` повтора зажатой кнопки — tkhg не повторяется (нет `repeat`), ветка
  `leaveBuilding` там недостижима — возвращено как было.
W19 валидатора (`unassignWork` без проверки места работы) — теперь убита тестом «раб без места работы: ничего» (B20).

| № | Файл | Мутация | Тест, упавший первым | Итог |
|---|---|---|---|---|
| B01 | `realm/province.ts` | племя 10 → 9 | setBuildingTribe: Tent и RoadStone_N/S/W/E — всегда 10, прочие — новое племя 133ms | killed |
| B02 | `realm/province.ts` | без Tent | setBuildingTribe: Tent и RoadStone_N/S/W/E — всегда 10, прочие — новое племя 108ms | killed |
| B03 | `realm/province.ts` | без RoadStone_N | setBuildingTribe: Tent и RoadStone_N/S/W/E — всегда 10, прочие — новое племя 88ms | killed |
| B04 | `realm/province.ts` | без RoadStone_S | setBuildingTribe: Tent и RoadStone_N/S/W/E — всегда 10, прочие — новое племя 147ms | killed |
| B05 | `realm/province.ts` | без RoadStone_W | setBuildingTribe: Tent и RoadStone_N/S/W/E — всегда 10, прочие — новое племя 123ms | killed |
| B06 | `realm/province.ts` | без RoadStone_E | setBuildingTribe: Tent и RoadStone_N/S/W/E — всегда 10, прочие — новое племя 99ms | killed |
| B07 | `realm/province.ts` | условие наоборот | setBuildingTribe: Tent и RoadStone_N/S/W/E — всегда 10, прочие — новое племя 126ms | killed |
| B08 | `realm/province.ts` | transferTribe: мимо setBuildingTribe | transferTribe | killed |
| B09 | `realm/province.ts` | transferTribe: === → !== | transferTribe | killed |
| B10 | `realm/province.ts` | transferTribe: постройки не переводятся | transferTribe | killed |
| B11 | `realm/province.ts` | changeOwner: мимо setBuildingTribe | changeOwner закрытой провинции: палатка и дорожный камень — 10, остальные — новому владель | killed |
| B12 | `realm/province.ts` | changeOwner: постройки не переводятся | changeOwner с флагом | killed |
| B13 | `economy/work.ts` | не раб | Stop | killed |
| B14 | `economy/work.ts` | без «есть команда» | свободный раб с картинкой груза ≠ 0 | killed |
| B15 | `economy/work.ts` | место работы наоборот | Stop | killed |
| B16 | `economy/work.ts` | команда не сброшена | Stop | killed |
| B17 | `economy/work.ts` | цель не сброшена | Stop | killed |
| B18 | `economy/work.ts` | картинка не сброшена | носильщик с грузом, стройку снесли — место работы 0, команда сброшена, картинка 0 | killed (было: выжила — добавлен тест «снос стройки») |
| B19 | `economy/work.ts` | картинка ресурса 0, не «нет» | Stop | killed |
| B20 | `combat/squad.ts` | без проверки места работы (W19) | раб без места работы: ничего | killed |
| B21 | `combat/squad.ts` | > 0 → >= 0 | назначенных 0 — не уходит в минус; не раб — картинка не трогается 11ms | killed |
| B22 | `combat/squad.ts` | назначенных не −1 | «идти» | killed |
| B23 | `combat/squad.ts` | место работы не 0 | Stop | killed |
| B24 | `combat/squad.ts` | не раб | Stop | killed |
| B25 | `combat/squad.ts` | картинка 0 → 1 | Stop | killed |
| B26 | `combat/squad.ts` | каста 25 → 24 | Stop | killed |
| B27 | `combat/orders.ts` | «идти» не снимает с работы | «идти» | killed |
| B28 | `combat/orders.ts` | условие наоборот | «идти» | killed |
| B29 | `combat/requests.ts` | свободен наоборот | «+» ×1: раб 794, со всех сторон зажатый людьми и следом школы, назначен, но стоит | killed |
| B30 | `combat/requests.ts` | 7 соседей | свободен только сосед 7 — запрос к точке ставится | killed |
| B31 | `combat/requests.ts` | без соседа 0 | свободен только сосед 0 — запрос к точке ставится | killed |
| B32 | `combat/requests.ts` | никогда не зажат | «+» ×1: раб 794, со всех сторон зажатый людьми и следом школы, назначен, но стоит | killed |
| B33 | `combat/requests.ts` | check наоборот | «+» ×1: раб 794, со всех сторон зажатый людьми и следом школы, назначен, но стоит | killed |
| B34 | `app/sound.ts` | ветка tkhg не срабатывает | soundActions: leaveBuilding — 2 «select» на живого внутри 189ms | killed |
| B35 | `app/sound.ts` | < → <= | soundActions: leaveBuilding — 2 «select» на живого внутри 95ms | killed |
| B36 | `app/sound.ts` | нет постройки — 1 | soundActions: leaveBuilding — 2 «select» на живого внутри 105ms | killed |
| B37 | `app/sound.ts` | hp > 0 → >= 0 | soundActions: leaveBuilding — 2 «select» на живого внутри 118ms | killed |
| B38 | `app/sound.ts` | без «умирает» | hp 0, умирает | killed |
| B39 | `app/sound.ts` | без «призрак» | hp 0, умирает | killed |
| B40 | `app/sound.ts` | мёртвому 0 | soundActions: leaveBuilding — 2 «select» на живого внутри 90ms | killed |
| B41 | `app/sound.ts` | живому 1 (W40) | soundActions: leaveBuilding — 2 «select» на живого внутри 149ms | killed |
| B42 | `app/sound.ts` | умирает 2 → 3 | hp 0, умирает | killed |
| B43 | `app/sound.ts` | призрак 10 → 11 | hp 0, умирает | killed |
| B44 | `app/session.ts` | состояние не передано (W41) | вводом: «+» ×3, «−», tkhg — в кадре tkhg 4 play button1 на сервере игры | killed |
