// Птицы (cBird, база cCreature) — список cProvince+0x40da8 (этап 25). Источник — код theocracy.real 📖, разбор —
// stages/25-animations/out/anim-ufo.md §1; сверка с памятью и кадрами эталона — out/scenarios.md.
//
// Состояние у вида своё не хранится: птицы — функция (ГСЧ на начало подготовки карты, кадров провинции с входа).
//   Создание (cProvince::vslot1 0x81c81d0 +0xa7a, после анимаций карты +0x3d1): ⌊W·H/100⌋ птиц; на каждую — вид ⌊6·Rnd⌋,
//   cBird::cBird 0x8174740: вид 2 — ⌊2·Rnd⌋ (parrot1/parrot2), вид 5 — ⌊8·Rnd⌋ (направление); кадр ⌊Rnd·кадров⌋;
//   FUN_081762e0: x = ⌊Rnd·(mapW − 29) + 10⌋, y = ⌊Rnd·(mapH − 29) + 10⌋. Порт повторяет этот розыгрыш на копии ГСЧ
//   (Screen.prepRng → после стартов cMapAnim), ГСЧ симуляции не трогает (его тратит combat/enter.ts mapPrepRng).
//   Шаг cBird::vslot2 0x8176020 — на каждый кадр провинции (cProvince::Do, и в дальнем виде): (x, y) += шаг вида; кадр + 1,
//   дойдя до числа кадров — +0xc (= 0); заворот по осям отдельно: < 0 → край − 1, ≥ края → 0. ГСЧ нет. Шаг — замкнутая
//   формула (birdAt), без накопления.
//   Рисование cBird::vslot1 0x8174b30 — после призрака постройки (cProvince::Paint, шаг 8), только ближний вид: клетка под
//   точкой (как cMapAnim) вне карты или без глаз — не рисуется; кадр в (x, y) − камера + окно + {x, y} кадра, PutAnimBitmap
//   (+0x34, ключ 0); палитра — своя, у вида 5 — data/spell/nature1.raw (DAT_0864449c).

import type { RngState } from '../../core/index.ts';
import { rndScaled } from '../../core/index.ts';
import { blit, type Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { cellVisible, type Visibility } from './fog.ts';
import { CELL_H, CELL_W, cellIndex, type Grid, type Pt, type Rect } from './geometry.ts';
import { mapAnimCell } from './anim.ts';

const SCREEN_PALETTE = 'data/8/pointer.raw'; // палитра экрана — запасная для спрайта без своей (как people.ts)

/** Вид птицы (+0x18) → спрайт(ы), шаг за кадр по направлению (+0x14), делитель кадров. FUN_081768f0 (загрузка спрайтов),
 *  cBird::cBird 0x8174740 (+0xd кадров петли), cBird::vslot2 0x8176020 (шаг) 📖. */
export interface BirdKind {
  /** Спрайт по направлению (у вида 2 — parrot1/parrot2 по dir; у остальных один). */
  files: readonly string[];
  /** Палитра — картинка .raw (вид 5: nature1.raw — DAT_0864449c → cData_Palette 0x86444c0); нет — своя. */
  pal?: string;
  /** Шаг (dx, dy) за кадр по направлению; одно — для всех направлений. */
  step: readonly (readonly [number, number])[];
  /** Направлений в кадрах спрайта: кадр вывода = dir + dirs·кадр (вид 5 — 8, +0xd = кадров >> 3). */
  dirs: number;
  /** Розыгрыш направления в конструкторе: ⌊dirRnd·Rnd⌋ (вид 2 — 2, вид 5 — 8); 0 — нет. */
  dirRnd: number;
}

export const BIRD_KINDS: readonly BirdKind[] = [
  { files: ['data/8/bird1.sp1'], step: [[-2, 1]], dirs: 1, dirRnd: 0 }, // число: вид 0 — vslot2 case 0: x − 2, y + 1
  { files: ['data/8/bird2.sp1'], step: [[-2, 1]], dirs: 1, dirRnd: 0 }, // число: вид 1 — case 1: x − 2, y + 1
  { files: ['data/mapanim/parrot1.spn', 'data/mapanim/parrot2.spn'], step: [[2, 1], [2, -1]], dirs: 1, dirRnd: 2 }, // число: вид 2 — dir 0: (+2, +1), dir 1: (+2, −1); cBird::cBird ⌊2·Rnd⌋
  { files: ['data/mapanim/parrot3.spn'], step: [[-2, -1]], dirs: 1, dirRnd: 0 }, // число: вид 3 — case 3: x − 2, y − 1
  { files: ['data/mapanim/parrot4.spn'], step: [[-2, 1]], dirs: 1, dirRnd: 0 }, // число: вид 4 — case 4: x − 2, y + 1
  { files: ['data/spell/nature1.sp0'], pal: 'data/spell/nature1.raw', // вид 5 — 8 направлений (case 5 по +0x14), y у dir 4 — +1 (так в коде)
    step: [[0, -2], [4, -2], [4, 0], [4, 2], [0, 1], [-4, 2], [-4, 0], [-4, -2]], dirs: 8, dirRnd: 8 }, // число: vslot2 case 5, dir 0…7
];
/** Вид 6 (data/mapanim/szall.spn) входом не создаётся: вид = ⌊6·Rnd⌋ ∈ 0…5. */
const KINDS_AT_ENTER = 6; // число: cProvince::vslot1 +0xa7a — ⌊6·Rnd⌋
const BIRD_AREA = 100; // число: cProvince::vslot1 — птиц ⌊W·H/100⌋
const EDGE_IN = 29, EDGE_AT = 10; // число: FUN_081762e0 — ⌊Rnd·(край − 0x1d) + 10⌋
const FRAME_WRAP = 0x10000; // число: кадр +0xe — u16
const DIR_DEFAULT = 2; // число: cCreature::cCreature 0x8174300 — +0x14 = 2 (виды без направления его не меняют) ✅ память w25

export const birdFiles = (): string[] => [...new Set(BIRD_KINDS.flatMap(k => [...k.files, ...(k.pal ? [k.pal] : [])])), SCREEN_PALETTE];

/** Края мира птиц cMap+0x4004c/+0x40050 (FUN_08078… 0x8078297): mapW = W·cw − cw/2, mapH = ⌊H·ch/2⌋ − ch/2. */
export function birdBounds(g: Grid): Pt {
  return { x: g.w * CELL_W - (CELL_W >> 1), y: ((g.h * CELL_H) >>> 1) - (CELL_H >> 1) };
}

/** Птица после конструктора. */
export interface Bird {
  kind: number; dir: number;
  /** Спрайт и кадров петли (+0xd: число кадров спрайта, у вида 5 — >> 3). */
  file: string; count: number;
  /** Кадр (+0xe) и место (+0x10/+0x12, пиксели мира ближнего вида) при создании. */
  frame: number; x: number; y: number;
}

/** Розыгрыш птиц входа (cProvince::vslot1 +0xa7a) на `rng` (меняется; копия ГСЧ после стартов cMapAnim). Кадров спрайта
 *  нет (файл не загружен) — 0: розыгрыш тот же, птица не рисуется. */
export function birdObjects(res: Resources, g: Grid, rng: RngState): Bird[] {
  const n = Math.floor(g.w * g.h / BIRD_AREA), b = birdBounds(g), out: Bird[] = [];
  for (let i = 0; i < n; i++) {
    const kind = rndScaled(rng, KINDS_AT_ENTER), K = BIRD_KINDS[kind];
    const dir = K.dirRnd ? rndScaled(rng, K.dirRnd) : DIR_DEFAULT;
    const file = K.files[Math.min(dir, K.files.length - 1)];
    const count = Math.floor((res.has(file) ? res.sprite(file).sprite.frames.length : 0) / K.dirs) & 0xff; // число: +0xd — u8 (у вида 5 — >> 3)
    const frame = rndScaled(rng, count);
    const x = rndScaled(rng, b.x - EDGE_IN, EDGE_AT), y = rndScaled(rng, b.y - EDGE_IN, EDGE_AT);
    out.push({ kind, dir, file, count, frame, x, y });
  }
  return out;
}

/** Ось после `k` шагов `d` с заворотом cBird::vslot2: < 0 → m − 1, ≥ m → 0 (v0 — в [0, m)). Замкнуто: до первого заворота —
 *  прямая, дальше — период от края. */
export function wrapAxis(v0: number, d: number, m: number, k: number): number {
  if (d === 0 || k <= 0) return v0;
  if (d > 0) {
    const n1 = Math.ceil((m - v0) / d);
    return k < n1 ? v0 + k * d : ((k - n1) % Math.ceil(m / d)) * d;
  }
  const a = -d, n1 = Math.floor(v0 / a) + 1;
  return k < n1 ? v0 - k * a : m - 1 - ((k - n1) % (Math.floor((m - 1) / a) + 1)) * a;
}

/** Кадр после `k` шагов: +1, при (кадр + 1) & 0xffff = кадров → +0xc (0). Кадр ≥ кадров (Rnd = 1) — идёт до заворота u16. */
export function birdFrame(f0: number, count: number, k: number): number {
  if (count <= 0) return f0;
  const d = ((count - 1 - f0) % FRAME_WRAP + FRAME_WRAP) % FRAME_WRAP; // шагов до кадра count − 1
  return k <= d ? (f0 + k) % FRAME_WRAP : (k - d - 1) % count;
}

/** Птица после `k` кадров провинции (k шагов vslot2). */
export function birdAt(b: Bird, k: number, edge: Pt): { x: number; y: number; frame: number } {
  const K = BIRD_KINDS[b.kind], [dx, dy] = K.step[Math.min(b.dir, K.step.length - 1)];
  return { x: wrapAxis(b.x, dx, edge.x, k), y: wrapAxis(b.y, dy, edge.y, k), frame: birdFrame(b.frame, b.count, k) };
}

/** Прямоугольник (x, y, w, h) не задевает окно (вывод с отсечением по окну ничего бы не нарисовал). */
export const outside = (x: number, y: number, w: number, h: number, win: Rect): boolean => x + w <= win.x || y + h <= win.y || x >= win.x + win.w || y >= win.y + win.h;

/** Paint шаг 8: все птицы по порядку создания — cBird::vslot1. */
export function paintBirds(f: Frame, res: Resources, birds: readonly Bird[], k: number, grid: Grid, view: Pt, win: Rect, vis?: Visibility): void {
  const edge = birdBounds(grid);
  for (const b of birds) {
    if (!b.count || !res.has(b.file)) continue;
    const p = birdAt(b, k, edge);
    const K = BIRD_KINDS[b.kind], sp = res.sprite(b.file), fr = sp.sprite.frames[b.dir * (K.dirs > 1 ? 1 : 0) + K.dirs * p.frame];
    if (!fr || !fr.width) continue; // кадр ≥ числа кадров (Rnd = 1) — у оригинала чтение за таблицей ❓
    if (outside(p.x - view.x + win.x + fr.x, p.y - view.y + win.y + fr.y, fr.width, fr.height, win)) continue; // вне окна — вывод ничего не даёт (темп, этап 25)
    const c = mapAnimCell(p.x, p.y);
    if (c.x < 0 || c.x >= grid.w || c.y < 0 || c.y >= grid.h) continue;
    if (!cellVisible(vis, cellIndex(grid, c.x, c.y))) continue;
    const pal = K.pal && res.has(K.pal) ? res.image(K.pal).pal : sp.pal[0] ?? (res.has(SCREEN_PALETTE) ? res.image(SCREEN_PALETTE).pal : undefined);
    if (pal) blit(f, fr, p.x - view.x + win.x + fr.x, p.y - view.y + win.y + fr.y, pal, 'key', win);
  }
}
