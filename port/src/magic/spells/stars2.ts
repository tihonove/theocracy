// Stars2 Cloud of Sparks (cSpell_Stars2, №14) — mechanics.md §7.3 Stars2, areas.md «Stars2»: 20 клеток двойного кольца
// вокруг клетки жреца (путь PATH от клетки к клетке, каждый кадр заново — кольцо едет за жрецом); у каждой клетки кольца
// свой байтовый счётчик: не своё племя в клетке — +1, на 6-м — удар Star2_Wound и сброс; своё — сброс; пусто — не
// трогать. Кадры фазы 3 1…Star2_EndTime, удаление на следующем. 📖 (0x8268660)

import { PHASE, arr, hit, setPhase, endConc, type SpellClass } from '../base.ts';
import { manPix, nb } from '../geometry.ts';

/** Путь по кольцу: направления DAT_084ce90a (20 байт), шаг от предыдущей клетки с её чётностью 📖. */
const PATH: readonly number[] = [0, 5, 5, 3, 3, 1, 1, 7, 1, 7, 6, 5, 5, 4, 3, 3, 2, 1, 1, 0]; // число: DAT_084ce90a
const HIT_AFTER = 5; // число: удар, когда счётчик клетки после +1 больше 5 (каждый 6-й кадр присутствия)
const BYTE = 0xff; // число: счётчик клетки — байт +0x3d8 + i
const s16 = (v: number): number => (v << 16) >> 16; // число: клетка — short

export const Stars2: SpellClass = {
  sprite: 'stars2', aim: 'none',
  // px/py (+0x3ec + 8i) — пиксель чужого в клетке кольца на последнем счёте (Man_GetPixel, 0x82688ef): только рисование
  // искры (vslot9 0x8267fb0, этап 71); ход не меняет (ГСЧ не тратит), в .tsg не пишется (Province.magic).
  init(sp) { sp.data = { cnt: new Array<number>(PATH.length).fill(0), px: new Array<number>(PATH.length).fill(0), py: new Array<number>(PATH.length).fill(0) }; },
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: endConc(sp, w); sp.frame = 0; setPhase(sp, PHASE.act2); break; // фаза 2 пропущена
      case PHASE.act2: {
        if (sp.frame === w.P.Star2_EndTime) setPhase(sp, PHASE.end); // этот кадр ещё бьёт
        const c = w.body.man(sp.caster)!; // Process: жрец есть и не призрак
        const cnt = arr(sp, 'cnt');
        let x = c.x, y = c.y;
        for (let i = 0; i < PATH.length; i++) {
          const [dx, dy] = nb(y, PATH[i]);
          x = s16(x + dx); y = s16(y + dy);
          const m = w.body.at(x, y);
          if (!m) continue;
          if (m.tribe === c.tribe) { cnt[i] = 0; continue; } // свой — сброс (только по племени)
          const p = manPix(m, w.body); // +0x3ec/+0x3f0 := пиксель чужого (до удара) — вид (этап 71)
          ((sp.data.px ??= []) as number[])[i] = p.x; ((sp.data.py ??= []) as number[])[i] = p.y;
          cnt[i] = (cnt[i] + 1) & BYTE;
          if (cnt[i] > HIT_AFTER) { hit(sp, w, m, w.P.Star2_Wound); cnt[i] = 0; }
        }
        break;
      }
      case PHASE.end: return true;
    }
    return false;
  },
};
