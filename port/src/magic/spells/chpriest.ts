// ChPriest (cSpell_ChPriest, №33) — mechanics.md §7.2.8: заклинание иезуита (каста 27) снимает заклинание, которое цель
// держит (currentSpell +0x1ac). vslot8 зовётся и в фазе 0, поэтому бросок и отмена — на первом же такте объекта; бросок
// trunc(101·Rnd) < 101 — всегда (CHPRIEST_ALWAYS: шанс 100 %, 1 вызов ГСЧ). Цели нет / призрак / не колдует — удалить без
// ГСЧ. Цена 0, анимации нет, дальность — база 3·обзор − 3. 📖 (0x825a980)

import { rndScaled } from '../../core/index.ts';
import { PHASE, liveTarget, type SpellClass } from '../base.ts';

const ROLL = 101; // число: ROUND(0 + 101.0·Rnd) (.rodata)
const SUCCESS_BELOW = 101; // число: < 0x65 — отмена (всегда)
const WAIT_FRAMES = 10; // число: фаза 2 ждёт, пока frame ≤ 10
const PHASE1_FRAMES = 1; // число: фаза 1 → 2 (присваиванием), когда frame > 1

export const ChPriest: SpellClass = {
  sprite: null, aim: 'man',
  tick(sp, w) {
    const t = liveTarget(sp, w);
    const id = t ? w.body.currentSpell(t) : 0;
    if (!t || !id) return true; // цель не колдует — конец, без ГСЧ
    if (sp.phase === PHASE.act) { if (sp.frame <= WAIT_FRAMES) return false; }
    else if (sp.phase === PHASE.finished) { if (sp.frame > PHASE1_FRAMES) sp.phase = PHASE.act; return false; } // без SetPhase/EndConc
    if (rndScaled(w.rng, ROLL) < SUCCESS_BELOW) { // всегда
      const victim = w.p.magic?.spells.find(x => x.id === id);
      if (victim) victim.cancelled = true; // vslot10 Cancel: удалится на своём следующем Process
    }
    return true;
  },
};
