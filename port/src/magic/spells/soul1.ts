// Soul1 Daemon of Blood (cSpell_Soul1, №25) — mechanics.md §7.5.1: задержка trunc(21·Rnd − 10) (1 Rnd в конструкторе)
// сдвигает все удары; в фазе 3 — удар Soul1_Wound по цели раз в Soul1_WoundFrame кадров (5 ударов), жрец лечится на
// фактически снятые HP; цель-призрак — объект удаляется сразу (в любой фазе). ✅ c-soul1: 5 ударов по 20 (сопр. 33). 📖

import { rndScaled } from '../../core/index.ts';
import { PHASE, arr, casterOf, endConc, hit, liveTarget, num, setPhase, type SpellClass } from '../base.ts';
import { manPix } from '../geometry.ts';

const DELAY_N = 21, DELAY_K = -10; // число: delay := trunc(−10 + 21·Rnd) (конструктор 0x8271fe0)
const TO_HIT = 10, DIV = 11, TAIL = 36; // число: фаза 3 на delay + 10, делитель полёта delay − f + 11, конец EndTime + 36 + delay
const OFF_X = 20; // число: pos := пиксель жреца + (20, 0) — рисование
// Этап 71 (вид, vslot9 0x8272340): 6 спрайтов в pos + смещение[i] (+0x3d8 + 8i), смещения считает vslot8 0x8273530 — только
// рисование (ГСЧ не тратят, ход не меняют; в .tsg не пишутся — Province.magic). Конструктор 0x8271fe0: x = 0, y = −15 + 6i;
// счётчик +0x414 = 10. x := trunc(5·sin(((2f − 5i) & 31)/5)·g) (fistp при RC = 11 — к нулю): фаза 2 — g = 1; фаза 3 —
// g = (k + 0.25·2(i + 1))/(k + 1), затем k ≠ 0 → k − 1; на переходе в фазу 4 k := 30; фаза 4 при k ≠ 0 — g = 0.25·k·2(i + 1)/(k + 1),
// y − 1, k − 1.
const SPRITES = 6, Y0 = -15, DY = 6, K0 = 10, K_END = 30; // число: 6 спрайтов, y −15…15 шагом 6, +0x414 := 10, на фазе 4 := 0x1e
const WAVE = 0x1f, WAVE_F = 2, WAVE_I = 5, AMP = 5, QUART = 0.25; // число: (f·2 − 5i) & 0x1f, /5.0, ·5.0, 0.25
const wave = (f: number, i: number): number => Math.sin(((f * WAVE_F - WAVE_I * i) & WAVE) / AMP) * AMP;

export const Soul1: SpellClass = {
  sprite: 'soul1', aim: 'man',
  init(sp, w) {
    sp.posX += OFF_X;
    sp.data = { delay: rndScaled(w.rng, DELAY_N, DELAY_K), timer: 0, ox: new Array<number>(SPRITES).fill(0), oy: Array.from({ length: SPRITES }, (_, i) => Y0 + DY * i), k: K0 };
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
        const ox = arr(sp, 'ox');
        for (let i = 0; i < ox.length; i++) ox[i] = Math.trunc(wave(sp.frame, i));
        const d = delay - sp.frame + DIV; // рисование
        // ❓ d = 0 (Rnd == 0 → delay −10, кадр 1) — у оригинала деление на ноль, падение (SOUL1_DIV0); порт не падает: объект
        // удаляется (иначе фаза 2 не кончилась бы никогда — кадр delay + 10 = 0 уже прошёл). Вероятность ≈ 2⁻³².
        if (!d) return true;
        sp.posX += Math.trunc((sp.targetX - sp.posX) / d); sp.posY += Math.trunc((sp.targetY - sp.posY) / d);
        if (sp.frame === delay + TO_HIT) setPhase(sp, PHASE.act2);
        break;
      }
      case PHASE.act2: {
        const ox = arr(sp, 'ox'), g = num(sp, 'k');
        for (let i = 0; i < ox.length; i++) ox[i] = Math.trunc((wave(sp.frame, i) * (g + QUART * (2 * (i + 1)))) / (g + 1)); // число: 2(i + 1)
        if (g !== 0) sp.data.k = g - 1;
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
        if (sp.frame === w.P.Soul1_EndTime + TO_HIT + delay) { setPhase(sp, PHASE.end); sp.data.k = K_END; }
        break;
      }
      case PHASE.end: {
        const g = num(sp, 'k');
        if (g !== 0) {
          const ox = arr(sp, 'ox'), oy = arr(sp, 'oy');
          for (let i = 0; i < ox.length; i++) { ox[i] = Math.trunc((QUART * g * (2 * (i + 1)) * wave(sp.frame, i)) / (g + 1)); oy[i]--; } // число: 2(i + 1)
          sp.data.k = g - 1;
        }
        if (sp.frame === w.P.Soul1_EndTime + TAIL + delay) return true;
        break;
      }
    }
    return false;
  },
};
