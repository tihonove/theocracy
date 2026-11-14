// Sun4 Cloud of the Dragon (cSpell_Sun4, №4) — mechanics.md §7.1 Sun4: ATT + Sun4_ModifyAttack командиру цели и его
// подчинённым на момент фазы 1, до кадра Sun4_EndTime фазы 3 (361 такт); смерть командира — досрочный конец; деструктор
// снимает со всех в списке. 📖

import { groupTargetInit, groupTick, removeGroup, type SpellClass } from '../base.ts';

const ATT = 2; // число: индекс ATT в bonus/cur (Man_AddBonusATT 0x8098e40)

export const Sun4: SpellClass = {
  sprite: 'sun4', aim: 'man',
  init: groupTargetInit,
  tick: (sp, w) => groupTick(sp, w, w.P.Sun4_EndTime, m => w.body.addBonus(m, ATT, w.P.Sun4_ModifyAttack)),
  destroy: (sp, w) => removeGroup(sp, w, m => w.body.addBonus(m, ATT, -w.P.Sun4_ModifyAttack)),
};
