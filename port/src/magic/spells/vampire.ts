// Vampire1 / Vampire2 Daemon Touch / Advanced Daemon Touch (cSpell_Vampire1/2, №31/32) — mechanics.md §7.2.7: заклинание
// вампира (каста 38) и короля вампиров (39); цена в объект не пишется (0) — без маны и опыта (VAMPIRE_FREE), дальность —
// база cSpell 3·обзор − 3. Фаза 2 — один такт (pos := цель); фаза 3 — раз в *_WoundFrame кадров удар *_Wound по цели, где
// бы она ни была, и по 8 соседям клетки цели на момент приказа; конец на кадре animFrames (veres.spn — 25). Код V1 и V2
// одинаков, отличаются только числами. 📖 (V1 0x825aff0, V2 0x825bcd0)

import type { ParamKey } from '../../core/index.ts';
import { PHASE, endConc, hit, hitNeighbours, liveTarget, num, setPhase, targetCell, type SpellClass } from '../base.ts';
import { manPix } from '../geometry.ts';

function vampire(wound: ParamKey, every: ParamKey): SpellClass {
  return {
    sprite: 'veres', aim: 'man',
    init(sp) { sp.data = { timer: 0 }; }, // woundTimer +0x3d8 = 0
    tick(sp, w) {
      switch (sp.phase) {
        case PHASE.finished: endConc(sp, w); setPhase(sp, PHASE.act); sp.frame = 0; break;
        case PHASE.act: { // ровно один такт
          setPhase(sp, PHASE.act2);
          const t = liveTarget(sp, w);
          if (t) { const p = manPix(t, w.body); sp.posX = p.x; sp.posY = p.y; } else { sp.posX = sp.targetX; sp.posY = sp.targetY; }
          break;
        }
        case PHASE.act2: {
          let t = num(sp, 'timer');
          if (t < 1) {
            const m = liveTarget(sp, w);
            if (m) { const p = manPix(m, w.body); sp.posX = p.x; sp.posY = p.y; hit(sp, w, m, w.P[wound]); }
            const c = targetCell(sp); // клетка цели НА МОМЕНТ ПРИКАЗА (target не обновляется)
            hitNeighbours(sp, w, c.x, c.y, w.P[wound]);
            t = w.P[every];
          }
          sp.data.timer = t - 1;
          if (sp.frame === sp.animFrames) return true;
          break;
        }
      }
      return false; // фаза 4 не наступает
    },
  };
}

export const Vampire1 = vampire('Vampire1_Wound', 'Vampire1_WoundFrame');
export const Vampire2 = vampire('Vampire2_Wound', 'Vampire2_WoundFrame');
