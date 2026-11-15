// Moon4 Skin of Stone (cSpell_Moon4, №10) — mechanics.md §7.2.4: DEF + Moon4_ModifyDef отряду командира цели до кадра
// Moon4_EndTime; деструктор снимает со всех в списке (и при досрочном конце). 📖

import { groupTargetInit, groupTick, removeGroup, type SpellClass } from '../base.ts';

const DEF = 3; // число: индекс DEF в bonus/cur (Man_AddBonusDEF 0x8098e80)

export const Moon4: SpellClass = {
  sprite: 'moon4', aim: 'man',
  init: groupTargetInit,
  tick: (sp, w) => groupTick(sp, w, w.P.Moon4_EndTime, m => w.body.addBonus(m, DEF, w.P.Moon4_ModifyDef)),
  destroy: (sp, w) => removeGroup(sp, w, m => w.body.addBonus(m, DEF, -w.P.Moon4_ModifyDef)),
};
