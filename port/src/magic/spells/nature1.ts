// Nature1 Winged Eye (cSpell_Nature1, №19) — mechanics.md §7.4 Nature1: полёта нет — глаз сразу в точке приказа и
// Nature1_EndTime кадров бродит по 4 px за кадр (поворот ±45° с вероятностью 1/16, 1–2 Rnd за кадр); вокруг глаза —
// открытие тумана радиусом Nature1_VRADIUS (только заклинателю из племени игрока). При отмене (жрец погиб) круг не
// закрывается (ошибка NATURE1_FOG_LEAK). 📖
// Тумана войны в симуляции порта нет ❓: счётчики видимости Nature1_RevealFog (FUN_080759b0, клетки карты, счётчик зданий
// +0x11) — живое состояние ProvinceMagic.fog (центр — клетка людей глаза, радиус, сколько раз открыт); вид читает его.

import { rndScaled } from '../../core/index.ts';
import { PHASE, endConc, num, setPhase, type ActiveSpell, type SpellClass, type SpellWorld } from '../base.ts';
import { magicOf } from '../cast.ts';
import { cellOf } from '../geometry.ts';

/** Открытый заклинанием круг тумана: клетка людей центра, радиус (единицы обзора), счётчик ±1 (FUN_080759b0(…, d)). */
export interface FogMark { x: number; y: number; r: number; n: number }
declare module '../cast.ts' {
  interface ProvinceMagic { fog?: FogMark[] }
}

const STEP = 4; // число: глаз смещается на 4 px за кадр (vslot8 0x826ce40)
const DIR0 = 2; // число: начальное направление eyeDir := 2 (восток) — конструктор 0x826c860
const TURN_N = 16, LR_N = 2; // число: trunc(16·Rnd) == 0 → поворот; trunc(2·Rnd) == 0 → −45°, иначе +45°
const LEFT = 7, RIGHT = 1, DIRS = 7; // число: (dir + 7) & 7 / (dir + 1) & 7
/** DAT_08670a60: 0 (0,−1), 1 (1,−1), 2 (1,0), 3 (1,1), 4 (0,1), 5 (−1,1), 6 (−1,0), 7 (−1,−1). */
const DIR8: readonly (readonly [number, number])[] = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]; // число: таблица направлений

export const Nature1: SpellClass = {
  sprite: 'nature1', aim: 'point',
  init(sp) { sp.data = { ex: sp.targetX, ey: sp.targetY, dir: DIR0 }; },
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished:
        endConc(sp, w);
        sp.posX = num(sp, 'ex'); sp.posY = num(sp, 'ey');
        setPhase(sp, PHASE.act2); sp.frame = 0; // фаза 2 пропускается — полёта нет
        reveal(sp, w, 1);
        break;
      case PHASE.act2: {
        reveal(sp, w, -1);
        const d = num(sp, 'dir'), [dx, dy] = DIR8[d];
        sp.data.ex = num(sp, 'ex') + STEP * dx; sp.data.ey = num(sp, 'ey') + STEP * dy; // без проверки границ карты
        reveal(sp, w, 1);
        if (rndScaled(w.rng, TURN_N) === 0) sp.data.dir = rndScaled(w.rng, LR_N) === 0 ? (d + LEFT) & DIRS : (d + RIGHT) & DIRS; // ГСЧ — всегда, и не игроку
        if (sp.frame === w.P.Nature1_EndTime) setPhase(sp, PHASE.end);
        break;
      }
      case PHASE.end:
        reveal(sp, w, -1);
        return true;
    }
    return false;
  },
};

/** Nature1_RevealFog 0x826cd10: только если племя заклинателя — племя игрока (строго, не IsSameSide); клетка людей глаза,
 *  радиус Nature1_VRADIUS, ±d. Счётчик 0 — круг убирается. */
function reveal(sp: ActiveSpell, w: SpellWorld, d: number): void {
  const c = w.body.man(sp.caster);
  if (!c || c.tribe !== w.s.save.game.playerTribe) return;
  const { x, y } = cellOf(num(sp, 'ex'), num(sp, 'ey')), r = w.P.Nature1_VRADIUS;
  const fog = (magicOf(w.p).fog ??= []);
  const k = fog.findIndex(f => f.x === x && f.y === y && f.r === r);
  if (k < 0) { fog.push({ x, y, r, n: d }); return; }
  fog[k].n += d;
  if (fog[k].n === 0) fog.splice(k, 1);
}
