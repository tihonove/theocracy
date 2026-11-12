// Экономика открытой провинции (cProvince в «реальном режиме», realMode +0x400fb = 1) 📖.
//   • вход (cProvince::vslot1 0x81c81d0, до realMode = 1): наместник Governor_Run (провинция игрока с наместником),
//     Emulate(сегодня), EatHealBirth(сегодня), UpdateBirthRate (панель); после — мана ИИ и FUN_081ca040 (ядро).
//     Emulate/EatHealBirth здесь за 0 суток (lastEmulateDay уже = сегодня после прохода Realm) — только сдвигают дату;
//   • пока игрок внутри, время Realm заперто: Building_Emulate НЕ зовётся — выработка, стройка, обучение стоят
//     (✅ time.md этапа 1, §2). Кадр cProvince::Do (FUN_081da420): сначала здания (FUN_0813c1b0 → FUN_081b5ba0: vslot1 —
//     звук, у шахты стадия; Building_DispatchCarriers), потом люди (FUN_08147c40) — носильщики и походы работников
//     (work.ts) меняют только места людей и картинку груза.

import type { GameState, SimContext } from '../core/index.ts';
import { C } from './ids.ts';
import { masterCasteOf, specOf } from './buildings.ts';
import { emulateProvince } from './pass.ts';
import { eatHealBirth } from './food.ts';
import { governorRun, hasGovernor } from './governor.ts';
import { buildingsCarriersFrame, resetWork, workersFrame } from './work.ts';

/** Экономика входа в провинцию (часть cProvince::vslot1 0x81c81d0 до FUN_081ca040) 📖. */
export function enterProvinceEconomy(s: GameState, index: number, ctx: SimContext): void {
  const p = s.save.game.realm.provinces.items[index];
  if (p.owner === s.save.game.playerTribe && hasGovernor(p)) governorRun(s, index, ctx);
  emulateProvince(s, index, s.save.game.realm.day, ctx);
  eatHealBirth({ st: s, p, index, params: ctx.params, ctx }, s.save.game.realm.day);
  resetWork(p);
}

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
  buildingsCarriersFrame(s, index, ctx);
  workersFrame(s, index, ctx);
}
