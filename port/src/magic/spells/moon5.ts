// Moon5 Shroud of the Moon (cSpell_Moon5, №11) — mechanics.md §7.2.5: отряду командира цели hideTime += Moon5_EndTime
// (Man_AddHideTime — без проверки «жив», без потолка); объект живёт до кадра Moon5_EndTime, снятие невидимость не убирает
// (MOON5_NO_REMOVE). Невидимость дальше убывает в автомате человека (бой: frameTick, бит «виден»). 📖

import { groupTargetInit, groupTick, removeGroup, type SpellClass } from '../base.ts';

const U16 = 0xffff; // число: (u16)Moon5_EndTime — аргумент Man_AddHideTime

export const Moon5: SpellClass = {
  sprite: null, aim: 'man',
  init: groupTargetInit,
  tick: (sp, w) => groupTick(sp, w, w.P.Moon5_EndTime, m => w.body.addHideTime(m, w.P.Moon5_EndTime & U16)),
  destroy: (sp, w) => removeGroup(sp, w, () => {}),
};
