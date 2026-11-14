// Soul1 Daemon of Blood (cSpell_Soul1, №25) — mechanics.md §7.5.1: задержка trunc(21·Rnd − 10) (1 Rnd в конструкторе)
// сдвигает все удары; в фазе 3 — удар Soul1_Wound по цели раз в Soul1_WoundFrame кадров (5 ударов), жрец лечится на
// фактически снятые HP; цель-призрак — объект удаляется сразу (в любой фазе). ✅ c-soul1: 5 ударов по 20 (сопр. 33). 📖

import { rndScaled } from '../../core/index.ts';
import { PHASE, casterOf, endConc, hit, liveTarget, num, setPhase, type SpellClass } from '../base.ts';
import { manPix } from '../geometry.ts';

const DELAY_N = 21, DELAY_K = -10; // число: delay := trunc(−10 + 21·Rnd) (конструктор 0x8271fe0)
const TO_HIT = 10, DIV = 11, TAIL = 36; // число: фаза 3 на delay + 10, делитель полёта delay − f + 11, конец EndTime + 36 + delay
const OFF_X = 20; // число: pos := пиксель жреца + (20, 0) — рисование

export const Soul1: SpellClass = {
  sprite: 'soul1', aim: 'man',
  init(sp, w) {
    sp.posX += OFF_X;
    sp.data = { delay: rndScaled(w.rng, DELAY_N, DELAY_K), timer: 0 };
  },
  tick(sp, w) {
    const t = liveTarget(sp, w);
    if (!t) return true;
    const px = manPix(t, w.body);
    sp.targetX = px.x; sp.targetY = px.y;
    const delay = num(sp, 'delay');
    switch (sp.phase) {
      case PHASE.finished: endConc(sp, w); setPhase(sp, PHASE.act); sp.frame = 0; break;
      case PHASE.act: {
        const d = delay - sp.frame + DIV; // рисование
        // ❓ d = 0 (Rnd == 0 → delay −10, кадр 1) — у оригинала деление на ноль, падение (SOUL1_DIV0); порт не падает: объект
        // удаляется (иначе фаза 2 не кончилась бы никогда — кадр delay + 10 = 0 уже прошёл). Вероятность ≈ 2⁻³².
        if (!d) return true;
        sp.posX += Math.trunc((sp.targetX - sp.posX) / d); sp.posY += Math.trunc((sp.targetY - sp.posY) / d);
        if (sp.frame === delay + TO_HIT) setPhase(sp, PHASE.act2);
        break;
      }
      case PHASE.act2: {
        let k = num(sp, 'timer');
        if (k < 1) {
          const hp0 = t.cur[0];
          hit(sp, w, t, w.P.Soul1_Wound);
          const c = casterOf(sp, w);
          if (c) w.body.addHp(c, hp0 - t.cur[0]); // лечится на снятое (по своему — 0)
          k = w.P.Soul1_WoundFrame;
        }
        sp.data.timer = k - 1;
        sp.posX = px.x; sp.posY = px.y;
        if (sp.frame === w.P.Soul1_EndTime + TO_HIT + delay) setPhase(sp, PHASE.end);
        break;
      }
      case PHASE.end: if (sp.frame === w.P.Soul1_EndTime + TAIL + delay) return true; break;
    }
    return false;
  },
};
