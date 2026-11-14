# Этап 11 — формулы: документ → оригинал → порт → тест (критерий 1)

Пункты `stages/4-balance/out/balance/ai.md` §2–8 (ИИ державы) и `diplomacy.md` §3 (ИИ сам объявляет войну; строка D10
этапа 10 «вне: этап 11»). Пути порта — от `port/`. Тест — файл и «фрагмент названия». Псевдокод —
`~/workspace/theocracy/work/4-balance/readable/theocracy.real/` (`cApplication.c`, `cAIProvince.c`, `cProvince.c`,
`cUCMDEnter.c`, `_other/08050000-0805ffff.c`).
Статус: ✅ сверено в эталоне (сценарий `scenarios.md` и тест сверки) / 📖 по коду, в эталоне не сверено / ❓ предположение
([assumptions.md](assumptions.md)) / **вне** — не делается здесь (с причиной).
Тесты сверки: `ai-oracle-records` (срезы в git: С1, С2, aiprov), `ai-oracle-trace` (вехи и трасса `work/11-ai`), `ai-oracle-enter`
(вход/выход, Е1 этапа 10) — таблица «сценарий → тест» в [scenarios.md](scenarios.md), «Сверка порта».

## Автомат и ритм (ai.md §3)

| № | формула | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| A1 | раз в сутки, племена 0…7 ≠ игрок, только Prophecy (scenarioId = 0) | `Realm_DailyTick` 0x81f94a0 → `cTribe::ProcessEmpireAI` 0x815af50 | `src/core/step.ts` `dailyTasks`; `src/ai/index.ts` `think` (команда `aiEmpireStep`) | `ai-empire` «вне Prophecy»; `ai-oracle-records` «С1 daily» | ✅ С1, С2 (шаг каждые сутки у всех 7 племён, 829 суток) |
| A2 | автомат 0 → 1 рост → 2 поход → 3 дипломатия → 4 переброски → 5 → 1; испанцы не растут, нейтралы не нападают, 3 и 4 — только < 6 | `EmpireAI_Process` 0x8050550 | `src/ai/empire.ts` `processAi` | `ai-empire` «шаги и исключения»; `ai-oracle-records` С1, С2 | ✅ С1, С2 |
| A3 | шаг 0: люди своих провинций → армия (до первой запертой миссией), затем InitProvinces | `EmpireAI_Process` case 0 | `processAi` | `ai-empire` «шаг 0: герои…»; `ai-oracle-records` С1 (518059) | ✅ save00.tsg, С1 |

## Потолок, старт, рост (ai.md §4)

| № | формула | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| G1 | дни от столицы: Realm_RouteDays(столица → провинция, режим 2), u16 младших бит длины; нет пути — Fatal; у племён ≥ 6 и без столицы — 0 | `cEmpireAI::InitProvinces` 0x8050de0, `Realm_RouteDays` 0x81f9d30 | `empire.ts` `initProvinces`; `realm-ops.ts` `route` | `ai-empire` «память ИИ всех племён», «нет пути»; `ai-oracle-records` «критерий 7» (дни всех 7 племён до каждой из 43 провинций) | ✅ save00, aiprov ×3 |
| G2 | потолок: days = 0 — capitalArmy; иначе max(50, capitalArmy·(fade − days)/fade), знаковое деление | `AIProvince_ArmyCap` 0x8053d40 | `provinces.ts` `armyCap` | `ai-formulas` «потолок армии»; `ai-oracle-records` «критерий 7» | ✅ aiprov ×3 (все племена × 43 провинции) |
| G3 | старт: армия = потолок·80/100 | `InitProvinces`, `FUN_08053f10` | `provinces.ts` `initProvince` | `ai-formulas` «старт»; `ai-oracle-records` С1 | ✅ save00, С1 (518059) |
| G4 | рост: rem += army·Δt; army += rem/growth; rem %= growth; + перенос; сверх потолка — перенос дальше (u32, беззнаково) | `AIProvince_Grow` 0x8053cd0 | `provinces.ts` `grow` | `ai-formulas` «рост», «перенос»; `ai-oracle-records` С2; `ai-oracle-trace` «С11» | ✅ Δt 1, 5, 370 (С1, С2: 996 шагов, С11) |
| G5 | Δt = сегодня − lastGrowthTime; по всем записям: своя — рост с переносом (нейтралы — без), чужая — армия 0; не нейтралы — второй круг по своим с Δt = 0; lastGrowthTime = сегодня | `cEmpireAI::Grow` 0x8050f20 | `empire.ts` `growAll` | `ai-empire` «через 5 суток», «перенос излишка»; `ai-oracle-records` С1, С2 | ✅ С1 (чужие → 0 на 518059), С2, С3 (30 после захвата) |
| G6 | провинции миссий {2,5,11,19,23,25,26,28,38,43} не игрока — ИИ их не трогает; обработчик миссий — шов (заглушка: разрешено) | `AIProvince_IsMissionLocked` 0x8053b70 | `provinces.ts` `isMissionLocked`, `MissionAllows` | `ai-formulas` «миссионные провинции»; `ai-oracle-trace` «С4» (цель 25, не 19/28) | ✅ С4 (19, 28 пропущены); ❓ шов миссий |

## Поход (ai.md §5)

| № | формула | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| P1 | шанс: ⌊16·Rnd⌋ = 0 (отсечение) — у **всех** племён ≠ нейтралов (и испанцев без провинций), **до** проверки потолка | `cEmpireAI::Attack` 0x8052440 | `empire.ts` `attack` | `ai-empire` «шанс не выпал…»; `ai-oracle-records` С1, С2 (ГСЧ +6 на каждом шаге 2) | ✅ С1, С2 |
| P2 | только если Σармий ≥ Σпотолков и Σармий > 0 (по своим) | то же | `attack` | `ai-empire` «армия ниже потолка»; `ai-oracle-records` С2 | ✅ С2 (829 суток без похода), С3/С4 (на потолке — поход) |
| P3 | цель: чужая, не заперта миссией (для племени), соседняя со своей; владелец < 6 — знаком и в войне; балл ⌊Rnd·(⌊12d/10⌋ − ⌊8d/10⌋ + 1) + ⌊8d/10⌋⌋, у испанцев ⌊101·Rnd⌋ (+ max(0, SPANISH_ATTACK_PLAYER_CHANCE − 100) у игрока); минимум (первый); Rnd берётся у каждой подходящей | то же | `attack` | `ai-empire` «все армии на потолке…», «испанцы»; `ai-oracle-trace` С3, С4 | ✅ С3 (30), С4 (25); испанцы — 📖 |
| P4 | источник: ⌊Rnd·k⌋-я своя соседка цели | то же (objdump 0x8052760) | `attack` | `ai-empire` «все армии на потолке…»; `ai-oracle-trace` С3, С4 | ✅ С3 (37), С4 (31) |
| P5 | размер: испанцы SPANISH_ATTACKER_ARMY, иначе min(500, cap_источника·150/100); 0 — нет | то же | `attack` | `ai-empire` «испанцы»; `ai-oracle-trace` С3, С4 | ✅ 210 (С3), 297 (С4); испанцы — 📖 |
| P6 | Σ армий своих, куда есть путь от источника (режим 0); взять_i = min(армия_i, размер·армия_i/Σ) | то же | `attack`; `realm-ops.ts` `route` | `ai-empire` «солдаты пропорционально»; `ai-oracle-trace` С3, С4 | ✅ 206 (С3), 295 (С4) — по 7 провинциям побитово |
| P7 | отряд: FUN_0812aaa0 (в конец отрядов мира), встать в городе источника, +4 = взято, команды очищены → одна cUCMDEnter(город цели, режим 1) | `FUN_0812aaa0`, `FUN_081287c0`, `FUN_082cbd80`, `cUCMDEnter` 0x812a630 | `realm-ops.ts` `spawnUnit` (команда `aiSendUnit`) | `ai-empire` «отряд: в городе источника…»; `ai-commands` «те же поля, что newUnit + park»; `ai-oracle-trace` С3, С4 (`dep.tsg`) | ✅ С3, С4 (отряд и команды = dep.tsg) |

## Вход отряда, бой числом (ai.md §6)

| № | формула | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| E1 | q_защ·армия < n·q_нап — провинция нападающему (Province_ChangeOwner, через Realm), потери q_защ·армия/q_нап; иначе армия −= n·q_нап/q_защ | `EmpireAI_AttackedProvince` 0x8052300 | `commands.ts` `attackedProvince` | `ai-commands` «70 испанцев…», «защита устояла»; `ai-oracle-trace` С3 | ✅ захват (С3: 206 против 40, потери 40); «устояла» — 📖 |
| E2 | остаток ≠ 0 — AddForce нападающему в эту провинцию; свой в свою — только AddForce; у владельца без ИИ — потерь и захвата нет | `UCMDEnter_Enter` 0x81fa910, `cTribe::AIAttackedProvince` 0x815b0c0 | `commands.ts` `unitEnters` | `ai-commands` «свой в свою…»; `ai-oracle-trace` С3, С6 | ✅ С3 (армия 30 = 166), переброски «свой в свою» (С1, С2: армии не меняются); пустая провинция игрока (С6) — 📖 (эталон: GAME OVER в том же кадре) |
| E3 | качество армии: у племени с ИИ — quality из .dsc, иначе 100 | `cTribe::GetArmyQuality` 0x815b090 | `descr.ts` `armyQuality` | `ai-formulas` «качество армии без ИИ»; `ai-oracle-trace` С3 | ✅ С3 (100/100) |
| E4 | AddForce: провинция 0 — ⌊Rnd·k⌋-я своя; иначе в неё | `EmpireAI_AddForce` 0x8052390 | `commands.ts` `addForce` | `ai-commands` «aiAddForce» | 📖 (ветка «в случайную» в записях не встретилась) |

## Армия-число ↔ люди (ai.md §7)

| № | формула | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| M1 | SpawnArmy: заперта миссией — армия 0; n = min(армия, 1500), армия −= n | `cEmpireAI::SpawnArmy` 0x8051e70 | `men.ts` `spawnArmy` | `ai-men` «n = min(армия, 1500)…», «провинция миссии»; `ai-oracle-enter` «SpawnArmy» | ✅ С7–С9 (n = 158, 91; армия 0); миссия — 📖 |
| M2 | доля p = min(100, n·100/Σармий своих) (Σ = 0 → 100) | `cEmpireAI::ArmyToMen` 0x80519f0 | `men.ts` `armyToMen` | `ai-men` «доля p = 100…»; `ai-oracle-enter` «герои запаса» | ✅ С4, С7–С9 (исход шансов героев и сфер) |
| M3 | сферы с пирамидой 2-го уровня (Pyramc2 Sun, Pyramd2 Moon, Pyrame2 Star, Pyramb2 Nature, Pyrama2 Soul) остаются с шансом p (p < ⌊101·Rnd⌋ — снять; 5 Rnd всегда); первый жрец сферы — верховный (poisonImmune = 1, isHighPriest = 1) | `ArmyToMen`, `cBld_Pyram*2::vslot45/49`, `cMan_JudasPriest*::vslot34` | `armyToMen` | `ai-men` «верховный жрец»; `ai-oracle-enter` | ✅ 5 вызовов ГСЧ (С4, С7–С9); флаг верховного — 📖 |
| M4 | каста — жадно: min Σвес·(создано+1)/вес (80 бит, сравнение с прошлым минимумом в double; строго меньше) | `ArmyToMen` (objdump 0x8051bef…0x8051c2f) | `men.ts` `pickCaste` | `ai-formulas` «жадный выбор касты»; `ai-oracle-enter`, `ai-oracle-trace` С4 | ✅ 158, 91, 295 людей — каста каждого по номеру |
| M5 | человек: FUN_081beb10 (cMan::cMan: Rnd направления, Rnd сытости; пересчёт) — в конец списка; n −= «боец»; опыт ⌊Rnd·(MAX_XP/3 + 1)⌋ без пересчёта | `ArmyToMen`, `FUN_081beb10`, `FUN_08147b60` | `men.ts` `newMan`, `armyToMen` | `ai-men` «те же поля и тот же расход ГСЧ»; `ai-oracle-trace` С4 «люди у входа» | ✅ С4 (296 людей = arr.tsg: номер, каста, опыт, сытость, направление, HP/ST/ATT/DEF), С7–С9 |
| M6 | герои запаса: каждый с шансом p (⌊101·Rnd⌋ ≤ p) — в конец отрядов списка | `ArmyToMen` | `armyToMen` | `ai-men` «все герои приходят»; `ai-oracle-enter` «герои запаса» | ✅ С4 (Spearman_Hero), С7/С8 (никто), С9 (№1200) |
| M7 | **порядок людей**: временный список — отряды [созданные лидеры, пришедшие герои], одиночки [созданные не-лидеры по порядку создания]; в провинцию/отряд — сначала отряды, потом одиночки, в конец списков племени | `FUN_08147b60`, `SpawnArmy` → `FUN_081d7c50`, `ArmyToUnit` | `spawnArmy`, `armyToUnit` | `ai-men` «порядок: отряды…»; `ai-oracle-trace` С4 «люди у входа» | ✅ С4 (порядок у входа = arr.tsg). Отряды с Comm1 в кадрах провинции строит тактический ИИ — не ArmyToMen (scenarios.md, «Сверка порта») |
| M8 | ArmyToUnit: люди в отряд с учётом (едоки, вместимость, торговцы — FUN_0812d900) | `cEmpireAI::ArmyToUnit` 0x8051fb0 | `men.ts` `armyToUnit` | `ai-men` «армия-число → люди отряда»; `ai-oracle-trace` С4 | ✅ С4; груз героев ❓ |
| M9 | PlaceWorkers: f = min(100, бойцы·100/(cap+1)); готовые добывающие: k = мест·f/100; рабочих (каста по ресурсу, табл. 0x84c8f62) workerPercent·k/100 — пока есть места; рабов slavePercent·k/100 (сверх мест — «в точке»); испанцы — нет | `cEmpireAI::PlaceWorkers` 0x8051000 | `men.ts` `placeWorkers` | `ai-men` «PlaceWorkers…»; `ai-oracle-enter` «PlaceWorkers» | ✅ С7/С8 (20), С9 (34): номера, касты, сытость по порядку; место «в точке» в реальном режиме ❓ |
| M10 | MenToArmy: StoreHeroes; каждый живой лидер, затем одиночка — армия += «боец», Man_Die (члены — в одиночки) | `cEmpireAI::MenToArmy` 0x80520c0, `Man_Die` 0x8098980 | `men.ts` `menToArmy` | `ai-men` «живые бойцы → армия…»; `ai-oracle-enter` «выход: MenToArmy» | ✅ шаг 0 (save00), Е1×2/Е2 (154/153 = after.tsg), С7–С9 (= «Enemy After»); когда исчезают призраки — ❓ |
| M11 | StoreHeroes: живые лидеры-герои (vslot 0xb0 = 8: Cortes, *_Hero) — члены в одиночки, герой — в запас +0x50 | `cEmpireAI::StoreHeroes` 0x8052200 | `men.ts` `storeHeroes` | `ai-men`, `ai-empire` «шаг 0»; `ai-oracle-enter` «MenToArmy при выходе» | ✅ save00, С9 (89 → 88) |
| M12 | вход игрока в провинцию ИИ: SpawnArmy, затем PlaceWorkers (после маны, до расстановки людей без места); выход — MenToArmy владельца (при входе) | `cProvince::vslot1` 0x81c81d0, `vslot2` 0x81c9110 | `src/core/step.ts` (крючки), `src/ai/index.ts` | `ai-commands` «вход в провинцию ИИ…»; `ai-oracle-enter` | ✅ С7–С9 (ГСЧ между SpawnArmy и PlaceWorkers в оригинале тратит подготовка карты — не ИИ, scenarios.md) |

## Переброски и дипломатия (ai.md §8, diplomacy.md §3)

| № | формула | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| S1 | у каждой записи таймер −5 (без отряда); истёк и провинция своя — Rnd·k съедается, отряд «1» к ПЕРВОМУ своему соседу; таймер = ⌊2001·Rnd⌋. Отряд есть — «занято»; погиб — шаг, который это замечает, таймер не трогает | `cEmpireAI::SendScouts` 0x8052f90, `AIProvince_TransferTimerTick` 0x8053da0, `SetTransferUnit` 0x8053e00 | `empire.ts` `sendScouts`; `provinces.ts` `transferTick`, `noteUnits` | `ai-empire` «таймер истёк…»; `ai-formulas` «отряд погиб…»; `ai-oracle-records` С2 | ✅ С1, С2 (11 переброск, таймеры побитово), С3 (Yaxuna 29: 1527 после гибели) |
| S2 | соседи провинций — по дорогам с точками, по порядку дорог | `FUN_08053480`, `FUN_08053aa0` | `provinces.ts` `neighbours` | `ai-commands` «соседи провинций» | ✅ через S1, P3, P4 (С1–С4) |
| D1 | соседи-племена: владельцы соседних не запертых провинций своих | `cEmpireAI::FindNeighbourTribes` 0x8052da0 | `empire.ts` `neighbourTribes` | `ai-empire` «тип 0»; `ai-oracle-trace` С10 | ✅ С10 (24 у игрока → сосед Yaxuna) |
| D2 | тип 0: война каждому соседу 0…5 — знаком, не в войне, смена отношений > 4·365 суток назад; Yaxuna не трогает Huatepec | `EmpireAI_CalculateDiplomacy` 0x8052ae0 | `empire.ts` `diplomacy` (команда `diplomacy`/`declareWar` → Realm) | `ai-empire` «тип 0…», «давность ≤ 4 лет»; `ai-oracle-trace` С10 | ✅ С10 (518061: relation 1/1, modification = 518061, ГСЧ не тратится) |
| D3 | тип 2: не воюет ни с кем из соседей и нет соседей 6/7 — война ⌊Rnd·k⌋-му кандидату | то же | `diplomacy` | `ai-empire` «тип 2» | 📖 (в записях кандидатов не было — ГСЧ шага 3 = 0, С1, С2) |
| D4 | тип 1 — ничего; 3 — Fatal | то же | `diplomacy` | `ai-empire` «тип 1…» | ✅ тип 1 (С2: 829 суток без войн); 3 — 📖 |
| D5 | описание .dsc: 27 чисел, касты весов, дипломатия 1/2/3 → 0/1/2 (прочее 3) | `EmpireAI_LoadDescr` 0x8050610 | `descr.ts` `aiDescr` | `ai-formulas` «таблица ai.md §2» | ✅ числа файлов (ai.md §2), веса (M4) |

## Числа, сверенные в эталоне (таблицей в тестах)
`ai-oracle-records`: Σармий племён на 3 отметках aiprov; `ai-oracle-trace`: события походов/боя С3, С4 (`aiAttack`, `aiBattle`),
переброска С1, Δt = 370 и 22: 200 → 203 (С11); `ai-oracle-enter`: n = 158/91, Comm1 3/2, рабочих 20/34, армия после Е1 154/153.

## Вне этой части
- **Тактический ИИ боя** (`cBattleAI`, ai.md §9) и капитуляция — после этапа 8 (критерий 8). Сюда же относится то, что эталон
  делает в кадрах провинции с армией ИИ (scenarios.md «Сверка порта»): повышение бойца в Comm1 (тот же номер, опыт, сытость;
  прежний объект — новый номер и HP 0), отряды по командирам, рабочие и рабы уходят в пирамиду.
- `CheckJewelDemand` 0x8052e30 — мёртвый код (вызовов нет).
- Флаг `DAT_084c9da6` («ИИ включён») и `gameInfo+0x50` — в порте считаются: ИИ включён, флаг 0 ❓ (в записях Prophecy так и есть:
  `aiOn = 1` в каждой строке `ai.jsonl`).
