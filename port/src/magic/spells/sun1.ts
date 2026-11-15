// Sun1 Sacred Fire (cSpell_Sun1, №1) — stages/9-magic/out/mechanics.md §7.1 Sun1, areas.md «Sun1»: полёт 30 кадров к цели,
// затем каждый кадр до конца анимации — удар по цели и по 8 соседям клетки, где цель была на кадре 30. Всё 📖.

import { PHASE, endConc, hit, hitNeighbours, liveTarget, setPhase, targetCell, type SpellClass } from '../base.ts';
import { manPix } from '../geometry.ts';

/** Длина полёта — DAT_084c7a08 = 30 в .data, не selap (ошибка SUN1_FLY_CONST: константа баланса в коде) 📖. */
export const SUN1_FLY = 30; // число: .data 0x84c7a08 (единственная ссылка 0x825cbd2), в selap.txt нет

export const Sun1: SpellClass = {
  sprite: 'sun1', aim: 'man',
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: endConc(sp, w); setPhase(sp, PHASE.act); sp.frame = 0; break;
      case PHASE.act: {
        const t = liveTarget(sp, w);
        if (t) { const p = manPix(t, w.body); sp.targetX = p.x; sp.targetY = p.y; } // цель «ведётся» каждый кадр
        const div = SUN1_FLY - sp.frame + 1;
        sp.posX += Math.trunc((sp.targetX - sp.posX) / div);
        sp.posY += Math.trunc((sp.targetY - sp.posY) / div);
        if (sp.frame === SUN1_FLY) setPhase(sp, PHASE.act2);
        break;
      }
      case PHASE.act2: {
        let t = liveTarget(sp, w);
        if (t) { const p = manPix(t, w.body); sp.posX = p.x; sp.posY = p.y; }
        t = liveTarget(sp, w);
        if (t) hit(sp, w, t, w.P.Sun1_Wound);
        const c = targetCell(sp); // target не обновляется в фазе 3 — пиксель цели на кадре 30
        hitNeighbours(sp, w, c.x, c.y, w.P.Sun1_Wound);
        if (sp.frame === sp.animFrames) return true; // SPELL_DURATION_BY_SPRITE: 45 − 30 = 15 ударов
        break;
      }
    }
    return false;
  },
};
