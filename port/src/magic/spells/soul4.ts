// Soul4 Spirit of Braveness (cSpell_Soul4, №28) — mechanics.md §7.5.4: отряд командира цели (снимок на фазе 1); ATT/DEF
// +Soul4_ModifyAttack/Defense включаются только на кадре Soul4_EndTime/2 (SOUL4_HALF), снимаются в фазе 4 (кадр 481);
// цель-призрак или гибель жреца — объект удаляется БЕЗ снятия бонусов (SOUL4_LEAK, CASTER_DEATH_NO_UNDO).
// ✅ e-soul4: +10/+10 с кадра 240 по 481 (241 кадр). 📖

import { PHASE, applyGroup, endConc, groupTargetInit, liveTarget, posToGroup, removeGroup, setPhase, type ActiveSpell, type SpellClass, type SpellWorld } from '../base.ts';
import { DOING_GHOST } from '../men.ts';

const ATT = 2, DEF = 3; // число: индексы ATT, DEF в bonus (Man_AddBonusATT 0x8098e40, Man_AddBonusDEF 0x8098e80)
const HALF = 2; // число: Soul4_EndTime / 2 (целое деление)

export const Soul4: SpellClass = {
  sprite: 'soul4', aim: 'man',
  init: groupTargetInit,
  tick(sp, w) {
    const t = liveTarget(sp, w);
    if (!t) return true; // без снятия бонусов
    switch (sp.phase) {
      case PHASE.finished:
        setPhase(sp, PHASE.act); endConc(sp, w); sp.frame = 0;
        applyGroup(sp, w, t, () => {}); // vslot11: в список, effectSpell — рисование
        break;
      case PHASE.act:
        posToGroup(sp, w); // рисование: средняя клетка списка (0x82768f0, case 2/3)
        if (sp.frame === Math.trunc(w.P.Soul4_EndTime / HALF)) { setPhase(sp, PHASE.act2); bonus(sp, w, 1); }
        break;
      case PHASE.act2: posToGroup(sp, w); if (sp.frame === w.P.Soul4_EndTime) setPhase(sp, PHASE.end); break;
      case PHASE.end: bonus(sp, w, -1); return true;
    }
    return false;
  },
  destroy: (sp, w) => removeGroup(sp, w, () => {}), // 0x8277a20: только effectSpell := 0 — бонусы не снимает
};

/** Всем в списке (не призракам): ATT ± Soul4_ModifyAttack, DEF ± Soul4_ModifyDefense (сеттеры — только живым). */
function bonus(sp: ActiveSpell, w: SpellWorld, sign: number): void {
  for (const i of sp.men) {
    const m = w.body.man(i);
    if (!m || m.doing === DOING_GHOST) continue;
    w.body.addBonus(m, ATT, sign * w.P.Soul4_ModifyAttack);
    w.body.addBonus(m, DEF, sign * w.P.Soul4_ModifyDefense);
  }
}
