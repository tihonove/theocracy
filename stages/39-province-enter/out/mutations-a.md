# Этап 39, реализатор А — правки и мутации

Каждая правка поведения откатывалась (мутация — замена строки в `port/src`, скрипт — точная замена и обратная), прогон
`npx vitest run tests/feedback-39a.test.ts tests/feedback-39a-states.test.ts`; «красный» — сколько тестов упало.
M1 — отдельно (до второго файла), M2, M4, M16, M19 сначала выжили — дописаны тесты, повтор — красные. Доработка №3 (вердикт
валидатора №1): V25…V25c, V19 — его выжившие мутации; V32, V33, K* — свой проход по правкам d1dca779, e5c6f086, e4748276, 761a862d,
67e2a738 (ветки «нет шва», новые функции швов, края): тесты дописаны, каждая мутация — красная.

| № | Правка (файл) | Мутация (откат) | Тест, который краснеет | Проверена |
|---|---|---|---|---|
| M1 | ReplaceToSmallMap при выходе (`combat/enter.ts` `emuModeAll`) | вызов убран | `feedback-39a`: строка 11 — новая партия → Y.tsg, b36-march-reenter, b36-inside-reenter (3 красных) | ✅ |
| M2 | ChangeToEmuMode снимает с матрицы людей до переноса (`enter.ts`, `removeFromGrid`) | убрано | `feedback-39a-states`: «выход: ушедший в emu снят с матрицы…» | ✅ (повтор) |
| M3 | выселение всех из построек (`core/placemen.ts` `evictFromBuildings`) | работники с местом работы не выселяются (как до этапа) | s6-year R, s6 after.tsg, «работники: сначала не рабы…» (3) | ✅ |
| M4 | работники этой провинции пропускаются проходами по кастам (`placeVoidMen`) | не пропускаются | `feedback-39a-states`: «s6-year, кадр 1: люди в постройках…» (1616, 1632, 1633 — (−1, −1)) | ✅ (повтор) |
| M5 | FUN_081b78e0: menInside + 1 < room (`economy/work.ts` `takeWorker`) | menInside < room | «не раб: FUN_081b78e0…» | ✅ |
| M6 | квота носильщиков q + рабов внутри < назначенных | без q | place-* R, after.tsg, кадр 0 (6) | ✅ |
| M7 | стадия носильщика ⌊2·Rnd⌋ ≠ 0 → 1 (`carrierOnRoute`) | наоборот | place-* R, after.tsg, кадр 0 (4) | ✅ |
| M8 | начальный порядок мест выхода — статическая инициализация (`economy/place.ts` `leaveOrder`) | порядок построения | s6-year R, кадр 0, порядок Place/палаток (3) | ✅ |
| M9 | один список у RoadStone_N/S/W/E (`leaveListKey`) | по типу | «дорожные камни…» | ✅ |
| M10 | постройка работы в другой провинции — снять с работы (`fireAway`) | убрано | «работник с постройкой работы в другой провинции…» | ✅ |
| M11 | PlaceInferior: клетка строя (`placeInferior`, шов formPos) | клетка командира | «одиночка в клетке будущего места подчинённого» | ✅ |
| M12 | prov.vslot35 подчинённых командира в постройке | убрано | «prov.vslot35 в конце…» | ✅ |
| M13 | PlaceInferior: нет точного пути — у командира (menReach) | проверка пути убрана | «PlaceInferior: нет точного пути…» | ✅ |
| M14 | BattleOps.bldRoute — путь от старта (reverse, dir ^ 4) (`combat/tactics-ops.ts`) | без разворота | place-* R, after.tsg, кадр 0 (5) | ✅ |
| M15 | курсор переноски ++ до проверки | после | «курсор переноски…» | ✅ |
| M16 | проходы работников: сначала не рабы, потом рабы | наоборот | «работники: сначала не рабы…» (после правки теста — двое не рабов последними в списке) | ✅ (повтор) |
| M17 | FUN_081b7c40 перемешивает список мест выхода (ГСЧ) | не перемешивает | place-* R, after.tsg, кадр 0 (4) | ✅ |
| M18 | палатки — после всех построек (было, хвост валидатора 35) | палатка по месту в списке | «вход: Place построек по списку…, палатки — в конце» | ✅ |
| M19 | Man_PlaceOnMap не ставит на матрицу вошедшего в постройку | ставит | «вошедший в постройку… клетку не занимает» | ✅ (повтор) |
| M20 | выход из постройки у человека без места (−1, −1) — поиск от клетки постройки (`combat/orders.ts` `leaveBuilding`) | от (x, y) человека | `tests/feedback-37.test.ts`: «ученик внутри… «идти»», «выход без флага», «выход с флагом» (3 красных) | ✅ |
| M21 | ReplaceToSmallMap: нет места в рамке — Man_Die (`combat/enter.ts`) | не убивать | `tests/combat-lightning.test.ts` «бой в кадрах…» (оба живы, предмет не упал) | ✅ |
| V25 | BattleOps.menReach: окно со своей матрицей (`combat/route.ts` `windowGraph` `isFree`) | `open` — сетка боя `freeCell(g)` | `feedback-39a-reach`: «путь есть / нет — по СВОЕЙ матрице…» | ✅ (доработка №3) |
| V25b | `combat/tactics-ops.ts` `menReach` | всегда «нет пути» | то же | ✅ |
| V25c | `menReach` | всегда «путь есть» | то же + «нет пути — у командира…» (2) | ✅ |
| V32 | связка `core/step.ts`: hooks.menReach ← BattleOps.menReach | не передан | `feedback-39a-reach`: «нет пути — у командира; путь есть — у клетки строя…» | ✅ |
| V33 | связка `core/step.ts`: hooks.formPos ← BattleOps.formPos | не передан | то же | ✅ |
| V19 | `LEAVE_STATIC_INIT` — порядок конструкторов | Store1 ↔ Farm1 | «начальный — статическая инициализация…» (ряд 55 длин эталона) | ✅ |
| K9 | Building_CanTakeWorker: нужное сырьё без запаса — к источнику | ветка выключена | «нужное сырьё без запаса…» | ✅ |
| K7 | после 8 попыток — AddMan | убран | «восемь попыток без дела…» | ✅ |
| K8a | FUN_081b7c40: путь короче 2 — нет | < 1 | «путь короче 2 шагов или нет свободного места выхода…» | ✅ |
| K8b | FUN_081b7c40: нет свободного места выхода — нет | место подставлено | то же | ✅ |
| K14 | AddMan: menInside < room | ≤ | «AddMan (cBuilding::vslot7)…» | ✅ |
| K5 | PlaceInferior: мёртвый не ставится | проверка убрана | «PlaceInferior: мёртвый подчинённый не ставится…» | ✅ |
| K13 | fireAway: назначенных не ниже 0 | без проверки | то же | ✅ |
| K18 | fireAway: постройки нет нигде — с работы не снимать | снимать | то же (хэндл 0x1fff) | ✅ |
| K15 | ReplaceToSmallMap: rsFrom — новое место | не писать | `feedback-39a-reach`: «вне рамки — в ближайшую клетку рамки…» | ✅ |
| K16 | ReplaceToSmallMap: ширина рамки W − 0x28 | W − 0x14 | то же (человек справа (90, 100) → (79, 78)) | ✅ |
| K17 | FUN_081525c0: непроходимое начало — кольца | начало как есть | то же (непроходимая (10, 100) → (20, 79)) | ✅ |
| — | тест этапа 36 «рамка края мира» (ожидание после выхода — (73, 120)) | — | следствие M1 | — |

Вне мутаций (поведение не менялось, только тест): порядок Place/палаток при входе (M18 — проверка, что тест краснеет).

## Сплошной проход (доработка №4, вердикт валидатора №2)

Скрипт — `stages/39-province-enter/src/mutate_a.py` (список: номер, файл, что заменить, на что, тесты; эквивалентные — с причиной),
прогон — во временном worktree (`git worktree add --detach /tmp/claude-1000/wt39a HEAD`), `npx vitest run <тесты> --maxWorkers=2`.
Логи — `~/workspace/theocracy/work/39-province-enter/mut-a/` (sweep.log — первый проход, sweep2.log — повтор выживших, sweep-final.log — итог).

**Итог: 145 мутаций — 126 красных, 19 эквивалентных (причина в строке), выживших 0.** Первый проход: выжили 20 —
P04, P06, P10, P12, P14, P19, P23, P32, S02, E20, R02, R14, R21, R24, R28, R34, R35, R39, R44, T05; на 18 дописаны тесты
(`feedback-39a-branches.test.ts`, `feedback-39a-reach.test.ts`), R39 и T05 — эквивалентны; P10 вскрыл расхождение с оригиналом —
исправлено (24c531a4, FUN_081ce810 у мёртвого работника). Валидатора W22…W31, W10, W11, W14, W18 — это E07, E12, E14, E15, E16, E19, R14,
R20, R07, O02 (все красные); W23 — E09 (эквивалентна).

| № | файл:строка | было | стало | итог |
|---|---|---|---|---|
| P01 | `src/core/placemen.ts:148` | `const full = !!hooks?.takeWorker;` | `const full = false;` | красная (19): призрак (doing 10) в постройку командира не входит (prov.vslot35: Fatal «man is ghost» — |
| P02 | `src/core/placemen.ts:150` | `if (full) fireAway(save, province, skip);` | `// MUT` | красная (3): fb39-worker-away: раб с работой в другой провинции — при входе снят с работы и на карте  |
| P03 | `src/core/placemen.ts:151` | `evictFromBuildings(p, full ? () => false : working, skip);` | `evictFromBuildings(p, working, skip);` | красная (6): fb39-hut-carriers: в Realm 8 внутри; адрес со входом — внутри n − q, остальные на карте  |
| P04 | `src/core/placemen.ts:153` | `if (!full) p.men.forEach((l, tribe) => {` | `if (true) p.men.forEach((l, tribe) => {` | красная (1): работник этой провинции на карте клетку заранее не занимает: одиночка в его клетке остаё |
| P05 | `src/core/placemen.ts:161` | `if (alive(m) && m.building === 0 && m.x !== VOID && inDiamon` | `if (alive(m) && m.x !== VOID && inDiamond(m.x, m.y)) occupy(` | красная (1): вошедший в постройку (x, y остаются) клетку на матрице не занимает — следующий встаёт в  |
| P06 | `src/core/placemen.ts:161` | `if (alive(m) && m.building === 0 && m.x !== VOID && inDiamon` | `if (m.building === 0 && m.x !== VOID && inDiamond(m.x, m.y))` | красная (1): мёртвый работник, не взятый в постройку, клетку не занимает (Man_PlaceOnMap: только живо |
| P07 | `src/core/placemen.ts:161` | `if (alive(m) && m.building === 0 && m.x !== VOID && inDiamon` | `if (alive(m) && m.building === 0 && inDiamond(m.x, m.y)) occ` | эквивалентна: x = 0xffff вне ромба (inDiamond: x < 3W ≤ 3·0x1000) — условие уже ложно |
| P08 | `src/core/placemen.ts:174` | `const f = search(b.x * MAN_X + (~ly & 1), ly * MAN_X);` | `const f = search(b.x * MAN_X + (ly & 1), ly * MAN_X);` | красная (3): s3-built (вводом: Load, вход, ≈3,5 с, Escape): все люди 25 = записи place-* R этапа 7 74 |
| P09 | `src/core/placemen.ts:173` | `const ly = b.y + (b.h >> 1);     const f = search(` | `const ly = b.y;     const f = search(` | красная (3): s3-built (вводом: Load, вход, ≈3,5 с, Escape): все люди 25 = записи place-* R этапа 7 91 |
| P10 | `src/core/placemen.ts:171` | `const b = bld.get(m.unk100);     if (!b) return;` | `const b = bld.get(m.unk100);     if (!b \|\| !alive(m)) return` | красная (2): мёртвый работник, не взятый в постройку, клетку не занимает (Man_PlaceOnMap: только живо |
| P10b | `src/core/placemen.ts:224` | `if (fromBuilding(x) && alive(x)) { placeFromBuilding(x); onM` | `if (fromBuilding(x)) { placeFromBuilding(x); onMap(x); }` | красная (1): без шва экономики (по-старому): мёртвый подчинённый из постройки места не получает 35ms |
| P11 | `src/core/placemen.ts:184` | `if (fromBuilding(m)) { placeFromBuilding(m); onMap(m); retur` | `if (fromBuilding(m)) { placeFromBuilding(m); return; }` | красная (3): s3-built (вводом: Load, вход, ≈3,5 с, Escape): все люди 25 = записи place-* R этапа 7 75 |
| P12 | `src/core/placemen.ts:198` | `...list.singles.filter(m => !full \|\| !working(m))]` | `...list.singles.filter(m => !working(m))]` | красная (1): без шва экономики (по-старому): работник этой провинции без места (из Realm, причина 1)  |
| P13 | `src/core/placemen.ts:221` | `} else if (m.x !== VOID \|\| fromBuilding(m)) {` | `} else if (m.x !== VOID) {` | красная (3): s3-built (вводом: Load, вход, ≈3,5 с, Escape): все люди 25 = записи place-* R этапа 7 74 |
| P14 | `src/core/placemen.ts:224` | `if (!full) for (const x of list.groups` | `if (true) for (const x of list.groups` | красная (1): шов экономики есть: подчинённый из постройки встаёт только через PlaceInferior — клетку  |
| P15 | `src/core/placemen.ts:228` | `if (!full) return res;` | `if (false) return res;` | красная (12): без шва экономики (по-старому): мёртвый подчинённый из постройки места не получает 47ms |
| P16 | `src/core/placemen.ts:233` | `if (!alive(g.leader)) continue;     for (const m of g.member` | `for (const m of g.members) placeInferior` | эквивалентна: у мёртвого командира подчинённых нет: FUN_080974d0 при смерти выводит их из отряда (leaveSquad); в .tsg отряд мёртвого не пишется |
| P17 | `src/core/placemen.ts:238` | `for (const slaves of [false, true])` | `for (const slaves of [true, false])` | красная (1): работники: сначала не рабы (FUN_081b78e0), потом рабы (Building_CanTakeWorker); не взят  |
| P18 | `src/core/placemen.ts:239` | `if ((m.caste === SLAVE) !== slaves \|\| !m.workBuilding) conti` | `if ((m.caste === SLAVE) !== slaves) continue;` | эквивалентна: workBuilding 0/undefined → bld.get(0) нет (хэндлы ≥ 1) → следующая строка continue |
| P19 | `src/core/placemen.ts:241` | `if (!b) continue; // постройки работы в провинции нет (снесе` | `// MUT` | красная (1): постройки работы нет нигде (vslot 0xf0 = 0) — в проходы работников не идёт 34ms |
| P20 | `src/core/placemen.ts:244` | `placeFromBuilding(m); // FUN_081ce810     }     onMap(m); //` | `}     onMap(m); // Man_PlaceOnMap` | красная (3): мёртвый работник, не взятый в постройку, клетку не занимает (Man_PlaceOnMap: только живо |
| P21 | `src/core/placemen.ts:243` | `m.voidPosReason = REASON_FROM_BUILDING; m.unk100 = b.index; ` | `m.voidPosReason = REASON_FROM_BUILDING; m.unk100 = 0; m.x = ` | красная (3): мёртвый работник, не взятый в постройку, клетку не занимает (Man_PlaceOnMap: только живо |
| P22 | `src/core/placemen.ts:245` | `}     onMap(m); // Man_PlaceOnMap   }` | `}   }` | красная (1): s3-built, кадр 0 после входа = трассе эталона: место (x, y) и постройка всех 112; носиль |
| P23 | `src/core/placemen.ts:250` | `if (!b \|\| m.building !== 0 \|\| m.doing === DOING_GHOST` | `if (!b \|\| m.doing === DOING_GHOST` | красная (1): пропущенное племя (бой): уже сидящий в постройке подчинённый командира второй раз не вхо |
| P24 | `src/core/placemen.ts:250` | `if (!b \|\| m.building !== 0 \|\| m.doing === DOING_GHOST` | `if (!b \|\| m.building !== 0` | красная (1): призрак (doing 10) в постройку командира не входит (prov.vslot35: Fatal «man is ghost» — |
| P25 | `src/core/placemen.ts:251` | `m.building = b.index;   };` | `};` | красная (3): призрак (doing 10) в постройку командира не входит (prov.vslot35: Fatal «man is ghost» — |
| P26 | `src/core/placemen.ts:254` | `if (g.leader.workBuilding && g.leader.building === 0) enter(` | `if (g.leader.workBuilding) enter(` | эквивалентна: enter() сам выходит при m.building ≠ 0 (P23) |
| P27 | `src/core/placemen.ts:255` | `for (const g of l.groups) if (g.leader.building) for (const ` | `for (const g of l.groups) for (const m of g.members)` | эквивалентна: building = 0 → bld.get(0) нет → enter() выходит на !b |
| P28 | `src/core/placemen.ts:262` | `function placeInferior(m: Man, leader: Man): void {     if (` | `function placeInferior(m: Man, leader: Man): void {` | красная (1): PlaceInferior: мёртвый подчинённый не ставится; снятие с работы не уводит назначенных ни |
| P29 | `src/core/placemen.ts:264` | `const fp = hooks?.formPos ? hooks.formPos(m) : { x: leader.x` | `const fp = hooks?.formPos ? hooks.formPos(m) : { x: 0, y: 0 ` | красная (1): без шва formPos — клетка строя = клетка командира (так у нестроевого): подчинённый рядом |
| P30 | `src/core/placemen.ts:266` | `if (!inDiamond(m.x, m.y) \|\| !free(m.x, m.y)) {` | `if (!free(m.x, m.y)) {` | эквивалентна: free() вне ромба ложно: тип клетки — mapByte → null вне карты → standable = false |
| P31 | `src/core/placemen.ts:268` | `if (f) put(m, f); else res.notFound++; // «PlaceInferior` | `if (f) put(m, f); // «PlaceInferior` | эквивалентна: счётчик PlaceResult: step.ts его не читает (правила не меняются), читают только тесты расстановки |
| P32 | `src/core/placemen.ts:270` | `{ x: m.x, y: m.y }, free) : true;` | `{ x: m.x, y: m.y }, free) : false;` | красная (1): без шва menReach путь считается найденным ❓: подчинённый — у клетки строя 29ms |
| P33 | `src/core/placemen.ts:272` | `const f = search(leader.x, leader.y);` | `const f = search(m.x, m.y);` | красная (2): PlaceInferior: нет точного пути от командира (FUN_0814fd20) — место у командира (FUN_081 |
| P34 | `src/core/placemen.ts:275` | `res.placed++;     onMap(m);   }` | `onMap(m);   }` | эквивалентна: счётчик PlaceResult (см. P31) |
| P35 | `src/core/placemen.ts:287` | `if (!l \|\| skip?.(tribe)) return;     for (const m of l.singl` | `if (!l) return;     for (const m of l.singles) {` | красная (1): пропущенное племя (бой: ставит cBattleAI::Init) не снимается с работы в другой провинции |
| P36 | `src/core/placemen.ts:289` | `if (!m.workBuilding \|\| here.has(m.workBuilding)) continue;` | `if (here.has(m.workBuilding ?? 0)) continue;` | эквивалентна: workBuilding 0 → find(index 0) нет (хэндлы ≥ 1) → continue |
| P37 | `src/core/placemen.ts:292` | `if (b.assignedMen[m.caste] > 0) b.assignedMen[m.caste]--;` | `b.assignedMen[m.caste]--;` | красная (1): PlaceInferior: мёртвый подчинённый не ставится; снятие с работы не уводит назначенных ни |
| P38 | `src/core/placemen.ts:293` | `m.workBuilding = 0;     }   });` | `}   });` | красная (3): fb39-worker-away: раб с работой в другой провинции — при входе снят с работы и на карте  |
| P39 | `src/core/placemen.ts:291` | `if (!b) continue; // постройки нет — vslot 0xf0 = 0, работни` | `if (!b) { m.workBuilding = 0; continue; }` | красная (1): PlaceInferior: мёртвый подчинённый не ставится; снятие с работы не уводит назначенных ни |
| S01 | `src/core/step.ts:171` | `const hooks: EnterHooks \| undefined = eco.takeWorker ? {` | `const hooks: EnterHooks \| undefined = false ? {` | красная (9): fb39-worker-away: раб с работой в другой провинции — при входе снят с работы и на карте  |
| S02 | `src/core/step.ts:173` | `addMan: eco.addMan ? (b, m) => eco.addMan!(s, c.province, b,` | `addMan: undefined,` | красная (1): командир-работник (vslot 0xf4) вне постройки входит в постройку работы при входе в прови |
| S03 | `src/core/step.ts:174` | `formPos: ops ? m => ops.formPos(m) : undefined,` | `formPos: undefined,` | красная (1): нет пути — у командира; путь есть — у клетки строя; спрошен путь от командира к месту по |
| S04 | `src/core/step.ts:175` | `menReach: ops?.menReach ? (a, b, f) => ops.menReach!(a, b, f` | `menReach: undefined,` | красная (1): нет пути — у командира; путь есть — у клетки строя; спрошен путь от командира к месту по |
| E01 | `src/economy/work.ts:395` | `if (!(b.menInside < roomOf(b.type, ctx.params))) return fals` | `if (!(b.menInside <= roomOf(b.type, ctx.params))) return fal` | красная (1): AddMan (cBuilding::vslot7): menInside < room — иначе не впускает 78ms |
| E02 | `src/economy/work.ts:396` | `if (!b.workers.includes(m.index)) b.workers.push(m.index);  ` | `b.workers.push(m.index);   b.menInside++;` | эквивалентна: в проходах работника нет в списке людей постройки — выселены все (шаг 1 FUN_081ca040) |
| E03 | `src/economy/work.ts:396` | `if (!b.workers.includes(m.index)) b.workers.push(m.index);  ` | `if (!b.workers.includes(m.index)) b.workers.push(m.index);` | красная (2): внутрь — только при menInside + 1 < room (одно место — не по квоте, а AddMan в конце) 37 |
| E04 | `src/economy/work.ts:412` | `const enter = () => { if (!addMan(b, m, ctx)) return false; ` | `const enter = () => { if (!addMan(b, m, ctx)) return false; ` | красная (12): «внутри» — только рабы (+0xb3 == 0x19): не раб внутри квоту не занимает 41ms |
| E05 | `src/economy/work.ts:413` | `if (m.caste !== C.Slave) return b.menInside + 1 < room && en` | `if (m.caste !== C.Slave) return b.menInside + 1 <= room && e` | красная (1): не раб: FUN_081b78e0 — внутрь только при menInside + 1 < room 53ms |
| E06 | `src/economy/work.ts:413` | `if (m.caste !== C.Slave) return b.menInside + 1 < room && en` | `if (m.caste !== C.Slave) return b.menInside + 1 < room; // F` | красная (1): не раб: FUN_081b78e0 — внутрь только при menInside + 1 < room 28ms |
| E07 | `src/economy/work.ts:416` | `const base = n + (b.underConstruction ? b.assignedMen[C.Buil` | `const base = n + 0 + (master !== C.none ? b.assignedMen[mast` | красная (1): у стройки в базу квоты входят строители (+0xbe[8]): 4 раба + 4 строителя, 50 % — q = 4,  |
| E08 | `src/economy/work.ts:416` | `const base = n + (b.underConstruction ? b.assignedMen[C.Buil` | `const base = n + (b.underConstruction ? b.assignedMen[C.Buil` | красная (1): в базу квоты входят назначенные мастера (vslot 0x58 ≠ «*»): 2 раба + 2 мастера, 50 % — q |
| E09 | `src/economy/work.ts:417` | `const q = Math.min(Math.trunc((base * transportPercent(b, ct` | `const q = Math.trunc((base * transportPercent(b, ctx)) / PER` | эквивалентна: q входит только в q + inside < n: при ⌊…⌋ ≥ n и q = n, и q = ⌊…⌋ дают «нет» (inside ≥ 0) |
| E10 | `src/economy/work.ts:417` | `const q = Math.min(Math.trunc((base * transportPercent(b, ct` | `const q = Math.min(Math.round((base * transportPercent(b, ct` | красная (3): q — целая часть: 3 раба, 50 % — q = ⌊1,5⌋ = 1: внутрь двое, третий — нет 41ms |
| E11 | `src/economy/work.ts:418` | `if (b.menInside + 1 < room) {     const all` | `if (b.menInside + 1 <= room) {     const all` | красная (1): внутрь — только при menInside + 1 < room (одно место — не по квоте, а AddMan в конце) 17 |
| E12 | `src/economy/work.ts:420` | `const inside = b.workers.filter(i => all.get(i)?.caste === C` | `const inside = b.workers.length;` | красная (1): «внутри» — только рабы (+0xb3 == 0x19): не раб внутри квоту не занимает 38ms |
| E13 | `src/economy/work.ts:421` | `if (q + inside < n && enter()) return true;` | `if (q + inside <= n && enter()) return true;` | красная (21): у стройки в базу квоты входят строители (+0xbe[8]): 4 раба + 4 строителя, 50 % — q = 4,  |
| E14 | `src/economy/work.ts:425` | `w.cursor = w.cursor + 1 > MAX_CURSOR ? 0 : w.cursor + 1;` | `w.cursor = w.cursor + 1 > MAX_CURSOR - 1 ? 0 : w.cursor + 1;` | красная (1): курсор 5 → 6: драгоценности (6) ювелирной — на склад 53ms |
| E15 | `src/economy/work.ts:424` | `for (let k = 0; k <= CARRY_TRIES; k++) {` | `for (let k = 0; k < CARRY_TRIES; k++) {` | красная (1): восьмая попытка — тот же ресурс, что первая: первый раз пути нет, восьмой — есть 53ms |
| E16 | `src/economy/work.ts:429` | `if (consumes(b, r) && b.stock[r] === 0) {` | `if (consumes(b, r)) {` | красная (1): нужное сырьё с запасом — не везут, дальше по курсору (нефрит без запаса) 49ms |
| E17 | `src/economy/work.ts:429` | `{ if (w.sources[r]) ok = carrierOnRoute(` | `{ ok = carrierOnRoute(` | красная (1): нет источника / нет склада — FUN_081b7c40 не зовётся (ГСЧ не тратится) 39ms |
| E18 | `src/economy/work.ts:430` | `else if (produces(b, r) && w.store) ok` | `else if (produces(b, r)) ok` | красная (1): нет источника / нет склада — FUN_081b7c40 не зовётся (ГСЧ не тратится) 34ms |
| E19 | `src/economy/work.ts:431` | `} else if (b.needLeft[r] !== 0 && b.stock[r] === 0 && w.sour` | `} else if (b.stock[r] === 0 && w.sources[r]) ok` | красная (2): у стройки в базу квоты входят строители (+0xbe[8]): 4 раба + 4 строителя, 50 % — q = 4,  |
| E20 | `src/economy/work.ts:431` | `} else if (b.needLeft[r] !== 0 && b.stock[r] === 0 && w.sour` | `} else if (b.needLeft[r] !== 0 && w.sources[r]) ok` | красная (1): needLeft ≠ 0, но запас есть (stock ≠ 0) — дальше по курсору 49ms |
| E21 | `src/economy/work.ts:432` | `if (ok) return true;   }   enter();` | `}   enter();` | красная (15): курсор 5 → 6: драгоценности (6) ювелирной — на склад 55ms |
| E22 | `src/economy/work.ts:432` | `if (ok) return true;   }   enter();` | `if (ok) return true;   }   // MUT` | красная (2): восемь попыток без дела — AddMan (вошёл) и false 35ms |
| E23 | `src/economy/work.ts:449` | `if (cells.inMen(c.x, c.y) && cells.free(c.x, c.y)) { at = c;` | `if (cells.free(c.x, c.y)) { at = c; break; }` | эквивалентна: настоящая free() (placemen cellTools) вне ромба ложна (тип клетки null) — inMen лишь повторяет её |
| E24 | `src/economy/work.ts:449` | `if (cells.inMen(c.x, c.y) && cells.free(c.x, c.y)) { at = c;` | `if (cells.inMen(c.x, c.y) && cells.free(c.x, c.y)) { at = c;` | красная (1): s3-built, кадр 0 после входа = трассе эталона: место (x, y) и постройка всех 112; носиль |
| E25 | `src/economy/work.ts:451` | `mixLeaveOrder(order, ctx.rng);   const tb` | `const tb` | красная (4): s3-built (вводом: Load, вход, ≈3,5 с, Escape): все люди 25 = записи place-* R этапа 7 73 |
| E26 | `src/economy/work.ts:453` | `if (!at \|\| !tb) return false;` | `if (!at) return false;` | эквивалентна: цель — источник/склад из findNearestSources по постройкам этой же провинции: buildingByIndex её находит |
| E27 | `src/economy/work.ts:455` | `if (!route \|\| route.length < MIN_ROUTE) return false;` | `if (!route \|\| route.length < MIN_ROUTE - 1) return false;` | красная (1): FUN_081b7c40: путь короче 2 шагов или нет свободного места выхода — не носильщик 27ms |
| E28 | `src/economy/work.ts:457` | `k = rndScaled(ctx.rng, route.length - 1); i < k; i++)` | `k = rndScaled(ctx.rng, route.length); i < k; i++)` | красная (3): s3-built (вводом: Load, вход, ≈3,5 с, Escape): все люди 25 = записи place-* R этапа 7 10 |
| E29 | `src/economy/work.ts:457` | `i < k; i++) { const d = DIRS[c.y & 1][route[i]];` | `i < k; i++) { const d = DIRS[0][route[i]];` | красная (3): s3-built: вход → выход в тот же кадр, что эталон (rndshim, s3/after.tsg) — все люди 25 7 |
| E30 | `src/economy/work.ts:459` | `const f = cells.search(ctr.x, ctr.y);   if (!f) return false` | `const f = cells.search(ctr.x, ctr.y) ?? ctr;` | красная (1): FUN_081b7c40: свободной клетки у точки пути нет — не носильщик 33ms |
| E31 | `src/economy/work.ts:462` | `m.x = f.x; m.y = f.y; m.voidPosReason = VOID_PLACED; m.unk10` | `m.x = f.x; m.y = f.y; m.unk100 = 0;` | красная (1): носильщик: причина 3, +0x100 = 0, подклетка по клетке, картинка груза по стадии (FUN_082 |
| E32 | `src/economy/work.ts:462` | `m.x = f.x; m.y = f.y; m.voidPosReason = VOID_PLACED; m.unk10` | `m.x = f.x; m.y = f.y; m.voidPosReason = VOID_PLACED;` | красная (1): носильщик: причина 3, +0x100 = 0, подклетка по клетке, картинка груза по стадии (FUN_082 |
| E33 | `src/economy/work.ts:463` | `m.unkF8 = (m.unkF8 & F8_HIGH) \| ((sub[1] << SUB_SHIFT) \| sub` | `const stage` | красная (1): носильщик: причина 3, +0x100 = 0, подклетка по клетке, картинка груза по стадии (FUN_082 |
| E34 | `src/economy/work.ts:464` | `const stage = rndScaled(ctx.rng, STAGES) !== 0 ? 1 : 0;` | `const stage = rndScaled(ctx.rng, STAGES) !== 0 ? 0 : 1;` | красная (4): s3-built (вводом: Load, вход, ≈3,5 с, Escape): все люди 25 = записи place-* R этапа 7 76 |
| E35 | `src/economy/work.ts:467` | `w.goal = null; w.leave = false;   m.unkB1` | `m.unkB1` | эквивалентна: resetWork при входе удаляет m.work до расстановки — workOf() отдаёт goal = null, leave = false |
| E36 | `src/economy/work.ts:468` | `m.unkB1 = SHAPE[stage ? res2 : res1];` | `m.unkB1 = SHAPE[res1];` | красная (1): носильщик: причина 3, +0x100 = 0, подклетка по клетке, картинка груза по стадии (FUN_082 |
| L01 | `src/economy/place.ts:231` | `'Armourer', 'Blacksmith', 'Goldsmith1', 'Quarry', 'RoadStone` | `'Armourer', 'Blacksmith', 'Goldsmith1', 'Quarry', 'RoadStone` | красная (1): начальный — статическая инициализация: 55 списков в порядке конструкторов, длины = вызов |
| L02 | `src/economy/place.ts:235` | `? BUILDING_TYPES.indexOf('RoadStone_E') : type);` | `? type : type);` | красная (1): дорожные камни N, S, W, E — один список (cBld_RoadStone, DAT_08671f68): перемешивание од |
| L03 | `src/economy/place.ts:240` | `const rng = rngInit(), out = new Map<number, readonly number` | `const rng = rngInit(1), out = new Map<number, readonly numbe` | красная (2): s3-built, кадр 0 после входа = трассе эталона: место (x, y) и постройка всех 112; носиль |
| L04 | `src/economy/place.ts:239` | `if (staticOrders) return staticOrders;` | `` | эквивалентна: чистая функция: пересчёт даёт тот же результат (свой ГСЧ с зерна) |
| L05 | `src/economy/place.ts:254` | `return (o[k] ??= [...(initialLeaveOrders().get(k) ?? leavePo` | `return (o[k] ??= (initialLeaveOrders().get(k) as number[] ??` | красная (4): s6-year: вход → выход в тот же кадр, что эталон (rndshim, s6/after.tsg) — все люди 25 74 |
| L06 | `src/economy/place.ts:254` | `return (o[k] ??= [...(initialLeaveOrders().get(k) ?? leavePo` | `return (o[k] ??= leavePositions(type).map((_, i) => i));` | красная (4): начальный порядок копируется: перемешивание в одной партии не трогает другую 78ms |
| L07 | `src/economy/place.ts:243` | `mixLeaveOrder(order, rng);     out.set(type, order);` | `out.set(type, order);` | красная (3): s6-year (вводом: Load, вход, ≈3,5 с, Escape): все люди 25 = записи place-* R этапа 7 698 |
| R01 | `src/combat/enter.ts:110` | `if (g) removeFromGrid(g, m); // ChangeToEmuMode` | `// MUT` | красная (1): выход: ушедший в emu снят с матрицы (ChangeToEmuMode) — переносимый встаёт в клетку рамк |
| R02 | `src/combat/enter.ts:112` | `if (g && m.x !== NO_POS) replaceToSmallMap(g, m, c);` | `if (g) replaceToSmallMap(g, m, c);` | красная (1): выход: человек без места (−1, −1) не переносится (FUN_081c9da0 — только с местом) 79ms |
| R03 | `src/combat/enter.ts:112` | `if (g && m.x !== NO_POS) replaceToSmallMap(g, m, c);` | `// MUT` | красная (8): новая партия, 2 с, Escape (вводом): 55 (71, 114) → (73, 120), 1458 (58, 332) → (60, 327) |
| R04 | `src/combat/enter.ts:134` | `if (!(m.cur[0] > 0 && m.doing !== DOING_2 && m.doing !== DOI` | `if (!(m.doing !== DOING_2 && m.doing !== DOING_GHOST) \|\| m.b` | красная (1): мёртвый, умирающий (doing 2), призрак (10) не переносятся 34ms |
| R05 | `src/combat/enter.ts:134` | `if (!(m.cur[0] > 0 && m.doing !== DOING_2 && m.doing !== DOI` | `if (!(m.cur[0] > 0 && m.doing !== DOING_GHOST) \|\| m.building` | красная (1): мёртвый, умирающий (doing 2), призрак (10) не переносятся 60ms |
| R06 | `src/combat/enter.ts:134` | `if (!(m.cur[0] > 0 && m.doing !== DOING_2 && m.doing !== DOI` | `if (!(m.cur[0] > 0 && m.doing !== DOING_2) \|\| m.building !==` | красная (1): мёртвый, умирающий (doing 2), призрак (10) не переносятся 74ms |
| R07 | `src/combat/enter.ts:134` | `if (!(m.cur[0] > 0 && m.doing !== DOING_2 && m.doing !== DOI` | `if (!(m.cur[0] > 0 && m.doing !== DOING_2 && m.doing !== DOI` | красная (1): человек внутри постройки (+0xe9 ≠ 0) не переносится 69ms |
| R08 | `src/combat/enter.ts:136` | `const rw = g.W - 2 * SMALL_X, rh` | `const rw = g.W - SMALL_X, rh` | красная (2): клетка карты (80, 100): в рамке — false 34ms |
| R09 | `src/combat/enter.ts:136` | `, rh = g.H - 2 * SMALL_Y;` | `, rh = g.H - SMALL_Y;` | красная (2): клетка карты (50, 160): в рамке — false 61ms |
| R10 | `src/combat/enter.ts:137` | `const inRect = (q: Cell) => q.x >= SMALL_X && q.y` | `const inRect = (q: Cell) => q.x > SMALL_X && q.y` | красная (9): FUN_081c9700: центр клетки занят — годится, если свободен сосед центра (человек встаёт в |
| R11 | `src/combat/enter.ts:137` | `&& q.y >= SMALL_Y && q.x < SMALL_X + rw` | `&& q.y > SMALL_Y && q.x < SMALL_X + rw` | красная (8): сверху и снизу — в ближайшую строку рамки: (50, 39) → (50, 40), (50, 160) → (51, 159) 📖  |
| R12 | `src/combat/enter.ts:137` | `&& q.x < SMALL_X + rw && q.y < SMALL_Y + rh;` | `&& q.x <= SMALL_X + rw && q.y < SMALL_Y + rh;` | красная (2): клетка карты (80, 100): в рамке — false 43ms |
| R13 | `src/combat/enter.ts:137` | `&& q.x < SMALL_X + rw && q.y < SMALL_Y + rh;` | `&& q.x < SMALL_X + rw && q.y <= SMALL_Y + rh;` | красная (2): клетка карты (50, 160): в рамке — false 69ms |
| R14 | `src/combat/enter.ts:138` | `if (at.x > SMALL_X - 1 && at.y` | `if (at.x > SMALL_X && at.y` | красная (1): в рамке, но не в центре клетки: (60, 300) ⊂ (20, 100) — не трогают (ранний выход FUN_081 |
| R15 | `src/combat/enter.ts:138` | `&& at.y > SMALL_Y - 1 && at.x` | `&& at.y > SMALL_Y && at.x` | красная (8): в рамке, но не в центре клетки: (150, 120) ⊂ (50, 40) — не трогают (ранний выход FUN_081 |
| R16 | `src/combat/enter.ts:138` | `&& at.x < g.W - SMALL_X && at.y` | `&& at.x <= g.W - SMALL_X && at.y` | красная (1): клетка карты (80, 100): в рамке — false 31ms |
| R17 | `src/combat/enter.ts:138` | `&& at.y < g.H - SMALL_Y) return;` | `&& at.y <= g.H - SMALL_Y) return;` | красная (2): клетка карты (50, 160): в рамке — false 47ms |
| R18 | `src/combat/enter.ts:140` | `if (!inRect(q)) return false;     const ctr` | `const ctr` | красная (20): клетка карты (19, 100): в рамке — false 58ms |
| R19 | `src/combat/enter.ts:142` | `if (freeCell(g, ctr.x, ctr.y)) return true;     for (let d` | `for (let d` | красная (1): FUN_081c9700: свободного центра достаточно, хоть все 8 соседей заняты 339ms |
| R20 | `src/combat/enter.ts:143` | `for (let d = 0; d < 8; d++) { const n = step(ctr.x, ctr.y, d` | `` | красная (2): FUN_081c9700: центр клетки занят — годится, если свободен сосед центра (человек встаёт в |
| R21 | `src/combat/enter.ts:143` | `for (let d = 0; d < 8; d++) { const n = step(ctr.x, ctr.y, d` | `for (let d = 0; d < 7; d++) { const n = step(ctr.x, ctr.y, d` | красная (1): FUN_081c9700: годится и сосед по направлению 7 (последний из восьми) 271ms |
| R22 | `src/combat/enter.ts:148` | `if (c) kill(c, m); else m.cur[0] = 0; // Man_Die` | `if (c) kill(c, m); // Man_Die` | красная (1): рамка пуста (поле 40 × 40) — Man_Die: HP 0 (без контекста боя) 61ms |
| R23 | `src/combat/enter.ts:148` | `if (c) kill(c, m); else m.cur[0] = 0; // Man_Die` | `m.cur[0] = 0; // Man_Die` | красная (1): бой в кадрах: копейщик с Spears of Lightning — та же последовательность ударов и ГСЧ, чт |
| R24 | `src/combat/enter.ts:148` | `if (c) kill(c, m); else m.cur[0] = 0; // Man_Die     return;` | `if (c) kill(c, m); else m.cur[0] = 0; // Man_Die` | красная (1): рамка пуста (поле 40 × 40) — Man_Die: HP 0 (без контекста боя) 33ms |
| R25 | `src/combat/enter.ts:152` | `m.x = ctr.x; m.y = ctr.y;   m.unkF8` | `m.unkF8` | красная (18): клетка карты (19, 100): в рамке — false 48ms |
| R26 | `src/combat/enter.ts:153` | `m.unkF8 = (m.unkF8 & F8_HIGH) \| subcellBits(m.x, m.y);   m.v` | `m.unkF8 = subcellBits(m.x, m.y);   m.voidPosReason = VOID_PL` | красная (1): перенесённый: подклетка по новой клетке, +0x100 = 0 34ms |
| R27 | `src/combat/enter.ts:153` | `m.unkF8 = (m.unkF8 & F8_HIGH) \| subcellBits(m.x, m.y);   m.v` | `m.voidPosReason = VOID_PLACED; m.unk100 = 0;   if (m.combat)` | красная (6): перенесённый: подклетка по новой клетке, +0x100 = 0 65ms |
| R28 | `src/combat/enter.ts:154` | `m.voidPosReason = VOID_PLACED; m.unk100 = 0;   if (m.combat)` | `m.unk100 = 0;   if (m.combat)` | красная (1): перенесённый: подклетка по новой клетке, +0x100 = 0 39ms |
| R29 | `src/combat/enter.ts:154` | `m.voidPosReason = VOID_PLACED; m.unk100 = 0;   if (m.combat)` | `m.voidPosReason = VOID_PLACED;   if (m.combat)` | красная (1): перенесённый: подклетка по новой клетке, +0x100 = 0 53ms |
| R30 | `src/combat/enter.ts:155` | `if (m.combat) { m.combat.mv.rsFromX = ctr.x; m.combat.mv.rsF` | `` | красная (1): вне рамки — в ближайшую клетку рамки (центр клетки карты), причина 3, rsFrom — новое мес |
| R31 | `src/combat/enter.ts:192` | `let st: Cell \| null = ok(from.x, from.y) ? from : null;` | `let st: Cell \| null = from;` | красная (2): вне рамки — в ближайшую клетку рамки (центр клетки карты), причина 3, rsFrom — новое мес |
| R32 | `src/combat/enter.ts:193` | `for (let r = 1; !st && r < RING_LIMIT; r++) {` | `for (let r = 2; !st && r < RING_LIMIT; r++) {` | красная (2): вне рамки — в ближайшую клетку рамки (центр клетки карты), причина 3, rsFrom — новое мес |
| R33 | `src/combat/enter.ts:194` | `let q = { x: from.x - r, y: from.y };` | `let q = { x: from.x + r, y: from.y };` | красная (2): вне рамки — в ближайшую клетку рамки (центр клетки карты), причина 3, rsFrom — новое мес |
| R34 | `src/combat/enter.ts:195` | `for (let i = 0; i < 2 * r && !st; i++) { if (ok(q.x, q.y)) s` | `for (let i = 0; i < r && !st; i++) { if (ok(q.x, q.y)) st = ` | красная (1): годная клетка — сама; иначе кольца от (x − r, y) по 2r шагов направлениями 1, 3, 5, 7 📖  |
| R35 | `src/combat/enter.ts:123` | `const RING_SIDES = [1, 3, 5, 7];` | `const RING_SIDES = [7, 5, 3, 1];` | красная (1): годная клетка — сама; иначе кольца от (x − r, y) по 2r шагов направлениями 1, 3, 5, 7 📖  |
| R36 | `src/combat/enter.ts:166` | `if (!st) return from;   const dist` | `const dist` | эквивалентна: RING_LIMIT = 256 колец: на карте провинции (≤ 0x100 клеток) годная клетка находится всегда, если она есть вообще |
| R37 | `src/combat/enter.ts:168` | `const cost = (q: Cell) => { if (!ok(q.x, q.y)) return -1; re` | `const cost = (q: Cell) => { return` | красная (3): стена непроходимых клеток — волна обходит её: (10, 100) → (20, 131) 📖 51ms |
| R38 | `src/combat/enter.ts:177` | `if (w < 0 \|\| !(nd < w)) continue;` | `if (w < 0 \|\| !(nd <= w)) continue;` | красная (0): ошибка прогона |
| R39 | `src/combat/enter.ts:177` | `if (w < 0 \|\| !(nd < w)) continue;` | `if (!(nd < w)) continue;` | эквивалентна: барьер — цена −1, а nd = уровень + 1 или + 2 ≥ 1: nd < −1 ложно — continue и без проверки w < 0 |
| R40 | `src/combat/enter.ts:178` | `dist.set(mapIndex(g, n.x, n.y), nd);           (into` | `(into` | красная (0): ошибка прогона |
| R41 | `src/combat/enter.ts:172` | `const q = cur.pop()!;` | `const q = cur.shift()!;` | красная (13): FUN_081c9700: центр клетки занят — годится, если свободен сосед центра (человек встаёт в |
| R42 | `src/combat/enter.ts:174` | `for (const [dirs, add, into] of [[ODD_DIRS, 1, p1], [EVEN_DI` | `for (const [dirs, add, into] of [[ODD_DIRS, 2, p2], [EVEN_DI` | красная (13): fb39-edge-stack (вводом: вход, Escape): все восемь — в (73, 120) 652ms |
| R43 | `src/combat/enter.ts:122` | `const ODD_DIRS = [7, 5, 3, 1], EVEN_DIRS = [6, 4, 2, 0];` | `const ODD_DIRS = [1, 3, 5, 7], EVEN_DIRS = [0, 2, 4, 6];` | красная (10): новая партия, 2 с, Escape (вводом): 55 (71, 114) → (73, 120), 1458 (58, 332) → (60, 327) |
| R44 | `src/combat/enter.ts:183` | `for (let k = 0; k < 2; k++) { cur = p1; p1 = p2; p2 = []; le` | `for (let k = 0; k < 1; k++) { cur = p1; p1 = p2; p2 = []; le` | красная (1): коридор в одну строку карты: только «прямые» шаги (+2) — волна идёт и находит рамку (20, |
| R45 | `src/combat/enter.ts:184` | `}   return st; } const FREE_COST` | `}   return from; } const FREE_COST` | эквивалентна: волна обошла все проходимые клетки, годной нет → и st, и from вне рамки (st — на кольцах у from, from вне рамки, иначе ReplaceToSmallMap не зовёт поиск) → Man_Die в обоих случаях |
| O01 | `src/combat/orders.ts:279` | `const from = m.x !== NO_POS \|\| !b ? { x: m.x, y: m.y }` | `const from = m.x !== NO_POS ? { x: m.x, y: m.y }` | красная (1): человек без места в неизвестной постройке — не выходит (места не найти), без падения 30m |
| O02 | `src/combat/orders.ts:279` | `{ x: b.x * MAN_X + (~ly & 1), y: ly * MAN_X };` | `{ x: b.x * MAN_X + (ly & 1), y: ly * MAN_X };` | красная (1): место — первое свободное FUN_08151160 от этой клетки (чётность строки ly) 55ms |
| O03 | `src/combat/orders.ts:278` | `const ly = b ? b.y + (b.h >> 1) : 0;` | `const ly = b ? b.y : 0;` | красная (1): место — первое свободное FUN_08151160 от этой клетки (чётность строки ly) 35ms |
| O04 | `src/combat/orders.ts:279` | `const from = m.x !== NO_POS \|\| !b ? { x: m.x, y: m.y }` | `const from = true ? { x: m.x, y: m.y }` | красная (4): место — первое свободное FUN_08151160 от этой клетки (чётность строки ly) 92ms |
| T01 | `src/combat/tactics-ops.ts:181` | `return p ? p.slice().reverse().map(d => (d ^ 4) & 7) : null;` | `return p ? p.slice().map(d => (d ^ 4) & 7) : null;     },   ` | красная (3): s3-built: вход → выход в тот же кадр, что эталон (rndshim, s3/after.tsg) — все люди 25 8 |
| T02 | `src/combat/tactics-ops.ts:181` | `return p ? p.slice().reverse().map(d => (d ^ 4) & 7) : null;` | `return p ? p.slice().reverse().map(d => d & 7) : null;     }` | красная (5): s3-built (вводом: Load, вход, ≈3,5 с, Escape): все люди 25 = записи place-* R этапа 7 82 |
| T03 | `src/combat/tactics-ops.ts:180` | `const p = waveMapBuilding(g, from, b);` | `const p = waveMap(g, from, { x: b.x, y: b.y });` | красная (5): s3-built (вводом: Load, вход, ≈3,5 с, Escape): все люди 25 = записи place-* R этапа 7 78 |
| T04 | `src/combat/tactics-ops.ts:183` | `waveWindow(g, from, to, free) !== null, // FUN_0814fd20` | `waveWindow(g, from, to) !== null, // FUN_0814fd20` | красная (1): путь есть / нет — по СВОЕЙ матрице вызывающего, а не по сетке боя 467ms |
| T05 | `src/combat/tactics-ops.ts:183` | `waveWindow(g, from, to, free) !== null, // FUN_0814fd20` | `waveWindow(g, to, from, free) !== null, // FUN_0814fd20` | эквивалентна: волна по неориентированной 8-связной сетке, цены по направлению; окно ±48 и бюджет — от разности клеток (u, v → −u, −v): путь A→B ⇔ B→A; перебор 3000 случайных матриц у края окна — ни одного различия |
| T06 | `src/combat/route.ts:245` | `open(i) { return isFree(X[i], Y[i]); },` | `open(i) { return freeCell(g, X[i], Y[i]); },` | красная (1): путь есть / нет — по СВОЕЙ матрице вызывающего, а не по сетке боя 451ms |
| T07 | `src/combat/route.ts:227` | `isFree: (x: number, y: number) => boolean = (x, y) => freeCe` | `isFree: (x: number, y: number) => boolean = () => true):` | красная (4): грубый путь упёрся в стоящего (unk_164 ≠ 0): объезд в окне к клетке через 3 направления  |
| T08 | `src/combat/route.ts:266` | `const { graph, dist, idx } = windowGraph(g, from, isFree);` | `const { graph, dist, idx } = windowGraph(g, from);` | красная (1): путь есть / нет — по СВОЕЙ матрице вызывающего, а не по сетке боя 402ms |
| T09 | `src/combat/route.ts:280` | `return windowSearch(g, from, [to], budgetOf(from, to), isFre` | `return windowSearch(g, from, [to], budgetOf(from, to));` | красная (1): путь есть / нет — по СВОЕЙ матрице вызывающего, а не по сетке боя 410ms |

## Связки швов в `economy/index.ts` (доработка №5, вердикт валидатора №3: X25)
Тест — `port/tests/feedback-39a-reach.test.ts`, «экономика withPeople (реестр модулей…)»: s3-built с `economy=withPeople`
(как собирает лаборатория — `REGISTRY`) — вход → 110 кадров → выход = place-s3-built R (112 из 112); командир-работник при входе —
в постройку работы (AddMan). В `registry.ts` и `modules.ts` этап связок не добавлял (`git diff main...HEAD` пуст) — мутировать нечего.

| № | файл:строка | мутация | тест | итог |
|---|---|---|---|---|
| X01 | `src/economy/index.ts:23` (original) | без `takeWorker` | `feedback-39a*` (9) | красная |
| X02 | `src/economy/index.ts:23` (original) | без `addMan` | «командир-работник (vslot 0xf4)…» | красная |
| X03 | `src/economy/index.ts:25` (withPeople, = X25 валидатора) | без `takeWorker` | «withPeople: s3-built … = place-s3-built R» (2) | красная |
| X04 | `src/economy/index.ts:25` (withPeople) | без `addMan` | «withPeople: командир-работник…» | красная |
| X05 | `src/economy/index.ts:15` `enterAddMan` | всегда `false` | `feedback-39a*` (7) | красная |
