// Модель сохранения (init.dat и .tsg — один формат): простые данные, сериализуемые (JSON / structuredClone).
// Имена — по stages/4-balance/out/structs.md (смещение в объекте игры в комментарии); раскладка потока — по загрузчику
// этапа 2 (stages/2-resources/out/loaders/src/formats/savestate, уровень 2 ✅ — каждая граница родного Read).
// Пометки: ✅ эталон, 📖 код, ❓ предположение. Поле unk* — структурно разобрано, смысла нет; переносится как есть.
// Счётчики списков в модели не хранятся: при записи берутся из длины массива.

/** Всё сохранение: заголовок + поток cGameInfo. */
export interface SaveData {
  /** 64 байта имени позиции: у .tsg — дата «1419/07/08\0…», после \0 — мусор памяти; у init.dat — мусор целиком ✅. */
  title: number[];
  game: GameInfo;
}

/** cGameInfo (0x84c9610), загрузка FUN_0817b610. */
export interface GameInfo {
  scenarioId: number;          // u32 +0x4c 📖: 0 — кампания (Prophecy), 1..8 — сценарии
  playerTribe: number;         // u8 +0x2d 📖 племя игрока (в .tsg 0 ✅; в init.dat 7 ❓ — значение редактора)
  tribes: Tribe[];             // 11 (FUN_08159b20)
  /** u32 +0x51 📖: при загрузке перезаписывается из .gamesettings (Д-20). init.dat 50, .tsg 80 ✅. */
  settings51: number;
  scenarioFlag: number;        // u8 iScenario+0xc ❓ «игра уже инициализирована»
  missions: MissionHandler;    // iMissionHandler (iScenario::Load 0x8225950)
  realm: Realm;
  /** 11 × cEmpireAI или null (FUN_08159de0: u8 «есть»). У игрока — null 📖. */
  empireAI: (EmpireAI | null)[];
}

/** cTribe (0x84 байта, без RTTI) — часть, что в сохранении. */
export interface Tribe {
  id: number;                  // u8 +0x0 📖 (✅ 0..10 по порядку)
  jewel: number;               // u32 +0x1 📖 драгоценности = казна (у игрока 450 в начале Prophecy ✅ stage 4 start.md)
  relation: number[];          // 11 × u8 → int +0x8+4i 📖: 0 неизвестно … 5 союз
  modification: number[];      // 11 × u32 +0x56+4i 📖 дата последнего изменения отношений
  mana: number[];              // 5 × u32 +0x34+4i: Sun, Moon, Stars, Nature, Soul ✅ (Д-38, mannaking)
  hasHighPriest: number[];     // 5 × u8 +0x51+i 📖
  unkRect: number[];           // 4 × u32 (FUN_080b7ed0) ❓
  unkFlag: number;             // u8 → cGameInfo+0x2e+i ❓
}

/** Обработчик миссий (iMissionHandler::Load 0x820fcd0; S4 0x822ed30, S6 0x8233210). Число таймеров и миссий
 *  задаёт класс по scenarioId (в потоке не хранится) — MISSION_HANDLERS загрузчика этапа 2. */
export interface MissionHandler {
  day: number;                 // u32 cTomyTime 📖 (номер дня; в .tsg = день Realm − 1 ✅ по образцам ❓ смысл)
  timers: MissionTimer[];
  missions: Mission[];
  tail?: number;               // u16 только S4, S6 ❓
}
export interface MissionTimer { day: number; flags: number[] /* 3 × u8 ❓ */; extra: number[] /* Spain +4, S5_0 +1, S7_0 +2 байт ❓ */ }
export interface Mission { day: number; flags: number[] /* 5 × u8 ❓ */; extra: number[] /* WallChecker +1 ❓ */ }

/** Сообщение полосы cVOMsgBar (FUN_0818cd00 / запись FUN_0818d450): тип 0 cMsg, 1 cProvMsg, 2 cUnitMsg, 3 cLetterMsg, 4 cWarningMsg,
 *  5 cNewLetterMsg 📖 ✅ e68-save2 (этап 68: cProvMsg «Halls of Freedom: Starving»). Очередь ведёт core/msgbar.ts. */
export interface BarMsg {
  type: number;
  flag: number;                // u8, только если type ≠ 0: тип ещё раз (его пишет cMsg::Save перед своими полями; читается 0 ✅)
  left: number;                // u32 остаток срока = срок (cMsg +4) − часы сообщений DAT_08646880 📖 ✅ e68-save2 (4990)
  history: number;             // u8 cMsg +8 — «в историю» (окно Message History, кнопка письма) 📖 ✅ e68-save2 (1)
  text: string;                // cMsgString — готовый текст (после sprintf) 📖 ✅
  extra: number[];             // cProvMsg: u8 +0x24 прочитано, u32 +0x20 провинция, u32 +0x28 x, u32 +0x2c y, u8 +0x30 режим входа;
                               // cUnitMsg: u8 +0x24 «отряда нет», u32 +0x20 отряд 📖 ✅ e68-save2
  /** Не в потоке: шрифт small_red у живого cMsg «караван умер» (FUN_0806a170 case 0xf). Загруженный cMsg — small_black
   *  (cMsg::cMsg 0x818bc50: +0x18 = DAT_085bfb60), cProvMsg / cUnitMsg — всегда small_red 📖. */
  red?: boolean;
}

/** cRealm (0x85c0b74), Realm::Load FUN_081fba80. */
export interface Realm {
  /** Полоса сообщений Realm (сам cRealm — cVOMsgBar): кнопка письма видна, +0xb0 номер текущего (u32; 0xffffffff — нет),
   *  +0xb4 «новое письмо», lists[0] — сообщения +0x88, lists[1] — письма +0x9c 📖 ✅ e68-save2. */
  msgBar: { letterButton: number; current: number; newLetter: number; lists: BarMsg[][] };
  spellStat: number[];         // 0xbb0 байт cSpellStat (FUN_08159070) — непрозрачно
  campaignDir: string;         // cMsgString +0x5ac 📖 («data/campaign» ✅)
  unk5c0: number;              // u32 ❓ (счётчик осад, structs.md cProvince+0x40a31)
  unk5c4: number[];            // 3 × u8 ❓
  day: number;                 // u32 cTomyTime +0x83c ✅ номер дня: год·365 + месяц·20 + день (1419/07/04 = 518058)
  msPerDay: number;            // u32 +0x1408 📖 мс на сутки (1000 ✅ в образцах)
  provinces: Coll<Province>;
  realmUnits: Coll<RealmUnit>;
  roads: Coll<Road>;
  crosses: Coll<Cross>;
  /** Второй раз тот же обработчик миссий (Realm::Load грузит его повторно) 📖. */
  missions2: MissionHandler;
  unk838: number;              // u32 ❓
}

/** cCollection<T>: u32 count, u32 ❓ (шаг роста), count × объект. */
export interface Coll<T> { step: number; items: T[] }

/** cProvince (≈0x41000), cProvince::cProvince(stream) 0x81ebaa0. */
export interface Province {
  mapFile: string;             // +0x18 ✅ путь к .map
  jobs: Job[];                 // cJobHandler +0x40e84 (FUN_080b8a80) 📖
  governorOn: number;          // u8 cJobHandler+0x1c (+0x40ea0) 📖
  eduQuota: number[];          // 42 × u32 cJobHandler+0x1d (+0x40ea1) 📖 квота обучения по касте
  globalTable: number[];       // 58 байт → глобальная таблица 0x865a760 ❓ (общая для провинций)
  /** 11 × cManList +0x40b98 (шаг 0x30) — люди племени i в провинции 📖. */
  men: ManList[];
  buildings: Building[];       // FUN_0813bc60, u8 n
  storageLimit: number[];      // 7 × u32 +0x40f4c ❓ «Storage Limit» по ресурсам
  enterPositions: EnterPosition[]; // cEnterPosition 0x81c6230, u8 n
  unk40a30: number;            // u8 ❓
  underAttack: number;         // u8 +0x40a31 ❓
  msgCount: number;            // u32 +0x40aa8 📖 сообщений cProvMsg о провинции в полосе Realm (мерцание FUN_081d6300 = 1) ✅ e68-save2
  owner: number;               // u8 +0x40aae 📖 племя-владелец
  viewX: number;               // u32 +0x40dc0 📖
  viewY: number;               // u32 +0x40dc4 📖
  enterView: number;           // u32 +0x40dd0 📖
  lastEmulateDay: number;      // u32 +0x40f68 📖
  lastEatDay: number;          // u32 +0x40f6c 📖
  birthAccumulator: number;    // u32 +0x40f70 📖
  panelToggle: number;         // u8 +0x400f9 📖
  emptyDays: number;           // u32 +0x40a4d 📖
  town: number;                // u32 +0x40ab0 📖 cCross/cTown на карте Realm
  puntChecked: number;         // u8 +0x40a51 📖
}

/** cJob (0x80b86c0), 15 байт. */
export interface Job { type: number; value: number /* 15 бит */; flag: boolean /* бит 15 */; unk14: number; unk18: number; unk10: number }

export interface EnterPosition { x: number; y: number; unk: number; men: ManList }

/** cManList (FUN_08147540): отряды (лидер + члены) и одиночки. */
export interface ManList { groups: ManGroup[]; singles: Man[] }
export interface ManGroup { leader: Man; members: Man[] }

/** Магический предмет (FUN_0820dbb0): тип 1..50, флаг, хэндл. */
export interface MagicItem { type: number; flag: number; handle: number }

/** Человек: u8 каста (фабрика FUN_081bece0) + cMan::cMan(stream) 0x8094730 + добавка подкласса. */
export interface Man {
  caste: number;               // u8 0..41 (имена — CASTES)
  voidPosReason: number;       // u8 → +0xfc ❓ (int в объекте: 0 родился, 1 из Realm, 2 из здания, 3 нет)
  unk100: number;              // u16 +0x100 ❓ хэндл
  patrol: number[];            // u8 +0x189, u8, 16 байт (+0x18b, +0x194) 📖 патруль между двумя точками ❓ раскладка
  index: number;               // u16 +0x96 📖 номер в manByIndex
  sphere: number;              // u8 → +0x1b8 📖 сфера жреца 0..4, 5 — нет
  bonus: number[];             // 4 × u32 +0x40 📖 прибавка к максимумам HP/ST/ATT/DEF
  leadPct: number[];           // 4 × u32 +0x50 📖 проценты командира
  cur: number[];               // 4 × u32 +0x60 ✅ HP, ST, ATT, DEF текущие
  max: number[];               // 4 × u32 +0x70 ✅ максимумы
  xp: number;                  // u32 +0x80 ✅ опыт 0..1000
  food: number;                // u16 +0x84 📖 сытость
  visionBase: number;          // u8 +0x86 📖
  unk87: number;               // u8 ❓
  magicRes: number[];          // 5 × u16 +0x88 📖
  meleeRes: number;            // u8 +0x92 📖
  missileRes: number;          // u8 +0x93 📖
  tribe: number;               // u8 +0xb2 📖 племя
  unk1a0: number;              // u32 ❓
  casteField: number;          // u8 +0xb3 📖 каста в объекте (= caste ❓)
  unkB1: number;               // u8 ❓ (обзор текущий?)
  dir: number;                 // u8 +0xf7 📖 направление 0..7
  doing: number;               // u8 → +0x11c 📖 действие (10 — призрак)
  cargo: number[];             // 7 × u16 +0xb4 📖 что несёт
  items: MagicItem[];          // u16 n ≤ 2 (+0xd0/+0xd8) 📖
  unkDa: number;               // u16 ❓
  unkDc: number;               // u16 ❓
  poisoned: number;            // u8 +0xde 📖
  poisonImmune: number;        // u8 +0xdf 📖
  building: number;            // u16 +0xe9 📖 хэндл здания, где человек
  x: number;                   // u16 +0xeb 📖 клетка
  y: number;                   // u16 +0xed 📖
  unkF8: number; unkFa: number; unk1bc: number; unk1bd: number; // ❓
  unk1be: number[];            // 8 × u32 ❓
  unk28: number;               // u32 ❓
  unk1fe: number[];            // 8 байт ❓
  grids: ManGrids | null;      // FUN_081903c0 по флагу ❓ локальная карта
  // добавки подклассов (есть только у своих каст):
  workBuilding?: number;       // cWorker u16 +0x20c 📖
  isHighPriest?: number;       // жрецы u8 +0x210 📖
  formationLeading?: number;   // cFormationLeader u8 +0x20c 📖
  heroId?: number;             // cHero u8 +0x27c 📖 (у Comm1 — каста подчинённых ❓)
  mitem?: { unk: number; item: MagicItem | null }; // cMitemObj 0x82420b0 📖
}
export interface ManGrids { w: number; h: number; cells: number[][] /* 4 × w·h u16 */; tail: number[] /* 4 × u32 */ }

/** Постройка: u8 тип (BUILDING_TYPES) + cBuilding::cBuilding(stream) 0x81b5110 + добавка подкласса. */
export interface Building {
  type: number;
  index: number;               // u16 +0x17 📖 номер в buildingByIndex
  tribe: number;               // u16 +0x3c 📖 владелец
  x: number; y: number; w: number; h: number; // 4 × u32 +0x98 📖 место в клетках
  stage: number;               // u16 +0xa8 📖 стадия картинки 0/1/2
  unkC: number;                // u32 ❓
  unk19: number;               // u8 ❓
  stock: number[];             // 7 × u32 +0x1a 📖 запас ресурсов (0 кукуруза, 1 мясо, 2 дерево, 3 камень, 6 драгоценности) ✅ склады 780
  needLeft: number[];          // 7 × u32 +0x140 📖 ещё нужно на стройку (в потоке парами со stock)
  assignedMen: number[];       // 42 × u16 +0xbe 📖 назначено по кастам
  capacity: number;            // u32 +0xae 📖 *_STORING_CAPACITY
  constructTicksLeft: number;  // u32 +0x138 📖
  constructResource: number;   // u8 → +0x13c 📖
  menInside: number;           // u16 +0xac 📖
  workers: number[];           // u32 n × u16 📖 люди внутри (индексы)
  underConstruction: number;   // u8 +0xb8 📖
  unkB9: number;               // u8 ❓
  // добавки подклассов:
  progress?: number;           // cProdBuilding u32 +0x185 📖; у шахт +0x18c ❓
  deposit?: number;            // cMineBuilding u32 +0x188 📖 остаток
  armoury?: number[];          // cArmouryBuilding 4 × u32 +0x184: slavesUsed, woodUsed, +0x18c (= 1), workTime 📖 ✅ (economy/armoury.ts)
  school?: { learnTimer: number; educatedCaste: number; educateCount: number }; // 3 × u32 +0x220 📖
  upgraded?: number;           // Bossbld u8 +0x230 📖
  birthTimer?: number;         // Jaguarlair/Lamal u32 +0x230 📖
  pyramid?: { unk230: number; victimsLeft: number[]; manaPerVictim: number[]; tail: number[] }; // ❓ порядок пар
}

/** cRealmUnit 0x812ac60 — отряд на карте мира 📖 (в образцах — по одному в части .tsg). */
export interface RealmUnit {
  cmds: Coll<UnitCmd>;
  currentCmd: number;
  unkA4: number[];             // 0x1c байт ❓
  unkC4: number;
  province: number;            // u32: 0 или номер провинции + 1 ❓
  men: ManList;
  id: number;                  // u32 ❓ id отряда
  fields: number[];            // 14 полей ❓ (размеры — UNIT_FIELDS)
  unk28: number[]; unk2e: number[]; // 6 + 6 байт ❓
  tail: number[];              // u32, u32, u8, u8, u8 ❓
}
export interface UnitCmd { cls: string; unk14: number; unk4: number; unk10: number }

/** cRoad 0x8129240. */
export interface Road {
  units: Coll<{ unit: number; point: number[] }>; // cRoadUnitItem: u32 id отряда, 2 × u32 ❓
  points: AsRay;               // cAsRay<tPoint>, 8 байт на точку
  fields: number[];            // 5 × u32 ❓
}
/** cCross / cTown (0x8128590, cTown — наследник). */
export interface Cross {
  cls: 'cCross' | 'cTown';
  units: { step: number; ids: number[] };
  longs: AsRay;
  province: number;            // u32 ❓
  fields: number[];            // 2 × u32 ❓
}
/** cAsRay<T>: u32 count, u32 шаг, count·size байт; хранится как i32. */
export interface AsRay { step: number; values: number[] }

/** cEmpireAI (0x80, FUN_08050350) — хвост игрока в сохранении. */
export interface EmpireAI {
  provListTribe: number;       // u8 → +0x4c ❓
  /** По одному на каждую провинцию мира (число — из коллекции провинций, в потоке не хранится). */
  provinces: AIProvince[];
  men: ManList;
  state: number;               // u8 +0x0 📖 шаг автомата
  tribe: number;               // u8 +0x1 📖 номер племени (→ tribe%d.dsc)
  lastGrowthTime: number;      // u32 +0x22 📖
}
/** cAIProvince (0x80537b0, 22 байта в потоке). Имена ❓ — по порядку полей объекта (structs.md). */
export interface AIProvince { army: number; armyRemainder: number; days: number; capitalArmy: number; fadeDays: number; realmUnit: number; transferTimer: number }
