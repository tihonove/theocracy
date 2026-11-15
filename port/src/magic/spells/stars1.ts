// Stars1 Charge of the Stars (cSpell_Stars1, №13) — mechanics.md §7.3 Stars1, areas.md «Stars1»: 50 звёзд летят от жреца
// через точку цели ±50 px (150 вызовов ГСЧ один раз, в фазе 2), каждый кадр фазы 3 сдвигаются; один общий счётчик урона
// на все 50 (STARS1_ONE_STAR: Star1_WoundFrame = 150 = 3·50 — бьёт только звезда 0, раз в 3 кадра) по прямоугольнику рамки
// кадра sun5.sp0[frame % 10] (STARS1_SUN5_SPRITE), кроме жреца; конец — кадр 8·animFrames = 80. 📖 (0x82674d0)

import { rndScaled } from '../../core/index.ts';
import { PHASE, arr, endConc, hitFrame, num, setPhase, type SpellClass } from '../base.ts';
import { spriteFrames, vecLen } from '../geometry.ts';

const STARS = 50; // число: 0x32 звёзд (цикл bStack_b1 < 0x32)
const SPREAD_N = 101, SPREAD_K = -50; // число: разброс ROUND(Rnd·101.0 − 50.0) по x и y (.rodata)
const DELAY_N = 51, DELAY_K = -50; // число: задержка рисования ROUND(51.0·Rnd − 50.0)
const SPEED = 10; // число: скорость звезды — вектор ·10 / длина (px за кадр)
const LIFE_MUL = 8; // число: конец на кадре animFrames·8
const SPRITE = 'sun5'; // статический инициализатор 0x8267de0 грузит data/spell/sun5.sp0 (STARS1_SUN5_SPRITE)

export const Stars1: SpellClass = {
  sprite: SPRITE, aim: 'man',
  init(sp) {
    const z = () => new Array<number>(STARS).fill(0);
    sp.data = { px: z(), py: z(), vx: z(), vy: z(), delay: z(), wound: 0 };
  },
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: endConc(sp, w); setPhase(sp, PHASE.act); sp.frame = 0; break;
      case PHASE.act: {
        const px = arr(sp, 'px'), py = arr(sp, 'py'), vx = arr(sp, 'vx'), vy = arr(sp, 'vy'), delay = arr(sp, 'delay');
        for (let i = 0; i < STARS; i++) { // ГСЧ: на звезду rx, ry, задержка
          px[i] = sp.startX; py[i] = sp.startY;
          const dx = sp.targetX - sp.startX, dy = sp.targetY - sp.startY;
          const ax = rndScaled(w.rng, SPREAD_N, SPREAD_K) + dx;
          const ay = rndScaled(w.rng, SPREAD_N, SPREAD_K) + dy;
          const L = vecLen(ax, ay); // FUN_08157ee0, без поправки по вертикали
          vx[i] = Math.trunc((ax * SPEED) / L); vy[i] = Math.trunc((ay * SPEED) / L);
          delay[i] = rndScaled(w.rng, DELAY_N, DELAY_K); // только рисование
        }
        setPhase(sp, PHASE.act2); // в этот кадр урона нет
        break;
      }
      case PHASE.act2: {
        const px = arr(sp, 'px'), py = arr(sp, 'py'), vx = arr(sp, 'vx'), vy = arr(sp, 'vy'), delay = arr(sp, 'delay');
        const f = spriteFrames(SPRITE)[(sp.frame >>> 0) % sp.animFrames]; // кадр по общему frame, не по задержке звезды
        for (let i = 0; i < STARS; i++) {
          px[i] += vx[i]; py[i] += vy[i]; delay[i]++;
          let t = num(sp, 'wound'); // общий счётчик +0x7c0 на все звёзды
          if (t < 1) { hitFrame(sp, w, px[i], py[i], f, w.P.Star1_Wound); t = w.P.Star1_WoundFrame; }
          sp.data.wound = t - 1;
        }
        return sp.frame === sp.animFrames * LIFE_MUL;
      }
    }
    return false;
  },
};
