// Stars3 Night Vortex (cSpell_Stars3, №15) — mechanics.md §7.3 Stars3, areas.md «Stars3»: вихрь в точке приказа бродит по
// 1 px/кадр по каждой оси (сдвиг выбирается раз в 20 кадров: P(−1) = 1/2, P(+1) = P(0) = 1/4 — 1 или 2 вызова ГСЧ на ось);
// шаг запрещён вне карты и из клетки карты без постройки (флаг 0x40) в клетку с постройкой; раз в Star3_WoundFrame кадров —
// удар по прямоугольнику рамки кадра stars3b.sp0[frame % 30] вокруг вихря (кроме жреца); на кадре Star3_EndTime — отмена
// (удаление — в Process следующего кадра). 📖 (0x82694b0)

import { rndScaled } from '../../core/index.ts';
import { PHASE, endConc, hitFrame, num, setPhase, type SpellClass, type SpellWorld } from '../base.ts';
import { cellOf, spriteFrames } from '../geometry.ts';

const TURN_EVERY = 20; // число: новый сдвиг, когда счётчик-байт +0x3e0 до +1 кратен 0x14
const BYTE = 0xff; // число: счётчик +0x3e0 — байт
const COIN = 2; // число: ROUND(0 + Rnd + Rnd) с отсечением = trunc(2·Rnd)
const BUILDING = 0x40; // число: байт [0] клетки карты — постройка
const SPRITE = 'stars3b'; // зона урона и animFrames (stars3s.sp0 — только рисование)

/** Сдвиг по оси (objdump 0x82694b0…): ROUND(2·Rnd) ≠ 0 → −1; иначе второй бросок: 0 → +1, иначе 0 📖. */
function axis(w: SpellWorld): number {
  if (rndScaled(w.rng, COIN) !== 0) return -1;
  return rndScaled(w.rng, COIN) === 0 ? 1 : 0;
}

export const Stars3: SpellClass = {
  sprite: SPRITE, aim: 'point',
  init(sp) { sp.data = { offX: 0, offY: 0, turn: 0, wound: 0 }; },
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished:
        setPhase(sp, PHASE.act); endConc(sp, w); sp.frame = 0;
        sp.posX = sp.targetX; sp.posY = sp.targetY;
        break;
      case PHASE.act: {
        const b = num(sp, 'turn');
        sp.data.turn = (b + 1) & BYTE;
        if (b % TURN_EVERY === 0) { sp.data.offX = axis(w); sp.data.offY = axis(w); } // X, затем Y
        const nx = sp.posX + num(sp, 'offX'), ny = sp.posY + num(sp, 'offY');
        const a = cellOf(sp.posX, sp.posY), c = cellOf(nx, ny);
        const cur = w.body.mapCell(a.x, a.y), nxt = w.body.mapCell(c.x, c.y);
        if (nxt !== null && (cur === null || (cur & BUILDING) !== 0 || (nxt & BUILDING) === 0)) { sp.posX = nx; sp.posY = ny; }
        const f = spriteFrames(SPRITE)[(sp.frame >>> 0) % sp.animFrames];
        let t = num(sp, 'wound');
        if (t < 1) { hitFrame(sp, w, sp.posX, sp.posY, f, w.P.Star3_Wound); t = w.P.Star3_WoundFrame; }
        sp.data.wound = t - 1;
        if (sp.frame === w.P.Star3_EndTime) sp.cancelled = true;
        break;
      }
    }
    return false;
  },
};
