// Sun3 Daemon Ball (cSpell_Sun3, №3) — mechanics.md §7.1 Sun3, areas.md «Sun3»: шар летит Sun3_Dist «клеток» к точке, каждый
// кадр полёта 1…30 бьёт прямоугольник рамки кадра sun3.sp0 вокруг себя (кроме жреца); взрыва нет. 📖

import { PHASE, endConc, hitFrame, setPhase, type SpellClass } from '../base.ts';
import { spriteFrames } from '../geometry.ts';

const CELL = 32; // число: Spell_SetFlightDistance — n клеток по 32 px
const V_NUM = 9216, V_DEN = 3600; // число: метрика ×1,6 по вертикали: dirY²·0x2400/0xe10 (0x8157530)

export const Sun3: SpellClass = {
  sprite: 'sun3', aim: 'point',
  init(sp, w) {
    // Spell_SetFlightDistance(Sun3_Dist) 0x8157530: L = ⌊√(dirX² + ⌊dirY²·9216/3600⌋)⌋ (fistpl при RC = 11 — к нулю; этап 27,
    // ✅ запись sun3: цель 4112, не 4108); dir = dir·32·n/L (к нулю)
    const n = w.P.Sun3_Dist;
    const L = Math.trunc(Math.sqrt(sp.dirX * sp.dirX + Math.trunc((sp.dirY * V_NUM * sp.dirY) / V_DEN)));
    if (L === 0) return; // ❓ SUN3_DIV0: точка — клетка жреца → у оригинала деление на ноль (падение); порт — шар стоит на месте
    sp.dirX = Math.trunc((sp.dirX * CELL * n) / L);
    sp.dirY = Math.trunc((n * sp.dirY * CELL) / L);
    sp.targetX = sp.dirX + sp.startX; sp.targetY = sp.dirY + sp.startY;
  },
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: endConc(sp, w); setPhase(sp, PHASE.act); sp.frame = 0; return false; // pos = пиксель жреца сейчас
      case PHASE.act: {
        sp.posX += Math.trunc(sp.dirX / sp.animFrames); sp.posY += Math.trunc(sp.dirY / sp.animFrames); // /31, к нулю
        hitFrame(sp, w, sp.posX, sp.posY, spriteFrames('sun3')[sp.frame], w.P.Sun3_Wound);
        return sp.frame === sp.animFrames - 1; // кадр 30 — последний (удар на нём есть)
      }
      default: return false;
    }
  },
};
