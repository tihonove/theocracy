// Команды и события такта — сериализуемые данные (JSON). Расширяются модулями без правки ядра:
//
//   declare module '../core/command.ts' {
//     interface CommandMap { buildRoad: { tribe: number; from: number; to: number } }
//     interface EventMap { famine: { province: number } }
//   }
//
// (слияние интерфейсов TypeScript; пример — tests/command-augment.test.ts). Команда = { type: имя } & поля.
// Одни и те же команды отдаёт игрок (ввод), ИИ и лаборатория: у игровых команд есть `tribe` — от чьего имени.

/** Команды ядра: время и экран. Источники — time.md §3, decomp (см. time.ts). */
export interface CoreCommands {
  /** Кнопка Pause нажата: cVOTime::Notify (состояние 1) → FUN_081f93f0 — запереть таймер Realm. */
  pause: {};
  /** Кнопка Pause отжата: cVOTime::Notify (состояние ≠ 1) → FUN_081f9470 — снять ВСЕ запирания. */
  resume: {};
  /** Окно, останавливающее время (письмо, меню, диалог): FUN_081f93f0 — ещё одно запирание. */
  timeLock: {};
  /** Окно закрыто: FUN_081f9430 — снять одно запирание. */
  timeUnlock: {};
  /** Ползунок шкалы времени 1…100: cVOTime::Notify → мс_на_сутки = 1000 / значение. */
  timeScale: { value: number };
  /** Клавиши скорости в Realm (cBigMap → FUN_081f9390): 0 — пауза, >0 — пуск и шкала. */
  speedKey: { value: number };
  /** Войти в провинцию: FUN_081fa470 (время Realm заперто, пока игрок в провинции). */
  enterProvince: { province: number };
  /** Выйти из провинции в Realm: продолжение FUN_081fa470 — Realm остаётся на паузе. `camera` — камера экрана при выходе:
   *  у оригинала она живёт в самой cProvince (+0x40dc0/+0x40dc4 положение, +0x40dd0 вид, +0x400f9 боковая панель) и при
   *  следующем входе та же ✅ этап 30 (c3: prespell.tsg после визита — камера визита; второй вход — без смены камеры). */
  leaveProvince: { camera?: { x: number; y: number; view: number; panel: boolean } };
  /** Этап 68: сообщение в полосу Realm (FUN_08069f40 → FUN_0818d720; core/msgbar.ts). Готовое сообщение (текст, тип, поля) даёт
   *  оболочка по событию realmMessage / economyMessage (app/realm-msg.ts): локали и интервала 60 с симуляция не знает. */
  realmMsgPost: { msg: import('./save/index.ts').BarMsg };
  /** Этап 68: Process полосы Realm (0x818c640): часы сообщений прошли `by` — убрать истёкшие и прочитанные (core/msgbar.ts). */
  realmMsgAge: { by: number };
  /** Этап 68: FUN_0818d5f0 — сообщения провинции прочитаны (выход из неё в Realm, FUN_081fa470). */
  realmMsgRead: { province: number };
}

/** Действия племени — те, что доступны игроку; их же отдаёт ИИ. ЗАГОТОВКИ: поля уточняют этапы 6–11
 *  (каждый может добавить свои команды через CommandMap). Ядро их не исполняет — только передаёт модулям. */
export interface TribeCommands {
  /** Поставить постройку (этап экономики/стройки). */
  build: { tribe: number; province: number; building: number; x: number; y: number };
  /** Снести постройку. */
  demolish: { tribe: number; province: number; building: number };
  /** Работа в провинции: распределение по работам/квоты (cJobHandler). */
  setJob: { tribe: number; province: number; job: number; value: number };
  /** Обучение: квота касты (cJobHandler.eduQuota). */
  train: { tribe: number; province: number; caste: number; count: number };
  /** Поход: отряд из провинции в провинцию по дорогам Realm. */
  march: { tribe: number; from: number; to: number; count: number; men?: number[] };
  /** Дипломатия: предложение/объявление другому племени. */
  diplomacy: { tribe: number; other: number; action: string };
  /** Заклинание (этап 9): жрец `caster` (Man.index) колдует `spell` 1…33 на человека `target` (Man.index) или в точку x, y. */
  cast: { tribe: number; spell: number; province?: number; target?: number; caster?: number; x?: number; y?: number };
  /** Торговля/цены. */
  trade: { tribe: number; province: number; resource: number; amount: number };
}

/** Объекты миссий в ufoList провинции (этап 23): миссия ставит, модуль боя ведёт (stages/23-mechanics/out/dragon.md). Клетки —
 *  клетки карты провинции (не людей). */
export interface MissionObjectCommands {
  /** cMission_Dragon::Start 0x821b390 (и консоль `dragon`): новый cDragon в клетке карты (x, y) — FUN_08176b70 — в ufoList. */
  dragonSpawn: { province: number; x: number; y: number };
  /** cMission_Dragon::Check 0x821b490 (кольцо в пещере): дракону — умереть в клетке карты (x, y) с направлением `dir`
   *  (поля cDragon +0x2c, +0x30, +0x1c; +0x22 := 1). */
  dragonDie: { province: number; x: number; y: number; dir: number };
}

export interface CommandMap extends CoreCommands, TribeCommands, MissionObjectCommands {}

export type CommandType = keyof CommandMap;
export type CommandOf<K extends CommandType> = { type: K } & CommandMap[K];
export type Command = { [K in CommandType]: CommandOf<K> }[CommandType];

/** События такта (для вида, звука, журнала лаборатории). Тоже расширяемы. */
export interface EventMap {
  /** cMsgSender realm+0x5c8, сообщение 0: время остановлено. */
  paused: {};
  /** Сообщение 1: время пошло. */
  resumed: {};
  /** Сообщение 2: прошли сутки (за кадр — от 1 до 10). */
  days: { count: number; day: number };
  /** Изменилась шкала. */
  timeScale: { msPerDay: number };
  enteredProvince: { province: number };
  leftProvince: { province: number };
  /** Исход партии (шов миссий, FUN_081fa4f0). */
  outcome: { result: Outcome; /** Код Realm_CheckGameEnd (gameend.ts GAME_END), если исход — по условию ядра. */ code?: number };
  /** Владелец провинции сменился (Province_ChangeOwner 0x81d6570; шлют Realm и бой). Ядро передаёт его шву миссий
   *  (MissionsModule.ownerChanged). */
  provinceOwner: { province: number; from: number; to: number };
  /** Команду никто не исполнил (модуль-заглушка или ошибка в команде). */
  unhandled: { command: Command; reason: string };
  /** Предупреждение ядра (как printf оригинала, напр. «cGameTimer::Unlock() : object is not locked»). */
  warning: { text: string };
}

export type Outcome = 'won' | 'lost';
export type EventType = keyof EventMap;
export type EventOf<K extends EventType> = { type: K } & EventMap[K];
export type GameEvent = { [K in EventType]: EventOf<K> }[EventType];

/** Есть ли у команды тип из списка (сужение типа). */
export function isCommand<K extends CommandType>(c: Command, type: K): c is Extract<Command, { type: K }> {
  return c.type === type;
}
