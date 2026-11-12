# Юниты: типы, производство, команды

Источники: `decomp/theocracy.real/cMan*.c`, `cWorker.c`, `cHero.c`, `cFormationLeader.c`, `cUCMD*.c`, `cUnitCMD.c`, `cJob.c`,
`cProvinceShell.c` (консоль), `cBld_*.c`; данные — `data/selap.txt` (шифр `RSA4096`, расшифровка — `cTextFile::ReadChar` @00054d90 libmvos:
XOR с `"theocracy sux"[i%13]` и `"mutant technology"[i%17]` после 7 байт заголовка), `data/locale/english.sdb` (XOR 0x2a),
`data/descr/tribe/tribe%d.dsc`, `data/hero.cfg`. Пометки: ✅ эталон, 📖 код/данные, ❓ предположение. Подсистема `game.units`.

## Коротко
- Все люди и животные — наследники `cMan` (21 прямой наследник) 📖 (`classes.tsv`). Тип («каста») — число 0…41; оно же индекс в списке консоли `man <type>` (таблица имён `PTR_s_sunpriest_084ca180`, `cProvinceShell.c:1307`) и в `cMan::cCasteProperties` (`DAT_xxx = id` в статической инициализации класса) 📖.
- 38 классов `cMan_*` → 38 каст; номера 5, 9, 11, 12 в консоли — заглушки `shitfuck1…4` (пусто) 📖. `cMitemObj` (магический предмет, лежащий на земле, `game.magic`) — тоже наследник `cMan`, но не каста 📖.
- Параметры касты **вшиты в бинарник** (таблица в `.data` у `084c8xxx`, по записи на касту), а не в файлах; общие множители и время обучения — в `data/selap.txt` `[Man]`, `[Education]` 📖.
- Новые люди рождаются **рабами** (каста 25) и обучаются в зданиях; животные рождаются в логовах 📖 (подробно ниже).
- В начале Prophecy в своей провинции — рабы и воины ✅ (эталон, п. 3: «отряд воинов… рабы (без оружия)»; п. 6: 63 раба, воины 18/12/12/2/2/1).

## 1. Иерархия классов
- `cMan` (база `tHNode<cMan>`, 397 методов) — всё общее: ходьба, бой, еда, опыт, анимации (`data/mananim/<имя>_{stand,walk,die,hit…}.spn/.idx`, загрузчик `FUN_0814ba70`) 📖.
- `cWorker : cMan` (`game.units`) — 13 наследников, в том числе **база всех жрецов** `cMan_JudasPriest*`: рабочие (`cMan_Woodc`, `cMan_Miner`, `cMan_Farmer`, `cMan_Kezmuves`, `cMan_Builder`), `cMan_Slave`, `cMan_LamaDriver`, `cMan_MoJaguar` и пять жрецов `cMan_JudasPriest…5` 📖 (жрецы — «рабочие» пирамид: живут и копят ману в здании, см. `magic.md`) ❓.
- `cFormationLeader : cMan` — командир строя: `cMan_Comm1`, `cMan_Cortes`, `cMan_MainKnight`, `cMan_MainMusketeer` и `cHero` 📖; строи — `data/descr/forms/tribe%d.dsc` (см. `combat.md`, B2).
- `cHero : cFormationLeader` — `cMan_Swordsman_Hero`, `cMan_Spearman_Hero`, `cMan_Archer_Hero` 📖. 19 именных героев (`manname_hero1…19`: Shibiri, Kathapi, …) — это три класса + модификаторы `HERO<N>_MOD_ATT/DEF/HP/ST` и особые свойства в selap `[Man]` 📖; расстановка — `data/hero.cfg` (11 строк: каста 33/34/35, номер героя, …), читается только при сборке мира (`FUN_081fb5b0`), в Prophecy герои уже в `init.dat` 📖 (✅ strace эталона: `hero.cfg` в Prophecy не открывается, `0-oracle/out/prophecy-files.txt`).
- Не-`cMan` «существа»: `cDragon` (дракон, база `cUFO` — летающий объект), `cBird : cCreature` (птицы-декорации ❓), `cPunt : cUFO` (консольная команда `punt` ❓) 📖.
- Полный список классов с `game.units` — `classes.tsv`; панели (`cVOManPanel`, `cVOSelectedMan`, `cVOEducation`…) — интерфейс, здесь не разбираются (`game.ui`).

## 2. Перечень каст (полный)
Колонки: каста = номер в консоли и в `cCasteProperties`; имя — `manname_*` из `english.sdb`; вид — по `vslot43` класса
(0 герой/предводитель, 1 жрец, 2 боец, 3 рабочий, 4 раб, 5 животное, 6 наместник) 📖; дальше — запись касты
(адрес функции-инициализатора, поля по `FUN_080b7b90`): скорость (≤250), HP, ST (выносливость), ATT, DEF «начальное→максимальное»
(порядок полей — как в выводе `maninfo` `XP: HP: ST: ATT: DEF:`, `FUN_080ab070` @080ab070 ❓), «обзор» и «сопр.» — два следующих поля (смысл ❓: похоже на радиус обзора — у разведчика 18 — и сопротивление магии). Все числа 📖.

| каста | класс | консоль | имя | вид | скор. | HP | ST | ATT | DEF | обзор❓ | сопр.❓ | инициализатор |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | `cMan_JudasPriest` | sunpriest | Sun Priest | жрец | 110 | 90→130 | 6400→12000 | 0→0 | 35→35 | 8 | 50 | 0823e530 |
| 1 | `cMan_Spearman` | spearman | Spearman | боец | 80 | 90→150 | 9000→17000 | 30→55 | 15→35 | 8 | 0 | 0823ef40 |
| 2 | `cMan_Jaguar` | jaguar | Jaguar | животное | 200 | 180→200 | 15000→20000 | 100→120 | 50→60 | 10 | 0 | 0823fcb0 |
| 3 | `cMan_Shadow` | shadow | Shadow Warrior | боец | 150 | 40→40 | 25000→25000 | 130→130 | 90→90 | 7 | 30 | 08241300 |
| 4 | `cMan_Stonewarrior` | stone | Stone Warrior | боец | 70 | 300→300 | 25000→25000 | 25→25 | 80→80 | 5 | 100 | 08241bb0 |
| 6 | `cMan_Archer` | archer | Archer | боец | 100 | 80→140 | 8000→16000 | 25→55 | 10→20 | 9 | 0 | 082439e0 |
| 7 | `cMan_Governor` | governor | Governor | наместник | 70 | 240→240 | 12000→12000 | 0→0 | 0→0 | 10 | 0 | 08244270 |
| 8 | `cMan_Builder` | builder | Builder | рабочий | 95 | 60→70 | 8000→9000 | 0→0 | 0→0 | 7 | 0 | 08244a70 |
| 10 | `cMan_Comm1` | commander | Commander | боец | 100 | 150→250 | 13000→25000 | 10→20 | 25→45 | 10 | 10 | 08245de0 |
| 13 | `cMan_Cortes` | cortes | Cortes | предводитель | 120 | 200→200 | 25000→25000 | 120→150 | 75→75 | 13 | 100 | 08246700 |
| 14 | `cMan_Kezmuves` | craftsman | Jeweller | рабочий | 105 | 60→70 | 8000→9000 | 0→0 | 0→0 | 7 | 0 | 08246fd0 |
| 15 | `cMan_Farmer` | farmer | Farmer | рабочий | 105 | 60→70 | 8000→9000 | 0→0 | 0→0 | 8 | 0 | 08247fd0 |
| 16 | `cMan_Agyus` | gun | Cannon | боец | 70 | 220→280 | 15000→19000 | 170→210 | 50→50 | 12 | 40 | 082488b0 |
| 17 | `cMan_Lovas` | knight | Cavalry | боец | 180 | 250→290 | 20000→25000 | 70→90 | 50→60 | 11 | 33 | 08249130 |
| 18 | `cMan_Musketas` | musketeer | Musketeer | боец | 90 | 100→160 | 10000→18000 | 90→110 | 45→55 | 11 | 25 | 0824a320 |
| 19 | `cMan_Woodc` | lumberjack | Lumberjack | рабочий | 100 | 70→80 | 8000→9000 | 0→0 | 0→0 | 8 | 0 | 0824b560 |
| 20 | `cMan_Miner` | miner | Miner | рабочий | 95 | 70→80 | 9000→10000 | 0→0 | 0→0 | 7 | 0 | 0824bd80 |
| 21 | `cMan_JudasPriest2` | moonpriest | Moon Priest | жрец | 70 | 90→110 | 8000→14500 | 0→0 | 50→60 | 8 | 75 | 0824d480 |
| 22 | `cMan_JudasPriest3` | starpriest | Star Priest | жрец | 90 | 60→70 | 8500→16000 | 0→0 | 50→60 | 9 | 80 | 0824e410 |
| 23 | `cMan_JudasPriest4` | naturepriest | Nature Priest | жрец | 80 | 150→210 | 9300→19000 | 0→0 | 15→15 | 8 | 50 | 0824f370 |
| 24 | `cMan_JudasPriest5` | soulpriest | Soul Priest | жрец | 100 | 100→120 | 5300→11000 | 0→0 | 35→45 | 8 | 50 | 08250310 |
| 25 | `cMan_Slave` | slave | Slave | раб | 100 | 50→60 | 8000→9000 | 0→0 | 0→0 | 6 | 0 | 08251360 |
| 26 | `cMan_Swordsman` | swordsman | Swordsman | боец | 100 | 120→190 | 12000→19000 | 40→70 | 30→50 | 7 | 0 | 08253f70 |
| 27 | `cMan_ChPriest` | chpriest | Jesuita | жрец | 90 | 140→140 | 12000→16000 | 0→0 | 0→0 | 1 | 13 | 08245430 |
| 28 | `cMan_Lama` | lama | Llama | животное | 120 | 120→120 | 25000→25000 | 0→0 | 0→0 | 6 | 0 | 08240860 |
| 29 | `cMan_MoJaguar` | moj | Jaguar Master | боец | 130 | 150→190 | 13000→20000 | 15→25 | 25→45 | 11 | 0 | 0824c5a0 |
| 30 | `cMan_LamaDriver` | lamadriver | Llama Master | рабочий | 110 | 70→70 | 8000→8000 | 0→0 | 5→5 | 8 | 0 | 082477d0 |
| 31 | `cMan_Spy` | spy | Scout | боец | 130 | 90→100 | 20000→20000 | 0→0 | 30→30 | 18 | 20 | 082526e0 |
| 32 | `cMan_Trader` | trader | Trader | рабочий | 80 | 140→10000 | 70000→140 | 0→0 | 0→0 | 8 | 10 | 08253790 |
| 33 | `cMan_Swordsman_Hero` | herosw | Swordsman hero | герой | 120 | 250→250 | 20000→20000 | 77→77 | 61→61 | 10 | 50 | 08254570 |
| 34 | `cMan_Spearman_Hero` | herosp | Spearman hero | герой | 100 | 230→230 | 18000→18000 | 60→60 | 53→53 | 11 | 50 | 08254d30 |
| 35 | `cMan_Archer_Hero` | heroar | Archer hero | герой | 110 | 210→210 | 17000→17000 | 50→50 | 43→43 | 11 | 50 | 082555a0 |
| 36 | `cMan_MainKnight` | bigknight | Cavalry Captain | боец | 190 | 260→300 | 22000→25000 | 100→140 | 60→70 | 12 | 75 | 082499a0 |
| 37 | `cMan_MainMusketeer` | bigmusketeer | Musketeer Captain | боец | 100 | 150→200 | 20000→24000 | 120→140 | 55→65 | 13 | 66 | 0824ac70 |
| 38 | `cMan_Vampire` | vampire | Daemon | боец | 160 | 100→100 | 20000→20000 | 40→60 | 40→60 | 7 | 33 | 08255f00 |
| 39 | `cMan_BigVampire` | vampireking | Daemon King | предводитель | 200 | 300→300 | 25000→25000 | 60→60 | 70→70 | 8 | 75 | 08256840 |
| 40 | `cMan_Dragonkiller` | dragonkiller | Wonderbow | боец | 50 | 300→300 | 20000→20000 | 200→250 | 30→30 | 10 | 10 | 08257190 |
| 41 | `cMan_Dog` | dog | Dog | животное | 100 | 300→300 | 10000→10000 | 0→0 | 0→0 | 5 | 0 | 08252f90 |

- У торговца HP и ST в записи «перепутаны» (140→10000, 70000→140) — так в данных бинарника 📖; ошибка авторов или иной смысл полей ❓.
- Испанские войска (племя 6): по `data/descr/tribe/tribe6.dsc` армия = кавалерия 45, мушкетёры 40, Кортес 1, пушки 6, иезуиты 4 (веса) 📖 — это `cMan_Lovas`, `cMan_Musketas`, `cMan_Cortes`, `cMan_Agyus`, `cMan_ChPriest`; капитаны `cMan_MainKnight`/`cMan_MainMusketeer` и `cMan_Dog` — тоже испанские ❓. Ацтекские племена (0–5, 7) берут жрецов, мечников, копейщиков, лучников, драконоборцев, ягуаров и разведчиков 📖 (те же файлы).

## 3. Откуда берутся люди
- **Рождение** — `cProvince::EatHealBirth` (`FUN_081db7e0` @081db7e0): копится `взрослые × прошедшие игровые секунды`; каждые `FUCK_PER_BIRTH=7120` суток·чел. рождается **раб** (каста 0x19) (вызов провинции по vptr+0xe4 = `cProvince::vslot55` @081d79b0 ❓ «создать человека»; тот же вызов делает консоль `man`) 📖. При больнице 2-го/3-го уровня — `FUCK_PER_BIRTH_HOSP2=5476` 📖. «Взрослые» — живые, кроме лам и ягуаров; учитывается не больше `MAX_EFFECTIVE_FUCKER=400`, а при больше `MAX_FUCKER=500` — **ноль** 📖. Рождаемость «в год» на экране = `(FUCK/2 + 365×N)/FUCK` 📖; в эталоне 6 в год при ~110 людях ✅ (эталон, п. 6) — по формуле (3560 + 40150)/7120 ≈ 6 📖.
- **Обучение** (`cSchoolBuilding`) — из рабов (поиск касты 0x19, `cSchoolBuilding.c:157`) 📖; сроки — selap `[Education]` (дни; малое/среднее/большое здание) 📖:
  - школы (`cBld_School1…3`, `cBld_Schoolb1…3`): лесоруб `FAVAGO_*` 140/95/60, шахтёр `BANYASZ_*` 150/105/70, крестьянин `FARMER_*` 120/80/50, ювелир `KEZMUVES_*` 145/160/110, строитель `EPITO_*` 200/150/105 📖; (список профессий в окне — `HTLE_GT_Bld_SelectManPic1…8`);
  - казармы (`cBld_Barrack1`, `cBld_Barracka1/2`, `cBld_Barrackb1…3`): мечник `KARDOS_*` 120/75/50, копейщик `DARDAS_*` 105/70/45, лучник `IJASZ_*` 140/90/60; лучнику нужна мастерская оружейника («You need a weaponsmith's workshop to train archers.», `HTLE_GT_Bld_SelectManPic6_Not`) 📖;
  - пирамиды: жрецы `PAP1…5_LEARN_IN_DAYS_IN_SMALL/BIG` = 450/320 (`PAP1` — в `cBld_Pyramc1`, Sun) 📖; верховный жрец — церемония за `EGY_DB_FOPAP_ARA=200` драгоценностей при опыте ≥ `HIGHPRIEST_MINXP=1000` (`HTLE_GT_Bld_CeremonyB*`) 📖;
  - дворец (`cBld_Bossbld`): разведчик `SPY_LEARN_IN_DAYS=200`, торговец `TRADER_LEARN_IN_DAYS=240`; наместник покупается за `EGY_DB_GOVERNOR_ARA=150` драгоценностей (`HTLE_GT_Bld_GovB_JewN`) 📖;
  - логово ягуаров (`cBld_Jaguarlair`): ягуар рождается раз в `JLAIR_JAGUAR_BIRTH=180` (единицы ❓), хозяин ягуаров учится `MOJAGUAR_LEARN_IN_DAYS=180`; логово лам (`cBld_Lamal`): лама `LLAIR_LAMA_BIRTH=100`, погонщик `LAMADRIVER_LEARN_IN_DAYS=120` (`cBld_Lamal.c:210`) 📖;
  - Wonderbow (драконоборец, `cMan_Dragonkiller`) строится в Hall of Wonders (`cBld_Armourer`): `H_ARMOURER_SLAVE_IN_CATAPULT=5` рабов + `H_ARMOURER_WoodToCatapult=50` дерева за `H_ARMOURER_SLAVE_CATAPULT_IN_HOURS=480` ч 📖.
- Командир (`cMan_Comm1`), каменные/теневые воины, демоны — откуда берутся в Prophecy, не нашёл: вероятно, заклинания и миссии (`magic.md`, `diplomacy-missions.md`) ❓.

## 4. Работа и команды
- **Работа в провинции** — `cJob` (тип работы, флаги; загрузка из сохранения — второй конструктор @080b86c0) 📖. Типы работ по таблице `DAT_084c8f62` (тип → нужная профессия): 0 кукуруза и 1 мясо → крестьянин, 2 дерево → лесоруб, 3 камень/4 золото/5 нефрит → шахтёр, 6 драгоценности → ювелир, 7 стройка → любой 📖; раб может любую работу, но медленнее (см. `economy.md`) 📖. Провинция считает «рабов на работе X» (`cJobHandler::GetNumOfSlaves`) ✅ (эталон, п. 6: рабы на стройке 8, без работы 55).
- Приказы людям в провинции (идти, атаковать, войти в здание) — методы `cMan`, без отдельных классов; правый клик ведёт отряд ✅ (эталон, п. 4).
- **Команды отрядов на карте Realm** (`cRealmUnit`, очередь `cUnitCMD`, база `cSaveObj`) 📖:
  `cUCMDGoTown` — идти по дорогам к городу; `cUCMDEnter` — войти в провинцию (так входят испанцы); `cUCMDWait` — ждать;
  `cUCMDTrade` — караван: выгрузить 6 ресурсов в провинцию и загрузить по настройке (`cUCMDTrade::vslot2` @0812a8f0, `FUN_0812c6e0`, `FUN_0812c7c0`); `cUCMDTenting` — разбить лагерь (здание `cBld_Tent`, «Caravan Camp» ❓); `cUCMDDie` — смерть (голод каравана — `message_unitdie`); `cUnitCMDLast` — конец очереди 📖.
- Ламы носят груз `LAMA_LOAD=20`, держатся у погонщика `LAMAMAXDISTANCE=10`; погонщик ведёт `LAMADRIVER_INFERIORS=10` лам, хозяин — `MOJAGUAR_INFERIORS=5` ягуаров, ягуар не дальше `JAGUARMAXDISTANCE=15` (selap `[Man]`) 📖.
- Еда: каждый человек хранит запас (поле `+0x84`, максимум 250 — `DAT_084c862d`), тратит 1 в игровые сутки, ест кукурузу (+`CORNSTRENGTH=60`) или мясо (+`MEATSTRENGTH=120`); при пустом запасе теряет `STARVINGHPPERDAY=6` HP в сутки 📖 (`FUN_081db7e0`, см. `economy.md`).

## Не разобрано
- `vslot41` класса — второй номер (мечник 15, лучник 17, раб 27…), не совпадает с кастой; вероятно, индекс картинки/звука ❓. `vslot42` (1 боец, 5 командир, 8 герой, 9 рабочий, 10 торговец) ❓.
- Точный смысл полей «обзор», «сопр.» и последних двух полей записи касты; рост ATT/DEF от опыта (`XP_FOR_KILL=100`, `XP_PER_HIT_HP=1`).
- Откуда в Prophecy берутся `cMan_Comm1`, `cMan_Shadow`, `cMan_Stonewarrior`, демоны; что такое `cPunt`, `cBird`.
- Поведение `cDragon` (дракон миссии «Rise of the Beast») — `diplomacy-missions.md`/`combat.md` (B2).

## Что проверить в эталоне
1. **Каста = номер консоли**: `man swordsman 7 1` в провинции, затем `maninfo` → `HP: 120/190`? (ожидание: `HP: 120/…  ATT: 40/70  DEF: 30/50` для нового мечника) — подтвердит порядок полей.
2. **Рождаемость**: в Province Info «Births per year» при N людях = round((3560+365·N)/7120); убить/добавить рабов консолью и сравнить.
3. **Обучение**: в малой школе обучить лесоруба — готов через 140 игровых дней (`FAVAGO_LEARN_IN_DAYS_IN_SMALL`).
4. **Голод**: обнулить еду (`resource`) и пустить время — HP людей падает на 6 в сутки (`maninfo`), запас 250 ≈ 4 кукурузы.
