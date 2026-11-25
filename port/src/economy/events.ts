// События экономики (для вида, звука, журнала). Сообщения провинции — те же номера, что cMsgSender оригинала
// (FUN_0806a170(&DAT_0859b8a0, номер, провинция, здание)) 📖; тексты — для журнала порта.

import type { Building } from '../core/index.ts';

/** Номера сообщений провинции (balance/*.md; ❓ у 4, 6, 7 — смысл по коду, текст в игре не сверен). */
export const MSG = {
  built: 2,            // число: «Building completed» (Building_ConstructStep) 📖 ✅ журнал эталона
  starving: 3,         // число: голод (Province_EatHealBirth) 📖 ✅ «Starving»
  storeFull: 4,        // число: свободно в складах < 10 ❓ смысл (FUN_081d4510)
  unemployed: 5,       // число: занятых рабов < 31 % 📖 ✅ «Unemployed workers»
  noResource: 6,       // число: стройке нечего взять, и ресурс никто не производит ❓
  noProduction: 7,     // число: стройке нечего взять ❓
  noSlaves: 8,         // число: стройке нечего взять, рабов нет ❓
  jewelryNoSlave: 8,   // число: ювелирка без раба (JewelryBuilding_Produce) 📖
  noBuilder: 9,        // число: цена в драгоценностях, строителя нет 📖
  mineExhausted: 0x11, // число: шахта истощена (MineBuilding_Produce) 📖
} as const; // число: номера сообщений cMsgSender (коды оригинала)

declare module '../core/command.ts' {
  interface EventMap {
    /** Сообщение провинции (номер MSG); building — хэндл здания (Building.index), если есть. */
    economyMessage: { province: number; code: number; building?: number };
    /** Родились рабы (Province_EatHealBirth). */
    born: { province: number; count: number };
    /** Обучен человек: каста раба сменилась (School_EducationEmulation). */
    educated: { province: number; building: number; caste: number; man: number };
    /** Человек умер от голода (HP дошло до 0 в EatHealBirth). */
    starved: { province: number; man: number };
    /** Постройку здесь поставить нельзя (cWarningMsg): code — DAT_0865a120 (place.ts PLACE), warning — строка локали. */
    buildRefused: { province: number; building: number; x: number; y: number; code: number; warning: string };
    /** Провинция игрока опустела на 10 суток и ушла нейтралам (Province_ChangeOwner(prov, 7, 1)). */
    provinceLost: { province: number; to: number };
    /** Постройка поставлена (FUN_081e0510 @0x81e13c5 — place.wav; этап 21): хэндл, тип, клетка, племя. */
    buildingPlaced: { province: number; building: number; btype: number; tribe: number; x: number; y: number };
    /** Снос принят (cVOBldPanel::Notify — demolish.wav; этап 21). */
    buildingDemolished: { province: number; building: number; tribe: number };
    /** Hall of Wonders: раб ушёл на Wonderbow (Man_Die в cBld_Armourer::vslot12 0x827ec70; printf «Slave died...%ld left,
     *  %ld needed»: left — ещё не хватает сверх назначенных, needed — ещё нужно рабов на изделие). */
    armourySlaveDied: { province: number; building: number; man: number; left: number; needed: number };
    /** Hall of Wonders выпустил Wonderbow (каста 40) — номер нового человека. */
    wonderbowMade: { province: number; building: number; man: number };
  }
}

export interface MsgTarget { index: number; ctx: { emit(e: import('../core/index.ts').GameEvent): void } }

/** Послать сообщение провинции. */
export function msg(e: MsgTarget, code: number, b?: Building): void {
  e.ctx.emit({ type: 'economyMessage', province: e.index, code, ...(b ? { building: b.index } : {}) });
}
