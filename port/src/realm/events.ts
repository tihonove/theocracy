// Команды и события модуля Realm (слияние CommandMap / EventMap ядра). Команды ai* — шов к модулю ИИ (этап 11): Realm
// доводит вход отряда до «армии-числа» и отдаёт решение ИИ владельца (cEmpireAI::AttackedProvince, AddForce, ArmyToUnit,
// SpawnArmy, PlaceWorkers); без ИИ (заглушка) — событие unhandled, армия пропадает ❓ (assumptions.md).

declare module '../core/command.ts' {
  interface CommandMap {
    /** Окно приказа отряду (cUnitCMDReq::Notify 0x82d8d00, 1): идти в город провинции и ждать (GoTown + Wait). */
    unitGo: { tribe: number; unit: number; province: number };
    /** То же, 2: войти в свою провинцию (cUCMDTenting). */
    unitTent: { tribe: number; unit: number; province: number };
    /** То же, 4: войти в провинцию с боем (cUCMDEnter, маршрут режима 1). */
    unitEnter: { tribe: number; unit: number; province: number };
    /** Смена владельца провинции (Province_ChangeOwner 0x81d6570) — для ИИ и миссий. */
    provinceChangeOwner: { province: number; tribe: number; /** Флаг Province_ChangeOwner (TransferTribe с понижением «до упора»). */ chain?: boolean };
    /** Шов ИИ: отряд-армия `armies` племени `attacker` вошёл в провинцию племени `tribe` (UCMDEnter_Enter → AttackedProvince
     *  у владельца, остаток — AddForce нападающему; attacker = tribe — только AddForce). */
    aiUnitEnters: { tribe: number; province: number; attacker: number; armies: number };
    /** Шов ИИ: cEmpireAI::AddForce — армии в провинцию (−1 — в случайную свою). */
    aiAddForce: { tribe: number; province: number; armies: number };
    /** Шов ИИ: cEmpireAI::ArmyToUnit — армия-число отряда → люди в отряде (до входа в провинцию игрока). */
    aiArmyToUnit: { tribe: number; unit: number; armies: number };
    /** Шов ИИ: cEmpireAI::SpawnArmy / PlaceWorkers (Province_Annex). */
    aiSpawnArmy: { tribe: number; province: number };
    aiPlaceWorkers: { tribe: number; province: number };
  }
  interface EventMap {
    /** Сообщение панели сообщений (FUN_0806a170 / FUN_08069fd0, код). */
    realmMessage: { code: number; province?: number; unit?: number; tribe?: number };
    /** cMsgSender realm+0x5b8: «племя from ↔ to» (Realm_SendTribeMsg). */
    tribeMessage: { from: number; to: number };
    /** Письмо игроку (FUN_08162390): объявление войны (6), разрыв союза (0), торговли (2), закрытие границ (4); before —
     *  отношение игрока к державе ДО действия (по нему текст письма о войне, этап 90). */
    diplomacyLetter: { tribe: number; code: number; before: number };
    /** Ответ на действие Diplomacy (окно cDipTextBox): согласие, отношение до действия. */
    diplomacyResult: { tribe: number; other: number; action: string; accepted: boolean; before: number };
    provinceOwner: { province: number; from: number; to: number };
    provinceToSpain: { province: number };
    provinceAttacked: { province: number };
    unitCreated: { unit: number; tribe: number; province: number };
    unitGone: { tribe: number };
    unitEntered: { province: number; tribe: number };
    battleTurn: { phase: 'before' | 'after'; player: number; enemy: number };
    autobattle: { province: number; kind: 'emulate' | 'escape'; turns: number; won: boolean; unit?: number };
    annexed: { province: number; from: number; to: number };
  }
}

export {};
