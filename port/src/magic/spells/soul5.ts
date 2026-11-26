// Soul5 Mouth of the Void (cSpell_Soul5, №29) — mechanics.md §7.5.5: на фазе 1 — список: жрец-подчинённый — весь отряд
// командира (подчинённые, затем командир), одиночка — сам; на кадре Soul5_EndTime/2 — сдвиг cellOf(точка − пиксель жреца)
// (с +1 к строке — SOUL5_ROW) всем живым из списка через Man_Teleport (отложенная команда; место — первое свободное волной
// у клетки, автомат человека: mode 9); живёт до Soul5_EndTime. ✅ e-soul5: (118,240) → (125,230) при щелчке в (126,230). 📖

import { IS_LEADER_CASTE, type Man } from '../../core/index.ts';
import { PHASE, casterOf, endConc, posToGroup, removeGroup, setPhase, type ActiveSpell, type SpellClass } from '../base.ts';
import { cellOf } from '../geometry.ts';
import { DOING_GHOST, alive, inferiorsOf, leaderOf } from '../men.ts';

const HALF = 2; // число: Soul5_EndTime / 2 (целое деление)

export const Soul5: SpellClass = {
  sprite: null, aim: 'point', // анимации нет (animData 0)
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: {
        setPhase(sp, PHASE.act); endConc(sp, w); sp.frame = 0;
        const c = casterOf(sp, w);
        if (!c) break;
        const L = IS_LEADER_CASTE[c.caste] ? null : leaderOf(w.p, c);
        if (L) {
          if (IS_LEADER_CASTE[L.caste]) for (const s of inferiorsOf(w.p, L)) apply(sp, s); // включая самого жреца
          apply(sp, L); // командир — последним
        } else apply(sp, c);
        break;
      }
      case PHASE.act:
        if (sp.frame === Math.trunc(w.P.Soul5_EndTime / HALF)) {
          setPhase(sp, PHASE.act2);
          const d = cellOf(sp.targetX - sp.startX, sp.targetY - sp.startY); // формула «пиксель → клетка» к разности (+1 к y)
          for (const i of sp.men) {
            const m = w.body.man(i);
            if (m && m.doing !== DOING_GHOST) w.body.teleport(m, m.x + d.x, m.y + d.y);
          }
        }
        break;
      case PHASE.act2: posToGroup(sp, w); if (sp.frame === w.P.Soul5_EndTime) setPhase(sp, PHASE.end); break; // рисование (0x8277ec0, case 3)
      case PHASE.end: return true;
    }
    return false;
  },
  destroy: (sp, w) => removeGroup(sp, w, () => {}), // vslot12: effectSpell := 0
};

/** vslot11 0x8278c90: только живого — в список (effectSpell — рисование). */
function apply(sp: ActiveSpell, m: Man): void { if (alive(m)) sp.men.push(m.index); }
