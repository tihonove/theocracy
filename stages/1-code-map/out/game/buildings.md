# Здания

Источники: `decomp/theocracy.real/cBld_*.c`, `cBldReg_*.c`, `cBuilding.c`, `cProdBuilding.c`, `cSchoolBuilding.c`, `cJewelryBuilding.c`,
`cProvinceShell.c` (консоль `building`); числа — `data/selap.txt` `[Buildings]`, `[Emulation]` (расшифровку см. `units.md`; ключ ↔ адрес — `FUN_080b3de0` в `cApplication.c`);
имена — `data/locale/english.sdb` (`building_*`). Пометки: ✅ эталон (`stages/0-oracle/out/prophecy.md`), 📖 код/данные, ❓ предположение. Подсистема `game.buildings`.

## Коротко
- Здание = объект `cBuilding` (база `tNode<cBuilding>`, 124 метода) в провинции; промежуточные базы по роли: `cProdBuilding` (добыча), `cMineBuilding` (шахты с запасом), `cSchoolBuilding` (обучение; от него `cAnimalBuilding` и `cPyramidBuilding`), `cStoreBuilding` (склад), `cHealBuilding` (больница), `cArmouryBuilding`, `cJewelryBuilding` 📖 (`classes.tsv`).
- Для каждого типа есть «регистратор» `cBldReg_*` — фабрика: `vslot1` строит новое здание в точке, `vslot2` — читает из сохранения; проверка `Fatal("cBLDREG::CreateBuilding: different types")` 📖 (`cBldReg_Farm2.c`).
- Тип здания — число 0…57, оно же индекс в списке консоли `building <тип>` (`PTR_s_farm1_084ca240`, `cProvinceShell.c:1411`) и значение `vslot3` класса (Farm2 → 21, Hut → 17, Bossbld → 38, Monsta → 45, Tent → 52) 📖.
- **Уровней-апгрейдов как таковых нет**: малое/среднее/большое — разные типы (`Store1/2/3`, `Hosp1/2/3`, школы, казармы, пирамиды 1/2) 📖; апгрейд дворца — отдельный тип `palaceupgr` («Education Centre») 📖, как он строится — ❓.
- Строят здание рабы и строители, расходуя дерево, камень и драгоценности по одной единице ✅ (эталон, п. 4: «Required Resources: wood, Need 58», «Finish in 81 days») 📖 (`cBuilding.c`, функция у строки 2800, «Csak fat, kovet es jewelt epitunk be» — «строим только из дерева, камня и драгоценностей»).

## 1. Перечень (сгруппировано)
Стоимость: дерево/камень/драгоценности, «мест» — `*_ROOM_FOR_PEOPLE`, «склад» — `*_STORING_CAPACITY` (всё `data/selap.txt` `[Buildings]`) 📖. Пусто — ключа нет.

| группа | классы (тип) | имя (sdb) | стоимость Д/К/Др | мест | склад | что делает |
|---|---|---|---|---|---|---|
| еда | `cBld_Farm1` (0), `cBld_Farm2` (21), `cBld_Farm3` (22) | Small Farm, Large Farm, Small Farm | 120/–/– ; 220/–/– ; 220/–/– | 8; 15; 15 | 30; 60; 60 | кукуруза (`cProdBuilding`, ресурс 0, крестьянин) 📖 |
| еда | `cBld_Ranch` (11), `cBld_Boathouse` (7) | Ranch, Fishing Hut | 130/–/– ; 210/–/– | 4; 7 | 20; 20 | мясо (ресурс 1); рыбацкая хижина — `BOATHOUSE_MIN_DISTANCE=8` 📖 |
| дерево | `cBld_Hut` (17) | Lumberyard | 100/–/– | 8 | 100 | дерево (ресурс 2, лесоруб); только у леса ✅ (эталон, п. 4 «Must place next to a forest»); `HUT_MIN_DISTANCE=10` 📖 |
| шахты | `cBld_Quarry` (3), `cBld_GoldMine` (15), `cBld_JadeMine` (14) | Quarry, Gold Mine, Jade Mine | — | 20; 15; 15 | 30 | камень/золото/нефрит (`cMineBuilding`), запас месторождения `*_STARTRESOURCE` 12000/9000/9000 📖 |
| ремесло | `cBld_Goldsmith1` (4) | Jewelry manufacture | 160/220/– | 6 | 20 | драгоценности из золота и нефрита (`cJewelryBuilding`), ювелир 📖 |
| оружие | `cBld_Blacksmith` (5) | Weaponsmith's Workshop | 290/160/90 | 18 | 100 | нужна для лучников (`HTLE_GT_Bld_SelectManPic6_Not`) 📖 |
| оружие | `cBld_Armourer` (6) | Hall of Wonders | 280/360/180 | 10 | 100 | Wonderbow: 5 рабов + 50 дерева за 480 ч (`H_ARMOURER_*`) 📖 |
| склады | `cBld_Store1` (1), `cBld_Store2` (32), `cBld_Store3` (33) | Small/Medium-size/Large Store | 280/40/– ; 350/300/– ; 400/400/80 | 15; 20; 30 | 1400; 4500; 15000 | склад провинции (`cStoreBuilding`) 📖 |
| склады | `cBld_Mstore` (18) | Provision Store | 150/–/– | 8 | 300 | склад еды ❓ |
| больницы | `cBld_Hosp1` (10), `cBld_Hosp2` (16), `cBld_Hosp3` (37) | Small/Medium/Large Hospital | 100/80/– ; 180/120/– ; 240/240/90 | 20; 30; 60 | – | лечение `HOSPITAL1/2/3_Heals=2/4/4` (без больницы `NO_HOSPITAL_HEAL=1`), с уровня 2 — рождаемость `FUCK_PER_BIRTH_HOSP2` (`units.md`) 📖 |
| школы | `cBld_School1/2/3` (19, 23, 24), `cBld_Schoolb1/2/3` (25, 26, 27) | Small/Medium-size/Large School | A: 190/120/– ; 240/240/– ; 380/360/180 · B: 190/120/– ; 240/240/– ; 380/360/180 | 20/30/50 · 20/40/60 | – | обучение рабочих (`[Education]`, `units.md`) 📖 |
| казармы | `cBld_Barrack1` (9), `cBld_Barracka2` (31), `cBld_Barracka1` (30), `cBld_Barrackb1/2/3` (28, 20, 29) | Small/Medium-size/Large Barracks | A: 190/120/– ; 240/190/– ; 380/280/180 · B: 190/120/– ; 240/180/– ; 380/280/180 | 20/30/50 · – | – | обучение бойцов 📖. Внимание: `cBld_Barrack1` = «barracka1» (малая), `cBld_Barracka1` = «barracka3» (большая) 📖 |
| пирамиды | `cBld_PyramidA1`/`cBld_Pyrama2` (13/34) Soul, `cBld_Pyramb1/b2` (35/36) Nature, `cBld_Pyramc1/c2` (40/39) Sun, `cBld_Pyramd1/d2` (42/41) Moon, `cBld_Pyrame1/e2` (43/44) Star | <Sphere> Pyramid / High <Sphere> Pyramid | 720/720/360 ; 720/1000/540 | 80; 95 | – | мана сферы, обучение и посвящение жрецов, жертвы (`cPyramidBuilding`, `magic.md`) 📖 |
| животные | `cBld_Jaguarlair` (8), `cBld_Lamal` (12) | Jaguar Lair, Llama Lair | 30/120/120 ; 190/140/0 | 8; 10 | – | рождение ягуаров/лам, обучение хозяев (`cAnimalBuilding`) 📖 |
| власть | `cBld_Bossbld` (38) | Palace | 760/560/360 | 80 | – | наместник за драгоценности, разведчики и торговцы (`cVOBldPalace`) 📖 |
| хижины | `cBld_Mhut1…4` (47–50) | Hut | – | 10/5/10/5 | – | жилища-декорации ❓ |
| миссии | `cBld_Scroll` (46) Sanctuary, `cBld_Oracle` (56) Oracle, `cBld_Ring` (57) House of Concordance, `cBld_Vampire` (51) Daemon Castle, `cBld_Monsta` (45) Dragon Cave | | – | 1; 1; 2; 1; 1 | – | места заданий Prophecy (`diplomacy-missions.md`, B2) 📖 |
| дороги | `cBld_Tent` (52) Caravan Camp; `cBld_RoadStone` → `cRoadBld_N/E/S/W` Roadstone | | – | – | – | лагерь караванов (`cUCMDTenting` ❓); дорожные камни — выходы провинции на дороги Realm ❓ |

Типы 2 и 53–55 в консольном списке — заглушки (`shitfuck*`) 📖. `cTown` (база `cCross`) — город на карте Realm, не здание провинции (см. «ошибки карты» в отчёте) 📖.

## 2. Как строится
1. Панель построек `cVOBuildings` / `cVOBuildingSelection` (кнопка «Building Panel (B)»): сетка значков, «Pyramids» внизу ✅ (эталон, п. 4). Место проверяется по правилам типа (лес, вода, расстояние) — красное пятно, если нельзя ✅ (эталон, п. 4).
2. Клик ставит фундамент: здание в состоянии «строится» (флаг +0xb8) 📖; ✅ (эталон, п. 4 «на месте фундамент»).
3. Работают рабы с работой «стройка» (тип работы 7) и строители (каста 8) 📖. На каждую единицу ресурса уходит игровых часов: дерево `BUILDINTIME_SLAVE_WOOD=270` / `BUILDINTIME_BUILDER_WOOD=90`, камень 540/180, драгоценности 2160/720 📖 (`FUN_081b6ad0` @081b6ad0 «cBuilding::GetBuildFinishInTime»).
   Скорости складываются: при S рабах и B строителях время на единицу `= Tраб·Tстр / (S·Tстр + B·Tраб)` 📖.
   Проверка на эталоне: 58 дерева, 8 рабов → 58·270/8/24 ≈ 81.6 суток; в эталоне «Need 58», «Finish in 81 days», «рабы на стройке 8» ✅ (эталон, п. 4, 6).
4. Ресурс берётся со склада провинции по единице (`cResourceCache::SubResource`) 📖; стройка идёт только при идущем времени Realm ✅ (эталон, п. 4).
5. Прогресс (`vslot21`, 0…100 %): >50 % — вторая стадия картинки, 100 % — готово: строителей и рабов-стройщиков отпускают, сообщение «Building completed» 📖; в журнале `provMESSAGE:::[A Lumberyard has built in …]` ✅ (эталон, п. 4).
6. Снос — кнопка `HTLE_GT_Bld_DemB` «Demolish this building» 📖; что возвращается — ❓.

## 3. Что делают (в общих чертах)
- **Добыча** (`cProdBuilding`): при создании `FUN_081bde70(здание, ресурс, профессия, часы_раба, часы_мастера)` — часы ×3600 в игровые секунды 📖:
  Farm — кукуруза, `SLAVE_CORN_HOURS=480` / `FARMER_CORN_HOURS=240`; Ranch, Boathouse — мясо 720/360; Hut — дерево 1080/360 (лесоруб); Goldsmith — драгоценности 2160/720 (ювелир) 📖. Шахты: камень `SLAVE_STONE_HOURS=1440`/`MINER_STONE_HOURS=480`, золото и нефрит 2160/720 📖.
  Работа считается в `cProvince::vslot57` («Emulate», по игровым секундам с прошлого раза) — только пока идёт время Realm 📖. Произведённое копится в здании (свой склад), потом переносится на склад провинции ❓ (`*_TRANSPORT_PERCENT=50`).
- **Обучение** (`cSchoolBuilding`): берёт рабов внутрь, через `*_LEARN_IN_DAYS_IN_SMALL/MIDDLE/BIG` выпускает специалиста (`units.md`) 📖.
- **Склады** ограничивают запасы провинции (Storage Limit Panel, `provinfo_store_*`) ✅ (эталон, п. 6: «склад 1950/2300») 📖.
- **Пирамиды**: мана раз в `SMALLPYRAMID_DAYS_TO_ONE_MANA=2` / `BIGPYRAMID_DAYS_TO_ONE_MANA=1` суток (`cBld_Pyrama2::vslot…`, `return DAT_084c8500 * 86400`) 📖; подробно — `magic.md` (B2).
- В эталоне в начале своя провинция: храм-пирамида, площадь ✅ (эталон, п. 3); лесопилка после постройки даёт «Monthly Production: 3» дерева при 4(8) работниках ✅ (эталон, п. 4).

## Не разобрано
- Правила места для каждого типа (кроме леса для Hut и расстояний `*_MIN_DISTANCE`) ❓.
- Чем серии A и B школ/казарм отличаются (вероятно, стиль племени: спрайты `3ais`/`3bis`) ❓; зачем две «Small Farm» (Farm1 и Farm3).
- Перенос продукции здания на склад (`*_TRANSPORT_PERCENT`), «Trash» (выброс), строитель 4(8) при 8 рабах (эталон, «Чего не видел»).
- Как строится `palaceupgr` (`JEWEL_TO_ECENTER=100` ❓) и что даёт Education Centre.

## Что проверить в эталоне
1. **Время стройки**: поставить лесопилку, послать 4 раба вместо 8 → «Finish in» вдвое больше (≈163 дня при 58 дереве); добавить строителя (`man builder`) → по формуле `Tраб·Tстр/(S·Tстр+B·Tраб)`.
2. **Тип = номер консоли**: `building store2` ставит Medium-size Store (тип 32); `building shitfuck2` → Caravan Camp (тип 52).
3. **Добыча лесопилки**: 4 раба на лесопилке → за месяц (20 суток) ≈ 4·20·24/1080 ≈ 1.8 дерева, 4 лесоруба — ≈5.3 (`SLAVE_/LAMBERJACK_WOOD_HOURS`); в эталоне «Monthly Production: 3» — понять, откуда (еда? смесь работников?).
4. **Склад**: построить Small Store → вместимость провинции +1400.
