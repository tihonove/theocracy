# Выработка и склад

Пометки: ✅ эталон / 📖 по коду / ❓ догадка. Код — читаемый псевдокод `work/4-balance/readable/theocracy.real/`
(`cProdBuilding.c`, `cMineBuilding.c`, `cJewelryBuilding.c`, `cBuilding.c`, `cProvince.c`); имена функций — `names/functions.econ.tsv`.
Числа — `selap.txt` (колонка `effective` в `params.tsv`).

## Коротко
- Время игры: 1 час = 3600 игровых секунд, сутки = 86 400, **месяц = 20 суток = 480 ч**, год = 365 суток
  (`Time_InitUnits` 0x80b7b00 считает `DAY_SECONDS`, `MONTH_SECONDS`, … от множителя 1) 📖; месяцы по 20 дней ✅ (эталон, календарь).
- Здание выпускает **одну единицу** ресурса за время `T`, которое зависит только от числа **назначенных** рабов и мастеров.
  Еда, здоровье, выносливость и то, стоит ли человек в здании или идёт, на скорость **не влияют** 📖 (`ProdBuilding_Produce` 0x81ba390).
- **«Monthly Production: 3» у лесопилки** = `floor(480 ч · nРаб / SLAVE_WOOD_HOURS)` = `floor(480·8/1080)` = `floor(3,56)` = **3**
  при 8 назначенных рабах 📖; на панели число **отбрасывает дробь** (`fistp` с режимом «к нулю», `cVOBldProducer::Update` 0x80e4df0) 📖.
  В эталоне на лесопилку ушли 8 рабов (8 на стройке, «4(8)» у лесопилки) ✅ — сходится. Число «4» в «4(8)» — по коду это,
  вероятно, рабы без переноски: половина работников (`WOOD_TRANSPORT_PERCENT=50`) — носильщики (см. «Перенос») ❓.

## 1. Сколько вырабатывает здание
Добывающие здания (`cProdBuilding`: Farm1/2/3, Ranch, Boathouse, Hut; `cMineBuilding`: Quarry, GoldMine, JadeMine;
`cJewelryBuilding`: Goldsmith1) при создании получают (`ProdBuilding_SetProduction` 0x81bde70, `MineBuilding_SetProduction` 0x81bd8e0) 📖:
`resource` (+0x178), касту мастера `masterCaste` (+0x17c), `slaveTime = SLAVE_*_HOURS·3600` и `masterTime = <мастер>_*_HOURS·3600` (с).

| ресурс | здания | мастер (каста) | `SLAVE_*_HOURS` | мастер `*_HOURS` | ед./мес. на 1 раба | на 1 мастера |
|---|---|---|---|---|---|---|
| 0 кукуруза | Farm1, Farm2, Farm3 | Farmer (15) | `SLAVE_CORN_HOURS=480` | `FARMER_CORN_HOURS=240` | 1,00 | 2,00 |
| 1 мясо | Ranch, Boathouse | Farmer (15) | `SLAVE_MEAT_HOURS=720` | `FARMER_MEAT_HOURS=360` | 0,67 | 1,33 |
| 2 дерево | Hut (Lumberyard) | Lumberjack (19) | `SLAVE_WOOD_HOURS=1080` | `LAMBERJACK_WOOD_HOURS=360` | 0,44 | 1,33 |
| 3 камень | Quarry | Miner (20) | `SLAVE_STONE_HOURS=1440` | `MINER_STONE_HOURS=480` | 0,33 | 1,00 |
| 4 золото | GoldMine | Miner (20) | `SLAVE_GOLD_HOURS=2160` | `MINER_GOLD_HOURS=720` | 0,22 | 0,67 |
| 5 нефрит | JadeMine | Miner (20) | `SLAVE_JADE_HOURS=2160` | `MINER_JADE_HOURS=720` | 0,22 | 0,67 |
| 6 драгоценности | Goldsmith1 (Jewelry manufacture) | Jeweller (14) | `SLAVE_JEWEL_HOURS=2160` | `CRAFTSMAN_JEWEL_HOURS=720` | 0,22 цикла | 0,67 цикла |

Формула (`ProdBuilding_Produce` 0x81ba390, `MineBuilding_Produce` 0x81ba700) 📖. Счёт идёт в «тиках» по 10 игровых минут:
- `progress (+0x185) += elapsed_sec / 60 / 10`;
- `tS = slaveTime/600` (= `SLAVE_*_HOURS·6`), `tM = masterTime/600`; `nS = AssignedMen[25]` (+0xf0), `nM = AssignedMen[masterCaste]` (+0xbe + 2·каста);
- время на единицу `T` (целочисленное деление):
  только рабы `T = tS / nS`; только мастера `T = tM / nM`; вместе `T = tS·tM / (tS·nM + tM·nS)`
  (то есть скорости складываются: `1/T = nS/tS + nM/tM`);
- пока `progress ≥ T`: `progress −= T`, выпустить 1 единицу. Остаток копится (сохраняется в сейве, `cProdBuilding` +4 байта).
- В единицах месяца: `за месяц ≈ 480·(nS/SLAVE_*_HOURS + nM/<мастер>_*_HOURS)`.
- `AssignedMen[каста]` — сколько людей **назначено** зданию (строка `cBuilding::UnassignMan: … AssignedMen[%d]`), меняется
  только назначением/снятием (`cBuilding::AssignMan` 0x81b5ca0 — «назначить», `cBuilding::UnassignMan` 0x81b5fc0) 📖. Больше `*_ROOM_FOR_PEOPLE` не назначить;
  мастер вытесняет раба, если мест нет 📖.

**Шахты** (`cMineBuilding`) — то же, но запас месторождения конечен: `deposit (+0x188)` начинается с `QUARRY_STARTRESOURCE=12000`,
`GOLDMINE_STARTRESOURCE=9000`, `JADEMINE_STARTRESOURCE=9000` (+0x184 — максимум), каждая единица `−1`; при 0 — сообщение 0x11
(шахта истощена), все работники снимаются 📖. Месячная выработка на панели ограничена остатком: `min(rate, deposit)` 📖.
Процент истощения на панели `deposit·100/max` (`MineBuilding_DepositPercent` 0x81bd780) 📖.

**Ювелирка** (`JewelryBuilding_Produce` 0x81bb0a0) 📖: работает только если есть **и мастер-ювелир, и хотя бы один раб**
(без раба — сообщение 8, выработки нет). Цикл длится `T` (та же формула), за цикл из запасов провинции:
- нефрит ≥ `JADETOJEWEL=2` и золото ≥ `GOLDTOJEWEL=2` → −2 нефрита, −2 золота, **+`JEWEL_FROM_JADEANDGOLD=6`**;
- иначе нефрит ≥ `ONLYJADETOJEWEL=1` → −1 нефрит, +`JEWEL_FROM_ONLYJADE=1`;
- иначе золото ≥ `ONLYGOLDTOJEWEL=1` → −1 золото, +`JEWEL_FROM_ONLYGOLD=1`;
- сырьё берётся сначала со склада самой ювелирки, потом с общих. Пара 2+2 даёт 1,5 драгоценности на единицу сырья против 1 — выгоднее держать оба 📖.

**Что показывает панель здания** («Monthly Production», `ProdBuilding_RatePerPeriod` 0x81ba5a0 с периодом `MONTH_SECONDS`) 📖:
`floor(MONTH_SECONDS / T / 600)` = `floor(2880 / T)`; у ювелирки `floor(0,5 + jewelsPerCycle·2880/T)` (`JewelryBuilding_RatePerPeriod` 0x81bb3b0).
**Особенность:** если в здании нет ни одного раба (`nS = 0`), панель показывает **0**, хотя мастера работают и ресурс идёт 📖
(проверка `+0xf0 == 0 → fldz` в машинном коде 0x81ba5f8). Province Info «Monthly» — сумма того же по зданиям ресурса
(`Province_RatePerPeriod` 0x81d6a10) 📖.

## 2. Куда попадает выработанное
- **Есть хоть один раб в здании** → единица сразу добавляется в провинцию (`Province_AddResource` 0x81d3410): сперва в склады
  (`Store1/2/3`, `Mstore` — у них `vslot40 = «это склад»`), если там нет места — в добывающие здания этого ресурса (их склад
  `*_STORING_CAPACITY`); что не влезло — **пропадает** 📖 (возврат `AddResource` в `Province_Emulate` не проверяется).
  У шахт так — только если в складах есть свободное место (`Province_FreeStoreSpace` 0x81d3990 ≠ 0) 📖.
- **Рабов нет (только мастера)** → единица кладётся на склад самого здания (`Building_PutStock` 0x81b4830), пока не заполнен
  `*_STORING_CAPACITY`; при полном складе выработка теряется (прогресс расходуется) 📖.
- Драгоценности (ресурс 6) — не в склад, а в **казну племени** (`Tribe_AddJewels` 0x815b160); вместимостью не ограничены 📖.
  «Total amount of jewels» в Realm — эта казна 📖.

**Перенос** (`Building_DispatchCarriers` 0x81b6d70 / 0x81b7110, `Building_SendCarrier` 0x81b6ff0) 📖: из назначенных зданию рабов
`q = min(nS, (nS + nM [+ строители, если стройка]) · TRANSPORT_PERCENT / 100)` ходят носильщиками (работа 7): уносят продукт
из здания в ближайший склад со свободным местом (`+0x130`) или приносят сырьё/стройматериал из ближайшего здания, где оно есть
(`+0x114[ресурс]`, выбор — `Building_FindNearestSources` 0x81b7390, по квадрату расстояния). `*_TRANSPORT_PERCENT = 50` у всех
ресурсов, `BUILD_TRANSPORT_PERCENT = 50` на стройке. На скорость выработки носильщики не влияют (они остаются назначенными) 📖.

## 3. Склад провинции
`Province_RecountResources` 0x81d2f50 (`cProvince::vslot66`) 📖:
- `total[r]` (+0x4099c) = склады + склады всех прочих зданий (в т. ч. стройки) + что несут люди (`cMan` +0xb4, `short[7]`);
- `inStores[r]` (+0x409b8) — только склады; свободно в складах (+0x409d4/+0x409d8) = `Σ(capacity − Σ6 ресурсов)` по складам;
- вместимость склада = поле +0xae: `STORE1/2/3_STORING_CAPACITY = 1400/4500/15000`, `MSTORE_STORING_CAPACITY = 300`;
  у добывающих зданий своя: Farm1 30, Farm2/3 60, Ranch 20, Boathouse 20, Hut 100, шахты 30, Goldsmith 20, Hall of Wonders 100 📖.
  Драгоценности в вместимость не входят (суммы по 6 ресурсам) 📖.
- Расход (`Province_SubResource` 0x81d3670): сначала с людей, потом из незаскладских зданий, потом из складов 📖.
- «Склад 1950/2300» в начале ✅ = 310+180+780+680 / (1400 + 3·300) — см. `start.md`.

## 4. Еда и выработка
В формуле выработки еды нет 📖. Еда влияет косвенно: голодный теряет HP и умирает (`food.md`), а подсказка
«производство оптимально при полупустой шкале еды» (`provinfo_manfoodline`) кодом выработки не подтверждается ❓.

## Не разобрано
- Что именно показывают числа «4(8)» у лесопилки (виджет `%d(%d)`, `cVOGadgetNumber` 0x8170780) ❓.
- Колонка «Trash» и «Storage Limit» (поле провинции 7×u32 +0x103d3, в начале 100 у шести ресурсов — вероятно, % лимита) — не читал код панели.
- Как часто вызывается `Province_Emulate` (по суткам или чаще) — на итог не влияет (остаток копится) 📖.

## Что проверить в эталоне
1. Лесопилка, 8 рабов: «Monthly Production» = **3**; 4 раба — **1**; 6 рабов — **2** (`floor(480·n/1080)`).
2. Лесопилка, только лесорубы (`man lumberjack`, без рабов): «Monthly Production» = **0**, но дерево в здании растёт ≈1,33 в месяц на лесоруба.
3. Ферма (Farm1), 4 раба: «Monthly» = **4**; 2 раба + 2 крестьянина: `floor(480·(2/480+2/240))` = **6**.
4. Ювелирка: 1 ювелир + 1 раб, на складе ≥2 золота и ≥2 нефрита: цикл `1/(1/2160+1/720)` = 540 ч, «Monthly» = `floor(0,5 + 6·480/540)` = **5**; без раба — 0 и сообщение.
5. Каменоломня в начале: остаток месторождения **6000 из 12000** (50 % на панели; из `init.dat`).
