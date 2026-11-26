// Moon3 White Wind (cSpell_Moon3, №9) — mechanics.md §7.2.3, areas.md «Moon3»: цепочка до 25 частиц-«клубов» вдоль
// направления; один таймер урона на всё заклинание тикает за каждую частицу (MOON3_SHARED_TIMER), удар — по прямоугольнику
// рамки кадра moon3.sp0[возраст] у прежней точки частицы (у новой — (0,0): MOON3_ORIGIN), кроме жреца. 📖

import { PHASE, arr, endConc, hitFrame, num, setPhase, type ActiveSpell, type SpellClass, type SpellWorld } from '../base.ts';
import { cellOf, cellsMidPix, spriteFrames } from '../geometry.ts';

const N = 25; // число: частиц 0x19 (vslot8 0x82640d0)
const ACC0 = -5000, SPEED0 = 11250; // число: ускорение 0xffffec78 и скорость 0x2bf2 новой частицы
const AGE_MAX = 31; // число: частица живёт 0x1f обновлений
const SCALE = 50000; // число: смещение C·dir/50000
const END = 80; // число: удалить на кадре 0x50
const EVERY = 2; // число: новая частица на чётном кадре

const z = () => new Array<number>(N).fill(0);

export const Moon3: SpellClass = {
  sprite: 'moon3', aim: 'point',
  init(sp) { sp.data = { a: z(), b: z(), c: z(), d: z(), px: z(), py: z(), sx: z(), sy: z(), count: 0, timer: -1 }; },
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished:
        endConc(sp, w); sp.frame = 0; // pos = пиксель жреца сейчас
        spawn(sp, sp.posX, sp.posY);
        setPhase(sp, PHASE.act);
        break;
      case PHASE.act: {
        const px = arr(sp, 'px'), py = arr(sp, 'py');
        if (sp.frame % EVERY === 0 && num(sp, 'count') < N) { const i = num(sp, 'count'); spawn(sp, px[i - 1], py[i - 1]); }
        const a = arr(sp, 'a'), b = arr(sp, 'b'), c = arr(sp, 'c'), d = arr(sp, 'd'), sx = arr(sp, 'sx'), sy = arr(sp, 'sy');
        for (let i = 0; i < num(sp, 'count'); i++) {
          if (d[i] >= AGE_MAX) continue;
          let t = num(sp, 'timer');
          if (t < 1) { woundHit(sp, w, i); t = w.P.Moon3_WoundFrame; }
          sp.data.timer = t - 1;
          px[i] = sx[i] + Math.trunc((c[i] * sp.dirX) / SCALE); py[i] = sy[i] + Math.trunc((c[i] * sp.dirY) / SCALE);
          c[i] += Math.max(b[i], 0); b[i] += Math.min(a[i], 0); a[i] = Math.trunc(a[i] / 2); // число: A := A/2 к нулю
          d[i]++;
        }
        if (sp.frame === END) return true;
        break;
      }
      case PHASE.end: return true;
    }
    return false;
  },
};

/** Новая частица: A, B, C = 0, D = 0, старт (x, y); P новой остаётся (0, 0) (ошибка MOON3_ORIGIN). */
function spawn(sp: ActiveSpell, x: number, y: number): void {
  const i = num(sp, 'count');
  arr(sp, 'a')[i] = ACC0; arr(sp, 'b')[i] = SPEED0; arr(sp, 'c')[i] = 0; arr(sp, 'd')[i] = 0;
  arr(sp, 'sx')[i] = x; arr(sp, 'sy')[i] = y;
  sp.data.count = i + 1;
}

/** Удар частицы i: рамка кадра moon3.sp0[возраст] у её прежней точки P[i]; середина — pos (рисование). */
function woundHit(sp: ActiveSpell, w: SpellWorld, i: number): void {
  const f = spriteFrames('moon3')[arr(sp, 'd')[i]], x = arr(sp, 'px')[i], y = arr(sp, 'py')[i];
  // pos := «середина» прямоугольника клеток удара (0x82640d0, до цикла по клеткам) — ✅ этап 27, сцена moon3 (кадр 455: (−8, −5))
  const m = cellsMidPix(cellOf(x + f[0], y + f[1]), cellOf(x + f[0] + f[2], y + f[1] + f[3]));
  sp.posX = m.x; sp.posY = m.y;
  hitFrame(sp, w, x, y, f, w.P.Moon3_Wound);
}
