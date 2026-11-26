// Stars4 Dark Flower (cSpell_Stars4, №16) — mechanics.md §7.3 Stars4: DEF + Star4_ModifyDef и ATT + Star4_ModifyAtt отряду
// командира цели (состав — на кадре наложения) до кадра Star4_EndTime фазы 3; без проверки «враг» и сопротивления
// (STARS4_ANY); смерть командира-цели — досрочный конец (и в фазе 0); деструктор снимает со всех в списке. 📖 (0x826a3c0)
// ✅ этап 27, сцена stars4: приказ по прижатому всаднику врага (у этапа 9 щелчок уходил мимо фигуры — ошибка экранной точки
// съёмки на нечётной строке), DEF −10 / ATT −10 на кадре фазы 1, умирающая цель (doing 2) заклинание не снимает — кадр в кадр.

import { groupTargetInit, groupTick, removeGroup, type SpellClass } from '../base.ts';

const ATT = 2, DEF = 3; // число: индексы ATT/DEF в bonus (Man_AddBonusATT 0x8098e40 / Man_AddBonusDEF 0x8098e80)

export const Stars4: SpellClass = {
  sprite: 'stars4', aim: 'man',
  init: groupTargetInit,
  tick: (sp, w) => groupTick(sp, w, w.P.Star4_EndTime, m => { // ApplyToTarget 0x826a830: DEF, затем ATT
    w.body.addBonus(m, DEF, w.P.Star4_ModifyDef); w.body.addBonus(m, ATT, w.P.Star4_ModifyAtt);
  }, false), // позицию за отрядом не ведёт (в cSpell_Stars4::vslot8 нет FUN_08155070 — этап 27, по коду)
  destroy: (sp, w) => removeGroup(sp, w, m => { // RemoveFromTarget 0x826a570
    w.body.addBonus(m, DEF, -w.P.Star4_ModifyDef); w.body.addBonus(m, ATT, -w.P.Star4_ModifyAtt);
  }),
};
