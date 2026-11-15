// Nature3 Sprouting of Roots (cSpell_Nature3, №21) — mechanics.md §7.4 Nature3, areas.md «Nature3»: 30 корней в клетках
// «клетка точки + (dx, dy)», dx, dy ∈ [−R, R] индексов сетки людей (прямоугольник, не круг); корень растёт (задержка
// trunc(21·Rnd − 20) + animFrames − 1 кадров), бьёт раз за цикл того, кто стоит в его клетке (кроме жреца), затем 7 кадров
// ждёт и перерождается (3 Rnd), пока frame < Nature3_EndTime; объект живёт, пока все корни не дождутся (хвост после 430).
// totalDamage копит номинал (NATURE3_STAT). 📖

import { rndScaled } from '../../core/index.ts';
import { PHASE, arr, casterOf, endConc, hit, num, setPhase, type ActiveSpell, type SpellClass, type SpellWorld } from '../base.ts';
import { cellOf } from '../geometry.ts';
import { DOING_GHOST } from '../men.ts';

const ROOTS = 30; // число: 0x1e корней (конструктор 0x826dcd0)
const DELAY_N = 21, DELAY_K = -20; // число: cnt := trunc(21·Rnd − 20)
const GROW = 0, STRIKE = 1, WAIT = 2; // число: состояния корня +0x3e0
const z = () => new Array<number>(ROOTS).fill(0);

export const Nature3: SpellClass = {
  sprite: 'nature3g', aim: 'point',
  init(sp) {
    const c = cellOf(sp.targetX, sp.targetY); // клетка людей точки приказа (+0x3e4/+0x3e8)
    sp.data = { cnt: z(), dx: z(), dy: z(), st: z(), cx: c.x, cy: c.y };
  },
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished:
        endConc(sp, w); setPhase(sp, PHASE.act2); sp.frame = 0;
        for (let i = 0; i < ROOTS; i++) newRoot(sp, w, i);
        break;
      case PHASE.act2: {
        const A1 = ((sp.animFrames << 24) >> 24) - 1; // число: movsbl 0x3d4 — знаковый байт
        const cnt = arr(sp, 'cnt'), dx = arr(sp, 'dx'), dy = arr(sp, 'dy'), st = arr(sp, 'st');
        if (st.every(v => v === WAIT) && sp.frame > w.P.Nature3_EndTime) setPhase(sp, PHASE.end); // корни дальше — в этом же кадре
        for (let i = 0; i < ROOTS; i++) {
          if (st[i] === GROW) {
            if (cnt[i] < A1) cnt[i]++;
            else { cnt[i] = 0; st[i] = STRIKE; }
          } else if (st[i] === STRIKE) {
            const m = w.body.at(num(sp, 'cx') + dx[i], num(sp, 'cy') + dy[i]);
            if (m && m.doing !== DOING_GHOST && m !== casterOf(sp, w)) hit(sp, w, m, w.P.Nature3_Wound); // totalDamage += 40 всегда
            st[i] = WAIT; cnt[i] = A1;
          } else if (cnt[i] >= 1) cnt[i]--;
          else if (sp.frame < w.P.Nature3_EndTime) newRoot(sp, w, i);
        }
        break;
      }
      case PHASE.end: return true;
    }
    return false;
  },
};

/** Новый корень: 3 Rnd строго по порядку — счётчик, dx, dy (fimul/fiadd: rnd·(2R+1) + (−R)) 📖. */
function newRoot(sp: ActiveSpell, w: SpellWorld, i: number): void {
  const R = w.P.Nature3_Radius;
  arr(sp, 'cnt')[i] = rndScaled(w.rng, DELAY_N, DELAY_K);
  arr(sp, 'dx')[i] = rndScaled(w.rng, 2 * R + 1, -R); // число: 2R + 1 вариантов
  arr(sp, 'dy')[i] = rndScaled(w.rng, 2 * R + 1, -R); // число: 2R + 1 вариантов
  arr(sp, 'st')[i] = GROW;
}
