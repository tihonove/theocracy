// Moon6 Grey Death (cSpell_Moon6, №12) — mechanics.md §7.2.6: на фазе 1 — Moon6_Warriors клеток спиралью Spell_FindFreeCell
// от клетки жреца (MOON6_SPIRAL_PARITY), на кадре animFrames — каменные воины (каста 4, CreateMan: занятая/непроходимая
// клетка — пусто, по 2 Rnd на созданного) с анимацией появления (doing 9); живут до кадра Moon6_EndTime; деструктор
// убивает живых воинов (и при гибели жреца). 📖

import { PHASE, arr, casterOf, endConc, findFreeCell, setPhase, spiralStart, type SpellClass } from '../base.ts';
import { DOING_DYING, DOING_GHOST } from '../men.ts';

const STONEWARRIOR = 4; // число: каста cMan_Stonewarrior
const DOING_APPEAR = 9; // число: doing 9 — анимация появления
const HP = 0; // число: индекс HP

export const Moon6: SpellClass = {
  sprite: 'moon6', aim: 'none',
  init(sp, w) {
    const c = w.body.man(sp.caster);
    sp.data = { cx: [], cy: [], men: [] };
    if (c) spiralStart(sp, c.x, c.y); // 0x8266810: клетка жреца при приказе
  },
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: {
        setPhase(sp, PHASE.act); endConc(sp, w); sp.frame = 0;
        for (let i = 0; i < w.P.Moon6_Warriors; i++) { const p = findFreeCell(sp, w); arr(sp, 'cx')[i] = p.x; arr(sp, 'cy')[i] = p.y; }
        break;
      }
      case PHASE.act:
        if (sp.frame === sp.animFrames) {
          const c = casterOf(sp, w);
          const cx = arr(sp, 'cx'), cy = arr(sp, 'cy'), men = arr(sp, 'men');
          for (let i = 0; i < cx.length; i++) {
            if (!w.body.at(cx[i], cy[i]) && c) men[i] = w.body.createMan(cx[i], cy[i], STONEWARRIOR, c.tribe)?.index ?? 0;
            const m = w.body.man(men[i] ?? 0);
            if (m && m.doing !== DOING_GHOST) w.body.setDoing(m, DOING_APPEAR);
          }
          setPhase(sp, PHASE.act2);
        }
        break;
      case PHASE.act2: if (sp.frame >= w.P.Moon6_EndTime) setPhase(sp, PHASE.end); break;
      case PHASE.end: return true;
    }
    return false;
  },
  destroy(sp, w) { // 0x8266b60: живым воинам (не призрак, hp > 0, doing ≠ 2) — Man_Die
    for (const i of arr(sp, 'men')) {
      const m = w.body.man(i);
      if (m && m.doing !== DOING_GHOST && m.cur[HP] > 0 && m.doing !== DOING_DYING) w.body.die(m);
    }
  },
};
