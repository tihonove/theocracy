// Stars6 Black Death (cSpell_Stars6, №18) — mechanics.md §7.3 Stars6: на фазе 1 — Star6_Beasts клеток спиралью
// Spell_FindFreeCell от клетки жреца на момент приказа (MOON6_SPIRAL_PARITY); на следующем кадре — тени (каста 3, племя жреца,
// CreateMan: непроходимая клетка — тени нет) с doing 9; дальше объект висит в фазе 4 вечно (STARS6_ENDLESS) — удаляется
// только отменой (жрец стал призраком, выход из провинции); деструктор убивает живых теней. Угасание тени (Star6_Heal раз
// в Star6_HealFrame) и лечение от удара (Star6_HitHealPercent) — автомат cMan_Shadow в бою. 📖 (0x826c330, 0x826c590)

import { PHASE, arr, endConc, findFreeCell, setPhase, spiralStart, type SpellClass } from '../base.ts';
import { DOING_DYING, DOING_GHOST } from '../men.ts';

const SHADOW = 3; // число: каста cMan_Shadow
const DOING_APPEAR = 9; // число: SetDoing(тень, 9)
const HP = 0; // число: индекс HP

export const Stars6: SpellClass = {
  sprite: 'stars6', aim: 'none',
  init(sp, w) {
    const c = w.body.man(sp.caster);
    sp.data = { cx: [], cy: [], men: [] };
    if (c) spiralStart(sp, c.x, c.y); // FUN_0826c270: клетка жреца при приказе
  },
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: {
        setPhase(sp, PHASE.act2); endConc(sp, w); sp.frame = 0;
        const cx = arr(sp, 'cx'), cy = arr(sp, 'cy');
        for (let i = 0; i < w.P.Star6_Beasts; i++) { const p = findFreeCell(sp, w); cx[i] = p.x; cy[i] = p.y; }
        break;
      }
      case PHASE.act: case PHASE.act2: {
        const c = w.body.man(sp.caster)!; // Process: жрец есть
        const cx = arr(sp, 'cx'), cy = arr(sp, 'cy'), men = arr(sp, 'men');
        for (let i = 0; i < w.P.Star6_Beasts; i++) {
          men[i] ??= 0;
          // клетка пуста (вне сетки — тоже «пусто»: STARS6_EDGE) → CreateMan; занята — слот не меняется
          if (!w.body.at(cx[i], cy[i])) men[i] = w.body.createMan(cx[i], cy[i], SHADOW, c.tribe)?.index ?? 0;
          const s = w.body.man(men[i]);
          if (s && s.doing === DOING_GHOST) men[i] = 0;
          else if (s) w.body.setDoing(s, DOING_APPEAR);
        }
        setPhase(sp, PHASE.end);
        break;
      }
      // фаза 4: vslot8 возвращает 0 вечно
    }
    return false;
  },
  destroy(sp, w) { // 0x826c590: для i < Star6_Beasts — живую тень (hp > 0, doing ∉ {2, 10}) Man_Die
    const men = arr(sp, 'men');
    for (let i = 0; i < w.P.Star6_Beasts; i++) {
      const m = w.body.man(men[i] ?? 0);
      if (m && m.cur[HP] > 0 && m.doing !== DOING_DYING && m.doing !== DOING_GHOST) w.body.die(m);
    }
  },
};
