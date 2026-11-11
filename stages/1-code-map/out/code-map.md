# Карта кода Theocracy — ЧЕРНОВИК

> **ЧЕРНОВИК (кусок A этапа 1).** Классы и подсистемы получены автоматически (RTTI, vtable, имена),
> отнесение к подсистемам — по правилам `src/subsystems.py`; описание механик — в куске B (`out/game/`).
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

**Бинарники.** `theocracy.real` — игра (i386, egcs 1.1, символы удалены; 8392 функции; имена восстановлены по RTTI,
vtable и записи vptr — см. `names-report.md`). `libmvos.so.0.9` — движок MVOS (символы на месте, 2027 функций).
Плагины `libmvos_{vvc,keyboard,mouse,pointer}_x.so` — драйверы X11, в порт не идут.

**Как читать псевдокод.** Объект хранит vptr, указывающий на запись [2] vtable (после смещения и `__tf`);
вызов `(**(code **)(*(int *)(p + N) + K))(…)` — это слот `K/4` vtable класса, у которого vptr лежит по смещению `N`.
Таблица слотов — в шапке файла класса. Имена `C::vslotN()` — виртуальный метод без известного имени;
`C::C(?)` — конструктор, найденный по записи vptr в `*this` (📖, может оказаться невиртуальным деструктором).

## Режимы игры (важно для границ порта)
- **Prophecy = «кампания» в коде.** Кнопка Prophecy даёт в журнале `Initializing Campaign Game` (✅ этап 0);
  класс режима — `cScenarioCampaign`, данные — `data/campaign/` (`init.dat`, `map/realm/mapNN.map|.anim`) ✅ (файлы открыты в эталоне).
- **Chronicles = сценарии 1–8**: `cScenario_1…8`, `cMissionHandler_S1…S8`, `cMission_S*`, `cMissionTimer_S*`,
  данные `data/scenario/scnN/` 📖. В порт не входят.
- **Миссии без номера сценария** (`cMission_Scroll`, `cMission_Vampire`, `cMission_TwoRings`, `cMission_TheWall`,
  `cMission_Josda`, `cMission_Dragon`, …, данные `data/mission/`) — похоже, задания внутри Prophecy:
  в эталоне Prophecy открыт `data/mission/text/english/misi000s.txt` ✅. Нужны порту ❓ (разобрать в куске B).
- **Туториал** (`tutorial%d.txt`, `iScenario` «Playing Tutorial») и **мультиплеер** (`cNet*`, `cChat*`, `data/map/netgame/`) — не нужны.

## Подсистемы

<!-- subsystems:begin -->
| подсистема | что это | Prophecy | классов | методов | форматы | заметка |
|---|---|---|---|---|---|---|
| `game.flow` | Ход игры, режимы, оболочки (shell) | **да** | 6 | 34 | .dat | главный цикл игры, Realm/Province shell, кампания Prophecy (cScenarioCampaign) |
| `game.realm` | Королевство (Realm): провинции, дороги, время | **да** | 16 | 560 | .map | стратегическая карта |
| `game.province` | Провинция: карта, поиск пути, тактика | **да** | 32 | 176 | — | экран провинции в реальном времени |
| `game.units` | Юниты и их команды | **да** | 90 | 1663 | — | cMan_*, команды cUCMD*, работа cJob |
| `game.buildings` | Здания | **да** | 162 | 1334 | — | cBld_* (здание) и cBldReg_* (регистрация типа здания) |
| `game.magic` | Магия и магические предметы | **да** | 102 | 763 | — | 5 сфер (Moon/Nature/Soul/Stars/Sun) + cMI_* |
| `game.combat` | Бой: снаряды, битвы | **да** | 9 | 75 | — |  |
| `game.ai` | ИИ | **да** | 12 | 111 | — | cAI*, враги |
| `game.diplomacy` | Дипломатия, торговля, сообщения | **да** | 28 | 191 | — |  |
| `game.missions` | Миссии и сценарии (Chronicles) | **частично** | 69 | 635 | .man | cMission_S*/cScenario_N/cMissionHandler_S* — кампания Chronicles (не нужна); базовые cMission/cMissionTimer/iScenario и несюжетные миссии могут использоваться в Prophecy (❓ разобрать в куске B) |
| `game.ui` | Интерфейс игры (панели, окна, кнопки) | **да** | 45 | 264 | — | наследники cVObject из движка |
| `game.menu` | Главное меню, загрузка/сохранение, настройки | **частично** | 8 | 42 | — | нужны Prophecy/Load/сохранения; туториал, Chronicles, мультиплеер — нет |
| `game.saves` | Сохранения и настройки | **да** | 3 | 21 | — | .tsg, .gamesettings |
| `game.sound` | Звук и музыка игры (CD-audio) | **да** | 5 | 34 | — |  |
| `game.gfx` | Графика игры: спрайты, анимации, палитры | **да** | 10 | 67 | — |  |
| `game.net` | Мультиплеер (игра) | **нет** | 18 | 172 | .drn | сетевая игра, чат, список серверов |
| `game.demo` | Титры, демо, профайлер, отладка | **нет** | 6 | 54 | .txt | RollingDemo, титры, cProfiler |
| `game.text` | Тексты и локализация игры | **да** | 24 | 123 | .txt |  |
| `game.containers` | Шаблоны контейнеров (экземпляры в игре) | **да** | 53 | 185 | .dsc | tNode<…>, cCollection<…>, cAsRay<…> |
| `engine.gfx` | Движок MVOS: графика (cGD, битмапы, палитры, видео) | **да** | 42 | 585 | .mft, .raw, .sp0, .spn | заменяется Canvas/WebGL |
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
- **theocracy.real** (6): `cProvinceShell` (12), `cScenarioCampaign` (8), `cRealmShell` (6), `cState` (4), `cWorldData_Bitmap` (3), `cGameCallbackObject` (1)

### `game.realm` — Королевство (Realm): провинции, дороги, время (Prophecy: да)
- **theocracy.real** (16): `cProvince` (405), `cBigMap` (25), `cRealmUnit` (24), `cTomyTime` (20), `cRealRadarVO` (15), `cRealmMenu` (13), `cVOProvince` (11), `cCross` (10), `cRoadLoadItem` (8), `cVOTime` (7), `cRoad` (5), `cRoadUnitItem` (5), `cRealm` (4), `cRealmUnitCollection` (4), `cVODate` (3), `cI_Province` (1)

### `game.province` — Провинция: карта, поиск пути, тактика (Prophecy: да)
- **theocracy.real** (32): `cRadarVO` (15), `cScrollDest` (10), `cVOJobWindow` (10), `cScrollSource` (9), `cVOProvinceMap` (9), `cMapAnim` (8), `cVOProvExit` (8), `cMapBitmap` (6), `cMapCache` (6), `cVOFoodWindow2` (6), `cVOFoodWindow3` (6), `cVOStatisticPanel` (6), `cPricesPanel` (5), `cProvBitmap` (5), `cVOFoodHelp` (5), `cVOFoodWindow` (5), `cVOResourceHelp` (5), `cVOStatHelp` (5), `cVOStatisticWindow` (5), `cVOStoreHelp` (5), `cVOStorePanel` (5), `cRouteSearch` (4), `cVOBitmapProvinf` (4), `cVOFoodEntry` (4), `cVOFoodLine` (4), `cMarchPoint` (3), `cPaletteProv` (3), `cRouteSearchInterface` (3), `cRouteSearchTD` (3), `cDistanceMap` (2), `cFullMap` (1), `cMap` (1)

### `game.units` — Юниты и их команды (Prophecy: да)
- **theocracy.real** (90): `cMan` (397), `cMan_Slave` (42), `cMan_JudasPriest` (27), `cMan_JudasPriest2` (27), `cMan_JudasPriest3` (27), `cMan_JudasPriest4` (27), `cMan_JudasPriest5` (27), `cMan_Spearman` (27), `cMan_BigVampire` (26), `cMan_ChPriest` (26), `cMan_Archer` (25), `cMan_Lama` (25), `cMan_Musketas` (25), `cMan_Agyus` (24), `cMan_Comm1` (24), `cMan_Dragonkiller` (24), `cMan_Jaguar` (24), `cMan_MainMusketeer` (24), `cFormationLeader` (23), `cMan_Shadow` (23), `cMan_Spearman_Hero` (23), `cMan_Vampire` (23), `cMan_Lovas` (22), `cMan_Swordsman` (22), `cMan_Archer_Hero` (21), `cMan_Cortes` (21), `cMan_MainKnight` (21), `cMan_MoJaguar` (21), `cMan_Stonewarrior` (21), `cHero` (19), `cManSelect` (19), `cMan_Dog` (19), `cMan_Spy` (19), `cMan_Builder` (18), `cMan_Farmer` (18), `cMan_Governor` (18), `cMan_Miner` (18), `cMan_Swordsman_Hero` (18), `cMan_Woodc` (18), `cMan_Kezmuves` (17), `cMan_LamaDriver` (17), `cMan_Trader` (17), `cUnitCMD` (16), `cVOManPanel` (16), `cDragon` (14), `cUCMDEnter` (13), `cVOSelectedMan` (13), `cUCMDTrade` (12), `cUnitMenu::cClient` (11), `cWorker` (11), `cBird` (10), `cPunt` (9), `cUnitMenu` (9), `cCreature` (8), `cUCMDWait` (8), `cVOManInfo` (8), `cSprMan` (7), `cUnitCMDLast` (7), `cVOEducationBox` (7), `cVOFormationPanel` (7), `cVOSelectedMen` (7), `cVOSelectedShortSumLine` (7), `cVOSelectedSumLine` (7), `caSprMan` (7), `cNewMan` (6), `cUCMDDie` (6), `cUCMDGoTown` (6), `cUCMDTenting` (6), `cVOCharPanel` (6), `cVOManBar` (6), `cVOManIcon` (6), `cVOManNumber` (6), `cVOManPic` (6), `cVOManValue` (6), `cVOBirthPanel` (5), `cVOCommandPanel` (5), `cVOEducation` (5), `cVOHead` (5), `cVOLamaDriverPanel` (5), `cVOLamaPanel` (5), `cVOLamaPanel2` (5), `cVOLittleManCounter` (5), `cVOManQueue` (5), `cJob` (4), `cManREF_Node` (4), `cVOManPicOb` (4), `cVOTribeButton` (4), `cSelectedUnits` (2), `cManMatrix` (1), `cManREF` (1)

### `game.buildings` — Здания (Prophecy: да)
- **theocracy.real** (162): `cBuilding` (124), `cMineBuilding` (23), `cSchoolBuilding` (19), `cProdBuilding` (18), `cBld_Tent` (17), `cPyramidBuilding` (17), `cBld_Bossbld` (16), `cBld_Monsta` (16), `cBld_Ring` (16), `cBld_RoadStone` (16), `cBld_JadeMine` (13), `cBld_Jaguarlair` (13), `cBld_Oracle` (13), `cVOBldPanel` (13), `cBldReg_School2` (12), `cBldReg_School3` (12), `cBld_Armourer` (12), `cBld_GoldMine` (12), `cBld_Lamal` (12), `cBld_Mhut1` (12), `cBld_Mhut2` (12), `cBld_Mhut3` (12), `cBld_Mhut4` (12), `cBld_Quarry` (12), `cBld_Vampire` (12), `cAnimalBuilding` (11), `cArmouryBuilding` (10), `cBld_Boathouse` (10), `cBld_Hut` (10), `cBld_Scroll` (10), `cBld_Farm1` (9), `cBld_Pyrama2` (9), `cBld_Pyramb2` (9), `cBld_Pyramc2` (9), `cBld_Pyramd2` (9), `cBld_Pyrame2` (9), `cBld_Ranch` (9), `cTown` (9), `cVOBldPyramid` (9), `cBld_Barrack1` (8), `cBld_Barracka1` (8), `cBld_Barracka2` (8), `cBld_Blacksmith` (8), `cBld_Goldsmith1` (8), `cBld_Pyramb1` (8), `cBld_Pyramc1` (8), `cBld_Pyramd1` (8), `cBld_Pyrame1` (8), `cBld_PyramidA1` (8), `cBld_School1` (8), `cBld_School2` (8), `cBld_School3` (8), `cHealBuilding` (8), `cStoreBuilding` (8), `cVOBldAnimal` (8), `cVOBldHWeap` (8), `cVOBldMIB` (8), `cVOBldPalace` (8), `cVOBldProcessor` (8), `cVOBldSacrifice` (8), `cVOBldSchool` (8), `cVOBldStore` (8), `cBldReg_Barracka2` (7), `cBld_Barrackb1` (7), `cBld_Barrackb2` (7), `cBld_Barrackb3` (7), `cBld_Farm2` (7), `cBld_Farm3` (7), `cBld_Hosp1` (7), `cBld_Hosp2` (7), `cBld_Hosp3` (7), `cBld_Schoolb1` (7), `cBld_Schoolb2` (7), `cBld_Schoolb3` (7), `cBld_Store1` (7), `cBld_Store2` (7), `cBld_Store3` (7), `cJewelryBuilding` (7), `cVOBldHosp` (7), `cVOBldMen` (7), `cVOBldProducer` (7), `cBldReg_Barrack1` (6), `cBldReg_Barracka1` (6), `cBldReg_Barrackb1` (6), `cBldReg_Barrackb2` (6), `cBldReg_Barrackb3` (6), `cBldReg_Blacksmith` (6), `cBldReg_Farm2` (6), `cBldReg_Farm3` (6), `cBldReg_Goldsmith1` (6), `cBldReg_Hosp1` (6), `cBldReg_Hosp2` (6), `cBldReg_Hosp3` (6), `cBldReg_Mhut1` (6), `cBldReg_Mhut2` (6), `cBldReg_Mhut3` (6), `cBldReg_Mhut4` (6), `cBldReg_Mstore` (6), `cBldReg_Pyrama2` (6), `cBldReg_Pyramb1` (6), `cBldReg_Pyramb2` (6), `cBldReg_Pyramc1` (6), `cBldReg_Pyramc2` (6), `cBldReg_Pyramd1` (6), `cBldReg_Pyramd2` (6), `cBldReg_Pyrame1` (6), `cBldReg_Pyrame2` (6), `cBldReg_PyramidA1` (6), `cBldReg_RoadStone_E` (6), `cBldReg_School1` (6), `cBldReg_Schoolb1` (6), `cBldReg_Schoolb2` (6), `cBldReg_Schoolb3` (6), `cBldReg_Scroll` (6), `cBldReg_Store1` (6), `cBldReg_Store2` (6), `cBldReg_Store3` (6), `cBldReg_Vampire` (6), `cBld_Mstore` (6), `cRoadBld_E` (6), `cRoadBld_N` (6), `cRoadBld_S` (6), `cRoadBld_W` (6), `cVOBldConstr` (6), `cVOBldManPic` (6), `cVOBldWeap` (6), `cVOBuildingInfo` (6), `cVOBldIcon` (5), `cVOBldMonsta` (5), `cVOBldScroll` (5), `cVOBldStatFrame` (5), `cVOBldSuper` (5), `cVOBldText` (5), `cVOBuildingFrame` (5), `cVOBuildingQueue` (5), `cVOBuildingSelection` (5), `cVOBuildings` (5), `cBldReg_Armourer` (4), `cBldReg_Boathouse` (4), `cBldReg_Bossbld` (4), `cBldReg_Farm1` (4), `cBldReg_GoldMine` (4), `cBldReg_Hut` (4), `cBldReg_JadeMine` (4), `cBldReg_Jaguarlair` (4), `cBldReg_Lamal` (4), `cBldReg_Monsta` (4), `cBldReg_Oracle` (4), `cBldReg_Quarry` (4), `cBldReg_Ranch` (4), `cBldReg_Ring` (4), `cBldReg_RoadStone_N` (4), `cBldReg_RoadStone_S` (4), `cBldReg_RoadStone_W` (4), `cBldReg_Tent` (4), `cBuildingREF_Node` (4), `cVOBldConstrLine` (4), `cVOBldCurrent` (4), `cBldREF` (3), `cVOBuildingSwitch` (3), `cBldReg` (2), `cBuildingREF` (1)

### `game.magic` — Магия и магические предметы (Prophecy: да)
- **theocracy.real** (102): `cSpell` (44), `cMitemObj` (24), `cSpellStat` (24), `cSpell_Moon4` (14), `cSpell_Nature5` (14), `cSpell_Stars4` (14), `cSpell_Sun4` (14), `cSpell_Soul4` (13), `cSpell_Soul5` (13), `cSpell_Moon2` (12), `cSpell_Nature2` (12), `cSpell_Soul2` (12), `cMagicItem` (11), `cManaSlider` (10), `cSpell_Stars5` (10), `cSpell_Sun2` (10), `cSpell_Moon1` (9), `cSpell_Moon3` (9), `cSpell_Moon6` (9), `cSpell_Nature1` (9), `cSpell_Nature3` (9), `cSpell_Nature4` (9), `cSpell_Nature6` (9), `cSpell_Soul1` (9), `cSpell_Soul3` (9), `cSpell_Soul6` (9), `cSpell_Stars1` (9), `cSpell_Stars2` (9), `cSpell_Stars3` (9), `cSpell_Stars6` (9), `cSpell_Sun1` (9), `cSpell_Sun3` (9), `cSpell_Sun5` (9), `cSpell_Sun6` (9), `cVOManaJug` (9), `cDragonBall` (8), `cRocket` (8), `cSpell_Moon5` (8), `cSpell_Vampire1` (8), `cSpell_Vampire2` (8), `cVOMagicItemPanel` (8), `cLightningUFO` (7), `cDragonSplash` (6), `cMI_Bone_Horn` (6), `cMI_Jade_Bow` (6), `cMI_Night_Blade` (6), `cMI_Ring_of_Revenge` (6), `cMI_Shield_of_Lonely_Star` (6), `cMI_Spears_of_Lightning` (6), `cAnimUFO` (5), `cDipJewelBox` (5), `cMI_Archers_Bow` (5), `cMI_Axe_of_Flame` (5), `cMI_Axe_of_Nature` (5), `cMI_Blade_of_Death` (5), `cMI_Dragon_Ring` (5), `cMI_Draxins_Axe` (5), `cMI_Earring_of_Shielding` (5), `cMI_Falcon_Blade` (5), `cMI_Flame_Spears` (5), `cMI_Ghost_Shield` (5), `cMI_Grappling_Spears` (5), `cMI_Head_Cutter_Axe` (5), `cMI_Jaguar_Killer` (5), `cMI_Mask_of_Desert_Lion` (5), `cMI_Mask_of_Eagle` (5), `cMI_Mask_of_God` (5), `cMI_Mask_of_Loyality` (5), `cMI_Medalion_of_Antimagic` (5), `cMI_Moon_Blade` (5), `cMI_Polearm_of_Ice` (5), `cMI_Shark_Axe` (5), `cMI_Shield_of_Immortal` (5), `cMI_Spears_of_Piercing` (5), `cMI_Sword_of_Might` (5), `cMI_Symbol_of_Magic` (5), `cMI_Symbol_of_Power` (5), `cMI_Warriors_Axe` (5), `cPaletteSpell` (5), `cSpell_ChPriest` (5), `cUFO` (5), `cVOJewel` (5), `cVOJewelAmount` (5), `cAsylum` (4), `cMI_Axitars_Blade` (4), `cMI_Earring_of_Balance` (4), `cMI_Earring_of_Life` (4), `cMI_Heavens_Blade` (4), `cMI_Mask_of_Death` (4), `cMI_Mask_of_Hypnosis` (4), `cMI_Mask_of_Protection` (4), `cMI_Moonstone_Spears` (4), `cMI_Ring_of_Fire` (4), `cMI_Shield_of_Fire` (4), `cMI_Shield_of_Four_Wind` (4), `cMI_Shield_of_Protection` (4), `cMI_Snake_Bow` (4), `cMI_Stunning_Mace` (4), `cVOMagicItemButton` (4), `cVOSpellPanel` (4), `cMI_Default` (3), `cMagicPosition` (3)

### `game.combat` — Бой: снаряды, битвы (Prophecy: да)
- **theocracy.real** (9): `cMissile` (14), `cBullet` (9), `cArrow` (8), `cHeroArrow` (8), `cHeroSpear` (8), `cSpear` (8), `cVOBattleButton` (8), `cVOBattleStat` (6), `cWallDestruct` (6)

### `game.ai` — ИИ (Prophecy: да)
- **theocracy.real** (12): `cLookAroundInterface` (49), `cAIProvince` (20), `cAIGroup` (15), `cAIPricesPanel` (5), `cAIMan` (3), `cAITeam` (3), `cEnemy` (3), `cEnemyGroup` (3), `cInferior` (3), `cNeighbourNode` (3), `cStopperNode` (3), `cStopper` (1)

### `game.diplomacy` — Дипломатия, торговля, сообщения (Prophecy: да)
- **theocracy.real** (28): `cVOMsgBar` (19), `cMsgString` (12), `cMsg` (11), `cMessageBar` (9), `cVODiplomacy` (9), `cVOMessageBox` (9), `cProvMsg` (8), `cUnitMsg` (8), `cUnitReq` (7), `cLetterMsg` (6), `cMessageHistory` (6), `cNewLetterMsg` (6), `cTradeVOCore` (6), `cVOMessageSet` (6), `cVOProvMsgBar` (6), `cDipRequestBox` (5), `cDipSureBox` (5), `cDipTextBox` (5), `cLetterReq::cLRVOClient` (5), `cSndNot` (5), `cTradeVOCore::cClient` (5), `cTradeVOTharm1` (5), `cTradeVOTharm2` (5), `cUnitCMDReq` (5), `cVOMsgBar::cVOLetterButton` (5), `cWarningMsg` (5), `cLetterReq` (4), `cTradeVOTharm0` (4)

### `game.missions` — Миссии и сценарии (Chronicles) (Prophecy: частично)
- **theocracy.real** (69): `cMission` (30), `cMission_S6_1` (21), `iScenario` (21), `cMission_WallChecker` (18), `cMissionTimer` (17), `cMission_S8_0` (17), `cMission_S1_0` (16), `cMission_S2_0` (16), `cMission_S4_0` (16), `cMission_S5_1` (16), `cMission_Scroll` (16), `cMission_TheWall` (16), `cMission_HeavyArmory` (15), `cMission_Vampire` (15), `cMission_MountainVillage` (14), `cMission_S5_0` (14), `cMission_S6_0` (14), `cMission_Scroll_lost` (14), `cMission_TwoRings` (14), `cMission_VillageOfJaguar` (14), `cMission_Dragon` (13), `cMission_Josda` (13), `cMission_Josda_Pre` (12), `cMissionHandler_S4` (11), `cMissionHandler_S6` (11), `cMissionHandler_S7` (10), `cVOScenarioLegend` (10), `iMissionHandler` (10), `cMissionHandler` (9), `cMissionHandler_S1` (9), `cMissionHandler_S2` (9), `cMissionHandler_S3` (9), `cMissionHandler_S5` (9), `cMissionHandler_S8` (9), `cVOMissionObjective` (7), `cScenario_1` (6), `cScenario_2` (6), `cScenario_3` (6), `cScenario_4` (6), `cScenario_5` (6), `cScenario_6` (6), `cScenario_7` (6), `cScenario_8` (6), `cVOMissionInfo` (6), `cMI_RingPiece1` (5), `cMI_RingPiece2` (5), `cMI_RingTogether` (5), `cMissionTimer_S3_2` (5), `cMissionTimer_S5_0` (5), `cMissionTimer_S7_0` (5), `cMissionTimer_S7_2` (5), `cMissionTimer_Spain` (5), `cMissionTimer_Spain1` (5), `cBaseScenarioVO` (4), `cMissionTimer_S4_Attack` (4), `cMissionTimer_S4_Support` (4), `cCheckPoint` (3), `cMissionTimer_Dragon0` (3), `cMissionTimer_Dragon1` (3), `cMissionTimer_S1_0` (3), `cMissionTimer_S3_0` (3), `cMissionTimer_S3_1` (3), `cMissionTimer_S4_0` (3), `cMissionTimer_S4_1` (3), `cMissionTimer_S5_1` (3), `cMissionTimer_S5_2` (3), `cMissionTimer_S6_0` (3), `cMissionTimer_S7_1` (3), `cMissionTimer_Spain0` (3)

### `game.ui` — Интерфейс игры (панели, окна, кнопки) (Prophecy: да)
- **theocracy.real** (45): `cVOMainFrame` (22), `cVOSidePanel` (16), `cVOGadgetNumber` (15), `cVOGadgetValueLine` (10), `cVOScrollArea` (8), `cVOGadgetPullDownMenu` (7), `cVOInfWindow` (7), `cVOScrollItem` (7), `c1NumberVO` (6), `c2NumberVO` (6), `cScrollWindow` (6), `cVOLdrWndClient` (6), `cVOMotePanel` (6), `cVORadioB` (6), `cVOSlider` (6), `cVOSumLine` (6), `cDButton` (5), `cVOAdjustableNumber` (5), `cVOFuckingWindow` (5), `cVOGadgetAdjustableNumber` (5), `cVOHeader` (5), `cVOInfWindowF` (5), `cVOInfWndClient` (5), `cVOInfWndFrame` (5), `cVOLClub` (5), `cVOLdrWindow` (5), `cVOLittleDragBox` (5), `cVOLittleSlider` (5), `cVONumberWindow` (5), `cVOScrollWindow` (5), `cVOSidePanelSwitch` (5), `cVOSpace` (5), `cVOSum` (5), `cVOValueBox` (5), `cVOGovernorEnabler` (4), `cViewedSlider` (4), `cAcceptButton` (3), `cCancelButton` (3), `cCloseButton` (3), `cNoButton` (3), `cOKButton` (3), `cRejectButton` (3), `cVOADefButton` (3), `cYesButton` (3), `cVOSwitch` (2)

### `game.menu` — Главное меню, загрузка/сохранение, настройки (Prophecy: частично)
- **theocracy.real** (8): `cConfirmVO` (9), `cVOPrimaryMenu` (8), `cOptionsPanel` (7), `cVOExit` (6), `cExitButton` (3), `cPausePanel` (3), `cVOExitButton` (3), `cVOResumeButt` (3)

### `game.saves` — Сохранения и настройки (Prophecy: да)
- **theocracy.real** (3): `cVOLoadSaveReq` (10), `cGameSettings` (8), `cSaveObj` (3)

### `game.sound` — Звук и музыка игры (CD-audio) (Prophecy: да)
- **theocracy.real** (5): `cCDPlayer` (15), `cVOCDRequester2` (8), `cVOCDRequester1` (5), `cCDOKButton` (3), `cCDTrackREF` (3)

### `game.gfx` — Графика игры: спрайты, анимации, палитры (Prophecy: да)
- **theocracy.real** (10): `cAnimPlayer` (11), `cChangeColor` (11), `cDialogCloud` (7), `cVOMainBitmap` (7), `cSprABitmap` (6), `cPaletteShade` (5), `cPaletteShiftRGB` (5), `cSprBitmap` (5), `cVOBitmapAMask` (5), `cVOOPBitmap` (5)

### `game.net` — Мультиплеер (игра) (Prophecy: нет)
- **theocracy.real** (18): `cVOSetMultiGame` (36), `cNetGame` (28), `cChatWindow` (17), `cTCPIPSelect` (16), `cMapSelector` (15), `cJoinedPlayers` (11), `cVOConnSelect` (9), `cVOGetName` (8), `cChatConsole` (4), `cChatLine` (4), `cChatShell` (4), `cEnterPosition` (4), `cServerListItem` (4), `cMapSelectorItem` (3), `cNetInfoGroup` (3), `cNetInfoLeader` (3), `cLeavePosition` (2), `cNetGUICallbackObject` (1)

### `game.demo` — Титры, демо, профайлер, отладка (Prophecy: нет)
- **theocracy.real** (6): `cProfiler` (15), `cScrollTextVO` (14), `cGetError` (8), `cRDFrameCounter` (8), `cRDTextWindow` (5), `cCreditBitmap` (4)

### `game.text` — Тексты и локализация игры (Prophecy: да)
- **theocracy.real** (24): `cTextBox` (16), `cVOHelpBar` (8), `cVOTHHelpBar` (8), `cVOTopicFrame` (7), `cVOTextWrapper` (6), `cTextButton` (5), `cVOFullText` (5), `cVOHelpBox` (5), `cVOHighLightTextSwitch` (5), `cVOInputString` (5), `cVOLabel` (5), `cVOLink` (5), `cVOText` (5), `cVOTextField` (5), `cTextSwitch` (4), `cVOTextedButton` (4), `cVOTextedButtonHelp` (4), `cHighLightTextSwitchNode` (3), `cTextEntry` (3), `cTextLine` (3), `cTextLocaleEntry` (3), `cTextWord` (3), `cTextWrapperLine` (3), `cVOTextBitmap` (3)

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

| формат | файлов | роль | функция (раскодированное имя) | адрес | бинарник | файл в выгрузке | Prophecy | примечание |
|---|---|---|---|---|---|---|---|---|
| `.txt` | 4104 | разбор (общий) | `cTextFile::ReadLine(char *, int)` | 00055070 | libmvos.so.0.9 | `libmvos.so.0.9/cTextFile.c` | да | cTextFile::ReadLine — все текстовые файлы читаются построчно через cTextFile |
| `.txt` | 4104 | вызов: data/tdanim/tablejo*.txt | `FUN_080788d0` | 080788d0 | theocracy.real | `theocracy.real/cApplication.c` | да | таблицы анимации (открыты в Prophecy) |
| `.txt` | 4104 | вызов: data/selap.txt | `FUN_080b3e70` | 080b3e70 | theocracy.real | `theocracy.real/cApplication.c` | да | ini-формат через cEnvSystem::ProcIniFile |
| `.txt` | 4104 | вызов: tutorial%d.txt | `FUN_08145710` | 08145710 | theocracy.real | `theocracy.real/cApplication.c` | нет | туториал |
| `.txt` | 4104 | вызов: брифинги/скрипты сценариев | `FUN_08225a50` | 08225a50 | theocracy.real | `theocracy.real/iScenario.c` | частично | iScenario: Briefing/Tutorial scripting (Chronicles/туториал); mission/text/*.txt в Prophecy — загрузчик ❓ |
| `.txt` | 4104 | вызов: data/rd/rd.txt | `cRDFrameCounter::cRDFrameCounter(?)` | 08063600 | theocracy.real | `theocracy.real/cRDFrameCounter.c` | нет | демо (cRDFrameCounter), открыт в Prophecy при старте ❓ |
| `.txt` | 4104 | вызов: справка data/help/texts | `cVOTopicFrame::Notify(sVOMessage const &)` | 08139900 | theocracy.real | `theocracy.real/cVOTopicFrame.c` | частично | cVOTopicFrame::Notify (❓ по строке data/help/config/) |
| `.raw` | 1454 | разбор (картинка) | `cData_Bitmap::Load(void)` | 0004d070 | libmvos.so.0.9 | `libmvos.so.0.9/cData_Bitmap.c` | да | cData_Bitmap: заголовок sRawPicHeader + пиксели; вызывается cData_Bitmap::cData_Bitmap(имя) ~1360 мест |
| `.raw` | 1454 | разбор (палитра) | `cData_Palette::Load(void)` | 0004d810 | libmvos.so.0.9 | `libmvos.so.0.9/cData_Palette.c` | да | cData_Palette::Load — часть .raw — палитры (43 места) |
| `.raw` | 1454 | вызов (кэш) | `cSharedData_Bitmap::Create(char const *)` | 00050280 | libmvos.so.0.9 | `libmvos.so.0.9/cSharedData_Bitmap.c` | да | cSharedData_Bitmap::Create — общий кэш битмапов |
| `.spn` | 854 | разбор | `cData_AnimBitmap::Load(void)` | 0004e280 | libmvos.so.0.9 | `libmvos.so.0.9/cData_AnimBitmap.c` | да | cData_AnimBitmap::Load: многокадровый спрайт; кадры — sSPR1/sTER1/LastChance_*::MakeAnimBitmap |
| `.spn` | 854 | разбор кадра | `sSPR1::MakeAnimBitmap(cAnimBitmap &, unsigned long)` | 0004dc90 | libmvos.so.0.9 | `libmvos.so.0.9/sSPR1.c` | да | sSPR1::MakeAnimBitmap (формат кадра SPR1) |
| `.spn` | 854 | разбор кадра | `sTER1::MakeAnimBitmap(cAnimBitmap &, unsigned long)` | 0004e140 | libmvos.so.0.9 | `libmvos.so.0.9/sTER1.c` | да | sTER1::MakeAnimBitmap (кадр «местность» TER1) |
| `.spn` | 854 | разбор (сжатый) | `cData_AnimBitmap::LoadMP(unsigned char *, unsigned long)` | 0004eac0 | libmvos.so.0.9 | `libmvos.so.0.9/cData_AnimBitmap.c` | да | cData_AnimBitmap::LoadMP |
| `.idx` | 196 | разбор | `FUN_0814ba70` | 0814ba70 | theocracy.real | `theocracy.real/_other/08140000-0814ffff.c` | да | загрузчик анимаций юнитов: пара .spn + .idx (cTextFile построчно, sscanf "%d"), 169 вызовов |
| `.wav` | 140 | разбор | `cData_Sample::Load(void)` | 000506d0 | libmvos.so.0.9 | `libmvos.so.0.9/cData_Sample.c` | да | cData_Sample::Load (RIFF/WAVE, sRiff) |
| `.sp0` | 105 | разбор | `cData_AnimBitmap::Load(void)` | 0004e280 | libmvos.so.0.9 | `libmvos.so.0.9/cData_AnimBitmap.c` | да | тот же cData_AnimBitmap::Load (44 места с .sp0) |
| `.sp0` | 105 | разбор кадра | `LastChance_SPR0::MakeAnimBitmap(cAnimBitmap &, unsigned long)` | 0004d9d0 | libmvos.so.0.9 | `libmvos.so.0.9/LastChance_SPR0.c` | да | LastChance_SPR0::MakeAnimBitmap — кадр формата SPR0 (❓ связь .sp0 ↔ SPR0 по имени) |
| `.map` | 81 | вызов+разбор: карта провинции | `cProvince::vslot1()` | 081c81d0 | theocracy.real | `theocracy.real/cProvince.c` | да | cProvince (vslot1): cFile::Read заголовка и данных; data/campaign/map/realm/mapNN.map |
| `.map` | 81 | вызов: карты сетевой игры | `FUN_082bcb30` | 082bcb30 | theocracy.real | `theocracy.real/_other/082b0000-082bffff.c` | нет | data/map/netgame/N.map (мультиплеер) |
| `.drn` | 60 | вызов | `FUN_082bcb30` | 082bcb30 | theocracy.real | `theocracy.real/_other/082b0000-082bffff.c` | нет | data/map/netgame/<язык>/N.drn — описание сетевой карты (мультиплеер) |
| `.drn` | 60 | вызов | `cMapSelectorItem::cMapSelectorItem(?)` | 082c10a0 | theocracy.real | `theocracy.real/cMapSelectorItem.c` | нет | cMapSelectorItem (выбор карты сетевой игры) |
| `.man` | 55 | вызов: data/mission/mancfg/misiNNN.man | `cMission_Scroll::vslot5()` | 08219100 | theocracy.real | `theocracy.real/cMission_Scroll.c` | да | cMission_Scroll (миссия Prophecy) читает отряд из .man через cTextFile; так же cMission_Vampire, cMission_TwoRings, cMission_TheWall, cMission_Josda |
| `.man` | 55 | вызов: data/scenario/scnN/mancfg/*.man | `cMission_S1_0::vslot3()` | 0822a0f0 | theocracy.real | `theocracy.real/cMission_S1_0.c` | нет | cMission_S1_0 и др. (Chronicles) |
| `.cfg` | 44 | разбор mvos.cfg | `cEnvSystem::ProcIniFile(char const *, unsigned long)` | 00052dd0 | libmvos.so.0.9 | `libmvos.so.0.9/cEnvSystem.c` | да | cEnvSystem::ProcIniFile — ini-формат |
| `.cfg` | 44 | вызов: mvos.cfg, /etc/mvos.cfg | `FUN_00094640` | 00094640 | libmvos.so.0.9 | `libmvos.so.0.9/_other/00090000-0009ffff.c` | да | чтение конфигурации движка |
| `.cfg` | 44 | вызов: data/menu/menu.cfg | `FUN_0812e980` | 0812e980 | theocracy.real | `theocracy.real/cApplication.c` | да | меню (cTextFile) |
| `.cfg` | 44 | вызов: data/help/config/pmenu.cfg | `FUN_08134240` | 08134240 | theocracy.real | `theocracy.real/cVOPrimaryMenu.c` | частично | справка главного меню |
| `.cfg` | 44 | вызов: data/help/config/*.cfg | `FUN_081331e0` | 081331e0 | theocracy.real | `theocracy.real/cVOMainFrame.c` | частично | справка (cVOMainFrame) |
| `.cfg` | 44 | вызов: data/hero.cfg, data/mitem.cfg | `FUN_081fb5b0` | 081fb5b0 | theocracy.real | `theocracy.real/_other/081f0000-081fffff.c` | да | герои и магические предметы (cTextFile) |
| `.anim` | 37 | разбор | `FUN_0814e3d0` | 0814e3d0 | theocracy.real | `theocracy.real/cProvince.c` | да | анимации карты провинции mapNN.anim (вызов из cProvince::vslot1) |
| `.dsc` | 16 | вызов: data/descr/tribe/tribe%d.dsc | `FUN_08050610` | 08050610 | theocracy.real | `theocracy.real/_other/08050000-0805ffff.c` | да | описание племени (открыты в Prophecy) |
| `.dsc` | 16 | вызов: data/descr/forms/tribe%d.dsc | `tMemBlock<cBattleItem>::tMemBlock(?)` | 080610e0 | theocracy.real | `theocracy.real/tMemBlock_cBattleItem.c` | да | формы/строи племени |
| `.pic` | 10 | вызов | `FUN_082bcb30` | 082bcb30 | theocracy.real | `theocracy.real/_other/082b0000-082bffff.c` | нет | data/map/netgame/N.pic — превью сетевой карты (❓ по соседству с .map/.drn) |
| `.dat` | 9 | вызов: <кампания>/init.dat | `cRealmShell::ProcessCommand(int, char **)` | 081f3410 | theocracy.real | `theocracy.real/cRealmShell.c` | да | cRealmShell::ProcessCommand: "%s/init.dat"; data/campaign/init.dat открыт в Prophecy |
| `.dat` | 9 | вызов: init.dat | `FUN_0817ad60` | 0817ad60 | theocracy.real | `theocracy.real/cApplication.c` | да | strcat(путь,"/init.dat") |
| `.mft` | 9 | разбор | `cData_Font::Load(void)` | 00057640 | libmvos.so.0.9 | `libmvos.so.0.9/cData_Font.c` | да | cData_Font::Load (шрифт MFT) |
| `.sp1` | 9 | разбор | `cData_AnimBitmap::Load(void)` | 0004e280 | libmvos.so.0.9 | `libmvos.so.0.9/cData_AnimBitmap.c` | да | тот же cData_AnimBitmap::Load (7 мест с .sp1) |
| `.sdb` | 6 | разбор | `cLocaleDataBase::Load(char const *, bool)` | 0005f720 | libmvos.so.0.9 | `libmvos.so.0.9/cLocaleDataBase.c` | да | cLocaleDataBase::Load (+ Read 0005f8b0): строки локализации |
| `.sdb` | 6 | вызов | `FUN_08144be0` | 08144be0 | theocracy.real | `theocracy.real/cApplication.c` | да | data/locale/<язык>.sdb |
| `(без расширения)` | 2 | нет загрузчика | `—` | — | — | — | нет | data/anim/Green, data/8/anim/Green (5 байт): в коде не упоминается |
| `.ico` | 1 | нет загрузчика | `—` | — | — | — | нет | theocracy.ico — значок Windows-версии, Linux-код не читает |
| `.pal` | 1 | нет загрузчика | `—` | — | — | — | нет | data/teamh/thfont.pal: в коде не упоминается (строк ".pal"/"thfont" нет) — не используется |
| `.fli` | 0 | разбор | `PlayFLCFile(char *, cGD &, tPoint<long> const &, int)` | 00056210 | libmvos.so.0.9 | `libmvos.so.0.9/cFLCAnimPlayer.c` | нет | PlayFLCFile / cFLCAnimPlayer: data/8/anim/intro.fli, epitesz.fli (на диске их нет) |
| `.gamesettings` | 0 | запись | `FUN_0817b230` | 0817b230 | theocracy.real | `theocracy.real/_other/08170000-0817ffff.c` | да | настройки (из cOptionsPanel) |
| `.gamesettings` | 0 | чтение | `FUN_0817b410` | 0817b410 | theocracy.real | `theocracy.real/_other/08170000-0817ffff.c` | да | "Loading GameSetings" |
| `.tsg` | 0 | запись | `FUN_081a0a10` | 081a0a10 | theocracy.real | `theocracy.real/_other/081a0000-081affff.c` | да | "Saving Game"/"Saving OK": save/saveNN.tsg, save/as_save.tsg |
| `.tsg` | 0 | чтение | `FUN_081a07f0` | 081a07f0 | theocracy.real | `theocracy.real/cApplication.c` | да | "Loading Game"/"Loading OK" |
| `.tsg` | 0 | вызов: выбор слота | `FUN_0819ea00` | 0819ea00 | theocracy.real | `theocracy.real/cVOLoadSaveReq.c` | да | cVOLoadSaveReq: save/save%02d.tsg |
<!-- formats:end -->

## Что сомнительно (черновик)
- Отнесение функций без символов к классам: «имя» — надёжно; «соседи» (между двумя методами одного класса) и
  «вызовы» (все вызывающие из одного класса) — эвристики. Счётчики — в `names-report.md`.
- `C::C(?)` по записи vptr иногда ложный: функция пишет vptr во вложенный объект в `*this`
  (пример: `tMemBlock<cBattleItem>::tMemBlock(?)` @ 080610e0 на деле читает `descr/forms/tribe%d.dsc`).
- Крупные «классы» вроде `cApplication` (игра) собирают много свободных функций по эвристике «вызовы».
- Правила подсистем — по именам; классы-«пограничники» (например, `cTown`, `cPunt`, `cState`) проверить в куске B.
