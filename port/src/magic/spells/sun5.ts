// Sun5 Flash of Sun (cSpell_Sun5, №5) — mechanics.md §7.1 Sun5, areas.md «Sun5»: 42 вызова ГСЧ в конструкторе (звёзды —
// только картинка), на кадре фазы 1 — ослепление «неприятелей» в прямоугольнике клеток вокруг точки ± Sun5_Radius px
// (1 Rnd на каждого, свой фильтр — ошибка SUN5_NEUTRAL), затем анимация звёзд. 📖

import { rndScaled } from '../../core/index.ts';
import { PHASE, arr, casterOf, endConc, setPhase, type SpellClass } from '../base.ts';
import { rectCells } from '../geometry.ts';

const DELAY_N = 21, DELAY_K = -20; // число: задержка звезды trunc(−20.0 + 21.0·Rnd) (.rodata 0x8413700/0x84136f8)
const ROLL = 101; // число: бросок trunc(101.0·Rnd) (.rodata 0x8413708)
const ALLY = 5, ITEMS = 9; // число: отношение «союз», племя предметов
const RES_MAX = 100; // число: сопротивление обрезается в [0, 100] (short +0x88)
const SUN = 0; // число: сопротивление всегда magicRes[0] (Солнце)

export const Sun5: SpellClass = {
  sprite: 'sun5', aim: 'point',
  init(sp, w) {
    const n = w.P.Sun5_StarCount, R = w.P.Sun5_Radius;
    const delay = new Array<number>(n).fill(0), ox = new Array<number>(n).fill(0), oy = new Array<number>(n).fill(0);
    for (let i = 1; i < n; i++) { // порядок вызовов: задержка, x, y (objdump 0x82603f1…)
      delay[i] = rndScaled(w.rng, DELAY_N, DELAY_K);
      ox[i] = rndScaled(w.rng, 2 * R + 1, -R); // число: 2R + 1 вариантов
      oy[i] = rndScaled(w.rng, 2 * R + 1, -R); // число: 2R + 1 вариантов
    }
    sp.data = { delay, ox, oy };
  },
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: {
        setPhase(sp, PHASE.act2); endConc(sp, w); sp.frame = 0;
        const R = w.P.Sun5_Radius, c = casterOf(sp, w);
        if (!c) return false;
        const rel = w.s.save.game.tribes[c.tribe]?.relation ?? [];
        for (const { x, y } of rectCells(sp.targetX - R, sp.targetY - R, sp.targetX + R, sp.targetY + R)) {
          const m = w.body.at(x, y);
          if (!m || m.tribe === c.tribe || rel[m.tribe] === ALLY || m.tribe === ITEMS) continue;
          const roll = rndScaled(w.rng, ROLL); // и у мёртвых/умирающих (Man_Blind их пропускает)
          const res = Math.max(0, Math.min(RES_MAX, m.magicRes[SUN]));
          if (res <= roll) w.body.blind(m, w.P.Sun5_BlindTime);
        }
        return false;
      }
      case PHASE.act: case PHASE.act2: {
        const delay = arr(sp, 'delay');
        let done = true;
        for (let i = 0; i < delay.length; i++) if (delay[i] < sp.animFrames - 1) { done = false; delay[i]++; }
        return done;
      }
      default: return false;
    }
  },
};
