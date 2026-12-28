// Дракон миссии 6 (cDragon), его огненный шар (cDragonBall) и взрыв (cDragonSplash) — объекты ufoList провинции, шаг 11
// кадра (как снаряды, missiles.ts). Разбор — stages/23-mechanics/out/dragon.md; пометки: ✅ эталон / 📖 код / ❓ предположение.
//   • появление: cMission_Dragon::Start 0x821b390 (команда ядра dragonSpawn) → FUN_08176b70: место — клетка карты, состояние
//     5 «нет», задержка 0 — первый же кадр начинает заход;
//   • автомат cDragon::vslot2 0x8178810 — 6 состояний (0 show, 1 fly, 2 attack, 3 hide, 4 die, 5 none), всё в пикселях вида
//     (точка клетки людей (u − v)·16, (u + v)·10 — как у снарядов); цель захода — FUN_08176cd0 (клетка карты, где «плотность»
//     людей племён 0…7 (счётчики клетки карты +6) на квадрат расстояния больше всего; никого — случайный сдвиг, 2 Rnd);
//   • атака: на кадре 20 анимации attack — cDragonBall (FUN_08178160) в клетку цели; шар долетел — cDragonSplash; на его
//     кадре 10 — Man_Die всем живым (кроме племени 9) в радиусе < 11 клеток людей (FUN_08179310). Урона по HP нет;
//   • у дракона нет HP: ни удар, ни снаряд, ни заклинание его не трогают (cDragon — не человек, в списках людей его нет).
//     Умирает он только по команде миссии (кольцо Dragon Ring в пещере, cMission_Dragon::Check 0x821b490 → dragonDie):
//     анимация die в клетке пещеры, затем объект удаляется (vslot2 вернул 1);
//   • ГСЧ: в начале захода 1 Rnd (направление, FUN_08176c80) + 2 Rnd, если людей нет (FUN_08176cd0); в конце ухода 1 Rnd
//     (задержка до нового захода 30…160 кадров, FUN_08176c40). Шар и взрыв ГСЧ не тратят.
//   • звук (cAO через FUN_081a3030 — «играть», FUN_081a30e0 — только громкость по месту): 0x1d dattack.wav (заход, уход),
//     0x1e dragon.wav (атака), 0x1f ddeath.wav (смерть) — событие `dragon` с полем sound (слой «вид», этап 21).

import type { GameEvent, GameState, Man, SimContext } from '../core/index.ts';
import { isCommand, rndScaled, type Command } from '../core/index.ts';
import { DRAGON_ANIMS, DRAGON_SPLASH } from './dragon.gen.ts';
import { isAlive } from './fighter.ts';
import { manToMapCell, mapCellCenter, onMap } from './grid.ts';
import { provLive, type Ufo } from './live.ts';
import { cellPx } from './missiles.ts';
import { kill } from './squad.ts';
import type { MoveCtx } from './move.ts';

/** Состояния cDragon +0x10 📖. */
export const DSTATE = { show: 0, fly: 1, attack: 2, hide: 3, die: 4, none: 5 } as const; // число: коды состояния +0x10

/** cDragon (0x94 байт) — поля по смещениям (ctor 0x8176a30) 📖. Точки — пиксели вида. */
export interface Dragon {
  kind: 'dragon';
  /** +0x10 состояние, +0x14 прошлое «боевое» (0 после show, 2 после attack), +0x18 направление 0…3 (left, right, up, down),
   *  +0x1c направление смерти. */
  state: number; prev: number; dir: number; dieDir: number;
  /** +0x20 «людей нашёл», +0x21 жив (0 — удалить), +0x22 велено умереть, +0x23 смерть начата. */
  found: boolean; live: boolean; dieReq: boolean; dying: boolean;
  /** +0x24/+0x28 место; +0x2c/+0x30 клетка карты смерти. */
  x: number; y: number; dieX: number; dieY: number;
  /** +0x34 начало show, +0x3c начало fly (конец show), +0x44 точка атаки, +0x4c цель (центр клетки карты), +0x54 уход,
   *  +0x5c конец hide. */
  showX: number; showY: number; flyX: number; flyY: number; atkX: number; atkY: number; tgtX: number; tgtY: number;
  awayX: number; awayY: number; hideX: number; hideY: number;
  /** +0x6c/+0x70 скорость, +0x7c кадр анимации, +0x80 задержка до захода, +0x84 ожидание, +0x88/+0x8c куда, +0x90 шагов. */
  vx: number; vy: number; frame: number; delay: number; wait: number; goalX: number; goalY: number; steps: number;
  /** Порт: поставлен при входе в провинцию (живое состояние боя чистится на первом кадре — combatEnter; свежий остаётся). */
  fresh?: boolean;
}
/** cDragonBall (0x34 байт) 📖: +0x14 старт, +0x1c цель, +0x24 место, +0x10 кадр, +0x2c ожидание, +0x30 шагов. */
export interface DragonBall { kind: 'ball'; sx: number; sy: number; tx: number; ty: number; x: number; y: number; frame: number; wait: number; steps: number }
/** cDragonSplash (0x20 байт) 📖: +0x14 место, +0x10 кадр, +0x1c ожидание. */
export interface DragonSplash { kind: 'splash'; x: number; y: number; frame: number; wait: number }
export type DragonUfo = Dragon | DragonBall | DragonSplash;
/** Семья дракона: поле kind — строка (у снаряда cMissile kind — число 0…3). */
export const isDragonUfo = (u: object): u is DragonUfo => 'kind' in u && typeof (u as { kind: unknown }).kind === 'string';

declare module '../core/command.ts' {
  interface EventMap {
    /** Дракон М6: смена состояния, шар, взрыв, гибель людей, конец. sound — сэмпл, который игра начинает играть (cAO Play:
     *  0x1d dattack, 0x1e dragon, 0x1f ddeath), с местом (x, y) в пикселях вида (громкость — FUN_08178d80). Этап 23. */
    dragon: { province: number; action: 'spawn' | 'show' | 'fly' | 'attack' | 'hide' | 'none' | 'die' | 'gone' | 'ball' | 'splash' | 'burn';
      x: number; y: number; sound?: 'dattack' | 'dragon' | 'ddeath'; /** burn — сколько людей погибло. */ killed?: number;
      /** show — клетка карты цели и число людей в ней (C), 0 — людей нет (случайный сдвиг). */ td?: [number, number]; men?: number };
  }
}

// ------------------------------------------------------------------ числа кода (не баланс: в selap.txt дракона нет)

const PX_FLY = 400; // число: путь fly — 400 − 400 % (кадров fly_left · 5) (FUN_08176cd0)
const SPEED = 5; // число: шаг 5 пикселей — кадров до цели = ⌊√d²⌋ / 5 (FUN_08178780, ctor cDragonBall)
const DIR_X = 96, DIR_Y = 60; // число: вектор пути (96.0f, 60.0f) — 0x42c00000 и .rodata 0x835fb30 (FUN_08176cd0, дизассемблер 0x81772f0)
const ATK_LEN = 120; // число: точка атаки — цель ∓ ⌊120·u⌋ (.rodata 0x835fb34; Ghidra свернула в 0x66/0x40 — неверно ✅ эталон: 101, 63)
const SHOW_STEP = 5; // число: шаг show на кадр анимации — ⌊5·u · кадров show⌋ (.rodata 0x835fb38)
const RAND_K = 18, RAND_A = 3; // число: случайный сдвиг ⌊18·Rnd + 3⌋ клеток карты (FUN_08176cd0)
const DIRS_N = 4; // число: направление ⌊4·Rnd⌋ (FUN_08176c80)
const DELAY_K = 131, DELAY_A = 30; // число: задержка ⌊30 + 131·Rnd⌋ кадров (FUN_08176c40)
const SCORE_K = 100000; // число: «плотность» = людей·100000 / d² (FUN_08176cd0)
const NIBBLE = 4, NIBBLES = 11, WORD_BITS = 32, NIBBLE_MASK = 0xf; // число: счётчики племён клетки карты +6 (u32: 8 полубайтов) — цикл 11 раз, k ≥ 8 → 0
const ARRIVE = 7; // число: «долетел» — ⌊√d²⌋ < 7 (cDragon::vslot2, fly)
const FIRE_FRAME = 0x14; // число: кадр анимации attack, на котором вылетает шар (cDragon::vslot2)
const BALL_OFF: readonly (readonly [number, number])[] = [[0x22, -13], [-34, -24], [-31, -12], [32, 0]]; // число: DAT_08644880 (FUN_08179fb0) — старт шара от дракона по направлению
const BALL_HIT = 2; // число: шар долетел — ⌊√d²⌋ < 2 (cDragonBall::vslot2)
const SPLASH_BURN = 10; // число: кадр взрыва, на котором гибнут люди (cDragonSplash::vslot2)
const SPLASH_END = 2; // число: взрыв кончается на кадре ≥ кадров − 2 (cDragonSplash::vslot2)
const BURN_R = 0xb; // число: радиус взрыва — ⌊√d²⌋ < 11 клеток людей (FUN_08179310)
const ITEMS_TRIBE = 9, TRIBES = 11; // число: племя 9 — предметы; племена 0…10
const PX_DIV = 0xa0, PX_KY = 8, PX_KX = 5; // число: пиксель → клетка людей: a = ⌊(8y + 5x)/160⌋, b = ⌊(8y − 5x)/160⌋ (FUN_08176cd0, FUN_08179310)
const HALF = 2; // число: X = ⌊(a − b)/2⌋, Y = a + b + 1
const SND = { show: 'dattack', attack: 'dragon', die: 'ddeath' } as const; // 0x1d, 0x1e, 0x1f (таблица сэмплов 0x8648280: 0x1c walldest ✓)

const frames = (st: number, dir: number): number => DRAGON_ANIMS[st]?.[dir]?.length ?? 0;
const isqrt = (d2: number): number => Math.floor(Math.sqrt(d2));
const sq = (v: number): number => v * v;

/** Пиксель вида → клетка людей (обратное к cellPx; FUN_08176cd0, FUN_08179310) 📖. */
export function pxToCell(px: number, py: number): { x: number; y: number } {
  const a = Math.floor((PX_KY * py + PX_KX * px) / PX_DIV), b = Math.floor((PX_KY * py - PX_KX * px) / PX_DIV);
  return { x: Math.floor((a - b) / HALF), y: a + b + 1 };
}
/** Клетка карты → пиксель вида: центр клетки (3X + (~Y & 1), 3Y), затем cellPx (FUN_08176b70) 📖. */
export function tilePx(X: number, Y: number): [number, number] {
  const c = mapCellCenter(X, Y);
  return cellPx(c.x, c.y);
}

/** FUN_08176b70 + ctor 0x8176a30: дракон в клетке карты (x, y), состояние 5, задержка 0 📖. */
export function newDragon(X: number, Y: number): Dragon {
  const [x, y] = tilePx(X, Y);
  return {
    kind: 'dragon', state: DSTATE.none, prev: 0, dir: 0, dieDir: 0, found: false, live: true, dieReq: false, dying: false,
    x, y, dieX: 0, dieY: 0, showX: 0, showY: 0, flyX: 0, flyY: 0, atkX: 0, atkY: 0, tgtX: 0, tgtY: 0, awayX: 0, awayY: 0, hideX: 0, hideY: 0,
    vx: 0, vy: 0, frame: 0, delay: 0, wait: 0, goalX: 0, goalY: 0, steps: 0,
  };
}

/** FUN_08178780: цель полёта и кадров до неё ⌊√d²⌋ / 5 📖. */
function goTo(d: Dragon, x: number, y: number): void {
  d.goalX = x; d.goalY = y;
  d.steps = Math.trunc(isqrt(sq(d.x - x) + sq(d.y - y)) / SPEED);
}
/** FUN_08178710: пока шагов > 0 — скорость = остаток / шагов (деление C), шагов − 1; место += скорость (и при 0 шагов —
 *  прежняя скорость: show у анимаций в 42 кадра проходит на шаг дальше) 📖. */
function move(d: Dragon): void {
  if (d.steps > 0) {
    d.vx = Math.trunc((d.goalX - d.x) / d.steps);
    d.vy = Math.trunc((d.goalY - d.y) / d.steps);
    d.steps--;
  }
  d.x += d.vx; d.y += d.vy;
}

/** Счётчики людей клетки карты (+6 u32, полубайт на племя 0…7): люди на карте (Man_PlaceOnMap +1, снятие −1) 📖. */
export function tileCounts(men: Iterable<Man>, W: number, H: number): Uint32Array {
  const rowLen = (Y: number) => W + (Y & 1);
  const idx = (X: number, Y: number) => Y * W + X + (Y >> 1);
  const out = new Uint32Array(idx(0, H) + 1);
  for (const m of men) {
    if (!onMap(m)) continue;
    const t = manToMapCell(m.x, m.y);
    if (t.x < 0 || t.y < 0 || t.y >= H || t.x >= rowLen(t.y)) continue;
    const sh = m.tribe * NIBBLE;
    if (sh < WORD_BITS) out[idx(t.x, t.y)] = (out[idx(t.x, t.y)] + (1 << sh)) >>> 0; // как u32 игры (перенос в соседний полубайт)
  }
  return out;
}
/** Людей в клетке: сумма 11 полубайтов u32 +6, сдвиг ≥ 32 — 0 (только племена 0…7) 📖. */
const menIn = (w: number): number => {
  let n = 0;
  for (let k = 0; k < NIBBLES; k++) { const sh = k * NIBBLE; if (sh < WORD_BITS) n += (w >>> sh) & NIBBLE_MASK; }
  return n;
};

/** Итог выбора цели (как printf FUN_08176cd0: «Found %d man … C D A … TD(x,y)») 📖. */
export interface DragonChoice { total: number; C: number; D: number; A: number; tdX: number; tdY: number; random: boolean }

/** FUN_08176cd0: выбор цели захода и точек полёта по направлению (+0x18 уже выбрано) 📖. */
export function chooseTarget(d: Dragon, counts: Uint32Array, W: number, H: number, rng: SimContext['rng']): DragonChoice {
  const c0 = pxToCell(d.x, d.y), t0 = manToMapCell(c0.x, c0.y);
  let best = 0, last = 0, C = 0, D = 0, total = 0, bx = t0.x, by = t0.y;
  d.found = true;
  let k = 0;
  for (let Y = 0; Y < H; Y++) {
    for (let X = 0; X < W + (Y & 1); X++, k++) {
      const n = menIn(counts[k]);
      const dx = (X - t0.x) | 0, dy = (Y - t0.y) | 0;
      const d2 = (Math.imul(dx, dx) + Math.imul(dy, dy)) | 0; // u32 в оригинале — для карты провинции то же
      total += n;
      if (n !== 0) {
        if (d2 > 0) last = Math.trunc((n * SCORE_K) / d2);
        if (best < last) { best = last; bx = X; by = Y; D = d2; C = n; }
      }
    }
  }
  const choice: DragonChoice = { total, C, D, A: best, tdX: bx, tdY: by, random: false };
  // «Not Found Man On Province RANDOM Move»: цель совпала с местом (сравнение клетки карты с пикселем — так в коде) или людей нет
  if ((bx === d.x && by === d.y) || C === 0) {
    bx += rndScaled(rng, RAND_K, RAND_A);
    by += rndScaled(rng, RAND_K, RAND_A);
    d.found = false;
    choice.random = true;
  }
  [d.tgtX, d.tgtY] = tilePx(bx, by);
  // единичный вектор u = (96, 60)/|…| во float (x87 → fstps), отрезки — float-произведения, целые — fistp с отсечением 📖 ✅
  const len = Math.fround(Math.sqrt(DIR_X * DIR_X + DIR_Y * DIR_Y));
  const ux = Math.fround(DIR_X / len), uy = Math.fround(DIR_Y / len);
  const at = (k: number, u: number) => Math.trunc(Math.fround(k * u));
  const a1 = at(ATK_LEN, ux), a2 = at(ATK_LEN, uy);
  const dist = PX_FLY - (PX_FLY % (frames(DSTATE.fly, 0) * SPEED));
  const f2 = at(dist, ux), f3 = at(dist, uy);
  const n0 = frames(DSTATE.show, 0), sx5 = Math.fround(SHOW_STEP * ux), sy5 = Math.fround(SHOW_STEP * uy);
  const f4 = at(n0, sx5), f5 = at(n0, sy5);
  // знаки по направлению: (sx, sy) — от цели к точке атаки; fly — дальше от неё на (f2, f3), show — ещё на (f4, f5)
  const SIGN: readonly (readonly [number, number])[] = [[-1, -1], [1, 1], [1, -1], [-1, 1]]; // число: знаки ветвей switch FUN_08176cd0 (dir 0…3)
  const sg = SIGN[d.dir];
  if (sg) {
    const [sx, sy] = sg;
    d.atkX = d.tgtX + sx * a1; d.atkY = d.tgtY + sy * a2;
    d.flyX = d.atkX + sx * f2; d.flyY = d.atkY + sy * f3;
    d.awayX = d.atkX * HALF - d.flyX; d.awayY = d.atkY * HALF - d.flyY;
    d.showX = d.flyX + sx * f4; d.showY = d.flyY + sy * f5;
    d.hideX = d.awayX - sx * f4; d.hideY = d.awayY - sy * f5;
  } // направление 4 (Rnd = 1.0) — точки прежние (goto мимо switch)
  d.x = d.showX; d.y = d.showY;
  return choice;
}

/** Обстановка шага дракона: сетка (W, H), люди провинции, ГСЧ, события. */
export interface DragonEnv {
  W: number; H: number; men: () => Iterable<Man>; rng: SimContext['rng'];
  emit?: (ev: GameEvent) => void;
  /** Новый объект — в хвост ufoList. */
  push(u: DragonUfo): void;
  province: number;
}

/** cDragon::vslot2 0x8178810: кадр дракона; true — удалить (жив = 0) 📖. */
export function dragonStep(d: Dragon, e: DragonEnv): boolean {
  if (d.wait > 0) { d.wait--; return false; }
  d.wait = 0;
  const ev = (action: Parameters<typeof dragonEvent>[1], extra: object = {}) => e.emit?.(dragonEvent(e.province, action, d.x, d.y, extra));
  if (d.dieReq && !d.dying) { // «Dragon DIE»: смерть в клетке пещеры, направление от миссии
    d.dir = d.dieDir; d.state = DSTATE.die;
    [d.x, d.y] = tilePx(d.dieX, d.dieY);
    d.frame = 0; d.dying = true;
    ev('die', { sound: SND.die });
  }
  switch (d.state) {
    case DSTATE.show:
      d.prev = DSTATE.show;
      if (d.frame >= frames(DSTATE.show, d.dir) - 1) { goTo(d, d.atkX, d.atkY); d.state = DSTATE.fly; d.frame = 0; ev('fly'); break; } // «Dragon FLY»
      move(d); d.frame++;
      break;
    case DSTATE.fly: {
      d.frame = d.frame < frames(DSTATE.fly, d.dir) - 1 ? d.frame + 1 : 0; // FUN_08178670
      const dist = isqrt(sq(d.goalX - d.x) + sq(d.goalY - d.y));
      if (dist < ARRIVE && d.frame === 0) {
        if (d.prev === DSTATE.show) {
          if (!d.found) { goTo(d, d.awayX, d.awayY); d.state = DSTATE.fly; d.frame = 0; } // «FLY, becouse people not found» — и так навсегда 📖 (prev не меняется)
          else { d.state = DSTATE.attack; d.frame = 0; ev('attack', { sound: SND.attack }); }
        } else { goTo(d, d.hideX, d.hideY); d.state = DSTATE.hide; d.frame = 0; ev('hide', { sound: SND.show }); }
      } else if (d.steps > 0) move(d);
      break;
    }
    case DSTATE.attack:
      d.prev = DSTATE.attack;
      if (d.frame === FIRE_FRAME) fire(d, e);
      if (d.frame >= frames(DSTATE.attack, d.dir) - 1) { goTo(d, d.awayX, d.awayY); d.state = DSTATE.fly; d.frame = 0; ev('fly'); break; }
      d.frame++;
      break;
    case DSTATE.hide:
      if (d.frame < frames(DSTATE.hide, d.dir) - 1) { move(d); d.frame++; break; }
      d.state = DSTATE.none;
      d.delay = rndScaled(e.rng, DELAY_K, DELAY_A); // FUN_08176c40 — «Dragon NONE»
      ev('none');
      break;
    case DSTATE.die:
      if (d.frame < frames(DSTATE.die, d.dir) - 1) { d.frame++; break; }
      d.state = DSTATE.none; d.live = false;
      ev('gone');
      break;
    case DSTATE.none:
      if (d.delay !== 0) { d.delay--; break; }
      d.dir = rndScaled(e.rng, DIRS_N); // FUN_08176c80
      {
        const ch = chooseTarget(d, tileCounts(e.men(), e.W, e.H), e.W, e.H, e.rng);
        goTo(d, d.flyX, d.flyY);
        d.state = DSTATE.show; d.frame = 0;
        ev('show', { sound: SND.show, td: [ch.tdX, ch.tdY], men: ch.C });
      }
      break;
  }
  return !d.live;
}

function dragonEvent(province: number, action: 'spawn' | 'show' | 'fly' | 'attack' | 'hide' | 'none' | 'die' | 'gone' | 'ball' | 'splash' | 'burn', x: number, y: number, extra: object) {
  return { type: 'dragon' as const, province, action, x, y, ...extra };
}

/** FUN_08178160: шар от дракона (+смещение по направлению) в цель +0x4c (ctor cDragonBall 0x8179710) 📖. */
function fire(d: Dragon, e: DragonEnv): void {
  const o = BALL_OFF[d.dir] ?? [0, 0];
  const sx = o[0] + d.x, sy = o[1] + d.y;
  const b: DragonBall = { kind: 'ball', sx, sy, tx: d.tgtX, ty: d.tgtY, x: sx, y: sy, frame: 0, wait: 0, steps: Math.trunc(isqrt(sq(d.tgtX - sx) + sq(d.tgtY - sy)) / SPEED) };
  e.push(b);
  e.emit?.(dragonEvent(e.province, 'ball', sx, sy, {}));
}

/** cDragonBall::vslot2 0x8179ce0: долетел (⌊√d²⌋ < 2) — взрыв в цели, удалить; иначе шаг остаток/шагов 📖. */
export function ballStep(b: DragonBall, e: DragonEnv): boolean {
  const dx = b.tx - b.x;
  if (isqrt(sq(dx) + sq(b.ty - b.y)) < BALL_HIT) {
    e.push({ kind: 'splash', x: b.tx, y: b.ty, frame: 0, wait: 0 }); // FUN_08179da0
    e.emit?.(dragonEvent(e.province, 'splash', b.tx, b.ty, {}));
    return true;
  }
  if (b.wait < 1) {
    b.wait = 0; b.frame++;
    if (b.steps > 0) {
      const n = b.steps;
      b.steps = n - 1;
      b.x += Math.trunc(dx / n);
      b.y += Math.trunc((b.ty - b.y) / n);
    }
  } else b.wait--;
  return false;
}

/** cDragonSplash::vslot2 0x8179260: на кадре 10 — гибель людей вокруг (FUN_08179310); кадр ≥ кадров − 2 — удалить 📖. */
export function splashStep(s: DragonSplash, e: DragonEnv, burn: (cx: number, cy: number) => number): boolean {
  if (s.wait >= 1) { s.wait--; return false; }
  s.wait = 0;
  if (s.frame === SPLASH_BURN) {
    const c = pxToCell(s.x, s.y);
    const n = burn(c.x, c.y);
    e.emit?.(dragonEvent(e.province, 'burn', s.x, s.y, { killed: n }));
  }
  if (s.frame >= DRAGON_SPLASH.length - SPLASH_END) return true; // «End of Splash»
  s.frame++;
  return false;
}

const S16 = (v: number): number => (v << 16) >> 16; // число: cMan +0xeb/+0xed — short (0xffff «нет места» = −1)

/** FUN_08179310: Man_Die живым (hp > 0, doing ≠ 2, 10) племён 0…10, кроме 9, с ⌊√(dx² + dy²)⌋ < 11 до клетки (cx, cy).
 *  Обход списков оригинала: командиры (у каждого — сначала подчинённые), затем одиночки. Погибший подчинённый уходит в
 *  конец одиночек (RemoveFromTeam) — его «следующий» становится концом списка, и обход подчинённых этого командира
 *  обрывается; одиночки — живым списком (ушедшие туда в этом же обходе проверяются ещё раз) 📖. Возврат — погибло. */
export function burnAround(c: MoveCtx, cx: number, cy: number): number {
  let n = 0;
  const hit = (m: Man) => {
    if (!isAlive(m)) return false;
    const dx = S16(m.x) - cx, dy = S16(m.y) - cy;
    if (isqrt(dx * dx + dy * dy) >= BURN_R) return false;
    kill(c, m); n++;
    return true;
  };
  for (let t = 0; t < TRIBES; t++) {
    if (t === ITEMS_TRIBE) continue;
    const l = c.p.men[t];
    if (!l) continue;
    for (const g of [...l.groups]) {
      for (const m of [...g.members]) if (hit(m)) break;
      hit(g.leader);
    }
    for (let i = 0; i < l.singles.length; i++) hit(l.singles[i]);
  }
  return n;
}

/** Шаг объекта семьи дракона в ufoList (шаг 11); true — удалить. */
export function dragonUfoStep(c: MoveCtx, u: DragonUfo): boolean {
  const e = envOf(c);
  if (u.kind === 'dragon') return dragonStep(u, e);
  if (u.kind === 'ball') return ballStep(u, e);
  return splashStep(u, e, (x, y) => burnAround(c, x, y));
}

function envOf(c: MoveCtx): DragonEnv {
  const pc = provLive(c.p);
  return {
    W: c.g.W, H: c.g.H, rng: c.rng, province: c.province, emit: c.emit,
    men: () => [...c.g.byIndex.values()],
    push: u => { (pc.ufos ??= []).push(u); },
  };
}

/** Вход в провинцию (combatEnter): из старого ufoList остаётся только дракон, поставленный при этом входе (флаг снят). */
export function freshDragons(list: readonly Ufo[]): Ufo[] {
  const out = list.filter((u): u is Dragon => isDragonUfo(u) && u.kind === 'dragon' && !!u.fresh);
  for (const d of out) delete d.fresh;
  return out;
}

// ------------------------------------------------------------------ команды миссии

/** Команды dragonSpawn / dragonDie (миссия 6 через ядро); false — не наша команда. */
export function dragonCommand(s: GameState, c: Command, ctx: SimContext): boolean {
  if (isCommand(c, 'dragonSpawn')) {
    const p = s.save.game.realm.provinces.items[c.province];
    if (!p) { ctx.emit({ type: 'unhandled', command: c, reason: `battle: no province ${c.province}` }); return true; }
    const pc = provLive(p);
    // cMission_Dragon::Start: новый дракон в хвост ufoList (у оригинала список при входе пуст; прежний дракон — в списке
    // прошлого визита, который освобождён при выходе)
    pc.ufos = (pc.ufos ?? []).filter(u => !isDragonUfo(u));
    const d = newDragon(c.x, c.y);
    d.fresh = true;
    pc.ufos.push(d);
    ctx.emit(dragonEvent(c.province, 'spawn', d.x, d.y, { td: [c.x, c.y] }));
    return true;
  }
  if (isCommand(c, 'dragonDie')) {
    const p = s.save.game.realm.provinces.items[c.province];
    const d = p ? (provLive(p).ufos ?? []).find((u): u is Dragon => isDragonUfo(u) && u.kind === 'dragon') : undefined;
    if (!d) { ctx.emit({ type: 'unhandled', command: c, reason: 'battle: no dragon (the original dereferences a null pointer here)' }); return true; }
    d.dieX = c.x; d.dieY = c.y; d.dieDir = c.dir; d.dieReq = true;
    return true;
  }
  return false;
}
