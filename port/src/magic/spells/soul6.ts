// Soul6 Souls of Betrayal (cSpell_Soul6, №30) — mechanics.md §7.5.6: на фазе 1 — осмотр вокруг клетки жреца (радиус
// Soul6_Range, d < 18) и отбор врагов с шансом Soul6_Percent против magicRes[4]; на кадре 2·animFrames + 19 (= 37) каждый
// отобранный (не призрак) переходит в племя ЖРЕЦА (Man_SetTribe: отряд распадается; SOUL6_ANY_TRIBE); живёт до
// Soul6_EndTime. ✅ e-soul6-far: перешёл 1 из 10 (в радиусе спирали — 3 живых всадника). 📖

import { PHASE, arr, casterOf, endConc, setPhase, type SpellClass } from '../base.ts';
import { DOING_GHOST } from '../men.ts';
import { selectVictims } from './betray.ts';

const SOUL = 4; // число: сопротивление magicRes[4] (+0x90)
const FLY = 20; // число: души летят кадры 1…20 (21 − frame)
const TURN = 19; // число: переход на кадре 2·animFrames + 19

export const Soul6: SpellClass = {
  sprite: 'soul6', aim: 'none',
  init(sp) { sp.data = { victims: [] }; },
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: {
        endConc(sp, w); sp.frame = 0; setPhase(sp, PHASE.act);
        const c = casterOf(sp, w);
        if (c) sp.data.victims = selectVictims(w, c, w.P.Soul6_Range, w.P.Soul6_Percent, SOUL);
        break;
      }
      case PHASE.act: if (sp.frame === FLY) setPhase(sp, PHASE.act2); break; // полёт душ — рисование
      case PHASE.act2:
        if (sp.frame === 2 * sp.animFrames + TURN) { // число: 2·animFrames
          const c = casterOf(sp, w);
          for (const i of arr(sp, 'victims')) {
            const m = w.body.man(i);
            if (m && m.doing !== DOING_GHOST && c) w.body.setTribe(m, c.tribe);
          }
          setPhase(sp, PHASE.end);
        }
        break;
      case PHASE.end: if (sp.frame === w.P.Soul6_EndTime) return true; break;
    }
    return false;
  },
};
