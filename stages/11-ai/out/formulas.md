# Этап 11 — формулы: документ → оригинал → порт → тест (критерий 1)

Пункты `stages/4-balance/out/balance/ai.md` §2–8 (ИИ державы) и `diplomacy.md` §3 (ИИ сам объявляет войну; строка D10
этапа 10 «вне: этап 11»). Пути порта — от `port/`. Тест — файл и «фрагмент названия». Псевдокод —
`~/workspace/theocracy/work/4-balance/readable/theocracy.real/` (`cApplication.c`, `cAIProvince.c`, `cProvince.c`,
`cUCMDEnter.c`, `_other/08050000-0805ffff.c`).
Статус: ✅ сверено в эталоне / 📖 по коду, в эталоне не сверено / ❓ предположение ([assumptions.md](assumptions.md)) /
**вне** — не делается здесь (с причиной). Сверку с записями эталона (реализатор Б, `work/11-ai/`) делает следующий шаг —
статусы 📖 ниже поднимутся до ✅ по её итогам.

## Автомат и ритм (ai.md §3)

| № | формула | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| A1 | раз в сутки, племена 0…7 ≠ игрок, только Prophecy (scenarioId = 0) | `Realm_DailyTick` 0x81f94a0 → `cTribe::ProcessEmpireAI` 0x815af50 | `src/core/step.ts` `dailyTasks`; `src/ai/index.ts` `think` (команда `aiEmpireStep`) | `ai-empire` «вне Prophecy» | 📖 |
| A2 | автомат 0 → 1 рост → 2 поход → 3 дипломатия → 4 переброски → 5 → 1; испанцы не растут, нейтралы не нападают, 3 и 4 — только < 6 | `EmpireAI_Process` 0x8050550 | `src/ai/empire.ts` `processAi` | `ai-empire` «шаги и исключения» | ✅ шаги 0…3 (save00.tsg: state = 4 у всех) |
| A3 | шаг 0: люди своих провинций → армия (до первой запертой миссией), затем InitProvinces | `EmpireAI_Process` case 0 | `processAi` | `ai-empire` «шаг 0: герои…» | ✅ save00.tsg (запас героев побитово) |

## Потолок, старт, рост (ai.md §4)

| № | формула | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| G1 | дни от столицы: Realm_RouteDays(столица → провинция, режим 2), u16 младших бит длины; нет пути — Fatal; у племён ≥ 6 и без столицы — 0 | `cEmpireAI::InitProvinces` 0x8050de0, `Realm_RouteDays` 0x81f9d30 (результат: +5 u32) | `empire.ts` `initProvinces`; `realm-ops.ts` `route` | `ai-empire` «память ИИ всех племён», «нет пути»; `ai-commands` «Realm_RouteDays» | ✅ save00.tsg (days всех записей) |
| G2 | потолок: days = 0 — capitalArmy; иначе max(50, capitalArmy·(fade − days)/fade), знаковое деление | `AIProvince_ArmyCap` 0x8053d40 | `provinces.ts` `armyCap` | `ai-formulas` «потолок армии» | ✅ (этап 1 aiprov; save00.tsg) |
| G3 | старт: армия = потолок·80/100 | `InitProvinces`, `FUN_08053f10` | `provinces.ts` `initProvince` | `ai-formulas` «старт» | ✅ save00.tsg |
| G4 | рост: rem += army·Δt; army += rem/growth; rem %= growth; + перенос; сверх потолка — перенос дальше (u32, беззнаково) | `AIProvince_Grow` 0x8053cd0 | `provinces.ts` `grow` | `ai-formulas` «рост», «перенос» | ✅ Δt = 1 (save00.tsg: остаток = армия); Δt = 5 — 📖 |
| G5 | Δt = сегодня − lastGrowthTime; по всем записям: своя — рост с переносом (нейтралы — без), чужая — армия 0; не нейтралы — второй круг по своим с Δt = 0; lastGrowthTime = сегодня | `cEmpireAI::Grow` 0x8050f20 | `empire.ts` `growAll` | `ai-empire` «через 5 суток», «перенос излишка» | ✅ lastGrowthTime (save00.tsg); 📖 остальное |
| G6 | провинции миссий {2,5,11,19,23,25,26,28,38,43} не игрока — ИИ их не трогает; обработчик миссий — шов (заглушка: разрешено) | `AIProvince_IsMissionLocked` 0x8053b70 | `provinces.ts` `isMissionLocked`, `MissionAllows` | `ai-formulas` «миссионные провинции» | 📖 список; ❓ шов миссий |

## Поход (ai.md §5)

| № | формула | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| P1 | шанс: ⌊16·Rnd⌋ = 0 (отсечение) | `cEmpireAI::Attack` 0x8052440 | `empire.ts` `attack` | `ai-empire` «шанс не выпал…» | 📖 |
| P2 | только если Σармий ≥ Σпотолков и Σармий > 0 (по своим) | то же | `attack` | `ai-empire` «армия ниже потолка» | 📖 |
| P3 | цель: чужая, не заперта миссией (для племени), соседняя со своей; владелец < 6 — знаком и в войне; балл ⌊Rnd·(⌊12d/10⌋ − ⌊8d/10⌋ + 1) + ⌊8d/10⌋⌋, у испанцев ⌊101·Rnd⌋ (+ max(0, SPANISH_ATTACK_PLAYER_CHANCE − 100) у игрока); минимум (первый); Rnd берётся у каждой подходящей | то же | `attack` | `ai-empire` «все армии на потолке…», «испанцы» | 📖 |
| P4 | источник: ⌊Rnd·k⌋-я своя соседка цели | то же (objdump 0x8052760) | `attack` | `ai-empire` «все армии на потолке…» | 📖 |
| P5 | размер: испанцы SPANISH_ATTACKER_ARMY, иначе min(500, cap_источника·150/100); 0 — нет | то же | `attack` | `ai-empire` «испанцы» | 📖 |
| P6 | Σ армий своих, куда есть путь от источника (режим 0); взять_i = min(армия_i, размер·армия_i/Σ) | то же | `attack`; `realm-ops.ts` `route` | `ai-empire` «солдаты пропорционально» | 📖 |
| P7 | отряд: FUN_0812aaa0 (в конец отрядов мира), встать в городе источника, +4 = взято, команды очищены → одна cUCMDEnter(город цели, режим 1) | `FUN_0812aaa0`, `FUN_081287c0`, `FUN_082cbd80`, `cUCMDEnter` 0x812a630 | `realm-ops.ts` `spawnUnit` (команда `aiSendUnit`) | `ai-empire` «отряд: в городе источника…»; `ai-commands` «те же поля, что newUnit + park» | 📖 |

## Вход отряда, бой числом (ai.md §6)

| № | формула | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| E1 | q_защ·армия < n·q_нап — провинция нападающему (Province_ChangeOwner, через Realm), потери q_защ·армия/q_нап; иначе армия −= n·q_нап/q_защ | `EmpireAI_AttackedProvince` 0x8052300 | `commands.ts` `attackedProvince` | `ai-commands` «70 испанцев…», «защита устояла» | 📖 |
| E2 | остаток ≠ 0 — AddForce нападающему в эту провинцию; свой в свою — только AddForce; у владельца без ИИ — потерь и захвата нет | `UCMDEnter_Enter` 0x81fa910, `cTribe::AIAttackedProvince` 0x815b0c0 | `commands.ts` `unitEnters` | `ai-commands` «свой в свою…» | 📖 |
| E3 | качество армии: у племени с ИИ — quality из .dsc, иначе 100 | `cTribe::GetArmyQuality` 0x815b090 | `descr.ts` `armyQuality` | `ai-formulas` «качество армии без ИИ» | 📖 |
| E4 | AddForce: провинция 0 — ⌊Rnd·k⌋-я своя; иначе в неё | `EmpireAI_AddForce` 0x8052390 | `commands.ts` `addForce` | `ai-commands` «aiAddForce» | 📖 |

## Армия-число ↔ люди (ai.md §7)

| № | формула | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| M1 | SpawnArmy: заперта миссией — армия 0; n = min(армия, 1500), армия −= n | `cEmpireAI::SpawnArmy` 0x8051e70 | `men.ts` `spawnArmy` | `ai-men` «n = min(армия, 1500)…», «провинция миссии» | 📖 |
| M2 | доля p = min(100, n·100/Σармий своих) (Σ = 0 → 100) | `cEmpireAI::ArmyToMen` 0x80519f0 | `men.ts` `armyToMen` | `ai-men` «доля p = 100…» | 📖 |
| M3 | сферы с пирамидой 2-го уровня (Pyramc2 Sun, Pyramd2 Moon, Pyrame2 Star, Pyramb2 Nature, Pyrama2 Soul) остаются с шансом p (p < ⌊101·Rnd⌋ — снять; 5 Rnd всегда); первый жрец сферы — верховный (poisonImmune = 1, isHighPriest = 1) | `ArmyToMen`, `cBld_Pyram*2::vslot45/49`, `cMan_JudasPriest*::vslot34` | `armyToMen` | `ai-men` «верховный жрец» | 📖 |
| M4 | каста — жадно: min Σвес·(создано+1)/вес (80 бит, сравнение с прошлым минимумом в double; строго меньше) | `ArmyToMen` (objdump 0x8051bef…0x8051c2f) | `men.ts` `pickCaste` | `ai-formulas` «жадный выбор касты» | 📖 |
| M5 | человек: FUN_081beb10 (cMan::cMan: Rnd направления, Rnd сытости; пересчёт) — в конец списка; n −= «боец»; опыт ⌊Rnd·(MAX_XP/3 + 1)⌋ без пересчёта | `ArmyToMen`, `FUN_081beb10`, `FUN_08147b60` | `men.ts` `newMan`, `armyToMen` | `ai-men` «те же поля и тот же расход ГСЧ» | 📖 |
| M6 | герои запаса: каждый с шансом p (⌊101·Rnd⌋ ≤ p) — в конец отрядов списка | `ArmyToMen` | `armyToMen` | `ai-men` «все герои приходят» | 📖 |
| M7 | **порядок людей**: временный список — отряды [созданные лидеры по порядку создания, пришедшие герои], одиночки [созданные не-лидеры по порядку создания]; в провинцию — сначала все отряды, потом все одиночки, в конец списков племени (в отряд Realm — так же, в +0x5c) | `FUN_08147b60`, `SpawnArmy` → `FUN_081d7c50`, `ArmyToUnit` | `spawnArmy`, `armyToUnit` | `ai-men` «порядок: отряды…» | 📖 (для досверки Е1/Е2 этапа 10) |
| M8 | ArmyToUnit: люди в отряд с учётом (едоки, вместимость, торговцы — FUN_0812d900) | `cEmpireAI::ArmyToUnit` 0x8051fb0 | `men.ts` `armyToUnit` | `ai-men` «армия-число → люди отряда» | 📖; груз ❓ |
| M9 | PlaceWorkers: f = min(100, бойцы·100/(cap+1)); готовые добывающие: k = мест·f/100; рабочих (каста по ресурсу, табл. 0x84c8f62) workerPercent·k/100 — пока есть места; рабов slavePercent·k/100 (сверх мест — «в точке»); испанцы — нет | `cEmpireAI::PlaceWorkers` 0x8051000 | `men.ts` `placeWorkers` | `ai-men` «PlaceWorkers…» | 📖; место «в точке» в реальном режиме ❓ |
| M10 | MenToArmy: StoreHeroes; каждый живой лидер, затем одиночка — армия += «боец», Man_Die (члены — в одиночки) | `cEmpireAI::MenToArmy` 0x80520c0, `Man_Die` 0x8098980 | `men.ts` `menToArmy` | `ai-men` «живые бойцы → армия…» | 📖; ✅ шаг 0 (save00) |
| M11 | StoreHeroes: живые лидеры-герои (vslot 0xb0 = 8: Cortes, *_Hero) — члены в одиночки, герой — в запас +0x50 | `cEmpireAI::StoreHeroes` 0x8052200 | `men.ts` `storeHeroes` | `ai-men`, `ai-empire` «шаг 0» | ✅ save00.tsg |
| M12 | вход игрока в провинцию ИИ: SpawnArmy, затем PlaceWorkers (после маны, до расстановки людей без места); выход — MenToArmy владельца (при входе) | `cProvince::vslot1` 0x81c81d0, `vslot2` 0x81c9110 | `src/core/step.ts` (крючки), `src/ai/index.ts` | `ai-commands` «вход в провинцию ИИ…» | 📖 |

## Переброски и дипломатия (ai.md §8, diplomacy.md §3)

| № | формула | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| S1 | у каждой записи таймер −5 (без отряда); истёк и провинция своя — Rnd·k съедается, отряд «1» к ПЕРВОМУ своему соседу (цикл выбора не двигается — objdump 0x8053048…0x8053073); таймер = ⌊2001·Rnd⌋ | `cEmpireAI::SendScouts` 0x8052f90, `AIProvince_TransferTimerTick` 0x8053da0, `SetTransferUnit` 0x8053e00 | `empire.ts` `sendScouts`; `provinces.ts` `transferTick` | `ai-empire` «таймер истёк…» | 📖 |
| S2 | соседи провинций — по дорогам с точками, по порядку дорог | `FUN_08053480`, `FUN_08053aa0` | `provinces.ts` `neighbours` | `ai-commands` «соседи провинций» | 📖 |
| D1 | соседи-племена: владельцы соседних не запертых провинций своих | `cEmpireAI::FindNeighbourTribes` 0x8052da0 | `empire.ts` `neighbourTribes` | `ai-empire` «тип 0» | 📖 |
| D2 | тип 0: война каждому соседу 0…5 — знаком, не в войне, смена отношений > 4·365 суток назад; Yaxuna не трогает Huatepec | `EmpireAI_CalculateDiplomacy` 0x8052ae0 | `empire.ts` `diplomacy` (команда `diplomacy`/`declareWar` → Realm) | `ai-empire` «тип 0…», «давность ≤ 4 лет» | 📖 |
| D3 | тип 2: не воюет ни с кем из соседей и нет соседей 6/7 — война ⌊Rnd·k⌋-му кандидату | то же | `diplomacy` | `ai-empire` «тип 2» | 📖 |
| D4 | тип 1 — ничего; 3 — Fatal | то же | `diplomacy` | `ai-empire` «тип 1…» | 📖 |
| D5 | описание .dsc: 27 чисел, касты весов, дипломатия 1/2/3 → 0/1/2 (прочее 3) | `EmpireAI_LoadDescr` 0x8050610 | `descr.ts` `aiDescr` | `ai-formulas` «таблица ai.md §2» | ✅ числа файлов (ai.md §2) |

## Вне этой части
- **Тактический ИИ боя** (`cBattleAI`, ai.md §9) и капитуляция — после этапа 8 (критерий 8).
- `CheckJewelDemand` 0x8052e30 — мёртвый код (вызовов нет).
- Флаг `DAT_084c9da6` («ИИ включён») и `gameInfo+0x50` — в порте считаются: ИИ включён, флаг 0 ❓.
