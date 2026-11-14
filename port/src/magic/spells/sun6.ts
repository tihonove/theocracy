// Sun6 Ring of Flame (cSpell_Sun6, №6) — mechanics.md §7.1 Sun6, areas.md «Sun6»: не кольцо — сплошной прямоугольник рамки
// кадра sun6.sp0 вокруг точки + 10 px вниз, каждый кадр 1…29 (кроме жреца). 📖

import { PHASE, endConc, hitFrame, setPhase, type SpellClass } from '../base.ts';
import { spriteFrames } from '../geometry.ts';

const DOWN = 10; // число: сдвиг области +10 px по y (0x8261790)

export const Sun6: SpellClass = {
  sprite: 'sun6', aim: 'point',
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: endConc(sp, w); setPhase(sp, PHASE.act2); sp.frame = 0; break;
      case PHASE.act: setPhase(sp, PHASE.act2); break; // недостижимо (фаза 1 → 3) ❓ — у оригинала трактует target как клетку
      case PHASE.act2:
        hitFrame(sp, w, sp.targetX, sp.targetY, spriteFrames('sun6')[sp.frame], w.P.Sun6_Wound, DOWN);
        if (sp.frame === sp.animFrames - 1) return true;
        break;
    }
    return false;
  },
};
