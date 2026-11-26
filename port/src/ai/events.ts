// Команды и события модуля ИИ (слияние CommandMap / EventMap ядра).
// Команды ai* и provinceChangeOwner объявлены и в Realm (src/realm/events.ts) — здесь те же типы повторены, чтобы модуль
// ИИ не зависел от модуля Realm (слияние интерфейсов допускает одинаковые объявления). Шлёт их Realm через ctx.dispatch,
// исполняет ИИ (commands.ts); provinceChangeOwner исполняет Realm.

declare module '../core/command.ts' {
  interface CommandMap {
    /** UCMDEnter_Enter 0x81fa910: отряд-армия `armies` племени `attacker` вошёл в провинцию племени `tribe`. */
    aiUnitEnters: { tribe: number; province: number; attacker: number; armies: number };
    /** cEmpireAI::AddForce 0x8052390 (−1 — в случайную свою провинцию). */
    aiAddForce: { tribe: number; province: number; armies: number };
    /** cEmpireAI::ArmyToUnit 0x8051fb0: армия-число отряда `unit` → люди отряда. */
    aiArmyToUnit: { tribe: number; unit: number; armies: number };
    /** cEmpireAI::SpawnArmy 0x8051e70 / PlaceWorkers 0x8051000 (Province_Annex). */
    aiSpawnArmy: { tribe: number; province: number };
    aiPlaceWorkers: { tribe: number; province: number };
    /** Province_ChangeOwner 0x81d6570 (исполняет Realm). */
    provinceChangeOwner: { province: number; tribe: number; /** Флаг Province_ChangeOwner (TransferTribe с понижением «до упора»). */ chain?: boolean };
    /** Отряд ИИ державы (cEmpireAI::Attack 0x8052440, SendScouts 0x8052f90): армия-число `armies` встаёт в город
     *  провинции `from` с приказом cUCMDEnter в город провинции `to`. Отдаёт think ИИ, исполняет ИИ. */
    aiSendUnit: { tribe: number; from: number; to: number; armies: number };
  }
  interface EventMap {
    /** Шаг автомата EmpireAI_Process (состояние до шага) — для таблицы решений лаборатории. */
    aiStep: { tribe: number; state: number; day: number };
    /** Рост (cEmpireAI::Grow): Δt суток, Σармий своих провинций до и после, остаток переноса, который пропал (u32). */
    aiGrow: { tribe: number; dt: number; before: number; after: number; carryLost: number };
    /** Поход: цель, источник, размер. */
    aiAttack: { tribe: number; from: number; to: number; armies: number };
    /** Переброска «по 1» (SendScouts). */
    aiScout: { tribe: number; from: number; to: number };
    /** Бой числом (cEmpireAI::AttackedProvince): потери нападающего, захват. */
    aiBattle: { tribe: number; province: number; attacker: number; armies: number; lost: number; captured: boolean };
    /** Армия-число → люди (SpawnArmy, ArmyToUnit): сколько людей появилось. */
    aiSpawn: { tribe: number; province: number; men: number; unit?: number };
    /** Люди → армия-число (MenToArmy). */
    aiMenToArmy: { tribe: number; province: number; armies: number };
    /** puts("Hero is arrived to support the AI army.") в cEmpireAI::ArmyToMen. */
    aiHero: { tribe: number; man: number; arrived: boolean };
  }
}

export {};
