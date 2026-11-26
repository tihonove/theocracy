// Nature4 White Collar (cSpell_Nature4, №22) — mechanics.md §7.4 Nature4: на фазе 1 — осмотр вокруг клетки жреца
// (радиус Nature4_Range, d < 18) и отбор врагов с шансом Nature4_Percent против magicRes[3]; на кадре animFrames + 20
// (soul6.sp0: 9 + 20 = 29) каждый живой отобранный → лама (Man_CloneAsCaste, каста 28: опыт теряется, предметы падают) и
// в племя ЖРЕЦА (Man_SetTribe — ошибка SOUL6_ANY_TRIBE, NATURE4_SQUAD); живёт до Nature4_EndTime. 📖
// Эталон: e-nature4, e-nature4-far — 0 лам из 20: в радиус спирали попали 2 и 0 живых всадников (tests/magic-oracle-nature-soul);
// ✅ этап 27, сцена nature4: всадник → лама племени жреца кадр в кадр (tests/magic-exact.test.ts).

import { PHASE, arr, casterOf, endConc, setPhase, type SpellClass } from '../base.ts';
import { DOING_GHOST, alive } from '../men.ts';
import { selectVictims } from './betray.ts';

const LAMA = 28; // число: каста cMan_Lama (Man_CloneAsCaste(m, 0x1c))
const FLY = 20; // число: «ошейники» летят кадры 1…20 (21 − frame)
const NATURE = 3; // число: сопротивление magicRes[3] (+0x8e)

export const Nature4: SpellClass = {
  sprite: 'soul6', aim: 'none',
  init(sp) { sp.data = { victims: [] }; },
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: {
        endConc(sp, w); sp.frame = 0; setPhase(sp, PHASE.act);
        const c = casterOf(sp, w);
        if (c) sp.data.victims = selectVictims(w, c, w.P.Nature4_Range, w.P.Nature4_Percent, NATURE);
        break;
      }
      case PHASE.act: if (sp.frame === FLY) setPhase(sp, PHASE.act2); break; // полёт ошейников — рисование
      case PHASE.act2: {
        const c = casterOf(sp, w);
        if (sp.frame === sp.animFrames + FLY && c) {
          for (const i of arr(sp, 'victims')) {
            const m = w.body.man(i);
            if (!m || m.doing === DOING_GHOST || !alive(m)) continue;
            const lama = w.body.cloneAsCaste(m, LAMA); // номер прежний (обмен номеров) — manByIndex[node.manIdx] уже лама
            w.body.setTribe(lama, c.tribe);
          }
        }
        if (sp.frame === w.P.Nature4_EndTime) setPhase(sp, PHASE.end);
        break;
      }
      case PHASE.end: return true;
    }
    return false;
  },
};
