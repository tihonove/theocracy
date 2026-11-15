// Nature2 Ring of Love (cSpell_Nature2, №20) — mechanics.md §7.4 Nature2: жрецу magicRes[0…4] := Nature2_MagicResPercent
// (ПРИСВАИВАНИЕ), лечение Nature2_Heal каждые 10 кадров (кадры 10…240 — 24 раза), до кадра Nature2_EndTime; деструктор —
// magicRes := −Nature2_MagicResPercent в любой фазе (ошибки NATURE2_RES_ZERO, NATURE2_DTOR_ANY_PHASE, RES_OVERWRITE). 📖 ✅
// (эталон c-nature2, e-res-nature2: 50 → 70 → −70).

import { PHASE, casterOf, endConc, setPhase, type SpellClass } from '../base.ts';
import { DOING_GHOST } from '../men.ts';

const ALL_SPHERES = 5; // число: Man_SetMagicRes(…, 5) — все сферы
const HEAL_EVERY = 10; // число: frame % 10 == 0 (mul 0xcccccccd, vslot8 0x826d300)

export const Nature2: SpellClass = {
  sprite: 'nature2', aim: 'none',
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: {
        setPhase(sp, PHASE.act2); endConc(sp, w); sp.frame = 0;
        const c = casterOf(sp, w);
        if (c) w.body.setMagicRes(c, w.P.Nature2_MagicResPercent, ALL_SPHERES); // effectSpell := this — только рисование
        break;
      }
      case PHASE.act: case PHASE.act2: {
        if (sp.frame === w.P.Nature2_EndTime) setPhase(sp, PHASE.end);
        const c = casterOf(sp, w);
        if (sp.frame % HEAL_EVERY === 0 && c) w.body.addHp(c, w.P.Nature2_Heal); // после SetPhase: на 240 тоже лечит
        break;
      }
      case PHASE.end: return true;
    }
    return false;
  },
  destroy(sp, w) { // 0x826da50: жрец есть; призрак — casterIdx := 0; иначе := (i16)−70 всем сферам (фаза не проверяется)
    const m = w.body.man(sp.caster);
    if (!m) return;
    if (m.doing === DOING_GHOST) { sp.caster = 0; return; }
    w.body.setMagicRes(m, (-w.P.Nature2_MagicResPercent << 16) >> 16, ALL_SPHERES); // число: neg ax; cwtl — short
  },
};
