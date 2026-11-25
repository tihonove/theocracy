// Цикл оружейной Hall of Wonders (cBld_Armourer, класс cArmouryBuilding): рабы и дерево → Wonderbow (cMan_Dragonkiller,
// каста 40). Разбор — stages/23-mechanics/out/wonderbow.md. Пометки: 📖 код, ✅ эталон, ❓ предположение.
//   Рецепт — ArmouryBuilding_SetRecipe 0x81bcdf0 (конструкторы cBld_Armourer 0x827e790 / 0x827e8c0):
//     itemTime = H_ARMOURER_SLAVE_CATAPULT_IN_HOURS · HOUR_SECONDS (+0x180), woodPerItem = H_ARMOURER_WoodToCatapult (+0x178),
//     slavesPerItem = H_ARMOURER_SLAVE_IN_CATAPULT (+0x17c).
//   Состояние — 4 × u32 сохранения (Building.armoury): [0] slavesUsed +0x184, [1] woodUsed +0x188, [2] +0x18c (оба
//     конструктора пишут 1, после чтения из потока — тоже), [3] workTime +0x190 (секунды) 📖 names/fields.tsv ✅ a4-s3 [0,0,1,0].
//   Ход — cBld_Armourer::vslot12 0x827ec70 («cArmouryBuilding::ProductionEmulation»), из Building_Emulate 0x81b6590 за
//     прошедшие секунды; числа панели — vslot64 0x827f830 (Days left), cArmouryBuilding::vslot62 0x81bccf0 («работает»).

import { menOf, SECONDS_PER_DAY, SECONDS_PER_HOUR, type Building, type Man, type Params, type Province } from '../core/index.ts';
import { C, DOING, R } from './ids.ts';
import { takeStock } from './stock.ts';
import { createMan, leaveBuildingClosed, unassign, VOID_REASON } from './men.ts';
import type { EmuCtx } from './emulate.ts';

/** Индексы Building.armoury (поля cArmouryBuilding в порядке потока сохранения 0x81bce20) 📖. */
export const ARM = { slavesUsed: 0, woodUsed: 1, unk18c: 2, workTime: 3 } as const; // число: индексы 4 × u32 +0x184…+0x190
/** +0x18c: оба конструктора (и после чтения потока) пишут 1 📖 0x827e790, 0x827e8c0; смысл не разобран ❓. */
export const ARM_UNK18C = 1; // число: значение поля +0x18c из конструкторов cBld_Armourer
const U32 = 0x100000000; // число: модуль u32 (workTime — uint в 0x827ec70)
const NONE = -1; // число: «----» — vslot64 возвращает 0xffffffff

/** Рецепт (ArmouryBuilding_SetRecipe 0x81bcdf0) 📖: время изделия в секундах, дерева и рабов на изделие. */
export function armouryRecipe(params: Params): { itemTime: number; woodPerItem: number; slavesPerItem: number } {
  return {
    itemTime: params.H_ARMOURER_SLAVE_CATAPULT_IN_HOURS * SECONDS_PER_HOUR,
    woodPerItem: params.H_ARMOURER_WoodToCatapult,
    slavesPerItem: params.H_ARMOURER_SLAVE_IN_CATAPULT,
  };
}

/** Шаг цикла (0x827ec70: uVar3 = itemTime / AssignedMen[раб], деление uint): за шаг уходит одна единица дерева; при рабах 0
 *  цикла нет 📖. */
export const armouryStep = (itemTime: number, slaves: number): number => (slaves === 0 ? 0 : Math.floor(itemTime / slaves));

/** «Ещё не хватает рабов» (0x827ec70, cVOBldHWeap::vslot2 0x80f2be0): need = slavesPerItem − slavesUsed (uint); больше
 *  назначенных — need − назначенные, иначе 0 📖. */
export function armourySlavesShort(slavesPerItem: number, slavesUsed: number, assigned: number): number {
  const need = (slavesPerItem - slavesUsed) >>> 0;
  return assigned < need ? need - assigned : 0;
}

/** Days left (cBld_Armourer::vslot64 0x827f830) 📖: рабов нет или дерева в провинции нет (vslot68 resTotal[2] = 0) — −1
 *  («----»); иначе (woodPerItem − woodUsed) · (itemTime / рабы) / DAY_SECONDS — целые uint. */
export function armouryDaysLeft(woodLeft: number, itemTime: number, slaves: number, provinceWood: number): number {
  if (slaves === 0 || provinceWood === 0) return NONE;
  return Math.floor(((woodLeft * armouryStep(itemTime, slaves)) % U32) / SECONDS_PER_DAY);
}

/** «Работает» (cArmouryBuilding::vslot62 0x81bccf0): дерево ещё нужно, в провинции оно есть, рабы назначены 📖. */
export const armouryWorking = (woodLeft: number, provinceWood: number, slaves: number): boolean =>
  woodLeft !== 0 && provinceWood !== 0 && slaves !== 0;

/** Поля оружейной (новое здание: нули и +0x18c = 1). */
export function armouryOf(b: Building): number[] {
  if (!b.armoury) b.armoury = [0, 0, ARM_UNK18C, 0];
  return b.armoury;
}

/** Days left здания по провинции (vslot64): дерево провинции — resTotal[2] (Ledger.total / provinceStock ядра). */
export function armouryDaysLeftOf(b: Building, params: Params, provinceWood: number): number {
  const a = b.armoury ?? [0, 0, ARM_UNK18C, 0], rec = armouryRecipe(params);
  return armouryDaysLeft(rec.woodPerItem - a[ARM.woodUsed], rec.itemTime, b.assignedMen[C.Slave], provinceWood);
}

// ------------------------------------------------------------------ ход цикла

/** Man_Die 0x8098980 раба в закрытой провинции (время Realm идёт только при закрытой — время заперто в открытой 📖
 *  этап 7): HP 0; FUN_080974d0 → Man_Vaporize (doing 10; в здании — cProvince::vslot36 LeaveBuilding: +0xfc = 2,
 *  +0x100 = здание, места нет, из людей здания вон), затем снять с работы (vslot61) 📖. Предметов у раба нет, отряда нет ❓. */
function slaveDie(p: Province, m: Man): void {
  m.cur[0] = 0;
  if (m.building) leaveBuildingClosed(p, m);
  m.doing = DOING.ghost;
  unassign(p, m);
}

/** Человек по номеру среди людей провинции (manByIndex). */
function manAt(p: Province, index: number): Man | undefined {
  for (const l of p.men) for (const m of menOf(l)) if (m.index === index) return m;
  return undefined;
}

/** Изделие готово (ветка «woodUsed == woodPerItem» 0x827ec70) 📖: добрать рабов — сначала по одному из людей внутри здания
 *  (первый раб списка +0x90; цикл повторён в коде дважды), пока не хватает и назначенные есть; затем, если назначенные
 *  остались, — из назначенных одиночек племени здания, что не внутри (cProvince::vslot64 0x81d43d0); не добрано — выход
 *  (return из всего vslot12). Добрано — CreateMan касты 40 племени здания в (−1, −1) (cProvince::vslot55 0x81d79b0;
 *  провинция закрыта — без места), +0xfc = 2, +0x100 = здание; woodUsed = slavesUsed = 0. Возврат — продолжать ли цикл. */
function finishItem(e: EmuCtx, b: Building, a: number[], rec: ReturnType<typeof armouryRecipe>): boolean {
  const need = () => (rec.slavesPerItem - a[ARM.slavesUsed]) >>> 0;
  const short = () => armourySlavesShort(rec.slavesPerItem, a[ARM.slavesUsed], b.assignedMen[C.Slave]);
  const kill = (m: Man) => {
    slaveDie(e.p, m);
    a[ARM.slavesUsed]++;
    e.ctx.emit({ type: 'armourySlaveDied', province: e.index, building: b.index, man: m.index, left: short(), needed: need() });
  };
  for (let pass = 0; pass < 2; pass++) // число: два одинаковых цикла подряд в 0x827ec70
    while (need() > short()) {
      const m = b.workers.map(i => manAt(e.p, i)).find(x => x?.caste === C.Slave);
      if (!m) break;
      kill(m);
    }
  if (b.assignedMen[C.Slave] !== 0 && a[ARM.slavesUsed] !== rec.slavesPerItem) {
    const outside = (e.p.men[b.tribe]?.singles ?? []).filter(m => m.caste === C.Slave && m.workBuilding === b.index && m.building !== b.index);
    for (const m of outside) {
      if (a[ARM.slavesUsed] === rec.slavesPerItem) break;
      kill(m);
    }
  }
  if (a[ARM.slavesUsed] !== rec.slavesPerItem) return false;
  const w = createMan(e.st, e.p, C.Dragonkiller, b.tribe, VOID_REASON.fromBuilding, e.ctx);
  w.unk100 = b.index;
  a[ARM.woodUsed] = 0;
  a[ARM.slavesUsed] = 0;
  e.ctx.emit({ type: 'wonderbowMade', province: e.index, building: b.index, man: w.index });
  return true;
}

/** cBld_Armourer::vslot12 0x827ec70 📖: при назначенных рабах workTime += секунды; пока workTime ≥ шаг (itemTime / рабы на
 *  входе): workTime −= шаг; дерево не набрано — одна единица: со склада здания (кэш have/added, Building_TakeStock), а если
 *  там нет — из запасов провинции (кэш have), а если и там нет — выход (шаг потерян); набрано — изделие (finishItem). */
export function armouryEmulate(e: EmuCtx, b: Building, sec: number): void {
  const n = b.assignedMen[C.Slave];
  if (n === 0) return;
  const a = armouryOf(b), rec = armouryRecipe(e.params), c = e.c;
  a[ARM.workTime] = (a[ARM.workTime] + sec) % U32;
  const step = armouryStep(rec.itemTime, n);
  if (step === 0) return; // в оригинале — вечный цикл (itemTime < рабов); при selap не бывает ❓
  while (step <= a[ARM.workTime]) {
    a[ARM.workTime] -= step;
    if (rec.woodPerItem !== a[ARM.woodUsed]) {
      if (b.stock[R.wood] === 0) {
        if (c.have[R.wood] === 0) return;
        c.have[R.wood]--;
      } else {
        c.have[R.wood]--; c.added[R.wood]--;
        takeStock(b, R.wood, 1);
      }
      a[ARM.woodUsed]++;
      if (rec.woodPerItem !== a[ARM.woodUsed]) continue;
    }
    if (!finishItem(e, b, a, rec)) return;
  }
}
