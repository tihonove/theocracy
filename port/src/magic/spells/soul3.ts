// Soul3 Charge of Souls (cSpell_Soul3, №27) — mechanics.md §7.5.3, areas.md «Soul3»: каждую волну рождается
// max(0, trunc(−10 + Rnd·(⌊f/15⌋ + 21))) неподвижных душ (до 800) на линии жрец → точка (wave·dir/4/6) с разбросом
// k·перпендикуляр/16; душа живёт animFrames (soul3a: 23) кадров; общий таймер урона (залпы на f = 2, 42, 82, …) —
// каждая живая душа бьёт Soul3_Wound по клеткам рамки кадра soul3a.sp0[f % 23] (по общему f — не по возрасту), кроме
// жреца. Конец — total > 400 и ни одной живой души. Первая партия: души 1…cnt−1 в пикселе (0, 0) (SOUL3_ORIGIN). 📖

import { rndScaled } from '../../core/index.ts';
import { PHASE, arr, casterOf, endConc, hit, num, setPhase, type SpellClass } from '../base.ts';
import { frameCells, manPix, spriteFrames } from '../geometry.ts';
import { alive } from '../men.ts';

const MAX_SOULS = 800; // число: массивы на 800 душ (+0x3d8, +0x1cd8)
const START_DIV = 4; // число: soul[0] = start + dir/4; ax = dirX/4
const WAVE_DIV = 6, SIDE_DIV = 16; // число: (wave·ax)/6, (k·(−dirY/4))/16
const CNT_K = -10, CNT_BASE = 21, CNT_GROW = 15; // число: trunc(−10 + Rnd·(⌊f/15⌋ + 21))
const LIFE_N = 3, LIFE_K = -2; // число: life := trunc(−2 + 3·Rnd)
const END_TOTAL = 400; // число: конец при total > 400 и нет живых душ
const TIMER0 = -1; // число: timer +0x36a8 := −1

export const Soul3: SpellClass = {
  sprite: 'soul3a', aim: 'point',
  // bx/by/bf — души B (+0x2318 + 8i, счёт +0x36a6): пиксель убитого этим ударом и кадр рождения; только рисование (vslot9
  // 0x8274ad0, этап 71), ход не меняют (ГСЧ не тратят), в .tsg не пишутся (Province.magic).
  init(sp) { sp.data = { sx: [], sy: [], life: [], wave: 0, total: 0, timer: TIMER0, bx: [], by: [], bf: [] }; },
  tick(sp, w) {
    const sx = arr(sp, 'sx'), sy = arr(sp, 'sy'), life = arr(sp, 'life');
    switch (sp.phase) {
      case PHASE.finished: endConc(sp, w); setPhase(sp, PHASE.act); sp.frame = 0; break;
      case PHASE.act:
        sx[0] = sp.startX + Math.trunc(sp.dirX / START_DIV); sy[0] = sp.startY + Math.trunc(sp.dirY / START_DIV);
        setPhase(sp, PHASE.act2);
        break;
      case PHASE.act2: {
        const f = sp.frame, total = num(sp, 'total');
        const cnt = Math.max(rndScaled(w.rng, Math.floor(f / CNT_GROW) + CNT_BASE, CNT_K), 0);
        if (total + cnt < MAX_SOULS) {
          const wave = num(sp, 'wave') + 1;
          sp.data.wave = wave;
          for (let i = total; i < total + cnt; i++) {
            life[i] = rndScaled(w.rng, LIFE_N, LIFE_K);
            sx[i] ??= 0; sy[i] ??= 0; // новая душа — (0, 0), пока не задана
            if (total !== 0) { // СТАРОЕ total
              const ax = Math.trunc(sp.dirX / START_DIV), ay = Math.trunc(sp.dirY / START_DIV);
              const bx = sx[0] + Math.trunc((wave * ax) / WAVE_DIV), by = sy[0] + Math.trunc((wave * ay) / WAVE_DIV);
              const k = rndScaled(w.rng, 2 * wave + 1, -wave); // число: 2·wave + 1 вариантов
              sx[i] = bx + Math.trunc((k * Math.trunc(-sp.dirY / START_DIV)) / SIDE_DIV);
              sy[i] = by + Math.trunc((k * Math.trunc(sp.dirX / START_DIV)) / SIDE_DIV);
            }
          }
          sp.data.total = total + cnt;
        }
        const n = num(sp, 'total'), A = sp.animFrames, frames = spriteFrames('soul3a');
        const timer = num(sp, 'timer');
        const caster = casterOf(sp, w);
        let done = n > END_TOTAL;
        for (let i = 0; i < n; i++) {
          life[i] = ((life[i] + 1) << 16) >> 16; // число: short
          const on = life[i] >= 0 && life[i] < A; // (uint)life < animFrames
          if (on) done = false;
          if (!on || timer >= 1) continue;
          for (const c of frameCells(sx[i], sy[i], frames[f % A])) {
            const m = w.body.at(c.x, c.y); // вне сетки — никого
            if (!m || m === caster) continue; // жрец (не призрак) исключён явно; свои — Man_TakeSpellHit
            const was = alive(m);
            hit(sp, w, m, w.P.Soul3_Wound);
            if (was && !alive(m)) { // vslot8 0x8275630: жив до удара и не жив после — душа B в пикселе убитого (кадр −5)
              const p = manPix(m, w.body);
              ((sp.data.bx ??= []) as number[]).push(p.x); ((sp.data.by ??= []) as number[]).push(p.y); ((sp.data.bf ??= []) as number[]).push(f);
            }
          }
        }
        let t = timer;
        if (t < 1) t = w.P.Soul3_WoundFrame;
        sp.data.timer = t - 1;
        return done;
      }
    }
    return false;
  },
};
