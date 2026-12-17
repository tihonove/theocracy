// Команды и события модуля миссий (слияние CommandMap / EventMap ядра) — для окон (кусок Г: брифинг, итог, высадка,
// конец игры — formulas.md §7) и журнала лаборатории. provinceChangeOwner — та же команда, что у Realm и ИИ (исполняет
// Realm); повтор объявления — чтобы модуль миссий не зависел от модуля Realm (как src/ai/events.ts).

declare module '../core/command.ts' {
  interface CommandMap {
    /** Province_ChangeOwner 0x81d6570 (исполняет Realm). */
    provinceChangeOwner: { province: number; tribe: number; /** Флаг Province_ChangeOwner (TransferTribe с понижением «до упора»). */ chain?: boolean };
    /** Кнопка 0x7c0 окна выхода из провинции «бежать» — MissionList_FailAll 0x820f080: активным миссиям провинции
     *  complete := 2 и Finish (тексты провала) 📖 §1.4, §7.3. Окно выхода (этап 14) шлёт её до leaveProvince. */
    missionsFailAll: { tribe: number };
    /** Идти в клетку людей (FUN_080a85d0, userCmd 1; исполняет модуль боя — то же объявление, что в src/combat/orders.ts).
     *  Миссия ведёт вора М3 по пути (Check 0x8219320). */
    manMove: { tribe: number; province: number; men: number[]; x: number; y: number; flag?: boolean; /** «Рекурсия» FUN_080a85d0 (этап 69). */ recursion?: boolean };
  }
  interface EventMap {
    /** Окно cVOMissionInfo (MissionInfo_Show 0x820e7f0 / FUN_0820f500): текст — ключ english.sdb (имя файла
     *  data/mission/text/english/…), фон и накладка — data/mission/<имя>.raw ('' — не найдено ❓). mission 0 — не миссия
     *  (испанцы, конец игры). §7.1. */
    missionInfo: { mission: number; text: string; bg: string; overlay: string };
    /** Сообщение панели (cMsg в очередь DAT_084c912c; М9 — mission09_msg_epites) 📖 §2.9. */
    missionMessage: { mission: number; key: string };
    /** Миссия начата (Initialize — по сроку, или Start входом раньше срока: early). */
    missionStarted: { mission: number; province: number; early: boolean };
    /** Развязка (Finish) с исходом 1 — успех, 2 — провал; silent — без Finish (захват испанцами §1.7, М9 в день М10). */
    missionResult: { mission: number; result: number; silent: boolean };
    /** Таймер обработчика сработал (Fire): 0 Dragon0, 1 Dragon1, 2 Spain0, 3 Spain1. */
    missionTimer: { timer: number; day: number };
    /** Высадка испанцев (cMissionTimer_Spain0/1::Fire): отряд Realm `unit` племени 6 силой `force` в городе провинции;
     *  first — первая высадка (окно missionSpain_info_*). §4.3. */
    spainLanding: { timer: number; province: number; unit: number; force: number; landingsLeft: number; first: boolean };
    /** Ранний приход испанцев (Spain_CheckEarlyArrival 0x81fa6a0): даты перенесены на сегодня + days. §4.2. */
    spainDateReset: { days: number };
    /** Конец игры (cMissionHandler::vslot4 0x8217bc0): код 0 SPAIN / 1 AZTEC / 2 WIN, окно текста, титры после победы. §5. */
    gameEnd: { code: number; text: string; bg: string; overlay: string; credits: boolean };
    /** Здание-цель захвачено («You are captured a mission building.»): флаг 2 снят. */
    missionTargetCaptured: { mission: number; province: number; building: number };
    /** Province_ResetBattle 0x81d7e10 (Start М9): поля боя провинции +0x40e7c, +0x40a4c, +0x40a9c, +0x40aa0 — их нет в .tsg и
     *  в порте; событие для модуля боя/вида ❓. */
    provinceBattleReset: { province: number };
    /** Дракон М6 (cDragon, FUN_08176b70 в клетке (35, 35)) создан / идёт в пещеру (Check: кольцо внесено) — поведения дракона
     *  в порте нет ❓ (assumptions.md, «Не реализовано»). */
    missionDragon: { province: number; action: 'spawn' | 'toCave'; x: number; y: number };
    /** Стена М11/М12 разрушена (FUN_08215c30: тайлы (0x28,0x5f), (0x28,0x60) → 0x19e, (0x29,0x61)); animated — cWallDestruct
     *  (walldestruct.sp0) после ключа, иначе сразу (Start М12). Карта — правки GameState.mapEdits (этап 41). */
    wallDestroyed: { province: number; animated: boolean };
    /** new cWallDestruct в ufoList открытой провинции (М11 Check 0x821e130 — ключ у стены): конструктор 0x8215670 зовёт звук
     *  0x1c (FUN_081a3000) — за 10 кадров до FUN_08215c30 (этап 51). У М12 Start конструктор и FUN_08215c30 — разом
     *  (wallDestroyed с animated = false). */
    wallUfoCreated: { province: number };
    /** Кольцо внесено в дом колец М8 (cBld_Ring::vslot51 0x8295d10): половины 0x18, 0x19 → cMI_RingTogether. */
    ringsJoined: { province: number; man: number };
  }
}

export {};
