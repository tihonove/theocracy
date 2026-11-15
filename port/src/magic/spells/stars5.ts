// Stars5 Eyes of the Snake (cSpell_Stars5, №17) — mechanics.md §7.3 Stars5: поле с центром в точке приказа, радиус —
// GetRange = Star5_Range; раз в 11 кадров фазы 3 осмотр тип 9 (все племена 0x7ff, «жив и виден» 0x50000, немедленно) —
// ParalyzeVictim: не свой, не союзник (5), не племя 9, СМОТРИТ на центр (dirTo(клетка, центр) == dir — STARS5_FACING),
// бросок trunc(101·Rnd) > сопротивление Звёзд → оглушение 15 кадров; на кадре 361 — Release: снять оглушение со всех не
// своих (и союзников — STARS5_RELEASE_ALLIES), смотрящих на центр. 📖 (0x826b9c0, 0x826b250, 0x826b430)

import { rndScaled, type Man } from '../../core/index.ts';
import { PHASE, casterOf, endConc, num, setPhase, targetCell, type ActiveSpell, type SpellClass, type SpellWorld } from '../base.ts';

const LOOK_AFTER = 10; // число: осмотр, когда счётчик-байт +0x3d8 после +1 больше 10 (кадры 11, 22, …)
const BYTE = 0xff; // число: счётчик +0x3d8 и радиус осмотра — байт
const ALL_TRIBES = 0x7ff; // число: маска племён 0…10 (FUN_08065e10 ставит её сама)
const STUN = 15; // число: Man_Stun(m, 15) (0x826b250)
const ROLL = 101; // число: trunc(101·Rnd)
const RES_MAX = 100; // число: сопротивление (short +0x8c) обрезается в [0, 100]
const STARS = 2; // число: magicRes[2] — Звёзды
const ALLY = 5, ITEMS = 9; // число: отношение «союз», племя 9

/** Направление на клетку FUN_08157f40 (≡ FUN_0809cf50, таблица 0x84c9568): a = Δy>>1 + Δx, b = Δy>>1 − Δx (нечётный Δy: +1
 *  к b при чётной строке, иначе к a); флаги a<0 1, b<0 2, |a|<|b| 4, max > 2·min 8 📖 (копия combat/grid.ts dirTo). */
const DIR_TABLE = [4, 6, 2, 0, 4, 6, 2, 0, 3, 7, 3, 7, 5, 5, 1, 1]; // число: таблица 0x84c9568
export function dirTo(fx: number, fy: number, tx: number, ty: number): number {
  const dy = ty - fy, dx = tx - fx;
  let a = (dy >> 1) + dx, b = (dy >> 1) - dx;
  if (dy & 1) { if ((fy & 1) === 0) b++; else a++; }
  let f = 0;
  if (a < 0) f |= 1;
  if (b < 0) f |= 2; // число: флаг 2
  const aa = Math.abs(a), ab = Math.abs(b);
  if (aa < ab) f |= 4; // число: флаг 4
  if (Math.max(aa, ab) > 2 * Math.min(aa, ab)) f |= 8; // число: флаг 8
  return DIR_TABLE[f];
}

/** Смотрит на центр поля: dirTo(своя клетка, центр) == dir (+0xf7) 📖. */
const facesCenter = (sp: ActiveSpell, m: Man): boolean => { const c = targetCell(sp); return dirTo(m.x, m.y, c.x, c.y) === m.dir; };

/** Осмотр поля (FUN_08065e10 → FUN_0814aea0, тип 9, задержка −1): люди по спирали, колбэк всегда 0 — обход до конца. Клетка
 *  самого центра в спираль не входит (FUN_08149690 строит её с d = 1) — стоящий в центре не оглушается 📖. */
function look(sp: ActiveSpell, w: SpellWorld): Man[] {
  const c = targetCell(sp);
  return w.body.lookAll(c.x, c.y, w.P.Star5_Range & BYTE, ALL_TRIBES); // GetRange (vslot6) = Star5_Range
}

export const Stars5: SpellClass = {
  sprite: 'stars5', aim: 'point',
  init(sp) { sp.data = { look: 0 }; },
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: setPhase(sp, PHASE.act2); endConc(sp, w); sp.frame = 0; break;
      case PHASE.act2: {
        const n = (num(sp, 'look') + 1) & BYTE;
        sp.data.look = n;
        if (n > LOOK_AFTER) {
          const c = casterOf(sp, w)!; // Process: жрец есть
          const rel = w.s.save.game.tribes[c.tribe]?.relation ?? [];
          for (const m of look(sp, w)) { // Stars5_ParalyzeVictim 0x826b250
            if (m.tribe === c.tribe || rel[m.tribe] === ALLY || m.tribe === ITEMS) continue;
            if (!facesCenter(sp, m)) continue;
            const r = rndScaled(w.rng, ROLL); // ГСЧ — только после проверки взгляда
            const res = Math.max(0, Math.min(RES_MAX, m.magicRes[STARS]));
            if (res < r) w.body.stun(m, STUN);
          }
          sp.data.look = 0;
        }
        if (sp.frame === w.P.Star5_EndTime) setPhase(sp, PHASE.end);
        break;
      }
      case PHASE.end: { // Stars5_Release 0x826b430 по всем на поле
        const c = casterOf(sp, w)!;
        for (const m of look(sp, w)) if (m.tribe !== c.tribe && facesCenter(sp, m)) w.body.clearStun(m);
        return true;
      }
    }
    return false;
  },
};
