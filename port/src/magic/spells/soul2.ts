// Soul2 Protecting Veil (cSpell_Soul2, №26) — mechanics.md §7.5.2: жрецу missileRes += 80 (потолок 100) и magicRes[0…4] :=
// 80 (ПРИСВАИВАНИЕ); по кадру Soul2_EndTime (фаза 4) — missileRes −= 80 без нижней обрезки и magicRes := −80 (ошибки
// SOUL2_RES_ZERO, SOUL2_MISSILE); деструктор ничего не снимает — смерть жреца оставляет эффект (CASTER_DEATH_NO_UNDO).
// ✅ c-soul2, e-res-soul2: 50 → 80 → −80, missileRes 0 → 80 → 0, 480 кадров. 📖

import { PHASE, casterOf, endConc, setPhase, type SpellClass } from '../base.ts';

const ALL_SPHERES = 5; // число: Man_SetMagicRes(…, 5) — все сферы
const neg16 = (n: number) => (-n << 16) >> 16; // число: neg ax; cwtl — short

export const Soul2: SpellClass = {
  sprite: 'soul2', aim: 'none',
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: {
        setPhase(sp, PHASE.act2); endConc(sp, w); sp.frame = 0; // фаза 2 пропускается
        const c = casterOf(sp, w);
        if (c) {
          w.body.addMissileRes(c, w.P.Soul2_MissileResistancePercent);
          w.body.setMagicRes(c, w.P.Soul2_MagicResistancePercent, ALL_SPHERES);
        }
        break;
      }
      case PHASE.act: case PHASE.act2: if (sp.frame === w.P.Soul2_EndTime) setPhase(sp, PHASE.end); break;
      case PHASE.end: {
        const c = casterOf(sp, w);
        if (c) {
          w.body.addMissileRes(c, neg16(w.P.Soul2_MissileResistancePercent));
          w.body.setMagicRes(c, neg16(w.P.Soul2_MagicResistancePercent), ALL_SPHERES);
        }
        return true;
      }
    }
    return false;
  },
  // деструктор 0x82747c0: только effectSpell := 0 (рисование) — сопротивления не возвращает
};
