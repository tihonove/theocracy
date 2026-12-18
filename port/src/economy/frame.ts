// Экономика открытой провинции (cProvince в «реальном режиме», realMode +0x400fb = 1) 📖.
//   • вход (cProvince::vslot1 0x81c81d0, до realMode = 1): наместник Governor_Run (провинция игрока с наместником),
//     Emulate(сегодня), EatHealBirth(сегодня), UpdateBirthRate (панель); после — мана ИИ и FUN_081ca040 (ядро).
//     Emulate/EatHealBirth здесь за 0 суток (lastEmulateDay уже = сегодня после прохода Realm) — только сдвигают дату;
//   • пока игрок внутри, время Realm заперто: Building_Emulate НЕ зовётся — выработка, стройка, обучение стоят
//     (✅ time.md этапа 1, §2). Кадр cProvince::Do (FUN_081da420): сначала здания (FUN_0813c1b0 → FUN_081b5ba0: vslot1 —
//     звук, у шахты стадия; Building_DispatchCarriers), потом люди (FUN_08147c40) — носильщики и походы работников
//     (work.ts) меняют только места людей и картинку груза.

import { menOf, type GameState, type SimContext } from '../core/index.ts';
import { C } from './ids.ts';
import { isDemolished, masterCasteOf, specOf } from './buildings.ts';
import { alive, unassign } from './men.ts';
import { emulateProvince } from './pass.ts';
import { eatHealBirth } from './food.ts';
import { governorRun, hasGovernor } from './governor.ts';
import { playerOnly, type EconomyRuns } from './runs.ts';
import { buildingsCarriersFrame, resetWork, workersFrame } from './work.ts';

/** Экономика входа в провинцию (часть cProvince::vslot1 0x81c81d0 до FUN_081ca040) 📖. */
export function enterProvinceEconomy(s: GameState, index: number, ctx: SimContext, runs: EconomyRuns = playerOnly): void {
  const p = s.save.game.realm.provinces.items[index];
  if (p.owner === s.save.game.playerTribe && hasGovernor(p)) governorRun(s, index, ctx);
  emulateProvince(s, index, s.save.game.realm.day, ctx, runs);
  eatHealBirth({ st: s, p, index, params: ctx.params, ctx, runs }, s.save.game.realm.day);
  resetWork(p);
}

/** Экономика выхода из провинции (часть cProvince::vslot2 0x81c9110) 📖 ✅ e7-demolish: снесённые постройки (+0xb9) —
 *  Building_EvictMen 0x81b8a00 (люди внутри выходят; их место на карте — модуль людей ❓) и FUN_0813bd40 (удалить из списка);
 *  затем Governor_Run, если провинция игрока с наместником. До этого снесённая постройка стоит «Under Demolition». */
export function leaveProvinceEconomy(s: GameState, index: number, ctx: SimContext): void {
  const p = s.save.game.realm.provinces.items[index];
  // этап 76: FUN_081c9da0 → cMan::ChangeToEmuMode 0x80965a0 у всех людей списков — в конце: vslot42 (+0xb0) = 6 или 7 (жрецы
  // cMan_JudasPriest*::vslot42 → 6) — cProvince::vslot 0xfc (UnassignMan): жрец снят с работы, AssignedMen пирамиды −1; в
  // постройке остаётся (+0xe9) 📖 ✅ запись a-newgame этапа 76 (after.tsg: AssignedMen {} при жрецах внутри)
  for (const l of p.men) for (const m of l ? menOf(l) : []) if (PRIESTS.has(m.caste) && m.workBuilding) unassign(p, m);
  const gone = new Set(p.buildings.filter(isDemolished).map(b => b.index));
  if (gone.size) {
    for (const l of p.men) for (const m of l.singles) if (gone.has(m.building)) m.building = 0;
    p.buildings = p.buildings.filter(b => !gone.has(b.index));
  }
  if (p.owner === s.save.game.playerTribe && hasGovernor(p)) governorRun(s, index, ctx);
  // этап 39: FUN_081c9da0 → ChangeToEmuMode — у живого раба man vslot 0xfc (cMan_Slave::vslot61 0x8251e20): команда носильщика
  // сброшена (цель 0, res1 = res2 = 7, стадия 0) ✅ трассы a/school (кадр 1498 → 1501) и c/slave (964 → 965): все 20 рабов стройки.
  // Картинку груза (поле .tsg) сбрасывает модуль боя в своём ChangeToEmuMode; здесь — живое поле экономики.
  for (const l of p.men) for (const m of l ? l.singles : []) if (m.caste === C.Slave && m.work?.cmd && alive(m)) m.work.cmd = null;
}

/** Касты, у которых cMan vslot42 = 6: пять жрецов (cMan_JudasPriest*::vslot42) 📖; прочие с 6/7 (Vampire, ChPriest) не работники. */
const PRIESTS: ReadonlySet<number> = new Set([C.JudasPriest, C.JudasPriest2, C.JudasPriest3, C.JudasPriest4, C.JudasPriest5]);

/** Кадр экономики открытой провинции (часть cProvince::Do FUN_081da420) 📖: здания — у шахты (cMineBuilding::vslot1
 *  0x81bdac0) стадия 0 → 1, если внутри раб или шахтёр, и носильщики (Building_DispatchCarriers); затем работники. */
export function provinceFrame(s: GameState, index: number, ctx: SimContext): void {
  const p = s.save.game.realm.provinces.items[index];
  for (const b of p.buildings) {
    if (specOf(b.type).kind !== 'mine' || b.stage !== 0) continue;
    const master = masterCasteOf(b);
    const inside = (p.men[b.tribe]?.singles ?? []).some(m => m.building === b.index && (m.caste === C.Slave || m.caste === master));
    if (inside) b.stage = 1;
  }
  if (ctx.economyMen) return; // постройки и люди — модуль боя после шага 4 (SimContext.economyMen, этап 73)
  economyMenFrame(s, index, ctx);
}

/** Постройки (FUN_0813c1b0 — носильщики) и люди экономики (шаг 9) — у оригинала после шага 4 (флаг hostilesPresent):
 *  cProvince::Do FUN_081da420 зовёт FUN_081d7e40, затем FUN_0813c1b0, затем FUN_08147c40 по спискам людей 📖 (этап 73). */
export function economyMenFrame(s: GameState, index: number, ctx: SimContext): void {
  buildingsCarriersFrame(s, index, ctx);
  workersFrame(s, index, ctx);
}
