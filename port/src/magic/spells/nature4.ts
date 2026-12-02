// Nature4 White Collar (cSpell_Nature4, №22) — mechanics.md §7.4 Nature4: на фазе 1 — осмотр вокруг клетки жреца
// (радиус Nature4_Range, d < 18) и отбор врагов с шансом Nature4_Percent против magicRes[3]; на кадре animFrames + 20
// (soul6.sp0: 9 + 20 = 29) каждый живой отобранный → лама (Man_CloneAsCaste, каста 28: опыт теряется, предметы падают) и
// в племя ЖРЕЦА (Man_SetTribe — ошибка SOUL6_ANY_TRIBE, NATURE4_SQUAD); живёт до Nature4_EndTime. 📖
// Эталон: e-nature4, e-nature4-far — 0 лам из 20: в радиус спирали попали 2 и 0 живых всадников (tests/magic-oracle-nature-soul);
// ✅ этап 27, сцена nature4: всадник → лама племени жреца кадр в кадр (tests/magic-exact.test.ts).
// Этап 51: узлы-«ошейники» (betray.ts nodesInit/Fly/Step) — Process 0x826f5c0 фазы 2–3; рисует их vslot9 по жертве 📖.

import { PHASE, arr, casterOf, endConc, setPhase, type SpellClass } from '../base.ts';
import { DOING_GHOST, alive } from '../men.ts';
import { nodesFly, nodesInit, nodesStep, selectVictims } from './betray.ts';

const LAMA = 28; // число: каста cMan_Lama (Man_CloneAsCaste(m, 0x1c))
const FLY = 20; // число: «ошейники» летят кадры 1…20 (21 − frame)
const NATURE = 3; // число: сопротивление magicRes[3] (+0x8e)
const LAST = 19; // число: Process фаза 3 — на кадре 2·animFrames + 0x13 кадр узлов := −1, шаг 0
const GONE = -1; // число: кадр узла −1 — vslot9 его не рисует

export const Nature4: SpellClass = {
  sprite: 'soul6', aim: 'none',
  init(sp) { sp.data = { victims: [] }; },
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: {
        endConc(sp, w); sp.frame = 0; setPhase(sp, PHASE.act);
        const c = casterOf(sp, w);
        if (c) { sp.data.victims = selectVictims(w, c, w.P.Nature4_Range, w.P.Nature4_Percent, NATURE); nodesInit(sp, w, c, arr(sp, 'victims')); }
        break;
      }
      case PHASE.act: nodesFly(sp, w); if (sp.frame === FLY) setPhase(sp, PHASE.act2); break; // полёт ошейников к жертвам (этап 51)
      case PHASE.act2: {
        const c = casterOf(sp, w);
        if (sp.frame === sp.animFrames + FLY) sp.data.step = -1; // этап 51: +0x3e0 = −1 — анимация назад
        if (sp.frame === sp.animFrames + FLY && c) {
          for (const i of arr(sp, 'victims')) {
            const m = w.body.man(i);
            if (!m || m.doing === DOING_GHOST || !alive(m)) continue;
            const lama = w.body.cloneAsCaste(m, LAMA); // номер прежний (обмен номеров) — manByIndex[node.manIdx] уже лама
            w.body.setTribe(lama, c.tribe);
          }
        }
        nodesStep(sp); // этап 51: кадр узлов += шаг
        if (sp.frame === 2 * sp.animFrames + LAST) { sp.data.step = 0; sp.data.nf = arr(sp, 'nf').map(() => GONE); } // число: 2·animFrames — узлы гаснут
        if (sp.frame === w.P.Nature4_EndTime) setPhase(sp, PHASE.end);
        break;
      }
      case PHASE.end: return true;
    }
    return false;
  },
};
