// Туман войны провинции — счёт (общий для вида и симуляции). Этап 41, кусок Г (критерий 14): до этапа счёт жил только в
// виде (view/province/fog.ts), а миссия М3 (Finish 0x82195c0: Man_IsVisibleToPlayer == 2 — умирает) брала замену
// «3·обзор от своих» ❓. Теперь вид и миссии считают одним кодом; что откуда — шапка view/province/fog.ts (разбор этапов 6, 33).
// Сверка — tests/verify-41g-fog.test.ts: счётчики клеток, стороны тьмы и засветка построек = памяти эталона ✅ (новая партия, 25).
//
// Счёт: постройки по порядку списка (cBuilding::Place 0x81b3850: клетки следа → постройка FUN_081b2c30, затем свой обзор
// FUN_081b0880 у «своей стороны»), затем люди на карте (cProvince::Appear 0x81d1a80 → FUN_080759b0(центр, радиус +0xb0, +1)),
// затем круги Nature1. Клетка: FUN_08074e40 (±1; 0 ↔ 1 — стороны тьмы соседям; клетка постройки — её счётчик FUN_081b6540;
// стал > 0 — кольцо вокруг следа FUN_081b6310 (+1 клеткам кольца, +0x15 := 1), стал 0 — снятие).
// ❓ У оригинала счётчики меняются по событиям (шаг — снятие и постановка круга), порт считает сумму кругов по текущим местам:
// клетки совпадают, засветка «по кольцу» соседних построек от порядка событий может разойтись (tests/verify-41g-fog.test.ts).

import type { Building, Man, Province, Tribe } from './save/index.ts';
import { menOf } from './query.ts';
import { MAN_TO_CELL } from './placemen.ts';

const RADIUS_MAX = 0x20; // число: MaxVisibleRadius (FUN_080759b0: Fatal « radius > MaxVisibleRadius»)
const SIDE = 0x41; // число: таблица круга 65×65 (FUN_080746e0: 0x41 записей в строке, строк 0x41)
const MID = 0x20; // число: центр таблицы (FUN_08074cb0: +0x20)
const DIRS = 8; // число: соседей клетки (FUN_08074e40: 8 направлений)
const OPPOSITE = 4; // число: противоположное направление — i ^ 4 (FUN_08074e40)
const TRIBE_NONE_A = 9, TRIBE_NONE_B = 10; // число: cTribe::IsSameSide — племена 9 и 10 ни с кем не «своя сторона»
const ALLIED = 5; // число: Tribe_IsAllied — отношение 5 (союз)
const BOUND_Y0 = 2, BOUND_DH = 4; // число: границы карты FUN_080781d0: x ∈ [0, W], y ∈ [2, 2 + (H − 4))
const MAN_X = 3, MAN_Y = 6, MAN_ROW = 4; // число: клетка людей → карта: x/3, (y/6)·2, запись x%3 + (y%6)·4 (FUN_080759b0)
const BLD_ROWS_UP = 2; // число: FUN_081b6310 — маска «вокруг» начинается с клетки (x, y − 2)
const DOING_GHOST = 10; // число: cMan.doing призрака — на карте его нет
/** Обзор постройки +0x72 (FUN_081b5000) — то же, что BUILDING_VISION таблиц вида (генератор этапа 6; равенство — тест verify-41g-m3). */
export const FOG_BUILDING_VISION = 11; // число: байт +0x72 = 11 (FUN_081b5000)
/** Туман включён (.data 0x84c76e7) — то же, что FOG_ENABLED таблиц вида. */
export const FOG_ON = true;
/** Байт [0] клетки карты: 0x40 — клетка следа постройки (FUN_081b2c30). */
const BUILDING_FLAG = 0x40; // число: флаг клетки постройки

/** Сетка карты: W клеток в чётной строке (W + 1 в нечётной), H строк; индекс w·y + x + y/2 (cMap). */
export interface FogGrid { w: number; h: number }
export const fogCell = (g: FogGrid, x: number, y: number): number => g.w * y + x + (y >> 1);

/** Расстояние записи таблицы круга (i — ось «влево-вниз», j — «вправо-вниз»): FUN_080746e0 → FUN_08074cb0. */
export const CIRCLE: Uint8Array = (() => {
  const d = new Uint8Array(SIDE * SIDE);
  for (let r = RADIUS_MAX; r >= 1; r--) {
    for (let a = -r; a < r; a++) for (let b = -r; b < r; b++) if (a * a + b * b < r * r - r + 1) d[(a + MID) * SIDE + b + MID] = r;
  }
  return d;
})();

/** Приближённая x записи круга (FUN_080746e0): v < 1 — v/2 к нулю, иначе ROUND(v·0.5 + 0.5) (x87, к чётному). */
export function circleX(v: number): number {
  if (v < 1) return Math.trunc(v / 2) | 0; // число: FUN_080746e0 — iVar7 / 2 (целое: без −0)
  const t = v * 0.5 + 0.5, f = Math.floor(t); // число: FUN_080746e0 — ROUND(v·0.5 + 0.5)
  return t - f === 0.5 ? (f % 2 === 0 ? f : f + 1) : Math.round(t); // число: половина — к чётному (x87 по умолчанию)
}

/** Видимость провинции для игрока: счётчик глаз и стороны тьмы по клеткам, «засвеченность» построек. */
export interface Visibility {
  grid: FogGrid;
  count: Int32Array;
  sides: Uint8Array;
  /** По индексу постройки в списке провинции: +0x15 (рисовать светлой). */
  litBuilding: Uint8Array;
  /** Клетка занята постройкой (байт [0] |= 0x40, FUN_081b2c30): номер постройки в списке, иначе −1. */
  owner: Int32Array;
}

/** Свои для игрока (cTribe::IsSameSide 0x815…): то же племя или союз (отношение 5), племена 9/10 — ни с кем. */
export function sameSide(tribes: readonly Tribe[], player: number, t: number): boolean {
  if (t === player) return true;
  if (t === TRIBE_NONE_A || t === TRIBE_NONE_B || player === TRIBE_NONE_A || player === TRIBE_NONE_B) return false;
  const rel = tribes[player]?.relation[t] ?? 0;
  return rel !== 0 && rel === ALLIED;
}

/** Клетка карты под клеткой людей (FUN_080759b0, Man_IsVisibleToPlayer 0x8099a30: таблица DAT_0865a420). */
export function manToCell(mx: number, my: number): { x: number; y: number } {
  const t = MAN_TO_CELL[(mx % MAN_X) + (my % MAN_Y) * MAN_ROW];
  return { x: Math.trunc(mx / MAN_X) + t[0], y: Math.trunc(my / MAN_Y) * 2 + t[1] }; // число: (y/6)·2 — две строки карты на 6 строк людей (FUN_080759b0)
}

/** Маска «вокруг постройки» (FUN_081aff40): (w+2)×(h+2), бит 1 — клетки, соседние с занятыми (3×3 вокруг каждой
 *  занятой, кроме её самой), бит 2 — сами занятые. Строка — по h, столбец — по w (как FUN_081b6310). */
export function ringMask(mask: readonly number[], w: number, h: number): Uint8Array {
  const W2 = w + 2, out = new Uint8Array(W2 * (h + 2)); // число: маска (w+2)×(h+2) — кольцо в 1 клетку (FUN_081aff40)
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    if (!mask[r * w + c]) continue;
    out[(r + 1) * W2 + c + 1] |= 2; // число: бит 2 — занятая клетка (FUN_081aff40)
    for (let dr = 0; dr < 3; dr++) for (let dc = 0; dc < 3; dc++) if (dr !== 1 || dc !== 1) out[(r + dr) * W2 + c + dc] |= 1; // число: 3×3 вокруг
  }
  return out;
}

/** Шаг по шахматной сетке: «вправо-вниз» (направление 3) и «влево-вниз» (5) — как таблица DAT_085c1060. */
const stepDR = (x: number, y: number) => ({ x: x + (y & 1 ? 0 : 1), y: y + 1 });
const stepDL = (x: number, y: number) => ({ x: x - (y & 1 ? 1 : 0), y: y + 1 });

/** Круг тумана, открытый заклинанием Nature1 (Nature1_RevealFog 0x826cd10 → FUN_080759b0): клетка людей центра, радиус,
 *  сколько раз открыт (n). */
export interface FogEye { x: number; y: number; r: number; n: number }

/** Человек на карте (не в постройке, не призрак) — его круг ставит Appear. */
export const fogOnMap = (m: Man): boolean => m.building === 0 && m.doing !== DOING_GHOST;

/** Что нужно счёту: провинция, сетка, стороны, маска следа постройки (+0x5c), обзор постройки (+0x72) и радиус человека. */
export interface FogCount {
  province: Pick<Province, 'buildings' | 'men'>;
  grid: FogGrid;
  tribes: readonly Tribe[];
  playerTribe: number;
  /** Маска следа w·h (FUN_081b2c30). */
  mask(b: Building): readonly number[];
  /** +0x72 постройки (FUN_081b5000) — база радиуса её обзора (FUN_081b0880: + max(w, h)/2). */
  buildingVision: number;
  /** Радиус круга человека (+0xb0, Man_UpdateVision 0x8093cd0). */
  radius(m: Man): number;
  /** Круги Nature1 — после людей ❓ порядок. */
  eyes?: readonly FogEye[];
}

/** Видимость, как её набирает оригинал при загрузке провинции: постройки по порядку списка (Place → свой обзор), затем
 *  люди на карте (Appear). Порядок важен: клетки ещё не поставленной постройки ей не засчитываются. */
export function countFog(inp: FogCount): Visibility {
  const { grid } = inp, W = grid.w, H = grid.h;
  const n = fogCell(grid, 0, H);
  const count = new Int32Array(n), sides = new Uint8Array(n);
  const blds = inp.province.buildings;
  const litBuilding = new Uint8Array(blds.length), bCount = new Int32Array(blds.length), placed = new Uint8Array(blds.length);
  const owner = new Int32Array(n).fill(-1);
  const D = [-(2 * W + 1), -W, 1, W + 1, 2 * W + 1, W, -1, -(W + 1)]; // число: FUN_080781d0 — разности индексов 8 соседей
  const inBounds = (x: number, y: number) => x >= 0 && x <= W && y >= BOUND_Y0 && y <= H - BOUND_DH; // FUN_08078300
  const touch = (i: number, d: number): void => { // FUN_08074e40
    if (i < 0 || i >= n) return;
    const c = count[i];
    if (d < 0 ? c === 1 : c === 0) {
      for (let k = 0; k < DIRS; k++) {
        const j = i + D[k];
        if (j < 0 || j >= n) continue;
        if (d < 0) sides[j] &= ~(1 << (k ^ OPPOSITE)); else sides[j] |= 1 << (k ^ OPPOSITE);
      }
    }
    count[i] = c + d;
    const b = owner[i];
    if (b >= 0 && placed[b]) touchBuilding(b, d);
  };
  const touchBuilding = (b: number, d: number): void => { // FUN_081b6540
    bCount[b] += d;
    if (d > 0 && bCount[b] === d) lightAround(b, 1);
    if (d < 0 && bCount[b] === 0) lightAround(b, -1);
  };
  const lightAround = (k: number, d: number): void => { // FUN_081b6310
    const b = blds[k], ring = ringMask(inp.mask(b), b.w, b.h);
    placed[k] = 0;
    let row = { x: b.x, y: b.y - BLD_ROWS_UP };
    for (let r = 0; r < b.h + 2; r++) { // число: кольцо — (h+2) строк (FUN_081b6310)
      let p = row;
      for (let c = 0; c < b.w + 2; c++) { // число: (w+2) столбцов (FUN_081b6310)
        if (ring[r * (b.w + 2) + c] & 1 && inBounds(p.x, p.y)) touch(fogCell(grid, p.x, p.y), d); // число: та же ширина строки маски
        p = stepDR(p.x, p.y);
      }
      row = stepDL(row.x, row.y);
    }
    litBuilding[k] = d > 0 ? 1 : 0;
    placed[k] = 1;
  };
  const see = (mx: number, my: number, radius: number, d: number): void => { // FUN_080759b0
    const r = Math.max(1, radius);
    if (r > RADIUS_MAX) return;
    const c = manToCell(mx, my);
    const fast = 0 < c.x - r && BOUND_Y0 < c.y - 2 * r && c.x + r + 1 < W && c.y + 2 + 2 * r < H - BOUND_DH + BOUND_Y0; // число: FUN_080750e0 — круг по y — 2r, запас 1 и 2
    if (!fast && !(c.x >= 0 && c.x < W && c.y >= 0 && c.y < H)) return; // FUN_08075620: центр вне карты — ничего
    const ci = fogCell(grid, c.x, c.y);
    for (let i = 0; i < SIDE; i++) for (let j = 0; j < SIDE; j++) {
      const dist = CIRCLE[i * SIDE + j];
      if (!dist || dist > r) continue;
      if (!fast) { // FUN_08075620: приближённые координаты записи
        const X = c.x + circleX(j - i), Y = c.y + (i - MID) + (j - MID);
        if (!(X >= 0 && Y >= BOUND_Y0 && X <= W && Y < H - BOUND_DH + BOUND_Y0)) continue;
      }
      touch(ci + (j - MID) * (W + 1) + (i - MID) * W, d);
    }
  };
  // постройки: Place (FUN_081b3850) — клетки занятых → постройка (FUN_081b2c30), затем свой обзор (FUN_081b0880)
  blds.forEach((b: Building, k: number) => {
    const mask = inp.mask(b);
    let row = { x: b.x, y: b.y };
    for (let r = 0; r < b.h; r++) {
      let p = row;
      for (let c = 0; c < b.w; c++) {
        if (mask[r * b.w + c] && p.x >= 0 && p.y >= 0 && p.y < H && p.x < W + (p.y & 1)) owner[fogCell(grid, p.x, p.y)] = k;
        p = stepDR(p.x, p.y);
      }
      row = stepDL(row.x, row.y);
    }
    placed[k] = 1;
    if (!sameSide(inp.tribes, inp.playerTribe, b.tribe)) return;
    let mid = { x: b.x, y: b.y };
    for (let s = 0; s < b.w >> 1; s++) mid = stepDR(mid.x, mid.y);
    for (let s = 0; s < b.h >> 1; s++) mid = stepDL(mid.x, mid.y);
    const radius = (inp.buildingVision + (Math.max(b.w, b.h) >> 1)) & 0xffff; // число: FUN_081b0880 — & 0xffff (ushort)
    see(mid.x * MAN_X + (~mid.y & 1), mid.y * MAN_X, radius, 1); // FUN_081b0880: клетка → людская (x·3 + (y чётная), y·3)
  });
  // люди: Appear (cProvince::vslot32 0x81d1a80) — только на карте, свои
  for (const l of inp.province.men) for (const m of menOf(l)) {
    if (!fogOnMap(m) || !sameSide(inp.tribes, inp.playerTribe, m.tribe)) continue;
    see(m.x, m.y, inp.radius(m), 1);
  }
  for (const e of inp.eyes ?? []) if (e.n) see(e.x, e.y, e.r, e.n); // Nature1_RevealFog: FUN_080759b0(…, Nature1_VRADIUS, ±1)
  return { grid, count, sides, litBuilding, owner };
}

export const SIGHT_SEEN = 0, SIGHT_HIDDEN = 1, SIGHT_NONE = 2; // число: коды Man_IsVisibleToPlayer 0x8099a30

/** Живые поля невидимости человека: hideTime +0xe0, revealTime +0xe4 (модуль боя). */
export interface ManHide { hideTime: number; revealTime: number }

/**
 * Man_IsVisibleToPlayer 0x8099a30 (одиночная игра): свой (то же племя или cTribe::IsSameSide) или клетка под ним видна
 * (cProvince::vslot46 0x81d3f20: счётчик глаз ≠ 0) → hideTime = 0 — 0; чужой в засаде (revealTime = 0) при включённом
 * тумане (DAT_084c76e7, `fogOn`) — 2; иначе 1. Не свой и клетка в тумане — 2 (без тумана — 1). Нет видимости (`vis`) — клетка видна.
 */
export function manSight(m: Pick<Man, 'x' | 'y' | 'tribe'>, hide: ManHide, vis: Visibility | undefined, tribes: readonly Tribe[], player: number, fogOn: boolean): number {
  const own = m.tribe === player || sameSide(tribes, player, m.tribe);
  let seen = !vis;
  if (vis) {
    const c = manToCell(m.x, m.y), g = vis.grid;
    seen = c.x >= 0 && c.y >= 0 && c.y < g.h && c.x < g.w + (c.y & 1) && vis.count[fogCell(g, c.x, c.y)] !== 0;
  }
  if (own || seen) {
    if (hide.hideTime === 0) return SIGHT_SEEN;
    if (hide.revealTime === 0 && !own && fogOn) return SIGHT_NONE;
    return SIGHT_HIDDEN;
  }
  return fogOn ? SIGHT_NONE : SIGHT_HIDDEN;
}

/** Маска следа по флагам карты (байт [0] & 0x40 в прямоугольнике w×h постройки) — для симуляции, у которой нет таблицы следов
 *  (её держит экономика); совпадает с маской +0x5c, если в прямоугольник не заходит след соседней постройки ❓ (как
 *  combat/grid.ts footprintOf). */
export function maskFromFlags(flags: Uint8Array, grid: FogGrid, b: Building): number[] {
  const out: number[] = [];
  let row = { x: b.x, y: b.y };
  for (let r = 0; r < b.h; r++) {
    let p = row;
    for (let c = 0; c < b.w; c++) {
      const inside = p.x >= 0 && p.y >= 0 && p.y < grid.h && p.x < grid.w + (p.y & 1);
      out.push(inside && flags[fogCell(grid, p.x, p.y)] & BUILDING_FLAG ? 1 : 0);
      p = stepDR(p.x, p.y);
    }
    row = stepDL(row.x, row.y);
  }
  return out;
}
