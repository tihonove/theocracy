# Карта кода Theocracy

> Классы и подсистемы получены автоматически (RTTI, vtable, имена), отнесение к подсистемам — по правилам `src/subsystems.py`
> (пограничные классы — вручную, `GAME_EXPLICIT`); описание механик — в `out/game/`.
> Таблицы между метками `<!-- … -->` генерирует `out/dump` (`src/codemap.py`) — руками их не править.
> Пометки: ✅ подтверждено в эталоне / 📖 только по коду / ❓ предположение.

## Откуда что

| Что | Где |
|---|---|
| Псевдокод по классам | `~/workspace/theocracy/work/1-code-map/decomp/<бинарник>/<Класс>.c`, функции без класса — `…/_other/<диапазон>.c` (пересоздаётся `out/dump`) |
| Все функции (имя, класс, файл, вызовы) | `work/1-code-map/index/functions.tsv`; vtable — `index/vtables.tsv` |
| Имена (сырые и раскодированные) | `out/names.tsv`, счётчик — `out/names-report.md` |
| Классы (база, методы, подсистема) | `out/classes.tsv`; подсистемы — `out/subsystems.tsv` |
| Форматы → загрузчики | `out/formats.tsv` (и таблица ниже) |
| Что работает в Prophecy | `out/prophecy-functions.txt` |
| Проверка покрытия (критерии 3–6, 9, 10): класс → подсистема, формат → загрузчик, разделы и касты, подсистема → описание | `out/coverage` (одна команда, PASS/FAIL) |
| Доля пометок ✅/📖/❓ | `out/marks` → `out/marks.md` |
| Механики, проверенные в эталоне | `out/verified.md`, перезапуск — `out/verify` |

**Бинарники.** `theocracy.real` — игра (i386, egcs 1.1, символы удалены; 8392 функции; имена восстановлены по RTTI,
vtable и записи vptr — см. `names-report.md`). `libmvos.so.0.9` — движок MVOS (символы на месте, 2027 функций).
Плагины `libmvos_{vvc,keyboard,mouse,pointer}_x.so` — драйверы X11, в порт не идут.

**Как читать псевдокод.** Объект хранит vptr, указывающий на **начало** vtable: слово смещения, `__tf`, затем методы
(проверено по байтам: `vtable_cVODiplomacy` @ 08356440 = `0, __tf, ~cVODiplomacy, Paint, Process, Notify…`).
Вызов `(**(code **)(*(int *)(p + N) + K))(…)` — это слот `[(K-8)/4]` vtable класса, у которого vptr лежит по смещению `N`
(например, `+0x14` у наследников `cVObject` — `Notify`). Таблица слотов — в шапке файла класса, в колонке `+0x…` уже стоит `K`
(до куска B2 там было `4·N` без поправки на 8 — старые выводы по шапкам перепроверять). Имена `C::vslotN()` — виртуальный метод без известного имени;
`C::C(?)` — конструктор, найденный по записи vptr в `*this` (📖, может оказаться невиртуальным деструктором).

## Режимы игры (важно для границ порта)
- **Prophecy = «кампания» в коде.** Кнопка Prophecy даёт в журнале `Initializing Campaign Game` (✅ этап 0);
  класс режима — `cScenarioCampaign`, данные — `data/campaign/` (`init.dat`, `map/realm/mapNN.map|.anim`) ✅ (файлы открыты в эталоне).
- **Chronicles = сценарии 1–8**: `cScenario_1…8`, `cMissionHandler_S1…S8`, `cMission_S*`, `cMissionTimer_S*`,
  данные `data/scenario/scnN/` 📖. В порт не входят.
- **Миссии без номера сценария — это задания Prophecy** 📖: 12 классов (`cMission_MountainVillage`, `cMission_Vampire`,
  `cMission_TwoRings`, `cMission_Scroll`, …, `cMission_WallChecker`) и таймеры `cMissionTimer_Dragon0/1`, `cMissionTimer_Spain0/1`
  создаёт только `cMissionHandler::cMissionHandler` @ 08215f00, а его — только `cScenarioCampaign::cScenarioCampaign` @ 08229730.
  Названия совпадают с журналом эталона (`Mystery of Nine Hills`, `Sons of Blood`, `Violated Concordance`) ✅.
  Тексты — `data/mission/text/<язык>/*.txt`, отряды — `data/mission/mancfg/misiNNN.man`. Подробно — `game/diplomacy-missions.md`.
- **Туториал** (`tutorial%d.txt`, `iScenario` «Playing Tutorial») и **мультиплеер** (`cNet*`, `cChat*`, `data/map/netgame/`) — не нужны.

## Подсистемы

<!-- subsystems:begin -->
| подсистема | что это | Prophecy | классов | методов | форматы | заметка |
|---|---|---|---|---|---|---|
| `game.flow` | Ход игры, режимы, оболочки (shell) | **да** | 5 | 30 | .dat | главный цикл игры, Realm/Province shell, кампания Prophecy (cScenarioCampaign) |
| `game.realm` | Королевство (Realm): провинции, дороги, время, отряды | **да** | 25 | 651 | .map | стратегическая карта; команды отрядов Realm cUnitCMD/cUCMD* |
| `game.province` | Провинция: карта, поиск пути, тактика | **да** | 35 | 187 | — | экран провинции в реальном времени |
| `game.units` | Юниты (люди в провинции) | **да** | 83 | 1593 | — | cMan_*, работа cJob, строй cFormationLeader |
| `game.buildings` | Здания | **да** | 161 | 1325 | — | cBld_* (здание) и cBldReg_* (регистрация типа здания) |
| `game.magic` | Магия и магические предметы | **да** | 92 | 704 | — | 5 сфер (Moon/Nature/Soul/Stars/Sun) + cMI_* |
| `game.combat` | Бой: снаряды, битвы | **да** | 12 | 96 | — |  |
| `game.ai` | ИИ | **да** | 10 | 105 | — | cAI*, cLookAroundInterface; основная логика — классы без RTTI (cEmpireAI, cBattleAI, cTribe), их функции в cApplication/cProvince/_other |
| `game.diplomacy` | Дипломатия, торговля, сообщения | **да** | 28 | 191 | — |  |
| `game.missions` | Миссии: задания Prophecy и сценарии Chronicles | **частично** | 70 | 633 | .man | нужны: cMission, cMissionHandler, cMissionTimer(_Dragon*, _Spain*), iScenario, 12 несюжетных cMission_* (создаёт cMissionHandler @ 08215f00 из cScenarioCampaign), cMI_Ring*, cVOMission*; не нужны: cMission_S*/cMissionTimer_S*/cMissionHandler_S*/cScenario_N (Chronicles) |
| `game.ui` | Интерфейс игры (панели, окна, кнопки) | **да** | 46 | 252 | — | наследники cVObject из движка |
| `game.menu` | Главное меню, загрузка/сохранение, настройки | **частично** | 8 | 42 | — | нужны Prophecy/Load/сохранения; туториал, Chronicles, мультиплеер — нет |
| `game.saves` | Сохранения и настройки | **да** | 3 | 21 | — | .tsg, .gamesettings |
| `game.sound` | Звук и музыка игры (CD-audio) | **да** | 5 | 34 | — |  |
| `game.gfx` | Графика игры: спрайты, анимации, палитры | **да** | 11 | 72 | — |  |
| `game.net` | Мультиплеер (игра) | **нет** | 18 | 184 | .drn | сетевая игра, чат, список серверов |
| `game.demo` | Титры, демо, профайлер, отладка | **нет** | 6 | 36 | .txt | RollingDemo, титры, cProfiler |
| `game.text` | Тексты и локализация игры | **да** | 27 | 163 | .txt |  |
| `game.containers` | Шаблоны контейнеров (экземпляры в игре) | **да** | 53 | 185 | .dsc | tNode<…>, cCollection<…>, cAsRay<…> |
| `engine.gfx` | Движок MVOS: графика (cGD, битмапы, палитры, видео) | **да** | 42 | 585 | .mft, .raw, .sp0, .sp1 | заменяется Canvas/WebGL |
| `engine.gui` | Движок MVOS: GUI (cVObject, cIntuition) | **да** | 29 | 321 | — |  |
| `engine.sound` | Движок MVOS: звук (микшер, wave) | **да** | 29 | 223 | .wav | заменяется WebAudio |
| `engine.input` | Движок MVOS: ввод (клавиатура, мышь) | **да** | 5 | 39 | — |  |
| `engine.files` | Движок MVOS: файлы и данные (cFile, cData_*, cTextFile) | **да** | 31 | 184 | .cfg, .sdb, .txt | загрузчики форматов |
| `engine.anim` | Движок MVOS: анимация FLC, ролики MPEG | **частично** | 23 | 115 | .sp0, .sp1, .spn | ролики не нужны (по желанию) |
| `engine.net` | Движок MVOS: сеть (IPC, TCP/IP, IPX) | **нет** | 20 | 150 | — | нужно только мультиплееру |
| `engine.system` | Движок MVOS: система (память, процессы, потоки, таймеры, журнал) | **частично** | 38 | 222 | — | таймер/главный цикл — да; потоки, процессы, куча — заменяются средой JS |
| `engine.console` | Движок MVOS: консоль разработчика | **нет** | 3 | 38 | — | отладка; для сверки с эталоном |
| `engine.math` | Движок MVOS: геометрия и числа (tPoint, cRectangle, DOUBLE) | **да** | 7 | 39 | — |  |
| `engine.containers` | Движок MVOS: контейнеры (tNode, tList, cMemBlock) | **да** | 56 | 222 | — |  |
| `engine.plugin` | Драйверы MVOS (плагины libmvos_*_x: X11 видео, клавиатура, мышь) | **нет** | 13 | 93 | — | заменяются браузером |
| `runtime` | Рантайм C++ (libgcc: type_info, исключения) | **нет** | 32 | 98 | — | не переносится |

### `game.flow` — Ход игры, режимы, оболочки (shell) (Prophecy: да)
- **theocracy.real** (5): `cProvinceShell` (12), `cScenarioCampaign` (8), `cRealmShell` (6), `cWorldData_Bitmap` (3), `cGameCallbackObject` (1)

### `game.realm` — Королевство (Realm): провинции, дороги, время, отряды (Prophecy: да)
- **theocracy.real** (25): `cProvince` (405), `cBigMap` (25), `cRealmUnit` (24), `cTomyTime` (20), `cUnitCMD` (16), `cRealRadarVO` (15), `cRealmMenu` (13), `cUCMDEnter` (13), `cUCMDTrade` (12), `cRealm` (11), `cVOProvince` (11), `cCross` (10), `cTown` (9), `cRoadLoadItem` (8), `cUCMDWait` (8), `cVOTime` (8), `cUnitCMDLast` (7), `cUCMDDie` (6), `cUCMDGoTown` (6), `cUCMDTenting` (6), `cRoad` (5), `cRoadUnitItem` (5), `cRealmUnitCollection` (4), `cVODate` (3), `cI_Province` (1)

### `game.province` — Провинция: карта, поиск пути, тактика (Prophecy: да)
- **theocracy.real** (35): `cRadarVO` (15), `cScrollDest` (10), `cVOJobWindow` (10), `cScrollSource` (9), `cVOProvinceMap` (9), `cMapAnim` (8), `cVOProvExit` (8), `cMapBitmap` (6), `cMapCache` (6), `cVOFoodWindow2` (6), `cVOFoodWindow3` (6), `cVOStatisticPanel` (6), `cAIPricesPanel` (5), `cPricesPanel` (5), `cProvBitmap` (5), `cVOFoodHelp` (5), `cVOFoodWindow` (5), `cVOResourceHelp` (5), `cVOStatHelp` (5), `cVOStatisticWindow` (5), `cVOStoreHelp` (5), `cVOStorePanel` (5), `cEnterPosition` (4), `cRouteSearch` (4), `cVOBitmapProvinf` (4), `cVOFoodEntry` (4), `cVOFoodLine` (4), `cMarchPoint` (3), `cPaletteProv` (3), `cRouteSearchInterface` (3), `cRouteSearchTD` (3), `cDistanceMap` (2), `cLeavePosition` (2), `cFullMap` (1), `cMap` (1)

### `game.units` — Юниты (люди в провинции) (Prophecy: да)
- **theocracy.real** (83): `cMan` (397), `cMan_Slave` (42), `cMan_JudasPriest` (27), `cMan_JudasPriest2` (27), `cMan_JudasPriest3` (27), `cMan_JudasPriest4` (27), `cMan_JudasPriest5` (27), `cMan_Spearman` (27), `cMan_BigVampire` (26), `cMan_ChPriest` (26), `cMan_Archer` (25), `cMan_Lama` (25), `cMan_Musketas` (25), `cMan_Agyus` (24), `cMan_Comm1` (24), `cMan_Dragonkiller` (24), `cMan_Jaguar` (24), `cMan_MainMusketeer` (24), `cFormationLeader` (23), `cMan_Shadow` (23), `cMan_Spearman_Hero` (23), `cMan_Vampire` (23), `cMan_Lovas` (22), `cMan_Swordsman` (22), `cMan_Archer_Hero` (21), `cMan_Cortes` (21), `cMan_MainKnight` (21), `cMan_MoJaguar` (21), `cMan_Stonewarrior` (21), `cHero` (19), `cManSelect` (19), `cMan_Dog` (19), `cMan_Spy` (19), `cMan_Builder` (18), `cMan_Farmer` (18), `cMan_Governor` (18), `cMan_Miner` (18), `cMan_Swordsman_Hero` (18), `cMan_Woodc` (18), `cMan_Kezmuves` (17), `cMan_LamaDriver` (17), `cMan_Trader` (17), `cVOManPanel` (16), `cDragon` (14), `cVOSelectedMan` (13), `cUnitMenu::cClient` (11), `cWorker` (11), `cBird` (10), `cPunt` (9), `cUnitMenu` (9), `cCreature` (8), `cVOManInfo` (8), `cSprMan` (7), `cVOEducationBox` (7), `cVOFormationPanel` (7), `cVOSelectedMen` (7), `cVOSelectedShortSumLine` (7), `cVOSelectedSumLine` (7), `caSprMan` (7), `cNewMan` (6), `cVOCharPanel` (6), `cVOManBar` (6), `cVOManIcon` (6), `cVOManNumber` (6), `cVOManPic` (6), `cVOManValue` (6), `cVOBirthPanel` (5), `cVOCommandPanel` (5), `cVOEducation` (5), `cVOHead` (5), `cVOLamaDriverPanel` (5), `cVOLamaPanel` (5), `cVOLamaPanel2` (5), `cVOLittleManCounter` (5), `cVOManQueue` (5), `cAsylum` (4), `cJob` (4), `cManREF_Node` (4), `cVOManPicOb` (4), `cVOTribeButton` (4), `cSelectedUnits` (2), `cManMatrix` (1), `cManREF` (1)

### `game.buildings` — Здания (Prophecy: да)
- **theocracy.real** (161): `cBuilding` (124), `cMineBuilding` (23), `cSchoolBuilding` (19), `cProdBuilding` (18), `cBld_Tent` (17), `cPyramidBuilding` (17), `cBld_Bossbld` (16), `cBld_Monsta` (16), `cBld_Ring` (16), `cBld_RoadStone` (16), `cBld_JadeMine` (13), `cBld_Jaguarlair` (13), `cBld_Oracle` (13), `cVOBldPanel` (13), `cBldReg_School2` (12), `cBldReg_School3` (12), `cBld_Armourer` (12), `cBld_GoldMine` (12), `cBld_Lamal` (12), `cBld_Mhut1` (12), `cBld_Mhut2` (12), `cBld_Mhut3` (12), `cBld_Mhut4` (12), `cBld_Quarry` (12), `cBld_Vampire` (12), `cAnimalBuilding` (11), `cArmouryBuilding` (10), `cBld_Boathouse` (10), `cBld_Hut` (10), `cBld_Scroll` (10), `cBld_Farm1` (9), `cBld_Pyrama2` (9), `cBld_Pyramb2` (9), `cBld_Pyramc2` (9), `cBld_Pyramd2` (9), `cBld_Pyrame2` (9), `cBld_Ranch` (9), `cVOBldPyramid` (9), `cBld_Barrack1` (8), `cBld_Barracka1` (8), `cBld_Barracka2` (8), `cBld_Blacksmith` (8), `cBld_Goldsmith1` (8), `cBld_Pyramb1` (8), `cBld_Pyramc1` (8), `cBld_Pyramd1` (8), `cBld_Pyrame1` (8), `cBld_PyramidA1` (8), `cBld_School1` (8), `cBld_School2` (8), `cBld_School3` (8), `cHealBuilding` (8), `cStoreBuilding` (8), `cVOBldAnimal` (8), `cVOBldHWeap` (8), `cVOBldMIB` (8), `cVOBldPalace` (8), `cVOBldProcessor` (8), `cVOBldSacrifice` (8), `cVOBldSchool` (8), `cVOBldStore` (8), `cBldReg_Barracka2` (7), `cBld_Barrackb1` (7), `cBld_Barrackb2` (7), `cBld_Barrackb3` (7), `cBld_Farm2` (7), `cBld_Farm3` (7), `cBld_Hosp1` (7), `cBld_Hosp2` (7), `cBld_Hosp3` (7), `cBld_Schoolb1` (7), `cBld_Schoolb2` (7), `cBld_Schoolb3` (7), `cBld_Store1` (7), `cBld_Store2` (7), `cBld_Store3` (7), `cJewelryBuilding` (7), `cVOBldHosp` (7), `cVOBldMen` (7), `cVOBldProducer` (7), `cBldReg_Barrack1` (6), `cBldReg_Barracka1` (6), `cBldReg_Barrackb1` (6), `cBldReg_Barrackb2` (6), `cBldReg_Barrackb3` (6), `cBldReg_Blacksmith` (6), `cBldReg_Farm2` (6), `cBldReg_Farm3` (6), `cBldReg_Goldsmith1` (6), `cBldReg_Hosp1` (6), `cBldReg_Hosp2` (6), `cBldReg_Hosp3` (6), `cBldReg_Mhut1` (6), `cBldReg_Mhut2` (6), `cBldReg_Mhut3` (6), `cBldReg_Mhut4` (6), `cBldReg_Mstore` (6), `cBldReg_Pyrama2` (6), `cBldReg_Pyramb1` (6), `cBldReg_Pyramb2` (6), `cBldReg_Pyramc1` (6), `cBldReg_Pyramc2` (6), `cBldReg_Pyramd1` (6), `cBldReg_Pyramd2` (6), `cBldReg_Pyrame1` (6), `cBldReg_Pyrame2` (6), `cBldReg_PyramidA1` (6), `cBldReg_RoadStone_E` (6), `cBldReg_School1` (6), `cBldReg_Schoolb1` (6), `cBldReg_Schoolb2` (6), `cBldReg_Schoolb3` (6), `cBldReg_Scroll` (6), `cBldReg_Store1` (6), `cBldReg_Store2` (6), `cBldReg_Store3` (6), `cBldReg_Vampire` (6), `cBld_Mstore` (6), `cRoadBld_E` (6), `cRoadBld_N` (6), `cRoadBld_S` (6), `cRoadBld_W` (6), `cVOBldConstr` (6), `cVOBldManPic` (6), `cVOBldWeap` (6), `cVOBuildingInfo` (6), `cVOBldIcon` (5), `cVOBldMonsta` (5), `cVOBldScroll` (5), `cVOBldStatFrame` (5), `cVOBldSuper` (5), `cVOBldText` (5), `cVOBuildingFrame` (5), `cVOBuildingQueue` (5), `cVOBuildingSelection` (5), `cVOBuildings` (5), `cBldReg_Armourer` (4), `cBldReg_Boathouse` (4), `cBldReg_Bossbld` (4), `cBldReg_Farm1` (4), `cBldReg_GoldMine` (4), `cBldReg_Hut` (4), `cBldReg_JadeMine` (4), `cBldReg_Jaguarlair` (4), `cBldReg_Lamal` (4), `cBldReg_Monsta` (4), `cBldReg_Oracle` (4), `cBldReg_Quarry` (4), `cBldReg_Ranch` (4), `cBldReg_Ring` (4), `cBldReg_RoadStone_N` (4), `cBldReg_RoadStone_S` (4), `cBldReg_RoadStone_W` (4), `cBldReg_Tent` (4), `cBuildingREF_Node` (4), `cVOBldConstrLine` (4), `cVOBldCurrent` (4), `cBldREF` (3), `cVOBuildingSwitch` (3), `cBldReg` (2), `cBuildingREF` (1)

### `game.magic` — Магия и магические предметы (Prophecy: да)
- **theocracy.real** (92): `cSpell` (44), `cMitemObj` (24), `cSpellStat` (24), `cSpell_Moon4` (14), `cSpell_Nature5` (14), `cSpell_Stars4` (14), `cSpell_Sun4` (14), `cSpell_Soul4` (13), `cSpell_Soul5` (13), `cSpell_Moon2` (12), `cSpell_Nature2` (12), `cSpell_Soul2` (12), `cMagicItem` (11), `cSpell_Stars5` (10), `cSpell_Sun2` (10), `cSpell_Moon1` (9), `cSpell_Moon3` (9), `cSpell_Moon6` (9), `cSpell_Nature1` (9), `cSpell_Nature3` (9), `cSpell_Nature4` (9), `cSpell_Nature6` (9), `cSpell_Soul1` (9), `cSpell_Soul3` (9), `cSpell_Soul6` (9), `cSpell_Stars1` (9), `cSpell_Stars2` (9), `cSpell_Stars3` (9), `cSpell_Stars6` (9), `cSpell_Sun1` (9), `cSpell_Sun3` (9), `cSpell_Sun5` (9), `cSpell_Sun6` (9), `cVOManaJug` (9), `cSpell_Moon5` (8), `cSpell_Vampire1` (8), `cSpell_Vampire2` (8), `cVOMagicItemPanel` (8), `cLightningUFO` (7), `cMI_Bone_Horn` (6), `cMI_Jade_Bow` (6), `cMI_Night_Blade` (6), `cMI_Ring_of_Revenge` (6), `cMI_Shield_of_Lonely_Star` (6), `cMI_Spears_of_Lightning` (6), `cMI_Archers_Bow` (5), `cMI_Axe_of_Flame` (5), `cMI_Axe_of_Nature` (5), `cMI_Blade_of_Death` (5), `cMI_Dragon_Ring` (5), `cMI_Draxins_Axe` (5), `cMI_Earring_of_Shielding` (5), `cMI_Falcon_Blade` (5), `cMI_Flame_Spears` (5), `cMI_Ghost_Shield` (5), `cMI_Grappling_Spears` (5), `cMI_Head_Cutter_Axe` (5), `cMI_Jaguar_Killer` (5), `cMI_Mask_of_Desert_Lion` (5), `cMI_Mask_of_Eagle` (5), `cMI_Mask_of_God` (5), `cMI_Mask_of_Loyality` (5), `cMI_Medalion_of_Antimagic` (5), `cMI_Moon_Blade` (5), `cMI_Polearm_of_Ice` (5), `cMI_Shark_Axe` (5), `cMI_Shield_of_Immortal` (5), `cMI_Spears_of_Piercing` (5), `cMI_Sword_of_Might` (5), `cMI_Symbol_of_Magic` (5), `cMI_Symbol_of_Power` (5), `cMI_Warriors_Axe` (5), `cPaletteSpell` (5), `cSpell_ChPriest` (5), `cUFO` (5), `cMI_Axitars_Blade` (4), `cMI_Earring_of_Balance` (4), `cMI_Earring_of_Life` (4), `cMI_Heavens_Blade` (4), `cMI_Mask_of_Death` (4), `cMI_Mask_of_Hypnosis` (4), `cMI_Mask_of_Protection` (4), `cMI_Moonstone_Spears` (4), `cMI_Ring_of_Fire` (4), `cMI_Shield_of_Fire` (4), `cMI_Shield_of_Four_Wind` (4), `cMI_Shield_of_Protection` (4), `cMI_Snake_Bow` (4), `cMI_Stunning_Mace` (4), `cVOMagicItemButton` (4), `cVOSpellPanel` (4), `cMI_Default` (3)

### `game.combat` — Бой: снаряды, битвы (Prophecy: да)
- **theocracy.real** (12): `cMissile` (14), `cBullet` (9), `cArrow` (8), `cDragonBall` (8), `cHeroArrow` (8), `cHeroSpear` (8), `cRocket` (8), `cSpear` (8), `cVOBattleButton` (8), `cDragonSplash` (6), `cVOBattleStat` (6), `cAnimUFO` (5)

### `game.ai` — ИИ (Prophecy: да)
- **theocracy.real** (10): `cLookAroundInterface` (49), `cAIProvince` (20), `cAIGroup` (15), `cAIMan` (3), `cAITeam` (3), `cCheckPoint` (3), `cEnemy` (3), `cEnemyGroup` (3), `cInferior` (3), `cNeighbourNode` (3)

### `game.diplomacy` — Дипломатия, торговля, сообщения (Prophecy: да)
- **theocracy.real** (28): `cVOMsgBar` (19), `cMsgString` (12), `cMsg` (11), `cMessageBar` (9), `cVODiplomacy` (9), `cVOMessageBox` (9), `cProvMsg` (8), `cUnitMsg` (8), `cUnitReq` (7), `cLetterMsg` (6), `cMessageHistory` (6), `cNewLetterMsg` (6), `cTradeVOCore` (6), `cVOMessageSet` (6), `cVOProvMsgBar` (6), `cDipJewelBox` (5), `cDipRequestBox` (5), `cDipSureBox` (5), `cDipTextBox` (5), `cLetterReq::cLRVOClient` (5), `cTradeVOCore::cClient` (5), `cTradeVOTharm1` (5), `cTradeVOTharm2` (5), `cUnitCMDReq` (5), `cVOMsgBar::cVOLetterButton` (5), `cWarningMsg` (5), `cLetterReq` (4), `cTradeVOTharm0` (4)

### `game.missions` — Миссии: задания Prophecy и сценарии Chronicles (Prophecy: частично)
- **theocracy.real** (70): `cMission` (30), `cMission_S6_1` (21), `cMission_WallChecker` (18), `cMissionTimer` (17), `cMission_S8_0` (17), `cMission_S1_0` (16), `cMission_S2_0` (16), `cMission_S4_0` (16), `cMission_S5_1` (16), `cMission_Scroll` (16), `cMission_TheWall` (16), `cMission_HeavyArmory` (15), `cMission_Vampire` (15), `cMission_MountainVillage` (14), `cMission_S5_0` (14), `cMission_S6_0` (14), `cMission_Scroll_lost` (14), `cMission_TwoRings` (14), `cMission_VillageOfJaguar` (14), `cMission_Dragon` (13), `cMission_Josda` (13), `iScenario` (13), `cMission_Josda_Pre` (12), `cMissionHandler_S4` (11), `cMissionHandler_S6` (11), `cMissionHandler_S7` (10), `cVOScenarioLegend` (10), `iMissionHandler` (10), `cMissionHandler` (9), `cMissionHandler_S1` (9), `cMissionHandler_S2` (9), `cMissionHandler_S3` (9), `cMissionHandler_S5` (9), `cMissionHandler_S8` (9), `cVOMissionObjective` (7), `cScenario_1` (6), `cScenario_2` (6), `cScenario_3` (6), `cScenario_4` (6), `cScenario_5` (6), `cScenario_6` (6), `cScenario_7` (6), `cScenario_8` (6), `cVOMissionInfo` (6), `cWallDestruct` (6), `cMI_RingPiece1` (5), `cMI_RingPiece2` (5), `cMI_RingTogether` (5), `cMissionTimer_S3_2` (5), `cMissionTimer_S5_0` (5), `cMissionTimer_S7_0` (5), `cMissionTimer_S7_2` (5), `cMissionTimer_Spain` (5), `cMissionTimer_Spain1` (5), `cBaseScenarioVO` (4), `cMissionTimer_S4_Attack` (4), `cMissionTimer_S4_Support` (4), `cMagicPosition` (3), `cMissionTimer_Dragon0` (3), `cMissionTimer_Dragon1` (3), `cMissionTimer_S1_0` (3), `cMissionTimer_S3_0` (3), `cMissionTimer_S3_1` (3), `cMissionTimer_S4_0` (3), `cMissionTimer_S4_1` (3), `cMissionTimer_S5_1` (3), `cMissionTimer_S5_2` (3), `cMissionTimer_S6_0` (3), `cMissionTimer_S7_1` (3), `cMissionTimer_Spain0` (3)

### `game.ui` — Интерфейс игры (панели, окна, кнопки) (Prophecy: да)
- **theocracy.real** (46): `cVOSidePanel` (16), `cVOGadgetNumber` (15), `cVOGadgetValueLine` (10), `cVOScrollArea` (8), `cVOGadgetPullDownMenu` (7), `cVOInfWindow` (7), `cVOScrollItem` (7), `c1NumberVO` (6), `c2NumberVO` (6), `cScrollWindow` (6), `cVOLdrWndClient` (6), `cVOMotePanel` (6), `cVORadioB` (6), `cVOSlider` (6), `cVOSumLine` (6), `cDButton` (5), `cVOAdjustableNumber` (5), `cVOFuckingWindow` (5), `cVOGadgetAdjustableNumber` (5), `cVOHeader` (5), `cVOInfWindowF` (5), `cVOInfWndClient` (5), `cVOInfWndFrame` (5), `cVOJewel` (5), `cVOJewelAmount` (5), `cVOLClub` (5), `cVOLdrWindow` (5), `cVOLittleDragBox` (5), `cVOLittleSlider` (5), `cVONumberWindow` (5), `cVOScrollWindow` (5), `cVOSidePanelSwitch` (5), `cVOSpace` (5), `cVOSum` (5), `cVOValueBox` (5), `cVOGovernorEnabler` (4), `cViewedSlider` (4), `cAcceptButton` (3), `cCancelButton` (3), `cCloseButton` (3), `cNoButton` (3), `cOKButton` (3), `cRejectButton` (3), `cVOADefButton` (3), `cYesButton` (3), `cVOSwitch` (2)

### `game.menu` — Главное меню, загрузка/сохранение, настройки (Prophecy: частично)
- **theocracy.real** (8): `cConfirmVO` (9), `cVOPrimaryMenu` (8), `cOptionsPanel` (7), `cVOExit` (6), `cExitButton` (3), `cPausePanel` (3), `cVOExitButton` (3), `cVOResumeButt` (3)

### `game.saves` — Сохранения и настройки (Prophecy: да)
- **theocracy.real** (3): `cVOLoadSaveReq` (10), `cGameSettings` (8), `cSaveObj` (3)

### `game.sound` — Звук и музыка игры (CD-audio) (Prophecy: да)
- **theocracy.real** (5): `cCDPlayer` (15), `cVOCDRequester2` (8), `cVOCDRequester1` (5), `cCDOKButton` (3), `cCDTrackREF` (3)

### `game.gfx` — Графика игры: спрайты, анимации, палитры (Prophecy: да)
- **theocracy.real** (11): `cAnimPlayer` (11), `cChangeColor` (11), `cDialogCloud` (7), `cVOMainBitmap` (7), `cSprABitmap` (6), `cPaletteShade` (5), `cPaletteShiftRGB` (5), `cSndNot` (5), `cSprBitmap` (5), `cVOBitmapAMask` (5), `cVOOPBitmap` (5)

### `game.net` — Мультиплеер (игра) (Prophecy: нет)
- **theocracy.real** (18): `cVOSetMultiGame` (36), `cNetGame` (28), `cChatWindow` (17), `cTCPIPSelect` (16), `cMapSelector` (15), `cJoinedPlayers` (11), `cManaSlider` (10), `cVOConnSelect` (9), `cGetError` (8), `cVOGetName` (8), `cChatConsole` (4), `cChatLine` (4), `cChatShell` (4), `cServerListItem` (4), `cMapSelectorItem` (3), `cNetInfoGroup` (3), `cNetInfoLeader` (3), `cNetGUICallbackObject` (1)

### `game.demo` — Титры, демо, профайлер, отладка (Prophecy: нет)
- **theocracy.real** (6): `cProfiler` (15), `cRDFrameCounter` (8), `cRDTextWindow` (5), `cCreditBitmap` (4), `cStopperNode` (3), `cStopper` (1)

### `game.text` — Тексты и локализация игры (Prophecy: да)
- **theocracy.real** (27): `cVOMainFrame` (22), `cTextBox` (16), `cScrollTextVO` (14), `cVOHelpBar` (8), `cVOTHHelpBar` (8), `cVOTopicFrame` (7), `cVOTextWrapper` (6), `cTextButton` (5), `cVOFullText` (5), `cVOHelpBox` (5), `cVOHighLightTextSwitch` (5), `cVOInputString` (5), `cVOLabel` (5), `cVOLink` (5), `cVOText` (5), `cVOTextField` (5), `cState` (4), `cTextSwitch` (4), `cVOTextedButton` (4), `cVOTextedButtonHelp` (4), `cHighLightTextSwitchNode` (3), `cTextEntry` (3), `cTextLine` (3), `cTextLocaleEntry` (3), `cTextWord` (3), `cTextWrapperLine` (3), `cVOTextBitmap` (3)

### `game.containers` — Шаблоны контейнеров (экземпляры в игре) (Prophecy: да)
- **theocracy.real** (53): `cAsRay<long>` (18), `cCollection<cRealmUnit>` (14), `cCollection<cUnitCMD>` (13), `cCollection<cRoadLoadItem>` (12), `cCollection<cRoadUnitItem>` (11), `tMemBlock<cBattleItem>` (11), `cCollection<cMsg>` (9), `cCollection<cRoad>` (9), `cAsRay<tPoint<long> >` (7), `cCollection<cCross>` (7), `cCollection<cProvince>` (7), `cAsRay<cManREF>` (6), `tMemBlock<cMapItem>` (6), `cCMDCollection` (4), `tHNode<cMan>` (3), `tNode<cInferior>` (3), `tNode<cAIMan>` (2), `tNode<cBuildingREF_Node>` (2), `tNode<cCheckPoint>` (2), `tNode<cEnemy>` (2), `tNode<cEnterPosition>` (2), `tNode<cManREF_Node>` (2), `tNode<cMarchPoint>` (2), `tNode<cStopperNode>` (2), `tNode<cAIGroup>` (1), `tNode<cAIProvince>` (1), `tNode<cAITeam>` (1), `tNode<cAsylum>` (1), `tNode<cBldREF>` (1), `tNode<cBuilding>` (1), `tNode<cCDTrackREF>` (1), `tNode<cChatLine>` (1), `tNode<cCreature>` (1), `tNode<cEnemyGroup>` (1), `tNode<cHighLightTextSwitchNode>` (1), `tNode<cJob>` (1), `tNode<cLeavePosition>` (1), `tNode<cLookAroundInterface>` (1), `tNode<cMagicPosition>` (1), `tNode<cMapSelectorItem>` (1), `tNode<cMission>` (1), `tNode<cNeighbourNode>` (1), `tNode<cNetInfoGroup>` (1), `tNode<cNetInfoLeader>` (1), `tNode<cNewMan>` (1), `tNode<cRouteSearchInterface>` (1), `tNode<cServerListItem>` (1), `tNode<cState>` (1), `tNode<cTextEntry>` (1), `tNode<cTextLine>` (1), `tNode<cTextWord>` (1), `tNode<cTextWrapperLine>` (1), `tNode<cUFO>` (1)

### `engine.gfx` — Движок MVOS: графика (cGD, битмапы, палитры, видео) (Prophecy: да)
- **libmvos.so.0.9** (35): `cGD_LFB32` (55), `cGD_LFB24` (54), `cGD_LFB15` (50), `cGD_LFB16` (50), `cGD` (49), `cGD_LFB8` (40), `cGD_SFB8` (38), `cGD_SFB16` (36), `cGD_Minimal` (25), `cVVC` (23), `cPalette` (17), `cColor` (16), `cSprite` (13), `cPaletteFull` (10), `cSharedData_Bitmap` (10), `cSprClick` (8), `cBitmap` (7), `cData_Bitmap` (7), `cData_Font` (7), `cSprABitmapAdd` (7), `sSPR1` (7), `cData_Palette` (6), `cFont` (4), `cPalette15` (4), `cPalette16` (4), `cPalette32` (4), `cVMode` (4), `cVModeRequest` (4), `sVModeInfo` (3), `LastChance_SPR0` (2), `sBMPHeader::sBMPInfoHeader` (2), `sTER1` (2), `LastChance_TER0` (1), `sMCoord` (1), `sRawPicHeader` (1)
- **theocracy.real** (7): `cSprite` (6), `cData_Bitmap` (4), `cBitmap` (2), `cPalette` (1), `cPaletteFull` (1), `cData_Palette`, `cSprClick`

### `engine.gui` — Движок MVOS: GUI (cVObject, cIntuition) (Prophecy: да)
- **libmvos.so.0.9** (22): `cVObject` (39), `cVOAButton` (31), `cIntuition` (30), `cLineEditor` (27), `cVOEditRow` (26), `cVOMultiLine` (22), `cScreen` (18), `cVOListReq` (18), `cVOFiler` (15), `cVOPulldown` (13), `cEditRow` (11), `cShell` (10), `cVODragBox` (8), `cMasterVO` (7), `cVOMsgBox` (7), `cVOTextBox` (7), `cVOSliderV` (6), `cVOBitmap` (5), `cVOWindow` (5), `cVOButton` (2), `sVOMessage` (2), `cVOFGraphs` (1)
- **theocracy.real** (7): `cVODragBox` (8), `cVOButton` (2), `cVObject` (1), `cEditRow`, `cMasterVO`, `cVOBitmap`, `cVOEditRow`

### `engine.sound` — Движок MVOS: звук (микшер, wave) (Prophecy: да)
- **libmvos.so.0.9** (26): `cSoundChannel_SoftwareMix` (35), `cMixer` (20), `cSoundCard_Linux` (15), `cSoundRecorderBuffer` (14), `cSoundCard_Dummy` (12), `cCD_Linux` (11), `cAO` (10), `cSample` (9), `cSoundCard_SoftwareMix` (9), `cSoundConvert` (9), `cSoundServerChannel` (9), `cVolume` (9), `cVCD` (8), `sWave` (8), `cSoundChannel` (7), `cData_Sample` (6), `cSoundServer` (6), `cSoundFormat` (5), `sWave::sFormat` (5), `cSoundRecorderThread` (4), `sWave::sData` (4), `cSoundCard` (2), `cSoundPlay` (2), `sRiff` (2), `cSoundNotify` (1), `cVolumeHP` (1)
- **theocracy.real** (3): `cData_Sample`, `cSample`, `cSoundServerChannel`

### `engine.input` — Движок MVOS: ввод (клавиатура, мышь) (Prophecy: да)
- **libmvos.so.0.9** (5): `cKeyboard` (10), `cKeySequence` (9), `cMouse` (9), `cPointer` (6), `sInput` (5)

### `engine.files` — Движок MVOS: файлы и данные (cFile, cData_*, cTextFile) (Prophecy: да)
- **libmvos.so.0.9** (25): `cFile` (26), `cString` (14), `cTextFile` (13), `cOldString` (12), `cCompatibilityFileSystem` (11), `cDirent` (11), `cLocaleEntry` (10), `cEnvVar` (9), `cLocaleDataBase` (8), `cEnvSystem` (7), `cDirectory` (6), `cEnvClass` (6), `CHARFILTER` (5), `cDirentname` (5), `cData_MapItem` (4), `cFFHidden` (4), `cConvert` (3), `cProcIniFile` (3), `CHARCONVERT` (2), `DEC` (2), `HEX` (2), `cFFilter` (2), `cStdConv` (2), `cStream` (2), `cFileSystem` (1)
- **theocracy.real** (6): `cFile` (3), `cTextFile` (3), `cData_MapItem` (2), `cDirectory` (2), `cLocaleEntry` (2), `cStream` (2)

### `engine.anim` — Движок MVOS: анимация FLC, ролики MPEG (Prophecy: частично)
- **libmvos.so.0.9** (20): `cAnimBitmap` (20), `cAnimSkeleton` (13), `cData_AnimBitmap` (11), `cFLCAnimPlayer` (10), `cSharedData_AnimBitmap` (10), `sFLC_Header` (8), `cAnimTextReader` (5), `sFLC_SubChunk` (5), `sFLC_Frame` (3), `sFLC_FrameByteRun` (3), `sFLC_FrameColor` (3), `sFLC_FrameColor256` (3), `sFLC_FrameLC` (3), `sFLC_FrameSS2` (3), `sFLC_FrameSound` (3), `sFLC_FrameUncompressed` (3), `sFLC_Prefix` (3), `sFLC_Chunk` (2), `sFLC_FrameBlack` (1), `sMVOSANIMHeader` (1)
- **theocracy.real** (3): `cAnimBitmap` (1), `cAnimSkeleton` (1), `cData_AnimBitmap`

### `engine.net` — Движок MVOS: сеть (IPC, TCP/IP, IPX) (Prophecy: нет)
- **libmvos.so.0.9** (20): `cIPCOStream2Block` (16), `cIPCO_IPX` (15), `cIPCO_TCPIP` (15), `cIPCSystem_Linux` (14), `cIPXSocket_Linux` (11), `cPipe` (11), `cIPCServer_IPX` (9), `cIPCSession_IPX` (9), `cIPCServer_TCPIP` (8), `cIPCBrowser_IPX` (7), `cIPCO` (7), `cIPCSystem` (7), `cIPCBrowser_TCPIP` (5), `cIPCSession_TCPIP` (4), `cIPCServer` (3), `cIPCSession` (3), `cIPCBrowser` (2), `cIPXSocket` (2), `cIPCServer_IPX::cClientInfo` (1), `cIPXPacketHeader` (1)

### `engine.system` — Движок MVOS: система (память, процессы, потоки, таймеры, журнал) (Prophecy: частично)
- **libmvos.so.0.9** (31): `cApplication` (19), `cMemoryPipe` (16), `cDayTime` (10), `cMsgCenter` (9), `Log_SafeFile` (8), `cThread` (8), `cEventManager_Linux` (7), `cSemaphore` (7), `cMsgReceiver` (6), `cTask` (6), `cTimerSystem_Linux` (6), `cProcess` (5), `Log_File` (4), `cLinuxTimer` (4), `cEvent_Forwarder` (3), `cLibKeyboard` (3), `cLibMouse` (3), `cLibPointer` (3), `cLibVVC` (3), `cVTimer` (3), `Log` (2), `Log_Stdout` (2), `cLibrary` (2), `cMsgSender` (2), `cSyncSystem` (2), `cTimerSystem` (2), `cEvent` (1), `cEventManager` (1), `cEventMulti` (1), `cTask_` (1), `cThread_` (1)
- **theocracy.real** (7): `cApplication` (64), `cProcess` (5), `cDayTime` (1), `cMsgSender` (1), `cTask_` (1), `cMsgReceiver`, `cTask`

### `engine.console` — Движок MVOS: консоль разработчика (Prophecy: нет)
- **libmvos.so.0.9** (3): `cConsole` (21), `cVOConsole` (10), `cConsoleVO` (7)

### `engine.math` — Движок MVOS: геометрия и числа (tPoint, cRectangle, DOUBLE) (Prophecy: да)
- **libmvos.so.0.9** (5): `DOUBLE` (21), `cRandom` (11), `cDimension` (2), `cRectangle` (1), `tPoint<long>` (1)
- **theocracy.real** (2): `cDimension` (2), `tPoint<long>` (1)

### `engine.containers` — Движок MVOS: контейнеры (tNode, tList, cMemBlock) (Prophecy: да)
- **libmvos.so.0.9** (44): `cHNode` (15), `cMemBlock_` (14), `cNode` (11), `cHeap_Compatibility` (10), `cMemBlock` (10), `cMsgTypeNode` (10), `cList` (9), `cArray<char *>` (8), `cHList` (7), `cSystemMemory` (7), `cMemBlockPTR` (6), `cMsgRecNode` (6), `tHNode<cVObject>` (3), `tMemBlock<char>` (3), `cHeapBlock` (2), `tMemBlock<cColor>` (2), `tMemBlock<unsigned char>` (2), `tNode<cIPCSession_IPX>` (2), `tNode<cMemBlock>` (2), `tNode<cSoundChannel_SoftwareMix>` (2), `cHeap` (1), `tList<cDirent>` (1), `tList<cEnvClass>` (1), `tList<cEnvVar>` (1), `tList<cIPCSession_IPX>` (1), `tList<cLocaleEntry>` (1), `tList<cMemBlock>` (1), `tList<cMsgRecNode>` (1), `tList<cMsgTypeNode>` (1), `tList<cSharedData_AnimBitmap>` (1), `tList<cSharedData_Bitmap>` (1), `tList<cSoundChannel_SoftwareMix>` (1), `tList<cVTimer>` (1), `tNode<cDirent>` (1), `tNode<cEnvClass>` (1), `tNode<cEnvVar>` (1), `tNode<cFFilter>` (1), `tNode<cLocaleEntry>` (1), `tNode<cMsgRecNode>` (1), `tNode<cMsgTypeNode>` (1), `tNode<cSharedData_AnimBitmap>` (1), `tNode<cSharedData_Bitmap>` (1), `tNode<cSprite>` (1), `tNode<cVTimer>` (1)
- **theocracy.real** (12): `cNode` (50), `cArray<char *>` (4), `tHNode<cVObject>` (3), `tMemBlock<unsigned char>` (3), `tMemBlock<cColor>` (2), `tNode<cMemBlock>` (2), `tList<cDirent>` (1), `tList<cEnvClass>` (1), `tNode<cSprite>` (1), `cHNode`, `cMemBlock`, `cMemBlock_`

### `engine.plugin` — Драйверы MVOS (плагины libmvos_*_x: X11 видео, клавиатура, мышь) (Prophecy: нет)
- **libmvos_keyboard_x.so.0.9** (2): `cKeyboard` (8), `cKeyboard_X` (5)
- **libmvos_mouse_x.so.0.9** (2): `cMouse` (9), `cMouse_X` (8)
- **libmvos_pointer_x.so.0.9** (2): `cPointer` (6), `cPointer_X` (5)
- **libmvos_vvc_x.so.0.9** (7): `cVVC_Linux_X` (15), `cGD_X15` (8), `cGD_X16` (8), `cGD_X32` (8), `cGD_X8` (8), `cGD_X` (4), `cDimension` (1)

### `runtime` — Рантайм C++ (libgcc: type_info, исключения) (Prophecy: нет)
- **libmvos_vvc_x.so.0.9** (16): `type_info` (7), `__class_type_info` (4), `__si_type_info` (4), `__user_type_info` (4), `exception` (4), `bad_alloc` (3), `bad_cast` (3), `bad_exception` (3), `bad_typeid` (3), `__array_type_info` (2), `__attr_type_info` (2), `__builtin_type_info` (2), `__func_type_info` (2), `__pointer_type_info` (2), `__ptmd_type_info` (2), `__ptmf_type_info` (2)
- **theocracy.real** (16): `type_info` (7), `__class_type_info` (4), `__si_type_info` (4), `__user_type_info` (4), `exception` (4), `bad_alloc` (3), `bad_cast` (3), `bad_exception` (3), `bad_typeid` (3), `__array_type_info` (2), `__attr_type_info` (2), `__builtin_type_info` (2), `__func_type_info` (2), `__pointer_type_info` (2), `__ptmd_type_info` (2), `__ptmf_type_info` (2)

<!-- subsystems:end -->

## Форматы данных и загрузчики

Имя `FUN_xxxxxxxx` — функция без символа и без имени по RTTI/vtable (адрес в `theocracy.real`);
адреса `libmvos` — виртуальные адреса ELF (в Ghidra +0x10000). «Разбор» — функция, которая разбирает байты файла;
«вызов» — место, где игра называет файл и передаёт его загрузчику.

<!-- formats:begin -->
Расширений в `install/data/`: **20** (7193 файлов): `.txt` 4104, `.raw` 1454, `.spn` 854, `.idx` 196, `.wav` 140, `.sp0` 105, `.map` 81, `.drn` 60, `.man` 55, `.cfg` 44, `.anim` 37, `.dsc` 16, `.pic` 10, `.dat` 9, `.mft` 9, `.sp1` 9, `.sdb` 6, `(без расширения)` 2, `.ico` 1, `.pal` 1. Плюс вне data/: `.tsg` (сохранения), `.gamesettings`, `mvos.cfg`.

**Шифр.** `.txt`, `.cfg`, `.man`, `.dsc`, `.idx`, `.drn` — RSA4096: 7 байт заголовка, затем байт i XOR "theocracy sux"[i%13] XOR "mutant technology"[i%17] (cTextFile::ReadChar @00054d90); без заголовка — открытый текст (у 4473 из 4475 таких файлов в data/; открытые — `data/hero.cfg`, `data/mitem.cfg`, а также `mvos.cfg`). `.sdb` — ключ и текст XOR 0x2a (cLocaleDataBase::Read @0005f8b0). Колонка «шифр»: T — текстовый шифр RSA4096, X — XOR 0x2a, — нет.

| формат | файлов | шифр | роль | функция (раскодированное имя) | адрес | бинарник | файл в выгрузке | Prophecy | примечание |
|---|---|---|---|---|---|---|---|---|---|
| `.txt` | 4104 | T | разбор (общий) | `cTextFile::ReadLine(char *, int)` | 00055070 | libmvos.so.0.9 | `libmvos.so.0.9/cTextFile.c` | да | cTextFile::ReadLine — все текстовые файлы читаются построчно через cTextFile |
| `.txt` | 4104 | T | вызов: data/tdanim/tablejo*.txt | `FUN_080788d0` | 080788d0 | theocracy.real | `theocracy.real/cApplication.c` | да | таблицы анимации (открыты в Prophecy) |
| `.txt` | 4104 | T | вызов: data/selap.txt | `FUN_080b3e70` | 080b3e70 | theocracy.real | `theocracy.real/cApplication.c` | да | ini-формат через cEnvSystem::ProcIniFile |
| `.txt` | 4104 | T | вызов: tutorial%d.txt | `FUN_08145710` | 08145710 | theocracy.real | `theocracy.real/cApplication.c` | нет | туториал |
| `.txt` | 4104 | T | вызов: брифинги/скрипты сценариев | `FUN_08225a50` | 08225a50 | theocracy.real | `theocracy.real/iScenario.c` | частично | iScenario: Briefing/Tutorial scripting (Chronicles/туториал) |
| `.txt` | 4104 | T | разбор: тексты миссий data/mission/text/<язык>/*.txt | `cScrollTextVO::cScrollTextVO(?)` | 081f4090 | theocracy.real | `theocracy.real/cScrollTextVO.c` | да | cScrollTextVO::cScrollTextVO: cTextFile::CountLines + ReadLine по 0x3c; путь — из .sdb (ключи missionNN_text_s0/e0/f0, missionNN_info) |
| `.txt` | 4104 | T | вызов: окно текста миссии | `FUN_0820e7f0` | 0820e7f0 | theocracy.real | `theocracy.real/_other/08200000-0820ffff.c` | да | FUN_0820e7f0 создаёт cVOMissionInfo со строкой-путём (вызов из cScenarioCampaign::vslot1 — заставка Prophecy, mission00_text_s0 = misi000s.txt) |
| `.txt` | 4104 | T | разбор: справка data/help/texts/<язык>/*.txt | `FUN_08133b70` | 08133b70 | theocracy.real | `theocracy.real/_other/08130000-0813ffff.c` | частично | FUN_08133b70: cTextFile построчно (до 0x1fff) → cTextEntry; вызов из FUN_08131400 (help.txt) |
| `.txt` | 4104 | T | вызов: справка по разделу | `FUN_08137af0` | 08137af0 | theocracy.real | `theocracy.real/_other/08130000-0813ffff.c` | частично | FUN_08137af0: читает data/help/config/<раздел>.cfg, каждая строка — ключ и имя текста; путь = help_text_base_dir (.sdb) + имя; вызов из cVOTopicFrame::Notify |
| `.txt` | 4104 | T | вызов: data/rd/rd.txt | `cRDFrameCounter::cRDFrameCounter(?)` | 08063600 | theocracy.real | `theocracy.real/cRDFrameCounter.c` | нет | демо (cRDFrameCounter), открыт в Prophecy при старте ❓ |
| `.raw` | 1454 | — | разбор (картинка) | `cData_Bitmap::Load(void)` | 0004d070 | libmvos.so.0.9 | `libmvos.so.0.9/cData_Bitmap.c` | да | cData_Bitmap: заголовок sRawPicHeader + пиксели; вызывается cData_Bitmap::cData_Bitmap(имя) ~1360 мест |
| `.raw` | 1454 | — | разбор (палитра) | `cData_Palette::Load(void)` | 0004d810 | libmvos.so.0.9 | `libmvos.so.0.9/cData_Palette.c` | да | cData_Palette::Load — часть .raw — палитры (43 места) |
| `.raw` | 1454 | — | вызов (кэш) | `cSharedData_Bitmap::Create(char const *)` | 00050280 | libmvos.so.0.9 | `libmvos.so.0.9/cSharedData_Bitmap.c` | да | cSharedData_Bitmap::Create — общий кэш битмапов |
| `.spn` | 854 | — | разбор | `cData_AnimBitmap::Load(void)` | 0004e280 | libmvos.so.0.9 | `libmvos.so.0.9/cData_AnimBitmap.c` | да | cData_AnimBitmap::Load: выбирает разбор по сигнатуре (MVOSANIM, mhwanh, SPR\0, SPR1, SPR2, TER1, SPR3, SPN); все 854 .spn — «SPN» → LoadMP |
| `.spn` | 854 | — | разбор (SPN) | `cData_AnimBitmap::LoadMP(unsigned char *, unsigned long)` | 0004eac0 | libmvos.so.0.9 | `libmvos.so.0.9/cData_AnimBitmap.c` | да | cData_AnimBitmap::LoadMP: чанки 0xC1B0 (весь файл) / 0xC2B0 (кадры) / 0xC2B2 (палитры) |
| `.idx` | 196 | T | разбор | `FUN_0814ba70` | 0814ba70 | theocracy.real | `theocracy.real/_other/08140000-0814ffff.c` | да | загрузчик анимаций юнитов: пара .spn + .idx (cTextFile построчно, sscanf "%d"), 169 вызовов |
| `.wav` | 140 | — | разбор | `cData_Sample::Load(void)` | 000506d0 | libmvos.so.0.9 | `libmvos.so.0.9/cData_Sample.c` | да | cData_Sample::Load (RIFF/WAVE, sRiff) |
| `.sp0` | 105 | — | разбор | `cData_AnimBitmap::Load(void)` | 0004e280 | libmvos.so.0.9 | `libmvos.so.0.9/cData_AnimBitmap.c` | да | тот же cData_AnimBitmap::Load; в data/ 98 файлов «SPR\0» и 7 «SPR3» |
| `.sp0` | 105 | — | разбор кадра | `LastChance_SPR0::MakeAnimBitmap(cAnimBitmap &, unsigned long)` | 0004d9d0 | libmvos.so.0.9 | `libmvos.so.0.9/LastChance_SPR0.c` | да | LastChance_SPR0::MakeAnimBitmap — кадры «SPR\0» (LastChance_SPR0::Filter @ 00096980 сверяет 4 байта) |
| `.sp0` | 105 | — | разбор кадра (SPR3) | `sSPR1::MakeAnimBitmap3(cAnimBitmap &, unsigned long)` | 0004de90 | libmvos.so.0.9 | `libmvos.so.0.9/sSPR1.c` | да | sSPR1::MakeAnimBitmap3 (+ sSPR1::MakePalette) — 7 файлов .sp0 и 1 .sp1 |
| `.map` | 81 | — | вызов: карта провинции | `cProvince::vslot1()` | 081c81d0 | theocracy.real | `theocracy.real/cProvince.c` | да | cProvince::vslot1 (переход в «real mode») вызывает разбор .map (FUN_08077ad0) и .anim (FUN_0814e3d0); путь — поле провинции |
| `.map` | 81 | — | разбор: заголовок и объекты | `FUN_081d6a90` | 081d6a90 | theocracy.real | `theocracy.real/cProvince.c` | да | FUN_081d6a90 (строки «cProvince::LoadFull»): сигнатура «MP3»/«MP4»; таблица объектов по смещению из +0x10 (записи 0x11 байт), люди по смещению из +0x0c (записи 10 байт) |
| `.map` | 81 | — | разбор: сетка карты | `FUN_08077ad0` | 08077ad0 | theocracy.real | `theocracy.real/cProvince.c` | да | FUN_08077ad0 (строки «cMap::SetupMap»): та же сигнатура MP<версия>, поддержаны 0.3–0.4 |
| `.map` | 81 | — | вызов: карты сетевой игры | `FUN_082bcb30` | 082bcb30 | theocracy.real | `theocracy.real/_other/082b0000-082bffff.c` | нет | data/map/netgame/N.map (мультиплеер) |
| `.drn` | 60 | T | вызов | `FUN_082bcb30` | 082bcb30 | theocracy.real | `theocracy.real/_other/082b0000-082bffff.c` | нет | data/map/netgame/<язык>/N.drn — описание сетевой карты (мультиплеер) |
| `.drn` | 60 | T | вызов | `cMapSelectorItem::cMapSelectorItem(?)` | 082c10a0 | theocracy.real | `theocracy.real/cMapSelectorItem.c` | нет | cMapSelectorItem (выбор карты сетевой игры) |
| `.man` | 55 | T | вызов: data/mission/mancfg/misiNNN.man | `cMission_Scroll::vslot5()` | 08219100 | theocracy.real | `theocracy.real/cMission_Scroll.c` | да | cMission_Scroll (миссия Prophecy) читает отряд из .man через cTextFile; так же cMission_Vampire, cMission_TwoRings, cMission_TheWall, cMission_Josda |
| `.man` | 55 | T | разбор | `FUN_08214ac0` | 08214ac0 | theocracy.real | `theocracy.real/_other/08210000-0821ffff.c` | да | FUN_08214ac0 «Reading mission config file»: строки по 5 чисел через strtok; расстановка — FUN_082144c0 («Add man[ TYPE:%d TRIBE:%d ]») |
| `.man` | 55 | T | вызов: data/scenario/scnN/mancfg/*.man | `cMission_S1_0::vslot3()` | 0822a0f0 | theocracy.real | `theocracy.real/cMission_S1_0.c` | нет | cMission_S1_0 и др. (Chronicles) |
| `.cfg` | 44 | T | разбор mvos.cfg | `cEnvSystem::ProcIniFile(char const *, unsigned long)` | 00052dd0 | libmvos.so.0.9 | `libmvos.so.0.9/cEnvSystem.c` | да | cEnvSystem::ProcIniFile — ini-формат |
| `.cfg` | 44 | T | вызов: mvos.cfg, /etc/mvos.cfg | `FUN_00094640` | 00094640 | libmvos.so.0.9 | `libmvos.so.0.9/_other/00090000-0009ffff.c` | да | чтение конфигурации движка |
| `.cfg` | 44 | T | вызов: data/menu/menu.cfg | `FUN_0812e980` | 0812e980 | theocracy.real | `theocracy.real/cApplication.c` | да | меню (cTextFile) |
| `.cfg` | 44 | T | вызов: data/help/config/pmenu.cfg | `FUN_08134240` | 08134240 | theocracy.real | `theocracy.real/cVOPrimaryMenu.c` | частично | справка главного меню |
| `.cfg` | 44 | T | вызов: data/help/config/*.cfg | `FUN_081331e0` | 081331e0 | theocracy.real | `theocracy.real/cVOMainFrame.c` | частично | справка (cVOMainFrame) |
| `.cfg` | 44 | T | вызов: data/hero.cfg, data/mitem.cfg | `FUN_081fb5b0` | 081fb5b0 | theocracy.real | `theocracy.real/_other/081f0000-081fffff.c` | нет | герои и магические предметы (cTextFile, файлы открытые, без RSA4096); FUN_081fb5b0 — сборка пустого мира, вызывается из FUN_081f99b0 только при флаге realm+0x5b4 = 0; при загрузке init.dat/.tsg идёт ветка FUN_081fb170 — в Prophecy герои и предметы уже в init.dat. ✅ strace эталона: hero.cfg и mitem.cfg в Prophecy не открываются (0-oracle/out/prophecy-files.txt), realm.raw — открывается |
| `.anim` | 37 | — | разбор | `FUN_0814e3d0` | 0814e3d0 | theocracy.real | `theocracy.real/cProvince.c` | да | анимации карты провинции mapNN.anim (вызов из cProvince::vslot1) |
| `.dsc` | 16 | T | разбор: data/descr/tribe/tribe%d.dsc | `FUN_08050610` | 08050610 | theocracy.real | `theocracy.real/_other/08050000-0805ffff.c` | да | параметры ИИ державы: 27 чисел (cEmpireAI::Load по строке Fatal; cCasteCounter) |
| `.dsc` | 16 | T | вызов: data/descr/forms/tribe%d.dsc | `tMemBlock<cBattleItem>::tMemBlock(?)` | 080610e0 | theocracy.real | `theocracy.real/tMemBlock_cBattleItem.c` | да | вызов: на деле конструктор cBattleAIInit (имя tMemBlock<cBattleItem>::tMemBlock ложное), sprintf пути → FUN_08054bb0 |
| `.dsc` | 16 | T | разбор: data/descr/forms/tribe%d.dsc | `FUN_08054bb0` | 08054bb0 | theocracy.real | `theocracy.real/tMemBlock_cBattleItem.c` | да | cBattleFormations::cBattleFormations (по строкам Fatal): блоки «>номер» формаций, cTextFile |
| `.pic` | 10 | — | вызов | `FUN_082bcb30` | 082bcb30 | theocracy.real | `theocracy.real/_other/082b0000-082bffff.c` | нет | data/map/netgame/N.pic — превью сетевой карты: имя .map с заменой расширения на «pic», читается cData_Bitmap (формат mhwanh) |
| `.dat` | 9 | — | запись: <кампания>/init.dat | `cRealmShell::ProcessCommand(int, char **)` | 081f3410 | theocracy.real | `theocracy.real/cRealmShell.c` | да | команда консоли Realm (редактор): sprintf "%s/init.dat" → FUN_081a0a10 (запись сохранения) |
| `.dat` | 9 | — | вызов: путь init.dat | `FUN_0817ad60` | 0817ad60 | theocracy.real | `theocracy.real/cApplication.c` | да | FUN_0817ad60: путь сценария + "/init.dat" (сценарий 0 — data/campaign) |
| `.dat` | 9 | — | разбор: init.dat = формат сохранения | `FUN_081a07f0` | 081a07f0 | theocracy.real | `theocracy.real/cApplication.c` | да | тот же загрузчик, что .tsg («theosg42» по смещению 0x40); вызов из FUN_081457e0 (сценарий 0 = Prophecy) и FUN_08145550 |
| `.mft` | 9 | — | разбор | `cData_Font::Load(void)` | 00057640 | libmvos.so.0.9 | `libmvos.so.0.9/cData_Font.c` | да | cData_Font::Load (шрифт MFT) |
| `.sp1` | 9 | — | разбор | `cData_AnimBitmap::Load(void)` | 0004e280 | libmvos.so.0.9 | `libmvos.so.0.9/cData_AnimBitmap.c` | да | тот же cData_AnimBitmap::Load; в data/ 5 «SPN», 2 «SPR1», 1 «SPR2», 1 «SPR3» |
| `.sp1` | 9 | — | разбор кадра (SPR1) | `sSPR1::MakeAnimBitmap(cAnimBitmap &, unsigned long)` | 0004dc90 | libmvos.so.0.9 | `libmvos.so.0.9/sSPR1.c` | да | sSPR1::MakeAnimBitmap |
| `.sp1` | 9 | — | разбор кадра (SPR2) | `sSPR1::MakeAnimBitmap2(cAnimBitmap &, unsigned long)` | 0004dd90 | libmvos.so.0.9 | `libmvos.so.0.9/sSPR1.c` | да | sSPR1::MakeAnimBitmap2 |
| `.sdb` | 6 | X | разбор | `cLocaleDataBase::Load(char const *, bool)` | 0005f720 | libmvos.so.0.9 | `libmvos.so.0.9/cLocaleDataBase.c` | да | cLocaleDataBase::Load (+ Read 0005f8b0): строки локализации |
| `.sdb` | 6 | X | вызов | `FUN_08144be0` | 08144be0 | theocracy.real | `theocracy.real/cApplication.c` | да | data/locale/<язык>.sdb |
| `(без расширения)` | 2 | — | нет загрузчика | `—` | — | — | — | нет | data/anim/Green, data/8/anim/Green (5 байт): в коде не упоминается |
| `.ico` | 1 | — | нет загрузчика | `—` | — | — | — | нет | theocracy.ico — значок Windows-версии, Linux-код не читает |
| `.pal` | 1 | — | нет загрузчика | `—` | — | — | — | нет | data/teamh/thfont.pal: в коде не упоминается (строк ".pal"/"thfont" нет) — не используется |
| `.fli` | 0 | — | разбор | `PlayFLCFile(char *, cGD &, tPoint<long> const &, int)` | 00056210 | libmvos.so.0.9 | `libmvos.so.0.9/cFLCAnimPlayer.c` | нет | PlayFLCFile / cFLCAnimPlayer: data/8/anim/intro.fli, epitesz.fli (на диске их нет) |
| `.gamesettings` | 0 | — | запись | `FUN_0817b230` | 0817b230 | theocracy.real | `theocracy.real/_other/08170000-0817ffff.c` | да | настройки (из cOptionsPanel) |
| `.gamesettings` | 0 | — | чтение | `FUN_0817b410` | 0817b410 | theocracy.real | `theocracy.real/_other/08170000-0817ffff.c` | да | "Loading GameSetings" |
| `.tsg` | 0 | — | запись | `FUN_081a0a10` | 081a0a10 | theocracy.real | `theocracy.real/_other/081a0000-081affff.c` | да | "Saving Game"/"Saving OK": save/saveNN.tsg, save/as_save.tsg |
| `.tsg` | 0 | — | чтение | `FUN_081a07f0` | 081a07f0 | theocracy.real | `theocracy.real/cApplication.c` | да | "Loading Game"/"Loading OK" |
| `.tsg` | 0 | — | вызов: выбор слота | `FUN_0819ea00` | 0819ea00 | theocracy.real | `theocracy.real/cVOLoadSaveReq.c` | да | cVOLoadSaveReq: save/save%02d.tsg |
<!-- formats:end -->

## Структура форматов (что видно из загрузчиков)

Вход этапа 2. 📖 — по коду загрузчика (адреса — в таблице выше), плюс сверка сигнатур с файлами в `install/data/`.

- **Шифрование текстов** 📖: почти все текстовые файлы данных (4473 из `.txt/.cfg/.man/.dsc/.idx/.drn`) начинаются с
  `RSA4096` (7 байт); дальше байт *i* (от 0 после заголовка) = `c ^ "theocracy sux"[i%13] ^ "mutant technology"[i%17]`
  (`cTextFile::OpenR` @ 00054f70 проверяет `cTextFile::ID`, `cTextFile::ReadChar` @ 00054d90 расшифровывает, `SeekB` @ 00054e40
  сбрасывает индексы по позиции). Без заголовка файл читается как есть (`mvos.cfg`, `data/hero.cfg`, `data/mitem.cfg`). Шифр по форматам — колонка «шифр» в таблице выше. Комментарии внутри — по-венгерски, `#`.
- `.txt`, `.cfg`, `.man`, `.dsc`, `.idx`, `.drn` 📖: после расшифровки — строки текста, читаются `cTextFile::ReadLine`. Разбор у каждого свой:
  `selap.txt`, `mvos.cfg` — ini (`[секция]`, `КЛЮЧ=значение`, `cEnvSystem::ProcIniFile`); `.idx` — строки «кадр флаг» (`sscanf "%d"`);
  `tdanim/*.txt` — «`N [ a - b ]`»; `.man` — строки по 5 чисел (`FUN_08214ac0`; среди них тип и племя человека, остальное ❓); `descr/forms/*.dsc` — блоки `>номер_формации`;
  `descr/tribe/*.dsc` — числа по разделам (столица, веса каст армии…); `help/config/*.cfg` — «ключ имя_файла»; `.drn` — название и описание сетевой карты.
- `.sdb` 📖: u32 число записей; запись = u8 длина ключа, ключ, байт 0, u32 длина текста, текст; ключ и текст XOR `0x2a`
  (`cLocaleDataBase::Read` @ 0005f8b0). Часть значений — пути к файлам (`mission00_text_s0` → `data/mission/text/english/misi000s.txt`).
- `.raw`, `.pic`, `.pal` (одинаковый заголовок) 📖: сигнатура `mhwanh` + `00 04`; ширина u16 BE @8, высота u16 BE @10, число цветов u16 BE @12;
  заголовок 0x20 байт, затем палитра цвета×3 (RGB), затем пиксели: байт-индекс, если цветов ≠ 0, иначе RGB24 → RGB565 (`cData_Bitmap::Load` @ 0004d070).
- `.spn`, `.sp0`, `.sp1` 📖: `cData_AnimBitmap::Load` @ 0004e280 выбирает разбор по сигнатуре: `MVOSANIM`, `mhwanh` (один кадр), `SPR\0`
  (`LastChance_SPR0`), `SPR1`/`SPR2`/`SPR3` (`sSPR1::MakeAnimBitmap/2/3`), `TER1` (в data/ не встречается), `SPN` → `LoadMP`.
  `SPN`: чанки u16 `0xC1B0` (u32 длина = длина файла), `0xC2B0` (кадры: число u32, на кадр 9 байт заголовка), `0xC2B2` (палитры) — `cData_AnimBitmap::LoadMP` @ 0004eac0.
- `.mft` 📖: `MVOSFONT`, версия u32 (1 — одна палитра, 2 — несколько; больше — Fatal), с 0x10 — 256 × (ширина u16, высота u16, смещение u32),
  блок пикселей с 0x80c копируется целиком (`cData_Font::Load` @ 00057640).
- `.wav` 📖: RIFF/WAVE PCM (`cData_Sample::Load` @ 000506d0); в data/ — 22050 Гц, 16 бит (заголовок `sounds/ambient/erdo.wav`).
- `.map` 📖: сигнатура `MP3`/`MP4` + 0 (поддержаны версии 0.3–0.4); в v4 по смещению из поля +0x10 — u32 число и записи объектов по 0x11 байт
  (тип u16 …), по смещению из +0x0c — записи людей по 10 байт (`FUN_081d6a90`, `FUN_08077ad0`).
- `.anim` 📖: u32 (не разобрано), u32 число записей, далее записи `cMapAnim::cMapAnim(cStream)` с путём к `.spn` (`FUN_0814e3d0`).
- `.tsg` и `init.dat` 📖: 0x40 байт имени позиции (в `init.dat` — мусор), 8 байт `theosg42`, далее сериализация объектов игры с именами классов
  (`FUN_081a07f0` → `FUN_0817b610`; запись — `FUN_081a0a10`). Стартовая партия Prophecy — это «сохранение» `data/campaign/init.dat`.
- `.gamesettings` 📖: двоичные поля через `cFile::Read/Write` (6 полей, `FUN_0817b410` / `FUN_0817b230`).
- `.fli` 📖: FLC (`sFLC_*`), на диске файлов нет.

## Подсистема → где описана

Описание игры — `out/game/`. Подсистемы движка, контейнеры, сеть, демо и рантайм описаны здесь же, коротко.

| подсистема | где описана |
|---|---|
| `game.flow` | `game/flow.md` |
| `game.realm` | `game/flow.md`, `game/time.md`, `game/economy.md` |
| `game.province` | `game/flow.md`, `game/time.md`, `game/economy.md` |
| `game.units` | `game/units.md` |
| `game.buildings` | `game/buildings.md` |
| `game.magic` | `game/magic.md` |
| `game.combat` | `game/combat.md` |
| `game.ai` | `game/ai.md` |
| `game.diplomacy` | `game/diplomacy-missions.md` |
| `game.missions` | `game/diplomacy-missions.md` |
| `game.menu`, `game.saves` | `game/flow.md` (меню → старт, сохранение и загрузка); форматы `.tsg`, `.gamesettings` — выше |
| `game.ui`, `game.gfx`, `game.sound`, `game.text` | ниже (коротко) |
| `engine.system` | `game/time.md` (таймер, главный цикл); ниже |
| `game.containers`, `engine.*`, `game.net`, `game.demo`, `runtime` | ниже |

- `game.ui` 📖 — общие элементы интерфейса игры поверх `engine.gui` (наследники `cVObject`): боковая панель (`cVOSidePanel`),
  числа и ползунки (`cVOGadgetNumber`, `cVOSlider`), окна с прокруткой, кнопки Ok/Cancel/Yes/No, счётчики драгоценностей. Переносится по классам вместе с
  панелями подсистем (панели юнитов, зданий, дипломатии лежат в своих подсистемах).
- `game.gfx` 📖 — отрисовка игры: спрайты людей с перекраской по племени (`cChangeColor`, `cSprMan`), анимации (`cAnimPlayer`,
  звуковые метки `cSndNot`), палитры-эффекты (`cPaletteShade`, `cPaletteShiftRGB`), облачка реплик (`cDialogCloud`). Опирается на `engine.gfx`.
- `game.sound` 📖 — музыка с CD (`cCDPlayer`: дорожка меню 3, Realm 8, провинции 2/5 ✅ по журналу эталона, `0-oracle/out/prophecy.md`),
  запрос диска (`cVOCDRequester*`). В порте — файлы музыки вместо CD-дорожек.
- `game.text` 📖 — локализация (`cLocaleEntry` → ключи `.sdb`, в том числе пути к файлам), обёртка и вывод текста (`cVOTextWrapper`,
  `cTextBox`), прокручиваемые тексты миссий и заставки (`cScrollTextVO`), справка (`cVOMainFrame`, `cVOTopicFrame`, `cState`;
  `data/help/`), бегущие подсказки (`cVOHelpBar`).

- `game.containers`, `engine.containers` 📖 — экземпляры шаблонов `tNode<T>`, `tList<T>`, `cCollection<T>`, `cAsRay<T>`, `tMemBlock<T>`:
  интрузивные списки и массивы движка. В порт не переносятся как код — заменяются массивами/`Map` TS; важны только там, где
  определяют порядок обхода (он влияет на сохранения и детерминизм).
- `engine.gfx` 📖 — `cGD_*` (отрисовка в буфер 8/15/16/24/32 бит), палитры, битмапы, спрайты, шрифты. Порт: Canvas 2D/WebGL;
  нужны загрузчики форматов (выше) и правила смешивания (`LFB16_*Add/Sub/Alfa`).
- `engine.gui` 📖 — дерево окон `cVObject`/`cMasterVO`, сообщения `sVOMessage`, `cIntuition` (раздача ввода), `cScreen`, `cShell`.
  Порт: своё дерево виджетов поверх Canvas; логику панелей игры (`game.ui`) переносить по классам.
- `engine.sound` 📖 — программный микшер (`cSoundChannel_SoftwareMix`, `cMixer`), карта OSS, CD-audio (`cCD_Linux`). Порт: WebAudio, музыка — файлы вместо CD.
- `engine.input` 📖 — клавиатура/мышь/указатель через плагины. Порт: события браузера.
- `engine.files` 📖 — `cFile`, `cTextFile` (шифрование выше), `cLocaleDataBase` (.sdb), `cEnvSystem` (ini/mvos.cfg). Порт: загрузчики на TS (этап 2).
- `engine.anim` 📖 — `cData_AnimBitmap` (спрайты, нужно), FLC и MPEG-ролики (`libsmpeg`) — по желанию, ролики можно играть `<video>`.
- `engine.system` 📖 — приложение, потоки, семафоры, таймеры (`cTimerSystem_Linux`, `cLinuxTimer`), журнал, `cMsgCenter` (рассылка сообщений).
  Порт: таймер и главный цикл — `requestAnimationFrame`/таймер JS (см. `game/time.md`); потоки и процессы не нужны.
- `engine.math` 📖 — `DOUBLE`, `cRandom` (генератор `RandomServer` — нужен точный, если сверять с эталоном по шагам), точки, прямоугольники.
- `engine.console` 📖 — консоль разработчика (`cConsole`, `cVOConsole`). В порт — по желанию, полезна для сверки (`0-oracle/out/console.md`).
- `engine.net`, `game.net` 📖 — IPX/TCP/IP, лобби, чат, выбор карты. Только мультиплеер — в порт не входят.
- `engine.plugin` 📖 — драйверы X11. Заменяются браузером.
- `game.demo` 📖 — RollingDemo (`cRDFrameCounter`, `data/rd/rd.txt`), титры, профайлер. Не нужно.
- `runtime` 📖 — RTTI и исключения libgcc. Не переносится.

## Слабые места выгрузки (известно, не исправлено)
- Привязка функций без символов к классам: «имя» (по RTTI/vtable/vptr) надёжна; «соседи» (функция между двумя методами
  одного класса) и «вызовы» (все вызывающие — из одного класса) — эвристики, ошибаются. Счётчики — в `names-report.md`
  (вызовы 646, соседи 1477).
- Поэтому раздуты «классы»-сборники: `cApplication` в `theocracy.real` (64 функции — в основном свободные функции игры:
  загрузка сценариев, сохранения, меню), `cProvince` (405; сюда попали и `cMap::SetupMap` @ 08077ad0, и разбор `.anim`).
  Имена в строках `Fatal(...)` («cProvince::LoadFull», «cMap::SetupMap», «cBattleFormations::…») точнее привязки.
- `C::C(?)` — «конструктор» по записи vptr в `*this`; бывает ложным: функция пишет vptr во вложенный объект
  (`tMemBlock<cBattleItem>::tMemBlock(?)` @ 080610e0 на деле — конструктор `cBattleAIInit` боевого ИИ, он же зовёт разбор
  `descr/forms/tribe%d.dsc` `FUN_08054bb0` (`cBattleFormations`)).
- **Привязка «вызовы» ошибалась на объекте Realm**: конструктор `cVOTime` (`FUN_081ae4d0`) и загрузка/сохранение/конструктор
  Realm (`FUN_081fba80`, `FUN_081fb920`, `FUN_081fc270`, `FUN_081fc4b0`) попадали в `iScenario.c`, потому что их зовёт только
  `iScenario::vslot2/3`. Исправлено точечно (`CLASS_OVERRIDE` в `src/layout.py`, класс-источник «вручную», причина — в шапке
  функции): теперь `cVOTime.c` и `cRealm.c` (Realm — это `cRealm`, vptr `08396ad8` по +0x1f3b0). Остальные 532 привязки «вызовы»
  не перепроверялись — так же могут тянуть служебные функции объекта к его единственному вызывающему.
- **Имена по слоту базового класса бывают ложными.** Если у стрипнутого класса метод назван по слоту базы из libmvos,
  смысл может не совпасть: в `FUN_081fb920` (сохранение Realm) вызовы с потоком вторым аргументом названы
  `cCollection<…>::~cCollection`, `cSpellStat::~cSpellStat`, `cMsgString::~cMsgString` — на деле это их методы записи в поток.
  Причина: слот 0 vtable считается деструктором (так у классов libmvos), а у `cSaveObj` и наследников виртуального деструктора
  нет — слот 0 = «записать в поток», слот 1 = «прочитать» (vtable `cSaveObj` @ 0830edcc: `[0]` 082c8d90, `[1]` 08073f30).
  Признак: «деструктор» с аргументом-потоком и результатом-флагом. Имя по слоту проверять по телу функции.
- **`cWorker`** — общая база рабочих, раба, погонщика, мастера ягуаров и **всех жрецов** `cMan_JudasPriest…5` (`classes.tsv`,
  колонка base); подсистема `game.units`, жрецы описаны в `game/magic.md`. `cTown` (база `cCross`) — `game.realm`.
- Стрипнутые виртуальные методы названы по слоту (`C::vslotN()`), если у базового класса из libmvos нет имени.
- Функция `08100180` стабильно роняет декомпилятор Ghidra (в выгрузке — `DECOMPILE FAILED`).
- Подсистемы — по правилам имён (`src/subsystems.py`), проверка «нет класса без подсистемы» — в `layout.py` (печатает
  `without subsystem: 0`) и в `out/coverage`. Остальные классы отнесены по имени и могут быть неточны в мелочах.
- **Правки куска B2** (по коду, `GAME_EXPLICIT` в `src/subsystems.py`, у каждого — причина): `cTown` → realm (база `cCross`);
  `cState`, `cVOMainFrame` → text (справка); `cScrollTextVO` → text (тексты миссий и заставки Prophecy, не демо);
  `cGetError`, `cManaSlider` → net; `cEnterPosition`, `cLeavePosition` → province (были в net); `cRocket`, `cDragonBall`,
  `cDragonSplash`, `cAnimUFO` → combat; `cAIPricesPanel` → province (UI); `cStopper`, `cStopperNode` → demo (профайлер);
  `cCheckPoint` → ai; `cSndNot` → gfx; `cDipJewelBox` → diplomacy; `cVOJewel`, `cVOJewelAmount` → ui; `cAsylum` → units;
  `cMagicPosition`, `cWallDestruct` → missions; команды отрядов Realm `cUnitCMD`, `cUnitCMDLast`, `cUCMD*` → realm (создают их
  ИИ державы, таймеры миссий и `cUCMDEnter`; хранятся в `cRealmUnit`). Сменились и шапки vtable в выгрузке (`+0x…` = `8+4N`) — поэтому изменился манифест.
- ИИ, племя и формации в основном — классы **без RTTI** (`cEmpireAI`, `cBattleAI`, `cTribe`, `cBattleFormations`, `cCasteCounter`;
  имена — из строк `Fatal`), в `classes.tsv` их нет; их функции разнесены эвристикой по `cApplication`, `cProvince`, `_other/`.
