// Moon1 Anger of the Moon (cSpell_Moon1, №7) — mechanics.md §7.2.1: удар Moon1_Wound на кадре 16 фазы 2 по тому, кто сейчас
// в клетке, где цель была при приказе (ошибка MOON1_FIXED_CELL), и на кадре 28 фазы 3 — по 8 соседям этой клетки. 📖

import { PHASE, endConc, hit, hitNeighbours, setPhase, targetCell, type SpellClass } from '../base.ts';

const DROP = 150; // число: старт картинки на 150 px выше цели (0x8262640)
const FALL = 19; // число: делитель полёта 19 − frame
const HIT_CENTER = 16, TO_PHASE3 = 18, HIT_RING = 28, TO_END = 30; // число: кадры vslot8 0x8262640

export const Moon1: SpellClass = {
  sprite: 'moon1', aim: 'man',
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished:
        endConc(sp, w); setPhase(sp, PHASE.act);
        sp.posX = sp.targetX; sp.posY = sp.targetY - DROP; sp.frame = 0;
        break;
      case PHASE.act: { // кадры 1…18
        const k = FALL - sp.frame; // только рисование
        sp.posX += Math.trunc((sp.targetX - sp.posX) / k); sp.posY += Math.trunc((sp.targetY - sp.posY) / k);
        if (sp.frame === HIT_CENTER) { const c = targetCell(sp); const m = w.body.at(c.x, c.y); if (m) hit(sp, w, m, w.P.Moon1_Wound); }
        if (sp.frame === TO_PHASE3) setPhase(sp, PHASE.act2);
        break;
      }
      case PHASE.act2: // кадры 19…30
        if (sp.frame === HIT_RING) { const c = targetCell(sp); hitNeighbours(sp, w, c.x, c.y, w.P.Moon1_Wound); }
        if (sp.frame === TO_END) setPhase(sp, PHASE.end);
        break;
      case PHASE.end: return true;
    }
    return false;
  },
};
