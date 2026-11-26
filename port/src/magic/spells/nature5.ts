// Nature5 Help from Nature (cSpell_Nature5, №23) — mechanics.md §7.4 Nature5: цель → её командир; отряд (снимок на фазе 1)
// лечится на Nature5_Heal и избавляется от яда каждые Nature5_HealFrame кадров (кадры 1, 7, …, 235 — 40 раз) до
// Nature5_EndTime; гибель командира-цели обрывает заклинание в любой фазе (проверка до switch). Свой/чужой не проверяется. 📖
// ✅ e-nature5-heal2: +2 каждые 6 кадров, объект 240 кадров.

import { PHASE, applyGroup, endConc, groupTargetInit, liveTarget, num, posToGroup, removeGroup, setPhase, type SpellClass } from '../base.ts';
import { DOING_GHOST } from '../men.ts';

const TIMER0 = -1; // число: healTimer +0x3d8 := −1 (конструктор 0x826fed0)

export const Nature5: SpellClass = {
  sprite: 'nature5', aim: 'man',
  init(sp, w) { groupTargetInit(sp, w); sp.data = { timer: TIMER0 }; },
  tick(sp, w) {
    const t = liveTarget(sp, w);
    if (!t) return true;
    switch (sp.phase) {
      case PHASE.finished:
        setPhase(sp, PHASE.act2); endConc(sp, w); sp.frame = 0;
        applyGroup(sp, w, t, () => {}); // vslot11: в список, effectSpell — рисование
        break;
      case PHASE.act: case PHASE.act2: {
        posToGroup(sp, w); // рисование: средняя клетка списка (0x8270060, case 2/3)
        let k = num(sp, 'timer');
        if (k <= 0) {
          for (const i of sp.men) {
            const m = w.body.man(i);
            if (m && m.doing !== DOING_GHOST) { w.body.addHp(m, w.P.Nature5_Heal); w.body.setPoison(m, 0); }
          }
          k = w.P.Nature5_HealFrame;
        }
        sp.data.timer = k - 1;
        if (sp.frame === w.P.Nature5_EndTime) setPhase(sp, PHASE.end);
        break;
      }
      case PHASE.end: return true;
    }
    return false;
  },
  destroy: (sp, w) => removeGroup(sp, w, () => {}), // vslot12: effectSpell := 0 — откатывать нечего
};
