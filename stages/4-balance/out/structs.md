# Структуры классов Prophecy

Описание полей — таблица `names/fields.tsv` (у каждого поля — источник); здесь главное для человека: размер объекта,
наследование и важнейшие поля. Метка: ✅ подтверждено в эталоне / 📖 только по коду / ❓ предположение.
Доля обращений по имени — `readability.md` (считает `out/metrics`). Поле, смысл которого не понят, названо `unk_<смещение>`
и в метрике считается сырым. Имена полей, которые завели области econ/combat иначе, сведены к одному имени в `fields.tsv`
(основной файл побеждает при слиянии; список расхождений — предупреждения `out/readable`).

Общее устройство (📖):
- **Ссылки по индексу.** Люди и здания ссылаются друг на друга не указателями, а номерами u16: `manByIndex[i]` (0x85c1120),
  счётчик ссылок `manRefs[i]` (0x8601108); `buildingByIndex[i]` (0x864a120). Указатели на объекты — только в полях вида
  `prov` (`cMan+0xc4`, `cBuilding+0x38`) и в списках.
- **Глобальные.** `gameInfo` (0x84c9610, cGameInfo: `tribes[11]` — племена, `playerTribe` +0x2d, `scenarioId` +0x4c);
  `realm` (0x85c0b74, cRealm; коллекция провинций `realm+0x1468`); `curProvince` (0x865aa80) и `shownProvince` (0x85a1f0c) —
  cProvince; `curMap` (0x84c943c) — база `cFullMap` внутри текущей провинции (= провинция + 4).
- **Классы без RTTI** (`cTribe`, `cEmpireAI`, `cGameInfo`, `cAIProvince`-список, SelectedMen) — имена из строк `Fatal`;
  их функции типизированы колонкой `this` в `functions.tsv`.
- Структуры упакованы (выравнивания нет): int по нечётным смещениям (`cMan+0x10f`, `cTribe+0x1`) — норма.
- **Разбор `cMan` 0x80a0c60** (таблица переходов, которую Ghidra не разобрала) — `balance/_notes-B.md`.

## cMan — человек (и животное) на карте провинции

**Размер.** База `cMan` занимает 0x20c байт (`__builtin_new(0x20c)` у кастовых классов без своих полей: Swordsman, Archer,
Spearman, Lovas, Musketas, Agyus, Governor, Trader, Spy, Vampire, BigVampire, Dragonkiller, Stonewarrior, Lama). 📖

**Наследование** (`classes.tsv` этапа 1; добавки — по конструкторам и загрузке):

| класс | размер | своё |
|---|---|---|
| `tHNode<cMan>` (база) | 0x28 | узел дерева: +0/+4 next/prev, +8 vptr, +0xc родитель (= командир), +0x10..+0x27 список детей (= подчинённые) |
| `cWorker` | 0x210 | +0x20c `workBuilding` — хэндл здания работы. Наследники: Builder, Farmer, Kezmuves, Miner, Woodc, LamaDriver, MoJaguar, Slave и 5 жрецов |
| `cMan_JudasPriest…5` | 0x214 | +0x210 `isHighPriest` (u8 в сейве) |
| `cMan_Slave` | 0x220 | +0x210 хэндл здания, +0x214/+0x218 ресурсы, +0x21c этап — «команда раба» (vslot60 SetSlaveCommand) |
| `cFormationLeader` | 0x27c | +0x20c `formationLeading`, +0x213 `rangeAttacker`, +0x218..+0x228 массив людей отряда (0x400 мест), +0x22c встроенный cLookAroundInterface (+0x265 — найденный), +0x274 этап атаки строем. Наследники: Comm1, Cortes, MainKnight, MainMusketeer, cHero |
| `cHero` | 0x280 | +0x27c `heroId` 1..19, +0x27d счётчик регенерации; Swordsman/Spearman/Archer_Hero |
| `cMan_Comm1` | 0x280 | +0x27c каста подчинённых ❓ |
| `cMan_Jaguar` | 0x210 | +0x20c хозяин (cManREF) |
| `cMan_Shadow` | 0x210 | +0x20c таймер лечения (Star6_HealFrame), +0x20e флаг |
| `cMan_ChPriest` (иезуит) | 0x254 | +0x20c таймер, +0x210 встроенный cLookAroundInterface (+0x249 — найденный) |
| `cMan_Dog` | 0x224 | +0x20c — объект FUN_081a3150 ❓ (не разбирал) |
| `cMitemObj` (предмет на земле) | 0x214 | +0x20c `item` (cMagicItem*), +0x210 счётчик кадров картинки |

**Ссылки на людей.** Ссылки хранятся не указателями, а индексом u16 (`cManREF`): `manByIndex[i]` (0x85c1120), счётчик
ссылок — `manRefs[i]` (0x8601108). Мёртвый человек (`doing == 10`, «призрак») живёт, пока на него есть ссылки. 📖
Здания тоже хранятся хэндлом u16 (`buildingByIndex` 0x864a120).

**Главные поля cMan**

| смещение | тип | имя | смысл | источник | |
|---|---|---|---|---|---|
| +0x8 | int | vtbl | vtable | cMan::cMan 0x8093df0 | 📖 |
| +0xc | cMan* | leader | командир (родитель узла) | tHNode, FUN_080937f0 | 📖 |
| +0x40..+0x4c | int×4 | bonusHp/St/Att/Def | прибавка к максимумам (предметы, герой) | ключи HERO*_MOD_* | 📖 |
| +0x50..+0x5c | int×4 | leadPct* | проценты, которые командир даёт подчинённым | FUN_080937f0 | 📖 |
| +0x60..+0x6c | int×4 | hp, st, att, def | текущие | строки «Act.Hp», консоль «HP: %d/%d …» | ✅ (maninfo, этап 1) |
| +0x70..+0x7c | int×4 | maxHp … maxDef | максимумы | консоль | ✅ |
| +0x80 | int | xp | опыт 0..1000 | консоль «XP» | ✅ |
| +0x84 | short | food | сытость | Fatal «cMan::Eat» | 📖 |
| +0x86 / +0xb0 | char / byte | visionBase / vision | обзор касты / текущий (радиус осмотра ×3) | HERO*_VIS_MOD, 0x8093cd0 | 📖 |
| +0x88 | short[5] | magicRes | сопротивление 5 сферам | поле касты +0x35 | 📖 |
| +0x92 / +0x93 | char | meleeRes / missileRes | защита от удара / снаряда, % | 0x8097860 / 0x8097c90 | 📖 |
| +0x94 / +0x95 | byte | realMode / appeared | тактический режим / стоит на карте | Fatal «emu mode», «appeared» | 📖 |
| +0x96 | ushort | index | номер в manByIndex | сейв, «Index: %d» | 📖 |
| +0x98..+0xad | — | userCmd… | отложенная команда игрока (вид, человек, здание, точки, флаг) | «ProcessUserCommand» | 📖 |
| +0xb2 | byte | tribe | племя | сейв, конструктор | 📖 |
| +0xb3 | byte | caste | каста 0..41 | «Caste:%d» | 📖 |
| +0xb4 | ushort[7] | cargo | что несёт (7 ресурсов) | Fatal «AddResource/TakeResource» | 📖 |
| +0xc4 | cProvince* | prov | провинция | 0x80957e0 | 📖 |
| +0xc8 / +0xca / +0xcc | short | stunTimer / blindTimer / fearTimer | оглушение / ослепление / страх ❓ | сеттеры, предметы и заклинания | 📖 / ❓ |
| +0xd0 / +0xd8 | int[2] / ushort | items / itemCount | магические предметы (до 2) | сейв | 📖 |
| +0xde / +0xdf | byte | poisoned / poisonImmune | яд (POISONDAMAGE раз в 10 кадров) | Process | 📖 |
| +0xe0 | int | hideTime | невидимость (Moon5) | 0x8099140 | 📖 |
| +0xe9 | ushort | building | хэндл здания, где человек | Fatal «Not in a building» | 📖 |
| +0xeb / +0xed | short | x / y | клетка | «X: %d», «Y: %d» | 📖 |
| +0xf7 | byte | dir | направление 0..7 | «Direction» | 📖 |
| +0xfc | int | voidPosReason | почему нет позиции (0 родился, 1 из Realm, 2 вышел из здания, 3 нет) | Fatal «cVoidPosReason» | 📖 |
| +0x104 | int | mode | режим: 0 Move, 1 MoveToBuilding, 3 PickUpMagicItem, 4 AttackPerson, 6 Rest, 7 Guard, 8 Patrol, 9 ❓телепорт, 10 Follow, 11 Cast | «Mode», Fatal Process | 📖 |
| +0x108 | int | status | подсостояние: 0xd стоит, 9–0xb Defend, 0x11–0x18 BloodThirst, 0x19 конец заклинания | «Status», таблицы Process | 📖 |
| +0x10d | ushort | target | враг (BloodThirst) | vslot14 | 📖 |
| +0x10f | ushort | attackTarget | цель приказа AttackPerson / заклинания | 0x80a9ce0 | 📖 |
| +0x111 / +0x115 | int | targetX / targetY | точка цели | 0x80a9ce0 | 📖 |
| +0x11c | int | doing | действие/анимация: 1 идёт, 2 умирает, 10 призрак | «Doing», «GHOST» | 📖 (прочие значения ❓) |
| +0x120 / +0x121 | byte | frame / endFrame | кадр анимации | консоль | 📖 |
| +0x128..+0x153 | — | rs* | встроенный cRouteSearchInterface (откуда/куда, состояние) | 0x8154000 | 📖 |
| +0x158 / +0x15c / +0x160 | int | route / routePos / routeLen | найденный путь | 0x809c890 | 📖 |
| +0x166 | ushort | speed | скорость | консоль «Speed» | 📖 |
| +0x16c / +0x170 | int | destX / destY | точка назначения | 0x809c070 | 📖 |
| +0x177 / +0x17b | int | guardX / guardY | охраняемая точка | 0x80aa530 (mode 7) | 📖 |
| +0x187 | ushort | shooter | кто стрелял последним | 0x8097c90 | 📖 |
| +0x189..+0x19a | — | patrol, patrolIdx, patrolPts | патруль между двумя точками | «Start patrolling between» | 📖 |
| +0x19c | int | lookAround | cLookAroundInterface* | 0x8095860 | 📖 |
| +0x1a8 | short | cooldown | перезарядка атаки | Process, BloodThirst | 📖 |
| +0x1ac | cSpell* | currentSpell | заклинание, которое готовит жрец | vslot13 | 📖 |
| +0x1b0 | cSpell* | effectSpell | заклинание, наложенное на человека (рисуется) | cSpell_Moon2 | 📖 |
| +0x1b8 | int | sphere | сфера магии жреца 0..4, 5 — нет | сейв, поле касты +0x24 | 📖 |
| +0x1e0..+0x1f4 | — | gridW, gridH, grids[4] | 4 сетки W×H u16 (❓ локальная карта) | сейв FUN_081903c0 | 📖 / ❓ |

Свойства касты (`PTR_DAT_084c9ee0[caste]`, статический инициализатор каждого класса): +0 номер, +1 вектор «новичок»,
+0x11 «ветеран», +0x24 сфера, +0x28/+0x2c мана за жертву, +0x30 обзор, +0x34 скорость, +0x35 сопротивления[5]. 📖

## cBuilding — здание провинции

- Размер: база **0x178** (`__builtin_new(0x178)` в `cBldReg_Hosp1/Store1/Scroll/Tent` — классы без добавок). 📖
- Наследование: `tNode<cBuilding>` (+0 next, +4 prev ❓, +8 vtable) → `cBuilding` → промежуточные:
  - `cProdBuilding` (Farm1/2/3, Ranch, Boathouse, Hut; от него `cJewelryBuilding` → Goldsmith1): +0x178..0x188, объект 0x18c; в сейве +u32 `progress`.
  - `cMineBuilding` (Quarry, GoldMine, JadeMine): +0x178..0x18f, объект 0x194; в сейве `progress`, `deposit`.
  - `cArmouryBuilding` (Armourer «Hall of Wonders»): +0x178..0x193, объект 0x194; в сейве 4×u32 (+0x184..+0x190).
  - `cSchoolBuilding` (школы, казармы): +0x178..0x22c, объект 0x230 (Schoolb*/Barrackb*), 0x238 (School1, Barrack1, Barracka1/2 — +ushort[4] групп анимации), 0x23c (School2/3 — ushort[5]); в сейве 3×u32 (+0x220..+0x228).
    От него `cAnimalBuilding` (Jaguarlair, Lamal; 0x250 с данными типа; +0x230/+0x234), `cPyramidBuilding` (10 пирамид, 0x394: +0x230..+0x390), `cBld_Bossbld` (дворец, 0x234: +0x230 byte).
  - `cStoreBuilding`, `cHealBuilding`, прочие `cBld_*` — без своих полей.
  - `cBldReg_*` — фабрики (не наследуют cBuilding) ✅ по `classes.tsv`.
- Сохранение: тип u8 (0x81afef0) → `cBuilding::cBuilding(stream)` 0x81b5110 → добавка подкласса (порядок полей — ниже «поле сейва»).

| смещение | тип | имя | смысл | источник | |
|---|---|---|---|---|---|
| +0x8 | int | vtable | таблица виртуальных методов | конструктор 0x81b5110 | 📖 |
| +0x16 | byte | placed | поставлено на карту | Place 0x81b3850 | 📖 |
| +0x17 | ushort | index | номер в `buildingByIndex` (0x864a120, 0x2000 мест) | «Out of Building Array» 0x81b4db0; сейв | 📖 |
| +0x1a | int[7] | stock | запас ресурсов в самом здании (0 кукуруза, 1 мясо, 2 дерево, 3 камень, 6 драгоценности) | 0x81b65f0, 0x81ba390; сейв | 📖 |
| +0x38 | cProvince* | province | провинция | «cBuilding::Place : There isn't actual province!» | 📖 |
| +0x3c | ushort | tribe | племя-владелец | 0x81b3850 (IsAllied с игроком), 0x81b4140; сейв | 📖 |
| +0x44 / +0x48 | cAO* / cAO | workSound / buildSound | звук работы / стройки | 0x81b4980 | 📖 |
| +0x5c | char* | footprint | маска занятых клеток w×h | 0x81b2c30 | 📖 |
| +0x74 / +0x78 | int / ushort | animLayers / animLayerCount | слои анимации (объекты 0x18 с AnimBitmap) | 0x827a1a0, ~cBuilding | 📖 |
| +0x7a | ushort[5] | animGroupLen | длины групп слоёв (по стадиям) | 0x81b2f20 | 📖 |
| +0x90 / +0x94 | uint / cMan** | workerSlots / workers | люди внутри (ёмкость = ROOM_FOR_PEOPLE+1) | «Storage Full», «RemoveFromStorage» | 📖 |
| +0x98..+0xa4 | int×4 | x, y, w, h | место и размер в клетках | сейв; 0x81b2c30 | 📖 |
| +0xa8 | ushort | stage | стадия картинки 0/1(>50 %)/2(готово) | 0x81b65f0; сейв | 📖 |
| +0xaa | ushort | room | мест (`*_ROOM_FOR_PEOPLE`) | 0x81b5000, 0x81b40d0 | 📖 |
| +0xac | ushort | menInside | людей внутри | 0x81b40d0; сейв | 📖 |
| +0xae | int | capacity | `*_STORING_CAPACITY` | ключ конфига (Farm1) | 📖 |
| +0xb4 | char* | name | имя типа (локаль) | «building: %s» 0x81b5fc0 | 📖 |
| +0xb8 | byte | underConstruction | идёт стройка | «Underconstruction»/«Production»; сейв | 📖 |
| +0xba | byte[3] | workerCastes | касты работников ('*' — нет) | 0x81b5000; панель cVOBldMIB | 📖 |
| +0xbd | byte | transportPercent | `*_TRANSPORT_PERCENT` | ключ конфига | 📖/❓ смысл |
| +0xbe | ushort[42] | assignedMen | назначено по кастам ([8] строители, [25] рабы) | «AssignedMen[%d] mar 0» | 📖 |
| +0x114 | cBuilding*[7] | sourceBuilding | откуда носить ресурс i | 0x81b7390 | 📖 |
| +0x130 | cBuilding* | targetStore | куда относить продукцию | 0x81b7390 | 📖/❓ |
| +0x134 | int | carryCursor | текущий ресурс переноски (7 — нет) | 0x81b6ff0 | 📖 |
| +0x138 / +0x13c | int | constructTicksLeft / constructResource | стройка: время и ресурс текущей единицы | 0x81b65f0; сейв | 📖 |
| +0x140 | int[7] | needLeft | ещё нужно ресурса на стройку | 0x81b6c70 (прогресс), GetBuildFinishInTime | 📖 |
| +0x15c | int[7] | cost | стоимость стройки | 0x81b6d00; `*_WOOD/STONE/JEWEL` | 📖 |
| Prod +0x178 / +0x17c | int / byte | resource / masterCaste | ресурс и каста мастера | 0x81bde70 | 📖 |
| Prod +0x17d / +0x181 / +0x185 | int | slaveTime / masterTime / progress | `SLAVE_*_HOURS`, `<МАСТЕР>_*_HOURS` ·3600; накопленное | 0x81bde70, 0x81ba390; сейв | 📖 |
| Mine +0x184 / +0x188 | int | depositMax / deposit | `*_STARTRESOURCE` / остаток | 0x81bd8e0, vslot21; сейв | 📖 |
| School +0x178 | int[42] | learnTime | время обучения по кастам | SetEducatedType 0x81b9230 | 📖 |
| School +0x220..+0x22c | int,int,int,byte | learnTimer, educatedCaste, educateCount, educateForever | обучение | «GetDaysLeft», «SetEducatedType»; сейв | 📖 |
| Animal +0x230 / +0x234 | int | birthTimer / birthPeriod | рождение зверя (`JLAIR_JAGUAR_BIRTH`) | ключ конфига | 📖 |
| Pyramid +0x231 / +0x2d9 | int[42] | victimsLeft / manaPerVictim | очередь жертв и мана по кастам | 0x81b9e40, 0x81b9ba0 | 📖 |
| Pyramid +0x389 / +0x38d | int | manaClock / sacrificePeriod | накопление времени маны; `SACRIFICE_MINUTES` | 0x81b9ba0, 0x81bc7a0 | 📖 |
| Bossbld +0x230 | byte | upgraded | дворец → Education Centre | «Education Center : Not enough jewel to upgrade!!!» | 📖 |

## cSpell — заклинание

- Размер: база **0x3d8** (`__builtin_new(0x3d8)` у Sun2/Sun3/Sun6/Moon2/Nature2/Soul2/Stars2 — без добавок); подклассы до 0x41c (Nature4), Soul3 > 0x36a8. 📖
- Наследование: `tNode<cUFO>` → `cUFO` (пустой, объект на карте) → `cSpell` → 33 `cSpell_*` (сфера·6 + индекс; Vampire1/2, ChPriest).
- Не сохраняется в сейв отдельно (❓ не искал).

| смещение | тип | имя | смысл | источник | |
|---|---|---|---|---|---|
| +0x8 | int | vtable | | конструктор 0x8156080 | 📖 |
| +0xc, +0x14..+0x20 | int | flightMode, flightSteps, flightAccel, flightSpeed, flightProgress | полёт по прямой (pos = from + Δ·progress/50000) | 0x8158260 | 📖 |
| +0x24 | byte | tribe | племя заклинателя | 0x8157320, статистика 0x8158ee0 | 📖 |
| +0x328 | byte | concSparks | искры концентрации | «StartConc» 0x81575f0 | 📖 |
| +0x34c | int | totalDamage | (область combat) | | 📖 |
| +0x350 | int | sphere | (область combat) | | 📖 |
| +0x354 / +0x357 | u16 | casterIdx / targetIdx | жрец / человек-цель в `manByIndex` (с счётчиком ссылок 0x8601108) | (область combat) | 📖 |
| +0x359 / +0x35d | int | startX / startY | точка вылета | 0x8156080 | 📖 |
| +0x361 / +0x365 | int | targetX / targetY | точка цели | 0x8156080, Sun1 vslot8 | 📖 |
| +0x369 / +0x36d | int | dirX / dirY | направление (нормируется на дальность) | 0x8157530 | 📖 |
| +0x39c..+0x3ac | int[5] | costPad0, **manaCost** (+0x3a0), costPad2..4 | «цена по 5 сферам» по раскладке, но пишется только `manaCost` = `<Spell>_MannaCost`; остальные 4 слота обнуляются в 0x8157320 и больше нигде не пишутся (objdump). Проверка «хватает маны» (`cSpell::TotalCost` 0x81599a0 и встроенные копии в `cMan` 0x809db3d, 0x80a4e28, 0x80a9f4a…) суммирует все 5 = `manaCost` и сравнивает с маной **сферы жреца** (`Tribe_GetMana(tribe, man.sphere)`) | 0x8157320, 0x81599a0 | 📖 |
| +0x3b0 | byte | cancelled | | «Cancelled:%d» 0x8157480 | ✅ строка |
| +0x3b1 / +0x3b5 | int | posX / posY | текущее положение | «Position.X/Y:%d» 0x8157480 | 📖 |
| +0x3b9 / +0x3bd | int | flightFromX / Y | начало отрезка полёта | 0x8158260 | 📖 |
| +0x3c4 / +0x3c8 | int | phase / prevPhase | фаза (1 конц., 2–3 действие, 4 конец) / прошлая | 0x8158260 | 📖 |
| +0x3cc | int | spellNo | 1..33 | (область combat) | 📖 |
| +0x3d0 | int | frame | кадр фазы (строка «ActPhase:%d» 0x8157480) | (область combat) | 📖 |
| +0x3d4 | int | animFrames | кадров анимации | 0x8157320, Sun1 | 📖 |
| Nature4/Soul6 +0x3d8/+0x3dc | int | effectList / effectIter | список задетых людей | vslot8/9 | 📖 |
| Sun2 +0x3d8..+0x3e1 | short×4, byte×2 | fireAX/AY/BX/BY, fireDir, fireStep | клетки двух огней | cSpell_Sun2 | 📖 |
| Stars3 +0x3e1 | int | woundTimer | `Star3_WoundFrame` | ключ конфига | 📖 |

## cTribe — племя (без RTTI)
Размер 0x84 (`__builtin_new(0x84)` в конструкторе `cGameInfo` 0x817af70). 11 штук: `gameInfo->tribes[i]`. Структура упакована: int на +1.
Методы — `_other/08159a60…0815b3b0` (имена `Tribe_*` по строкам Fatal «cTribe::…»), загрузка 0x8159b20, сохранение 0x8159c40.

| смещение | тип | имя | смысл | источник | |
|---|---|---|---|---|---|
| +0x0 | byte | id | номер племени | код 0x8159fc0; Fatal «cTribe::IsKnown : It's me!!!» | 📖 |
| +0x1 | int | jewel | драгоценности (плата за дипломатию) | Fatal «cTribe::SubJewel : Not enough jewel» | 📖 |
| +0x8 | int[11] | relation | отношение к племени i: 0 неизвестно, 1 война (wary), 2 враждебно (границы закрыты), 3 нейтрально, 4 торговый договор, 5 союз | Fatal «cTribe::IsAllied/IsHostile/…», 0x815a600 (тексты) | 📖 |
| +0x34 | int[5] | mana | мана по 5 сферам, потолок MAX_MANA, старт START_MANA | 0x815a100/0x815a140/0x8159fc0 | 📖 |
| +0x48 | cEmpireAI* | empireAI | ИИ державы (0 у игрока) | Fatal «cTribe::SetupEmpireAI …» | 📖 |
| +0x4c | int | quality | указатель на 0x10-байтовый объект качества армии | конструктор 0x8159a60, загрузка 0x8159b20 | ❓ |
| +0x51 | byte[5] | hasHighPriest | в сфере уже есть верховный жрец (ставится после церемонии) | 0x81ba0d0/0x81ba2f0 (область combat), get/set 0x815b330…370 | 📖 |
| +0x56 | int[11] | modification | дата последнего изменения отношений с i (дата Realm) | Fatal «cTribe::Modification», «GetAllyDate» | 📖 |

## cEmpireAI — ИИ державы (без RTTI)
Размер 0x80 (`__builtin_new(0x80)` в `Tribe_SetupEmpireAI` 0x815aed0 и `Tribe_LoadEmpireAI` 0x8159de0). Методы — `_other/08050220…080531c0`.
Числа из `data/descr/tribe/tribe%d.dsc` (27 штук, `EmpireAI_LoadDescr` 0x8050610) лежат в полях +2…+0x1e. Внутри два вложенных объекта:
cCasteCounter (+0x28) и cProvinceList (+0x30, список `cAIProvince` по всем провинциям Realm; итератор +0x48).

| смещение | тип | имя | смысл | источник | |
|---|---|---|---|---|---|
| +0x0 | byte | state | шаг автомата: 0 расстановка, 1 рост, 2 поход, 3 дипломатия, 4 переброски | 0x8050550, ai.md | 📖 |
| +0x1 | byte | tribe | номер племени | 0x8050220, «tribe%d.dsc» | 📖 |
| +0x2 | byte | capital | столица (провинция), .dsc №0 | 0x8050610 | 📖 |
| +0x3 | int | capitalArmy | армия столицы, .dsc №18 | 0x8050610 | 📖 |
| +0x7 | short | fadeDays | дни затухания, .dsc №19 | 0x8050610 | 📖 |
| +0xc | int | diplomacyType | .dsc №24 (1→0, 2→1, 3→2) | 0x8050610, Fatal «CalculateDiplomacy : Wrong diplomacy type» | 📖 |
| +0x10 | int | peacePrice | цена мира за провинцию (.dsc №25) | 0x8052a80 | 📖 |
| +0x14 | int | alliancePrice | цена союза за провинцию (.dsc №26) | 0x8052a20 | 📖 |
| +0x18 | ushort | quality | качество армии, % (.dsc №21) | `EmpireAI_AttackedProvince` 0x8052300 | 📖 |
| +0x1a | short | slavePercent | % рабов (.dsc №23) | 0x8050610 | 📖 |
| +0x1c | short | workerPercent | % рабочих (.dsc №22) | 0x8050610 | 📖 |
| +0x1e | int | growth | делитель роста армии (.dsc №20) | 0x8050f20 | 📖 |
| +0x22 | int | lastGrowthTime | дата последнего роста | 0x8050f20 | 📖 |
| +0x29 | byte | casteCount | 42 касты (cCasteCounter) | 0x8050220 | 📖 |
| +0x2c | int (int*) | casteWeight | веса каст армии | 0x8050610 | 📖 |
| +0x3c / +0x40 | cAIProvince* | provFirst / provLast | список cAIProvince | 0x8053210 | 📖 |
| +0x48 | cAIProvince* | provIter | итератор списка | 0x8053620/0x8053650 | 📖 |
| +0x4c | byte | provListTribe | фильтр «свои провинции» | 0x8053650 | 📖 |

**cAIProvince** (RTTI, 0x40 байт): +0xc army, +0x10 armyRemainder, +0x14 neighbours, +0x2c days (дни от столицы, консоль `aiprov`),
+0x2e capitalArmy, +0x30 fadeDays, +0x34 realmUnit, +0x38 transferTimer, +0x3c **prov (cProvince\*)**. Через `prov` типизируются
обращения к провинции из кода ИИ (`aiprov->prov->owner`).

## cProvince — провинция
Размер ≈0x41000 (объект Realm, загрузка `cProvince::cProvince(stream)` 0x81ebaa0, сохранение 0x81ec650).
База `cI_Province` (+0, vptr), `cFullMap` с +4 (= `tMemBlock<cMapItem>`/cMap + `cManMatrix` с cFullMap+0x40098), `cSaveObj` с +0x400ec.
Поля карты описаны дважды: у `cFullMap` (от его начала) и у `cProvince` (+4), потому что методы карты получают `prov+4` (`curMap`).
Вложенные объекты без RTTI: SelectedMen +0x40de4 (строки «SelectedMen.GetAmount…» 0x81d74f0), cJobHandler +0x40e84, 11 × cManList +0x40b98 (шаг 0x30).

| смещение | тип | имя | смысл | источник | |
|---|---|---|---|---|---|
| +0x18 | char* | mapFile | путь к .map | «Map '%s' has invalid header.» 0x81d6a90 | ✅/📖 |
| +0x40044 | cMapItem* | cells | клетки (15 байт; индекс (w·y+x+y/2)) | 0x81e8db0 | 📖 |
| +0x40048 / +0x4004c | int | width / height | размер карты в клетках | 0x81e8db0 | 📖 |
| +0x40068…+0x40074 | int | cellW1, cellH1, cellW2, cellH2 | клетка 96×60 (вид 1), 18×12 (вид 2) | 0x8078590, 0x81d8970 | 📖 |
| +0x400fb | byte | realMode | 1 — игрок внутри, 0 — эмуляция | «cProvince::RealMode : … already in real mode» | 📖 |
| +0x40998 | cBuilding* | placingBuilding | постройка, которую ставит игрок | 0x81d0960/0x81d0a70 | 📖 |
| +0x4099c / +0x409b8 | int[7] | resTotal / resInStores | запасы (кусок econ) | 0x81d2f50 | 📖 |
| +0x40a31 | byte | underAttack | бой/осада; счётчик realm+0x5c0 | 0x81db1a0, flow.md | ❓ |
| +0x40a4c | byte | battleSituation | идёт бой | «Battle situation begin …» 0x81d7e40 | 📖 |
| +0x40aa0 | int | battleStatFrames | кадров до итогов боя | «Frame Left To View Battlestat» | 📖 |
| +0x40aa4 | int | missionObj | объект миссии провинции | 0x81c81d0 | ❓ |
| +0x40aae | byte | owner | племя-владелец (кусок econ) | | 📖 |
| +0x40ab0 | int | town | cCross/cTown на карте Realm | сейв 0x81ec650 | 📖 |
| +0x40b30 | int | view | вид 0/1/2 («View 1..3») | «Change View to 2 from 1» 0x81d8c30 | 📖 |
| +0x40b34 | cBuilding** | buildingList | постройки (кусок econ) | | 📖 |
| +0x40b4c / +0x40b5c | int | enterPosFirst / enterPosLast | точки входа cEnterPosition | «cProvince::Do : EnterPositions are not empty» | 📖 |
| +0x40b80 | int | ufoList | летающие объекты cUFO | «--paintufo» 0x81d93b0 | 📖 |
| +0x40b98 | cManList[11] | tribeLeaders | люди племени i: отряды (шаг 0x30) | сейв 0x81ebaa0 (11 × cManList) | 📖 |
| +0x40bb0 | cManList[11] | tribeSingles | люди племени i: одиночки (+0x18 в cManList) | 0x81d8610 | 📖 |
| +0x40dc0 / +0x40dc4 | int | viewX / viewY | сдвиг экрана | «cProvince::BoundCoord2 : Too small map!» | 📖 |
| +0x40dc8 / +0x40dcc | int | provinceMapVO / radarVO | окна карты и радара | «Nincs beallitott ProvinceMap/Radar VO!» | 📖 |
| +0x40dd0 | int | enterView | вид при входе (сохраняется) | 0x81ebaa0, 0x81c81d0 | 📖 |
| +0x40de0 | byte | actingTribe | племя выполняемой команды | 0x817c030, 0x81de5d0 | ❓ |
| +0x40e44 | ushort | selMan | индекс человека (manByIndex) | 0x81dd510 | ❓ |
| +0x40e7c | byte | hostilesPresent | в провинции есть игрок и чужие | 0x81d7e40 | 📖 |
| +0x40ea0 / +0x40ea1 | byte / int[42] | governorOn / eduQuota | наместник включён / квота обучения по касте (cJobHandler +0x1c/+0x1d; ползунки панели Province Info) | 0x807b7e0, область realm | 📖 |
| +0x40f49 | byte | governorAssigning | наместник сейчас раздаёт работу (cJobHandler+0xc5) | 0x81b5ca0, область realm | 📖 |
| +0x40f68…+0x40f74 | int | lastEmulateDay, lastEatDay, birthAccumulator, birthsPerYear | кусок econ | | 📖 |

Не разобрано (unk_ или без имени): +0x40aad (флаг: ставится по концу боя и в эмуляции, 12 обращений), +0x40080/84/88 (шаги по клеткам),
+0x40e64…+0x40e70, +0x400f0/+0x400f8/+0x400fa, +0x40995, +0x40f4c int[7] (7 сохраняемых u32, vslot75/76).

**Поля сейва `cProvince`** (порядок чтения в `cProvince::cProvince(stream)` 0x81ebaa0; запись — 0x81ec650) 📖:
1. база `cFullMap` (карта, `FUN_0814c070`); 2. 58 байт глобальной таблицы 0x865a760 (общая для всех провинций ❓);
3. 11 × `cManList` (`tribeLeaders`/`tribeSingles` — люди по племенам, `FUN_08147540`); 4. здания (`buildingList`, `FUN_0813bc60`);
5. `int[7]` +0x40f4c (`unk_40f4c`, «Storage Limit» по ресурсам, в начале 100 ❓, `production.md`); 6. точки входа `cEnterPosition`
(флаг + список); 7. скаляры по порядку: byte +0x40a30 (без имени), `underAttack` +0x40a31, int +0x40aa8 (без имени), `owner` +0x40aae,
`viewX`/`viewY` +0x40dc0/4, `enterView` +0x40dd0, `lastEmulateDay`/`lastEatDay`/`birthAccumulator` +0x40f68…70, `panelToggle`
+0x400f9, `emptyDays` +0x40a4d, `town` +0x40ab0, `puntChecked` +0x40a51; 8. работы наместника `cJobHandler` +0x40e84
(`FUN_080b8a80`). Не названы 2 скаляра (+0x40a30, +0x40aa8) и смысл 58 байт таблицы 0x865a760.
