// Sun2 Arms of the Father (cSpell_Sun2, №2) — mechanics.md §7.1 Sun2, areas.md «Sun2»: два огня ходят по кольцу соседей
// жреца в относительных клетках (база 10, ошибка SUN2_PARITY), бьют каждый кадр 30 + 300 + (animFrames − 61) кадров. 📖

import { PHASE, endConc, hitCell, num, setPhase, type ActiveSpell, type SpellClass, type SpellWorld } from '../base.ts';
import { cellOf, nb } from '../geometry.ts';

const BASE = 10; // число: относительные клетки огней — база (10, 10) (ctor 0x825d370)
const DIR_A = 1, DIR_B = 5, DIR0 = 7; // число: начальные шаги огней (NB[·][1], NB[·][5]) и направление хода (ctor)
const PHASE3 = 300; // число: длина фазы 3 — константа кода 0x825e120
const TAIL = 61; // число: фаза 4 до animFrames − 61 (0x825e120)
const EXTRA = 15; // число: доп. ход на кадрах, кратных 15
const OPP = 4, TURN = 6; // число: огонь B — противоположное направление (+4); поворот через шаг (+6 mod 8)

export const Sun2: SpellClass = {
  sprite: 'sun2', aim: 'none',
  init(sp) {
    const a = nb(BASE, DIR_A), b = nb(BASE, DIR_B);
    sp.data = { ax: BASE + a[0], ay: BASE + a[1], bx: BASE + b[0], by: BASE + b[1], dir: DIR0, step: 1 };
  },
  tick(sp, w) {
    sp.posX = sp.startX; sp.posY = sp.startY;
    switch (sp.phase) {
      case PHASE.finished: setPhase(sp, PHASE.act); endConc(sp, w); sp.frame = 0; break;
      case PHASE.act:
        move(sp); hitAround(sp, w);
        if (sp.frame === w.P.Sun2_FlyTime) { setPhase(sp, PHASE.act2); sp.frame = 0; sp.data.dir = DIR0; } // step не сбрасывается
        break;
      case PHASE.act2:
        move(sp); hitAround(sp, w);
        if (sp.frame === PHASE3) { setPhase(sp, PHASE.end); sp.frame = 0; }
        break;
      case PHASE.end:
        move(sp); hitAround(sp, w);
        if (sp.frame === sp.animFrames - TAIL) return true;
        break;
    }
    return false;
  },
};

/** Ход огней: кадр чётный или кратен 15 — A по dir, B по dir + 4; через шаг dir += 6. Чётность — относительной строки. */
function move(sp: ActiveSpell): void {
  if ((sp.frame & 1) !== 0 && (sp.frame >>> 0) % EXTRA !== 0) return;
  const d = num(sp, 'dir');
  const a = nb(num(sp, 'ay'), d), b = nb(num(sp, 'by'), (d + OPP) & 7); // число: & 7 — направление
  sp.data.ax = num(sp, 'ax') + a[0]; sp.data.ay = num(sp, 'ay') + a[1];
  sp.data.bx = num(sp, 'bx') + b[0]; sp.data.by = num(sp, 'by') + b[1];
  if (num(sp, 'step') === 1) { sp.data.dir = (d + TURN) & 7; sp.data.step = 0; } // число: & 7 — направление
  else sp.data.step = num(sp, 'step') + 1;
}

/** Sun2_HitAround 0x825dc40: клетка жреца по пикселю start (со сдвигом идущего) + (огонь − 10), сначала A, потом B; кроме жреца. */
function hitAround(sp: ActiveSpell, w: SpellWorld): void {
  const c = cellOf(sp.startX, sp.startY);
  hitCell(sp, w, c.x + num(sp, 'ax') - BASE, c.y + num(sp, 'ay') - BASE, w.P.Sun2_Wound, true);
  hitCell(sp, w, c.x + num(sp, 'bx') - BASE, c.y + num(sp, 'by') - BASE, w.P.Sun2_Wound, true);
}
