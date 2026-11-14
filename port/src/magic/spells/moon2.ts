// Moon2 Shield of the Sky (cSpell_Moon2, №8) — mechanics.md §7.2.2: жрецу meleeRes += Moon2_ShieldPercent (с потолком 100),
// живёт 17 + (Moon2_AliveTime·6 − 17) + 29 кадров (MOON2_DURATION); деструктор — Man_AddMeleeRes(−80) без нижней обрезки
// (ошибка MOON2_MELEE_SUB: родное meleeRes > 20 теряется). 📖

import { PHASE, casterOf, endConc, setPhase, type SpellClass } from '../base.ts';

const TO_PHASE3 = 17; // число: кадр 17 фазы 2 → фаза 3 (0x8262de0)
const ALIVE_MUL = 6; // число: фаза 3 до Moon2_AliveTime·6 кадров (петля анимации 17…22 по 6 кадров)
const PHASE4_FRAME = 23; // число: frame := 23 на входе в фазу 4
const TAIL = 1; // число: конец на animFrames − 1

export const Moon2: SpellClass = {
  sprite: 'moon2', aim: 'none',
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: {
        setPhase(sp, PHASE.act); endConc(sp, w); sp.frame = 0;
        const c = casterOf(sp, w);
        if (c) w.body.addMeleeRes(c, w.P.Moon2_ShieldPercent); // Man_AddMeleeRes 0x8099000 (effectSpell — только рисование)
        break;
      }
      case PHASE.act: if (sp.frame === TO_PHASE3) setPhase(sp, PHASE.act2); break;
      case PHASE.act2: if (sp.frame === w.P.Moon2_AliveTime * ALIVE_MUL) { setPhase(sp, PHASE.end); sp.frame = PHASE4_FRAME; } break;
      case PHASE.end: if (sp.frame === sp.animFrames - TAIL) return true; break;
    }
    return false;
  },
  destroy(sp, w) { // 0x8263880: жрец есть и не призрак — −ShieldPercent (в любой фазе — и до наложения: ✅ c-nomana-moon2, ошибка MOON2_NOMANA)
    const c = casterOf(sp, w);
    if (c) w.body.addMeleeRes(c, -w.P.Moon2_ShieldPercent);
  },
};
