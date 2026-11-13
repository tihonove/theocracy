# Этап 7 — формулы: документ → оригинал → порт → тест (критерий 1)

Все пункты документов `stages/4-balance/out/balance/{production,food,population,education,construction,repair,governor,
governor-jobs,start}.md`, по разделам, сверху вниз. Пути порта — от `port/`. Тест — файл и «фрагмент названия теста»
(`describe`/`it`). Э*, К*, О*, П*, Н*, Р* — сценарии против эталона ([scenarios.md](scenarios.md)); L*, F*, C*, … — проверки
этапа 4 (`verified.md`), их воспроизводит `tests/economy-verified.test.ts`.
Статус: ✅ сверено в эталоне (чем) / 📖 по коду оригинала, в эталоне не сверено / ❓ предположение ([assumptions.md](assumptions.md)) /
**вне** — не экономика провинции (с причиной и этапом).
Сторож `tests/economy-formulas-doc.test.ts` (в `npm run check`): у каждой строки с функцией порта файл есть и имя в нём
есть, файл теста есть и фрагмент в нём есть; разделы всех девяти документов представлены.

## production.md — выработка и склад

| № | формула (§) | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| P1 | тик 10 игровых минут, 144 в сутках, месяц 20 суток (§ Коротко) | `Time_InitUnits` 0x80b7b00, `ProdBuilding_Produce` | `src/economy/formulas.ts`: `TICK_MINUTES`, `TICKS_PER_DAY`, `DAYS_PER_MONTH` | `tests/economy-formulas.test.ts` «тик 10 игровых минут» | ✅ календарь (этап 1), Э2 |
| P2 | время единицы `T`: рабы `tS/nS`, мастера `tM/nM`, вместе `tS·tM/(tS·nM + tM·nS)`; `progress += сек/600`, остаток копится (§1) | `ProdBuilding_Produce` 0x81ba390 | `src/economy/formulas.ts`: `unitTicks`; `src/economy/emulate.ts`: `produce`, `prodTimes` | `tests/economy-formulas.test.ts` «время единицы»; `tests/economy-sim.test.ts` «лесопилка, 8 рабов: 20 суток» | ✅ Э2 (progress 0 → 684), Э7 |
| P3 | ресурс, мастер, `SLAVE_*_HOURS`/мастер `*_HOURS` по типу (§1, таблица) | `ProdBuilding_SetProduction` 0x81bde70, `MineBuilding_SetProduction` 0x81bd8e0 | `src/economy/buildings.ts`: `specOf`, `masterCasteOf`, `producedOf` | `tests/economy-buildings.test.ts` «добывающие: ресурс и мастер» | ✅ дерево, кукуруза, камень, драгоценности (Э2, Э12, Э16); мясо, золото, нефрит 📖 |
| P4 | «Monthly Production» `⌊2880/T⌋`, 0 без рабов (§1) | `ProdBuilding_RatePerPeriod` 0x81ba5a0, `cVOBldProducer::Update` 0x80e4df0 | `src/economy/formulas.ts`: `monthlyProduction`; `src/economy/emulate.ts`: `monthlyOf` | `tests/economy-verified.test.ts` «лесопилка, %i рабов → Monthly»; `tests/economy-formulas.test.ts` «время единицы» | ✅ L4, L6, L8, L10–L12, F1, F2, B4, B5 |
| P5 | панель работников `n(m)`: внутри / назначено (§ Коротко) | `cVOBldMIB` 0x80e16f0 | `src/economy/men.ts`: `workersPanel`, `insideOf` | `tests/economy-sim.test.ts` «панель работников n(m)» | ✅ наблюдение этапа 4 |
| P6 | назначить/снять, не больше `*_ROOM_FOR_PEOPLE`, мастер вытесняет раба (§1) | `cBuilding::AssignMan` 0x81b5ca0, `UnassignMan` 0x81b5fc0 | `src/economy/men.ts`: `assign`, `unassign`; `src/economy/commands.ts`: `assignWorkers` | `tests/economy-verified.test.ts` «L9: 9-е нажатие»; «L10, L12: +2 лесоруба» | ✅ L9, L10, К1, К2 |
| P7 | шахта: месторождение −1 за единицу, при 0 — сообщение 0x11 и снятие работников (§1) | `MineBuilding_Produce` 0x81ba700 | `src/economy/emulate.ts`: `mineProduce`, `depositMaxOf` | `tests/economy-sim.test.ts` «шахта: −1 запаса за единицу» | ✅ Э12 (6000 → 5984); истощение 📖 |
| P8 | Monthly шахты `min(rate, deposit)` (§1) | `MineBuilding_RatePerPeriod` 0x81baf00 | `src/economy/formulas.ts`: `mineMonthlyProduction` | `tests/economy-formulas.test.ts` «шахта: не больше запаса» | 📖 |
| P9 | % месторождения `deposit·100/max` (§1) | `MineBuilding_DepositPercent` 0x81bd780 | `src/economy/formulas.ts`: `depositPercent` | `tests/economy-formulas.test.ts` «остаток месторождения: 6000/12000» | 📖 (6000 в эталоне ✅ Э12) |
| P10 | ювелирка: нужен ювелир и раб (иначе сообщение 8); рецепты 2+2 → 6, 1 нефрит → 1, 1 золото → 1; сырьё сперва своё (§1) | `JewelryBuilding_Produce` 0x81bb0a0, `JewelRecipe` 0x81bb5b0 | `src/economy/emulate.ts`: `jewelryProduce`; `src/economy/formulas.ts`: `jewelRecipe` | `tests/economy-sim.test.ts` «ювелирка: ювелир + раб»; `tests/economy-formulas.test.ts` «рецепт ювелирки» | ✅ Э16 (казна 450 → 462 → 480, сырьё 50 → 40) |
| P11 | Monthly ювелирки `⌊0,5 + jewels·2880/T⌋` (§1) | `JewelryBuilding_RatePerPeriod` 0x81bb3b0 | `src/economy/formulas.ts`: `jewelryMonthlyProduction` | `tests/economy-formulas.test.ts` «ювелирка: 1 ювелир + 1 раб» | 📖 |
| P12 | Province Info «Monthly» — сумма по зданиям ресурса (§1) | `Province_RatePerPeriod` 0x81d6a10 | `src/economy/emulate.ts`: `provinceRate` | `tests/economy-sim.test.ts` «лесопилка, 8 рабов: 20 суток» | 📖 |
| P13 | есть раб — в склады, потом в добывающие здания ресурса, остальное пропадает (§2) | `Province_AddResource` 0x81d3410 | `src/economy/stock.ts`: `addResource`, `addToStores` | `tests/economy-sim.test.ts` «склады полны — в добывающие здания ресурса» | ✅ Э11; потеря излишка ❓ (в эталоне не наступила) |
| P14 | шахта кладёт в склады только при `FreeStoreSpace ≠ 0` (§2) | `Province_FreeStoreSpace` 0x81d3990 | `src/economy/stock.ts`: `storeFreeSpace`; `src/economy/emulate.ts`: `mineProduce` | `tests/economy-sim.test.ts` «шахта без рабов» | ✅ Э11 |
| P15 | только мастера — на склад самого здания до `*_STORING_CAPACITY`, иначе теряется (§2) | `Building_PutStock` 0x81b4830 | `src/economy/stock.ts`: `putStock`, `limitOf` | `tests/economy-sim.test.ts` «только мастера: единица на склад самого здания» | 📖 (панель 0 ✅ L11) |
| P16 | драгоценности — в казну племени, без вместимости (§2) | `Tribe_AddJewels` 0x815b160 | `src/economy/stock.ts`: `addResource` | `tests/economy-sim.test.ts` «ювелирка: ювелир + раб» | ✅ Э16 |
| P17 | носильщики `q = min(nS, (nS + nM [+ строители])·TRANSPORT_PERCENT/100)`, ближайший склад/источник (§2 «Перенос») | `Building_DispatchCarriers` 0x81b6d70/0x81b7110, `Building_SendCarrier` 0x81b6ff0, `Building_FindNearestSources` 0x81b7390 | `src/economy/work.ts`: `dispatchCarriers`, `sendCarrier`, `findNearestSources`, `transportPercent` | `tests/economy-frame.test.ts` «работники идут к лесопилке»; «источники здания (FindNearestSources)» | 📖 (на запасы не влияет — ✅ О1, О2; кто внутри — ❓, не тест) |
| P18 | склад провинции: `total` (склады + здания + груз), `inStores`, свободно (§3) | `Province_RecountResources` 0x81d2f50 | `src/economy/stock.ts`: `recount`, `storageOf` | `tests/economy-verified.test.ts` «S1–S5»; «S6: занято / вместимость» | ✅ S1–S9, П, П2 («Stored» = `inStores`) |
| P19 | вместимость склада `+0xae` = `*_STORING_CAPACITY` (в т. ч. после загрузки) (§3) | `Store1_InitCommon` 0x82dc480 и др. | `src/economy/buildings.ts`: `capacityOf`; `src/economy/pass.ts`: `refreshCapacity`, `afterLoad` | `tests/economy-verified.test.ts` «B2: STORE1_STORING_CAPACITY»; «C7: Small Store достроен» | ✅ S6, S9, C7, B2 |
| P20 | расход: сперва груз людей, потом незаскладские здания, потом склады (§3) | `Province_SubResource` 0x81d3670 | `src/economy/stock.ts`: `subResource`, `subFromStores` | `tests/economy-sim.test.ts` «SubResource: сперва груз людей» | ✅ Э17 (груз одиночки-ламы не тратится); груз членов отряда 📖 |
| P21 | еда в формуле выработки не участвует (§4) | `ProdBuilding_Produce` | `src/economy/formulas.ts`: `unitTicks` | `tests/economy-formulas.test.ts` «время единицы» | ✅ Э2, Э6 (голод — выработка та же) |
| P22 | «Trash», «Storage Limit» (+0x103d3) (§ Не разобрано) | код панели не разобран этапом 4 | — | — | **вне**: поле хранится в сохранении как есть; смысл — панель Province Info (этап 14) |

## food.md — еда

| № | формула (§) | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| F1 | `FOOD_MAX = 250` (.data, не selap) | 0x84c862d | `src/economy/formulas.ts`: `FOOD_MAX`, `addFood` | `tests/economy-formulas.test.ts` «пороги: ест при < 130» | ✅ Э1 |
| F2 | новичок: сытость `⌊Rnd·121 + 130⌋`, направление `⌊8·Rnd⌋` | `cMan::ctorNew` 0x8093df0, `InitNewbornFood` 0x80951e0 | `src/economy/men.ts`: `createMan` | `tests/economy-men.test.ts` «новичок: раб племени 0» | диапазоны ✅ (28 рождений); номер вызова ГСЧ ❓ |
| F3 | `food −= сутки` за вызов | `Man_AddFood` 0x8098ec0 | `src/economy/formulas.ts`: `addFood`; `src/economy/food.ts`: `eatHealBirth` | `tests/economy-formulas.test.ts` «сытость: +60 кукуруза» | ✅ Э0, Э1 |
| F4 | ест при `food < 250 − max(60, 120) = 130`, не больше 1 единицы за вызов; +60 кукуруза, +120 мясо | `Man_WantsToEat` 0x80ac490, `Man_Eat` 0x80ac390 | `src/economy/formulas.ts`: `wantsToEat`, `foodValue`; `src/economy/food.ts`: `eatHealBirth` | `tests/economy-formulas.test.ts` «пороги: ест при < 130»; «сытость: +60 кукуруза» | ✅ Э1 (сытость каждого по номеру), Э7 (CORNSTRENGTH 90, MEATSTRENGTH 150) |
| F5 | кто что ест: люди — оба, лама — кукуруза, ягуар — мясо | `cMan::vslot62` | `src/economy/food.ts`: `dietOf` | `tests/economy-sim.test.ts` «что ест: лама — кукурузу» | люди ✅ Э1; лама, ягуар 📖 |
| F6 | «оба»: мясо, если `кукуруза·60 < мясо·120`, иначе кукуруза; нет кукурузы — мясо | `Man_Eat` 0x80ac390 | `src/economy/formulas.ts`: `chooseFood` | `tests/economy-formulas.test.ts` «выбор еды» | ✅ Э1, Э6 |
| F7 | «голодный» `food < 100`, сообщение 3 «Starving» | `Man_IsHungry` 0x80ac410 | `src/economy/formulas.ts`: `isHungry`; `src/economy/food.ts`: `eatHealBirth` | `tests/economy-formulas.test.ts` «пороги: ест при < 130»; `tests/economy-sim.test.ts` «склады пусты: голод −6 HP» | ✅ сообщение «Starving» в эталоне (пауза, Э6) |
| F8 | сытость 0 → `HP −= STARVINGHPPERDAY·сек/86400` вместо лечения | `Man_DailyHpDelta` 0x80ac310 | `src/economy/formulas.ts`: `starvationDelta` | `tests/economy-formulas.test.ts` «голод −6 HP в сутки» | ✅ Э0 (s6-year, s7-days), Э6, Э7 (12 HP) |
| F9 | лечение за вызов: без больницы 1, Hosp1 2, Hosp2 4, Hosp3 4; больница считается и недостроенная; не умножается на сутки | `Man_AddHP` 0x80988c0, `Province_EatHealBirth` 0x81db7e0 | `src/economy/formulas.ts`: `healAmount`; `src/economy/food.ts`: `hospitalLevel` | `tests/economy-formulas.test.ts` «лечение: без больницы 1»; `tests/economy-sim.test.ts` «лечение: без больницы +1 HP» | ✅ Э14 (без больницы), Э18 (Hosp2 готовая); недостроенная 📖; «не умножается» — Э15 ❓ |
| F10 | HP 0 — смерть; работник фермы/ранчо/рыбаков от голода не умирает | `Province_EatHealBirth` 0x81db7e0 | `src/economy/food.ts`: `eatHealBirth` | `tests/economy-sim.test.ts` «склады пусты: голод −6 HP в сутки, смерть» | ✅ Э6 (254 → 16, работники фермы живы); призрак → удаление ✅ Э0, Э6 |
| F11 | окно планирования еды `n·20/60`, `n·20/120` | `FoodWindow_Recalc` 0x8088ad0 | — | — | **вне**: окно интерфейса, состояние не меняет — панели (этап 14) |
| F12 | караван ест из груза; еда на дорогу `(d/60+1)`… | `RealmUnit_FeedMan` 0x812b410, `UCMDTrade_LoadFood` 0x812c7c0 | — | — | **вне**: караваны — этап 10 («Вне этапа» `STAGE.md`) |

## population.md — рождаемость и смертность

| № | формула (§) | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| N1 | взрослые `N` — живые, кроме каст 2, 28, 5; `N > 500 → 0`, иначе `min(N, 400)` | `Province_EatHealBirth` 0x81db7e0 | `src/economy/food.ts`: `countAdults`; `src/economy/formulas.ts`: `effectiveAdults` | `tests/economy-formulas.test.ts` «Hosp2: (2738 + 73000)/5476 = 13» | ✅ P1 (200), Э5; 400/500 📖 |
| N2 | накопитель `acc += N·сек`; `acc ≥ P·86400` → раб, `acc −= P·86400`; `P = FUCK_PER_BIRTH` (Hosp2/3 — `_HOSP2`) | `Province_EatHealBirth` 0x81db7e0 | `src/economy/formulas.ts`: `birthStep`, `birthPeriod`; `src/economy/food.ts`: `eatHealBirth` | `tests/economy-formulas.test.ts` «накопитель: 110 взрослых» | ✅ Э1, Э3–Э6 (28 рождений по суткам и номерам), Э7 (3560), Э18 (Hosp2) |
| N3 | «Births per year» `(P/2 + 365·N)/P` | `Province_UpdateBirthRate` 0x81db530 | `src/economy/formulas.ts`: `birthsPerYear` | `tests/economy-formulas.test.ts` «Births per year ✅» | ✅ старт 6, P1 10, B3 11 |
| N4 | новорождённый — раб (каста 25) `CreateMan` провинции | `cProvince` vptr+0xe4, `cMan::cMan` 0x8093df0, `Man_RecalcStats` 0x80937f0 | `src/economy/men.ts`: `createMan`, `recalcStats` | `tests/economy-men.test.ts` «рождённые рабы эталона» | ✅ все поля, кроме направления/сытости (ГСЧ ❓) |
| N5 | жильё рождение не ограничивает | — (нет в формуле) | `src/economy/formulas.ts`: `birthStep` | `tests/economy-formulas.test.ts` «накопитель: 110 взрослых» | ✅ Э5 (200 взрослых без хижин — рождения по накопителю) |
| N6 | старения нет | — (нет в коде) | — (возраста у людей нет — нечего считать) | — | 📖: в порте возраста нет; Э6 (481 сутки) — умирают только от голода ✅ |
| N7 | пустая провинция игрока 10+ суток → нейтралам (`emptyDays > 9`) | `Province_ChangeOwner` 0x81d6570 из `EatHealBirth` | `src/economy/food.ts`: `eatHealBirth` | `tests/economy-sim.test.ts` «пустая провинция игрока через 10 суток» | ✅ Э8 (emptyDays 7, удаление призраков); переход ❓ (эталон — GAME OVER); Realm/ИИ при смене владельца — этапы 10, 11 |
| N8 | сообщение 5 «Unemployed workers» (< 31 % рабов заняты) | `Province_EatHealBirth` | `src/economy/food.ts`: `eatHealBirth`; `src/economy/events.ts`: `MSG` | `tests/economy-sim.test.ts` «склады пусты: голод −6 HP» | ✅ сообщение в эталоне (пауза времени при съёмке) |
| N9 | сообщение 4 (свободно в складах < 10) | `FUN_081d4510` | `src/economy/stock.ts`: `storeFreeSpace`; `src/economy/events.ts`: `MSG` | `tests/economy-sim.test.ts` «склады полны — в добывающие здания ресурса» | ❓ смысл (текст на экране, в журнале нет) |

## education.md — обучение

| № | формула (§) | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| E1 | `learnTime[каста] = *_LEARN_IN_DAYS_*·86400` по типу школы; Pyrame1 берёт `PAP5_…_SMALL` | `<Школа>_InitCommon`, `Pyrame1_InitCommon` 0x82e7470 | `src/economy/buildings.ts`: `learnTimeOf` | `tests/economy-buildings.test.ts` «сроки обучения (education.md)» | ✅ E1–E3, B6 |
| E2 | выбор касты `+0x224`; не учит — отказ | `School_SetEducatedType` 0x81b9230 | `src/economy/school.ts`: `setEducatedType` | `tests/economy-sim.test.ts` «выбор касты: здесь не учат» | ✅ К2/Э3 (казарма → мечник) |
| E3 | таймер идёт при ≥ 1 назначенном рабе, иначе полный срок; 0 → раб становится кастой, счётчик −1 (школы — «без конца», пирамиды — по счётчику) | `School_EducationEmulation` 0x81b8c60 | `src/economy/school.ts`: `educationEmulation`, `pickStudent`, `teachesForever` | `tests/economy-sim.test.ts` «казарма: 1 раб, 120 суток»; «пирамида учит по счётчику» | ✅ Э3 (мечник на 120-е сутки); пирамиды 📖 |
| E4 | превращение: номера меняются, перенос cur/max (доля), сытости, опыта бойцу, предметов; новый «в точке», причина 3 | `Man_CloneAsCaste` 0x81bed40, `FUN_0809c410` | `src/economy/men.ts`: `cloneAsCaste` | `tests/economy-men.test.ts` «раб 44/50 → мечник» | ✅ Э3 (номер, характеристики, сытость, опыт 0, причина 3) |
| E5 | «Days left» `round(timer/86400)`, «уровень» `(срок − таймер)·100/срок` | `School_DaysLeft` 0x81b90d0, 0x81b9170 | `src/economy/formulas.ts`: `schoolDaysLeft`, `educationLevel`; `src/economy/school.ts`: `daysLeft`, `schoolLevel` | `tests/economy-formulas.test.ts` «округление к ближайшему»; «уровень и нужные рабы» | ✅ E1–E3, B6 (Days left); уровень 📖 |
| E6 | рабов школе нужно `min(осталось, рабов)` («без конца» — 1) | `School_SlavesNeeded` 0x81b9420 | `src/economy/formulas.ts`: `schoolSlavesNeeded`; `src/economy/governor.ts`: `slavesNeededOf` | `tests/economy-formulas.test.ts` «уровень и нужные рабы»; `tests/economy-governor.test.ts` «School_SlavesNeeded 0x81b9420» | 📖 |
| E7 | обучение ресурсов не тратит; число рабов на скорость не влияет | — (нет кода списания) | `src/economy/school.ts`: `educationEmulation` | `tests/economy-sim.test.ts` «казарма: 1 раб, 120 суток» | ✅ Э3 (склады без списания на обучение) |
| E8 | наместник — покупка за `EGY_DB_GOVERNOR_ARA` | `Palace_BuyGovernor` 0x828f7a0 | `src/economy/governor.ts`: `buyGovernor` | `tests/economy-verified.test.ts` «G1: казна 450»; «B7: EGY_DB_GOVERNOR_ARA» | ✅ G1, B7, К3 |
| E9 | верховный жрец (`EGY_DB_FOPAP_ARA`, `HIGHPRIEST_MINXP`) | раздел магии | — | — | **вне**: магия (этап 9) |
| E10 | Wonderbow: 5 рабов + 50 дерева за 480 ч | `cBld_Armourer` ctor 0x827e790 | — | — | **вне**: оружие/бой (этап 8); механику цикла этап 4 не разобрал |
| E11 | логово: животное раз в `JLAIR_JAGUAR_BIRTH`/`LLAIR_LAMA_BIRTH` суток при хозяине и еде; без хозяина — сброс | `AnimalBuilding_Emulate` (`cAnimalBuilding::vslot13`) | `src/economy/school.ts`: `animalEmulation`, `animalPeriod` | `tests/economy-sim.test.ts` «логово лам: погонщик и кукуруза» | 📖 |
| E12 | животное — хозяину, у которого меньше `*_INFERIORS` | `AnimalBuilding_AssignToMaster` 0x81b9470, `Man_AddInferior` 0x80a7470 | `src/economy/school.ts`: `inferiorLimit`, `addInferior` | `tests/economy-sim.test.ts` «логово лам: погонщик и кукуруза» | 📖; хозяин-одиночка → лидер отряда ❓ |

## construction.md — стройка

| № | формула (§) | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| C1 | фундамент: `needLeft = cost = *_WOOD/_STONE/_JEWEL` | `cBldReg_<тип>::vslot1`, `<Тип>_InitCommon` | `src/economy/buildings.ts`: `costOf`; `src/economy/commands.ts`: `newBuilding` | `tests/economy-verified.test.ts` «C1: новая лесопилка»; «C4: новый Small Store» | ✅ C1, C4, B9, К2 |
| C2 | цена, места, вместимость, срок всех 58 типов (таблица) | `<Тип>_InitCommon` | `src/economy/buildings.ts`: `specOf`, `roomOf`, `capacityOf` | `tests/economy-buildings.test.ts` «construction.md: цена, места, вместимость, сроки всех типов» | 📖 (✅ Hut, Store1, Barrack1) |
| C3 | время единицы стройки `T` (рабы `S·6/nS`, строители `B·6/nB`, вместе) | `Building_ConstructStep` 0x81b65f0 | `src/economy/formulas.ts`: `buildUnitTicks`, `buildHours` | `tests/economy-formulas.test.ts` «время единицы стройки: 4 раба + 1 строитель» | ✅ C3, C6 |
| C4 | «Finish in» `Σ_r ⌊T_r·needLeft[r]/144⌋`; −1 без рабов или без строителя при цене в драгоценностях | `Building_FinishInDays` 0x81b6ad0 | `src/economy/formulas.ts`: `finishInDays`; `src/economy/emulate.ts`: `finishInOf` | `tests/economy-verified.test.ts` «C2: 4 раба — Finish in 281»; `tests/economy-formulas.test.ts` «−1: без рабов» | ✅ C1–C5, B8 |
| C5 | реальная стройка: единица за `T_r` тиков, остаток тиков переходит, `T_r` — при взятии единицы; тики `⌊6·сек/3600⌋` | `Building_ConstructStep` 0x81b65f0 | `src/economy/emulate.ts`: `constructStep` | `tests/economy-verified.test.ts` «C6: лесопилка 4 раба + 1 строитель строится по календарю» | ✅ C6, Э3 (Need и тики по суткам) |
| C6 | готовность `(Σcost − ΣneedLeft)·100/Σcost`; `> 50 %` — вторая картинка (`+0xa8 = 1`) | `cBuilding::vslot21` (0x81b6c70), `Building_ConstructStep` | `src/economy/formulas.ts`: `buildPercent`; `src/economy/emulate.ts`: `constructStep` | `tests/economy-formulas.test.ts` «готовность %» | ✅ Э3 (стадия в срезе) |
| C7 | `needLeft = cost·(100 − p)/100` (готовность из сейва/миссий) | `cBuilding::vslot22` | `src/economy/formulas.ts`: `needLeftForPercent` | `tests/economy-formulas.test.ts` «готовность %, needLeft по готовности» | ❓ (зовут миссии — этап 12) |
| C8 | без рабов материал из провинции не берётся; цена в драгоценностях без строителя — сообщение 9 | `Building_ConstructStep` | `src/economy/emulate.ts`: `constructStep` | `tests/economy-sim.test.ts` «цена в драгоценностях без строителя» | 📖 |
| C9 | порядок материалов — по наибольшей доле `needLeft/cost`, есть в здании или (при рабах) в провинции; нечего взять — сообщения 6/7/8 | `Building_ConstructStep` | `src/economy/emulate.ts`: `constructStep` | `tests/economy-sim.test.ts` «материал из самого здания расходуется первым» | ✅ Э3, Э10 (ресурс стройки); номера сообщений 6/7 ❓ |
| C10 | готово: строители и рабы-стройщики (у недобывающих) сняты, флаг стройки снят, сообщение 2 | `Building_ConstructStep` | `src/economy/emulate.ts`: `constructStep` | `tests/economy-sim.test.ts` «готово — 2» | ✅ «A Lumberyard has built» (этап 4), Э3 |
| C11 | носильщики стройки `BUILD_TRANSPORT_PERCENT` | `Building_DispatchCarriers` | `src/economy/work.ts`: `transportPercent` | `tests/economy-frame.test.ts` «источники здания (FindNearestSources)» | 📖 |
| C12 | место: прямоугольник, трава, соседи, связность, люди, поля ИИ; лесопилка — у леса, `HUT_MIN_DISTANCE`; рыбаки — у воды, `BOATHOUSE_MIN_DISTANCE` | `cBuilding::vslot5` 0x81b3900, `cBld_Hut::CanPlace` 0x8286d90, `cBld_Boathouse::CanPlace` 0x82802c0 | `src/economy/place.ts`: `placeError` | `tests/economy-place.test.ts` «5/6 лесопилка: нет леса»; «7/8 рыбацкая хижина» | ✅ обе постройки, поставленные в игре (Hut, Store1); коды 📖 |
| C13 | Education Centre: `JEWEL_TO_ECENTER` из казны, кнопка при казне ≥ цены | `Palace_UpgradeToECenter` 0x8290900, `Palace_CanUpgradeToECenter` 0x8290970 | `src/economy/governor.ts`: `upgradeToECenter`, `canUpgradeToECenter` | `tests/economy-commands.test.ts` «upgradePalace — Education Centre» | 📖 (в эталоне не сверено ❓) |
| C14 | что даёт Education Centre: квоты обучения наместника | `Governor_Run` 0x80ba970 | `src/economy/governor.ts`: `governorRun` | `tests/economy-governor.test.ts` «без Education Centre квоты обучения обнуляются» | 📖 (квоты в эталоне не сверены ❓) |
| C15 | цены на панели построек | `BuildPanel_Create` 0x80d6f20 | — | — | **вне**: панель (этап 14); цены — C1 |

## repair.md — ремонт и снос

| № | формула (§) | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| R1 | ремонта нет: у постройки нет HP, здания исчезают только сносом | `Building_Emulate` 0x81b6590 | `src/economy/emulate.ts`: `emulateBuilding` | `tests/economy-sim.test.ts` «Building_Demolish: запас пропадает» | 📖 (функции нет — нечего реализовать; поля HP в сохранении нет) |
| R2 | снос: готовое → стадия 3, `underConstruction = 0`, `+0xb9 = 1`, запас обнуляется (материалы не возвращаются), люди выходят, назначенные сняты | `Building_Demolish` 0x81b8800 | `src/economy/commands.ts`: `demolish` | `tests/economy-sim.test.ts` «Building_Demolish: запас пропадает»; `tests/economy-commands.test.ts` «demolish: снос склада» | ✅ Э10 (Stored камня 680 → 0, подвезённое не вернулось, 8 рабов свободны) |
| R3 | снесённое удаляется при выходе из провинции | `cProvince::vslot2` 0x81c9110, `Building_EvictMen` 0x81b8a00 | `src/economy/frame.ts`: `leaveProvinceEconomy` | `tests/economy-oracle-b3.test.ts` «Э10 e7-demolish» | ✅ Э10; место выселенных ❓ |
| R4 | соседи пересчитывают источники | `Building_FindNearestSources` | `src/economy/work.ts`: `findNearestSources` | `tests/economy-frame.test.ts` «источники здания (FindNearestSources)» | ❓ порт — при входе в провинцию |
| R5 | не сносятся: Quarry, GoldMine, JadeMine, Tent, RoadStone, Monsta, Oracle, Ring, Mhut1–4, Vampire | пустой `vslot60` | `src/economy/buildings.ts`: `canDemolish` | `tests/economy-buildings.test.ts` «снос: у шахт» | 📖 |
| R6 | кнопка `HTLE_GT_Bld_DemB` → подтверждение; надписи «Under Demolition»/«Demolished» | `cVOBldPanel`, `cVOBuildingInfo` | — | — | **вне**: панель (этап 14); в эталоне Э10 нажималась ✅ |

## governor.md, governor-jobs.md — наместник

| № | формула (§) | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| G1 | покупка: человек касты 7 в дворце, казна −`EGY_DB_GOVERNOR_ARA` | `Palace_BuyGovernor` 0x828f7a0 | `src/economy/governor.ts`: `buyGovernor` | `tests/economy-commands.test.ts` «buyGovernor: казна 450 → 300» | ✅ G1, B7, К3 |
| G2 | «не хватает» `max(0, 150 − казна)` | `Palace_GovernorJewelsMissing` 0x82909b0 | `src/economy/formulas.ts`: `governorJewelsMissing` | `tests/economy-formulas.test.ts` «недостача 150 − казна» | 📖 |
| G3 | предупреждения `warning_governor1/2` при ручном назначении (раз в 100 кадров) | `Province_GovernorWarning` 0x81d86d0 | — | — | **вне**: окно-предупреждение интерфейса (`cWarningMsg`, счётчик кадров), состояние игры не меняет — панели (этап 14); [assumptions.md](assumptions.md) |
| G4 | работы `cJob` (0…8), старт 0, 1, 2, 3, 8 по 2000 | `init.dat` | `src/core/newgame.ts`: `startNewGame` | `tests/economy-governor.test.ts` «новая партия, 63 свободных раба» | ✅ Н1 (новая партия = Y.tsg) |
| G5 | когда: третий проход по провинциям, провинция игрока, `Province_HasGovernor` (живой каста 7 и дворец) | `FUN_081faba0`, `Province_HasGovernor` 0x81d8610 | `src/economy/pass.ts`: `emulateProvince`; `src/economy/governor.ts`: `hasGovernor`, `governorRun` | `tests/economy-governor.test.ts` «выключен (+0x1c = 0)» | ✅ Э4 (выключен — не раздаёт), Э9 |
| G6 | при входе и выходе из провинции | `cProvince::vslot1` 0x81c81d0, `vslot2` 0x81c9110 | `src/economy/frame.ts`: `enterProvinceEconomy`, `leaveProvinceEconomy` | `tests/economy-commands.test.ts` «шов ядра: enterProvince зовёт economy.provinceEnter» | 📖 |
| G7 | «Enable governor»: веса = раскладка рабов, запуск; «Disable» — снять замки | `Governor_Enable` 0x80ba300, 0x80b9060 | `src/economy/governor.ts`: `governorEnable`, `governorDisable` | `tests/economy-governor.test.ts` «Governor_Enable 0x80ba300» | ✅ Э9, Э13 |
| G8 | мастер работы `[15,15,19,20,20,20,14]`, стройка 8 | `cJob::GetWorker` 0x80b88a0 | `src/economy/governor.ts`: `jobWorker` | `tests/economy-governor.test.ts` «cJob::GetWorker 0x80b88a0» | 📖 |
| G9 | ползунок: вес = %·100, остальные незапертые — до 10000; незапертых < 2 — не двигается; вес ≤ 10000 | `cJobHandler::SetJobKeepSum` 0x80b8e50, `SetJob` 0x80b8de0 | `src/economy/governor.ts`: `setJobKeepSum`, `setJobWeight` | `tests/economy-governor.test.ts` «SetJobKeepSum 0x80b8e50 (ползунок)» | ✅ Э13 |
| G10 | шаг 0: без Education Centre квоты обучения 0 | `Governor_Run` 0x80ba970 | `src/economy/governor.ts`: `governorRun` | `tests/economy-governor.test.ts` «без Education Centre квоты обучения обнуляются» | 📖 |
| G11 | шаг 1: снять всех (мастеров годных; рабов, кроме Hall of Wonders, логов, школ по нужде, казарм) | `Governor_UnassignAll` 0x80b9230, `cJobHandler::IsFreeWorker` 0x80b9080 | `src/economy/governor.ts`: `unassignSlaves`, `unassignMasters`, `keepSlave`, `isFreeWorker` | `tests/economy-governor.test.ts` «снимает всех» | ✅ Э9, Э13 |
| G12 | шаг 2: в школы по квоте — сначала большие, потом средние, малые | `Governor_SendToSchools` 0x80ba5d0 | `src/economy/governor.ts`: `sendToSchools` | `tests/economy-governor.test.ts` «Education Centre: квота мечников 1» | 📖 (квоты в эталоне не сверены ❓) |
| G13 | шаг 3: включённость работы (есть здание: не снесено; стройка — строится; ресурс; шахта с запасом; 8 — всегда) | `cJobHandler::UpdateEnabled` 0x80b9510, `cJob::IsBuildingForJob` 0x80b8900 | `src/economy/governor.ts`: `updateEnabled`, `isBuildingForJob` | `tests/economy-governor.test.ts` «cJob::IsBuildingForJob 0x80b8900»; «UpdateEnabled 0x80b9510 + Normalize» | ✅ Э9, Э13 |
| G14 | шаг 4: нормировка (выключенным 0, незапертые до `10000 − Σзапертых`) | `cJobHandler::Normalize` 0x80b8d20 | `src/economy/governor.ts`: `normalizeJobs` | `tests/economy-governor.test.ts` «Normalize: Σ незапертых 0» | ✅ Э13 |
| G15 | шаг 5: свободные по кастам | `cJobHandler::CountFreeMen` 0x80b9180 | `src/economy/governor.ts`: `countFreeMen` | `tests/economy-governor.test.ts` «новая партия, 63 свободных раба» | ✅ Э9 |
| G16 | шаг 6: квоты мастеров и рабов, остатки | `cJobHandler::CalcJobQuotas` 0x80b9590 | `src/economy/governor.ts`: `calcJobQuotas` | `tests/economy-governor.test.ts` «3 раба, кукуруза/мясо/rest = 20/40/40 %»; «3 земледельца, кукуруза 20 %» | ✅ Э9, Э13; точные дроби вместо x87 ❓ |
| G17 | шаг 7: по зданиям (меньше мест — раньше), по 1 рабу, затем поровну с переносом остатка; «не хватило мест» | `cJobHandler::SendMen2Buildings` 0x80b9840, `AssignMasters` 0x80ba400, `AssignSlaves` 0x80ba510 | `src/economy/governor.ts`: `sendMen2Buildings`, `assignMasters`, `assignSlaves` | `tests/economy-governor.test.ts` «новая партия, 63 свободных раба» | ✅ Э9 (кто куда, по номерам), Э13 |
| G18 | шаг 8: неназначенные идут к клетке `+0x40f78`, иначе выходят и стоят | `Governor_Run` | `src/economy/governor.ts`: `boringMen` | `tests/economy-governor.test.ts` «в закрытой провинции: выходят из здания»; `tests/economy-frame.test.ts` «наместник в открытой провинции» | ✅ Э9 (свободные: x = y = 0xffff, причина 0); клетка в открытой провинции ❓ |
| G19 | после ползунка — сразу `Governor_Run` | `FUN_08085480` (Province Info 0x1000) | `src/economy/commands.ts`: `economyCommand` | `tests/economy-commands.test.ts` «governor (Enable/Disable) и jobSlider» | ✅ Э13 |

## start.md — стартовое состояние Prophecy

| № | формула (§) | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| S1 | запасы — из `init.dat`, кодом не считаются | загрузка `data/campaign/init.dat` | `src/core/newgame.ts`: `newGame`, `startNewGame` | `tests/economy-verified.test.ts` «S1–S5»; `tests/newgame.test.ts` «разница по полям с Y.tsg» | ✅ S1–S9, Н1 |
| S2 | `SUV_START_*` не читает никто | `Selap_Load` 0x80b3e70 | — (порт их не читает) | `tests/economy-verified.test.ts` «B1: SUV_START_WOOD = 5000» | ✅ B1 |
| S3 | вместимость складов после загрузки — из `selap.txt` | `Store1_InitCommon` 0x82dc480 | `src/economy/pass.ts`: `afterLoad`, `refreshCapacity` | `tests/economy-verified.test.ts` «B2: STORE1_STORING_CAPACITY»; `tests/economy-play.test.ts` «сохранение со «старой» вместимостью» | ✅ B2 |
| S4 | `cost` — из selap, `needLeft` — из файла (у готовых не используется) | `<Тип>_InitCommon` | `src/economy/buildings.ts`: `costOf`; `src/economy/emulate.ts`: `constructStep` | `tests/economy-sim.test.ts` «готовое не строящееся здание» | 📖 |
| S5 | каменоломня: месторождение 6000 из 12000 (50 %) | `init.dat`, `MineBuilding_DepositPercent` | `src/economy/formulas.ts`: `depositPercent` | `tests/economy-formulas.test.ts` «остаток месторождения: 6000/12000» | ✅ Э12 (6000 в сохранении эталона) |
| S6 | рождаемость на старте 6 | `Province_UpdateBirthRate` 0x81db530 | `src/economy/formulas.ts`: `birthsPerYear` | `tests/economy-formulas.test.ts` «Births per year ✅» | ✅ |
| S7 | старт партии: `playerTribe` 7 → 0, `scenarioFlag` 0, `settings51` 0x50, открытые провинции; мана ИИ — при входе в провинцию | `iScenario::vslot2`, `FUN_0817b410`, `FUN_081f9ff0`, `cProvince::vslot1` 0x81c81d0 | `src/core/newgame.ts`: `startNewGame`, `updateKnownProvinces`, `aiManaOnProvinceEnter` | `tests/newgame.test.ts` «playerTribe 0, scenarioFlag 0»; «все племена, кроме игрока» | ✅ Н1–Н4 (критерий 10) |
| S8 | мана `START_MANA`, дата 1419/07/04 — из сохранения | 0x8159fc0 | — | — | **вне**: мана — магия (этап 9); дата — из `init.dat` как есть ✅ |
