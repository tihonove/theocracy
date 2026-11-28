// Туман войны провинции (кусок В2 этапа 6). Источник — код theocracy.real 📖, сверка — кадры эталона ✅
// (tests/province-view.test.ts: дальний вид — земля и постройки с туманом).
//
// Что считает оригинал (всё — состояние времени выполнения, в сохранении нет; порт пересчитывает при рисовании):
//   клетка карты (15 байт): u16 [4] & 0x1fff — «сколько глаз видят клетку», байт [0xe] — «стороны тьмы» (бит i — сосед в
//   направлении i видим). FUN_08074e40 (клетка, ±1): при 0 → 1 ставит соседям бит (i ^ 4) (FUN_08075040), при 1 → 0 —
//   снимает (FUN_08075080); если клетка — постройки (байт [0] & 0x40), считает и постройку (FUN_081b6540).
//   Направления — разности индексов клеток cMap+0x40074 (FUN_080781d0): вверх −(2W+1), вправо-вверх −W, вправо 1,
//   вправо-вниз W+1, вниз 2W+1, влево-вниз W, влево −1, влево-вверх −(W+1) (шахматная сетка: индекс = W·y + x + y/2).
//   Круг обзора (FUN_080746e0): таблица 65×65 записей {x, y, расстояние, разность индекса}; разность = (j−32)(W+1) +
//   (i−32)·W (оси — «вправо-вниз» и «влево-вниз»), расстояние — наименьшее r ≤ 32 с a² + b² < r² − r + 1 (FUN_08074cb0,
//   a = i − 32, b = j − 32). FUN_080759b0 (центр в клетках людей, радиус, ±1): центр → клетка карты (таблица DAT_0865a420),
//   если круг целиком внутри (FUN_080750e0) — все записи с 0 < расстояние ≤ r; иначе FUN_08075620 — с проверкой границ
//   по приближённым координатам записи (x = g(b − a), y = a + b; границы 0 ≤ x ≤ W, 2 ≤ y < H − 2).
//   Кто видит (только «своя сторона» игрока — cTribe::IsSameSide: то же племя или союз 5, кроме племён 9 и 10):
//     человек на карте (cProvince::Appear 0x81d1a80) — радиус +0xb0 = min(обзор касты +0x86, CAP_VISION), в лесу
//       (клетка [0] = 3) — ·VRADIUS_PERCENT_IN_FOREST/100, не меньше 1 (Man_UpdateVision 0x8093cd0);
//     постройка (cBuilding::Place 0x81b3850 → FUN_081b0880) — из её средней клетки (x + w/2 вправо-вниз, h/2 влево-вниз),
//       радиус +0x72 (= 11, FUN_081b5000) + max(w, h)/2. Постройка, у которой видна хоть одна клетка, «засвечивает»
//       клетки вокруг себя (FUN_081b6310: маска (w+2)×(h+2), бит 1 — FUN_081aff40) и рисуется светлой (+0x15).
// Живёт ли туман по ходу (этап 33, замечание 2): у оригинала счётчики — в клетках карты и меняются по событиям: человек
//   своей стороны при каждом шаге снимается с клетки (cProvince::vslot33 0x81d1ea0 → FUN_080759b0(…, −1)) и ставится на новую
//   (vslot32 Appear 0x81d1a80 → FUN_080759b0(…, +1)); Man_UpdateVision 0x8093cd0 при смене радиуса (зашёл в лес / вышел) —
//   то же снятие и постановка. «Разведанного» состояния нет: ушёл — клетка снова в тумане ✅ кадры эталона walk1…walk4
//   (stages/33-feedback-3/out/feedback-a.md). Поэтому счётчики = сумма кругов по текущим местам: порт пересчитывает их,
//   когда сменились места/обзор своих (ключ fogKey), — результат тот же, что у счёта по событиям (сумма коммутативна),
//   кроме «засветки» построек по кольцу (FUN_081b6310), которая зависит от порядка ❓.
// Видит ли игрок человека — Man_IsVisibleToPlayer 0x8099a30 (manSight): 0 — виден, 1 — «скрыт» (свой в засаде, рисуется
//   полупрозрачно), 2 — не виден (не рисуется ни в ближнем, ни в дальнем виде, ни на радаре; щелчком не выбирается).
// Как рисует: FUN_08075f40 / FUN_08076d50 — палитра тайла 1 у клетки без глаз; у видимой клетки с невидимым соседом —
//   маска края FOG_MASKS[стороны] (vv*.raw / svv*.raw), режим LMask (cGD_LFB16::PutAnimBitmapLMask_I →
//   LFB16_PutBitmap8C1_LAMask: каждый канал 565 · (маска + 1) >> 8). Постройка — палитра 2·племя + (+0x15 ? 0 : 1).
// Ночи в провинции нет: палитр земли две (0 — видно, 1 — туман), третьей «ночной» в коде рисования нет 📖.

import { menOf, type Building, type Man, type Params, type Province, type Tribe } from '../../core/index.ts';
import { intersect, type Frame, type Indexed, type Rect } from '../frame.ts';
import { cellIndex, type Grid } from './geometry.ts';
import { BUILDING_GFX, BUILDING_VISION, CAP_VISION, FOG_ENABLED, FOG_MASKS, MAN_TO_CELL } from './tables.gen.ts';

const RADIUS_MAX = 0x20; // число: MaxVisibleRadius (FUN_080759b0: Fatal « radius > MaxVisibleRadius»)
const SIDE = 0x41; // число: таблица круга 65×65 (FUN_080746e0: 0x41 записей в строке, строк 0x41)
const MID = 0x20; // число: центр таблицы (FUN_08074cb0: +0x20)
const DIRS = 8; // число: соседей клетки (FUN_08074e40: 8 направлений)
const OPPOSITE = 4; // число: противоположное направление — i ^ 4 (FUN_08074e40)
const FOREST = 3; // число: тип клетки «лес» — байт [0] = 3 (cProvince::Appear: +0xe8 = клетка == 3)
const PERCENT = 100; // число: проценты VRADIUS_PERCENT_IN_FOREST (Man_UpdateVision: /100)
const TRIBE_NONE_A = 9, TRIBE_NONE_B = 10; // число: cTribe::IsSameSide — племена 9 и 10 ни с кем не «своя сторона»
const ALLIED = 5; // число: Tribe_IsAllied — отношение 5 (союз)
const BOUND_Y0 = 2, BOUND_DH = 4; // число: границы карты FUN_080781d0: x ∈ [0, W], y ∈ [2, 2 + (H − 4))
const MAN_X = 3, MAN_Y = 6, MAN_ROW = 4; // число: клетка людей → карта: x/3, (y/6)·2, запись x%3 + (y%6)·4 (FUN_080759b0)
const BLD_ROWS_UP = 2; // число: FUN_081b6310 — маска «вокруг» начинается с клетки (x, y − 2)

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
  grid: Grid;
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

/** Радиус обзора человека (Man_UpdateVision 0x8093cd0) на клетке типа `terrain`. */
export function manVision(visionBase: number, terrain: number, params: Pick<Params, 'VRADIUS_PERCENT_IN_FOREST'>): number {
  let r = Math.min(visionBase, CAP_VISION);
  if (terrain === FOREST) r = Math.max(1, Math.trunc((r * params.VRADIUS_PERCENT_IN_FOREST) / PERCENT));
  return r;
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
 *  сколько раз открыт (n). Живое состояние модуля магии; приложение передаёт его виду. */
export interface FogEye { x: number; y: number; r: number; n: number }

export interface FogInput {
  province: Pick<Province, 'buildings' | 'men'>;
  /** Круги Nature1 (FogEye) — после людей ❓ порядок. */
  eyes?: readonly FogEye[];
  /** Тип клетки (байт [0]) — ProvinceMap.flags. */
  terrain: Uint8Array;
  grid: Grid;
  tribes: readonly Tribe[];
  playerTribe: number;
  params: Pick<Params, 'VRADIUS_PERCENT_IN_FOREST'>;
}

/** Видимость, как её набирает оригинал при загрузке провинции: постройки по порядку списка (Place → свой обзор), затем
 *  люди на карте (Appear). Порядок важен: клетки ещё не поставленной постройки ей не засчитываются. */
export function computeVisibility(inp: FogInput): Visibility {
  const { grid } = inp, W = grid.w, H = grid.h;
  const n = cellIndex(grid, 0, H);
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
    const b = blds[k], ring = ringMask(BUILDING_GFX[b.type]?.mask ?? [], b.w, b.h);
    placed[k] = 0;
    let row = { x: b.x, y: b.y - BLD_ROWS_UP };
    for (let r = 0; r < b.h + 2; r++) { // число: кольцо — (h+2) строк (FUN_081b6310)
      let p = row;
      for (let c = 0; c < b.w + 2; c++) { // число: (w+2) столбцов (FUN_081b6310)
        if (ring[r * (b.w + 2) + c] & 1 && inBounds(p.x, p.y)) touch(cellIndex(grid, p.x, p.y), d); // число: та же ширина строки маски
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
    const ci = cellIndex(grid, c.x, c.y);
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
    const mask = BUILDING_GFX[b.type]?.mask ?? [];
    let row = { x: b.x, y: b.y };
    for (let r = 0; r < b.h; r++) {
      let p = row;
      for (let c = 0; c < b.w; c++) {
        if (mask[r * b.w + c] && p.x >= 0 && p.y >= 0 && p.y < H && p.x < W + (p.y & 1)) owner[cellIndex(grid, p.x, p.y)] = k;
        p = stepDR(p.x, p.y);
      }
      row = stepDL(row.x, row.y);
    }
    placed[k] = 1;
    if (!sameSide(inp.tribes, inp.playerTribe, b.tribe)) return;
    let mid = { x: b.x, y: b.y };
    for (let s = 0; s < b.w >> 1; s++) mid = stepDR(mid.x, mid.y);
    for (let s = 0; s < b.h >> 1; s++) mid = stepDL(mid.x, mid.y);
    const radius = (BUILDING_VISION + (Math.max(b.w, b.h) >> 1)) & 0xffff; // число: FUN_081b0880 — & 0xffff (ushort)
    see(mid.x * MAN_X + (~mid.y & 1), mid.y * MAN_X, radius, 1); // FUN_081b0880: клетка → людская (x·3 + (y чётная), y·3)
  });
  // люди: Appear (cProvince::vslot32 0x81d1a80) — только на карте, свои
  for (const l of inp.province.men) for (const m of menOf(l)) {
    if (!onMap(m) || !sameSide(inp.tribes, inp.playerTribe, m.tribe)) continue;
    const c = manToCell(m.x, m.y);
    const terr = c.x >= 0 && c.y >= 0 && c.y < H && c.x < W + (c.y & 1) ? inp.terrain[cellIndex(grid, c.x, c.y)] : 0;
    see(m.x, m.y, manVision(m.visionBase, terr, inp.params), 1);
  }
  for (const e of inp.eyes ?? []) if (e.n) see(e.x, e.y, e.r, e.n); // Nature1_RevealFog: FUN_080759b0(…, Nature1_VRADIUS, ±1)
  return { grid, count, sides, litBuilding, owner };
}

/** Ключ видимости: всё, от чего зависят счётчики (постройки — места и племена; свои на карте — клетка и обзор; круги
 *  Nature1). Сменился — счётчики пересчитываются (у оригинала — снятие и постановка по событиям, см. шапку). */
export function fogKey(inp: Pick<FogInput, 'province' | 'tribes' | 'playerTribe' | 'eyes'>): string {
  const k: (string | number)[] = [inp.playerTribe];
  for (const b of inp.province.buildings) k.push(b.type, b.tribe, b.x, b.y);
  k.push('m');
  for (const l of inp.province.men) for (const m of menOf(l)) {
    if (onMap(m) && sameSide(inp.tribes, inp.playerTribe, m.tribe)) k.push(m.x, m.y, m.visionBase);
  }
  k.push('e');
  for (const e of inp.eyes ?? []) k.push(e.x, e.y, e.r, e.n);
  return k.join(',');
}

const CASTE_NO_HIDE = 5; // число: cProvince::Appear 0x81d1a80 — каста 5 (+0xb3) в лесу hideTime не получает
export const SIGHT_SEEN = 0, SIGHT_HIDDEN = 1, SIGHT_NONE = 2; // число: коды Man_IsVisibleToPlayer 0x8099a30

/** Живые поля невидимости человека: hideTime +0xe0, revealTime +0xe4 (модуль боя; приложение отдаёт через позу). */
export interface ManHide { hideTime: number; revealTime: number }

/** Человек стоит на клетке леса — cMan +0xe8 (cProvince::Appear: клетка карты под человеком == 3). */
export function manInForest(m: Pick<Man, 'x' | 'y'>, terrain: Uint8Array, grid: Grid): boolean {
  const c = manToCell(m.x, m.y);
  if (c.x < 0 || c.y < 0 || c.y >= grid.h || c.x >= grid.w + (c.y & 1)) return false;
  return terrain[cellIndex(grid, c.x, c.y)] === FOREST;
}

/** Невидимость по умолчанию — как её ставит Appear при входе/загрузке (живого состояния боя ещё нет): в лесу hideTime = 1
 *  (кроме касты 5), revealTime = 0 📖. */
export const appearHide = (m: Pick<Man, 'caste'>, forest: boolean): ManHide =>
  ({ hideTime: forest && m.caste !== CASTE_NO_HIDE ? 1 : 0, revealTime: 0 });

/**
 * Man_IsVisibleToPlayer 0x8099a30 (одиночная игра): свой (то же племя или cTribe::IsSameSide) или клетка под ним видна
 * (cProvince::vslot46 0x81d3f20: счётчик глаз ≠ 0) → hideTime = 0 — 0; чужой в засаде (revealTime = 0) при включённом
 * тумане (DAT_084c76e7) — 2; иначе 1. Не свой и клетка в тумане — 2 (без тумана — 1). Нет видимости (`vis`) — клетка видна.
 */
export function manSight(m: Pick<Man, 'x' | 'y' | 'tribe'>, hide: ManHide, vis: Visibility | undefined, tribes: readonly Tribe[], player: number): number {
  const own = m.tribe === player || sameSide(tribes, player, m.tribe);
  let seen = !vis;
  if (vis) {
    const c = manToCell(m.x, m.y), g = vis.grid;
    seen = c.x >= 0 && c.y >= 0 && c.y < g.h && c.x < g.w + (c.y & 1) && vis.count[cellIndex(g, c.x, c.y)] !== 0;
  }
  if (own || seen) {
    if (hide.hideTime === 0) return SIGHT_SEEN;
    if (hide.revealTime === 0 && !own && FOG_ENABLED) return SIGHT_NONE;
    return SIGHT_HIDDEN;
  }
  return FOG_ENABLED ? SIGHT_NONE : SIGHT_HIDDEN;
}

const DOING_GHOST = 10; // число: cMan.doing призрака — на карте его нет
const onMap = (m: Man) => m.building === 0 && m.doing !== DOING_GHOST;

/** Клетка видна (счётчик глаз ≠ 0). Вне сетки — видна (рисовать нечего). */
export function cellVisible(v: Visibility | undefined, i: number): boolean {
  return !v || i < 0 || i >= v.count.length || v.count[i] !== 0;
}

/** Файл маски края клетки (FUN_080750c0: стороны — только у видимой клетки) или null. */
export function edgeMask(v: Visibility | undefined, i: number, far: boolean): string | null {
  if (!v || !cellVisible(v, i) || i < 0 || i >= v.count.length) return null;
  return (far ? FOG_MASKS.far : FOG_MASKS.near)[v.sides[i]] ?? null;
}

export const fogFiles = (): string[] => [...new Set([...Object.values(FOG_MASKS.near), ...Object.values(FOG_MASKS.far)])];

/** LFB16_PutBitmap8C1_LAMask: кадр с ключом 0, каждый канал 565 цвета палитры · (маска + 1) >> 8; маска — с левого
 *  верхнего угла кадра (шаг строки — ширина маски). */
export function blitLMask(f: Frame, src: Indexed, x: number, y: number, pal: Uint16Array, mask: Indexed, clip: Rect): void {
  const r = intersect(intersect({ x, y, w: src.width, h: src.height }, clip), { x: 0, y: 0, w: f.width, h: f.height });
  for (let yy = r.y; yy < r.y + r.h; yy++) {
    for (let xx = r.x; xx < r.x + r.w; xx++) {
      const sx = xx - x, sy = yy - y;
      const k = src.pixels[sy * src.width + sx];
      if (k === 0) continue;
      const s = (sx < mask.width && sy < mask.height ? mask.pixels[sy * mask.width + sx] : 0) + 1;
      const c = pal[k];
      f.px[yy * f.width + xx] = (((c >> 11) * s) >> 8) << 11 | ((((c >> 5) & 0x3f) * s) >> 8) << 5 | (((c & 0x1f) * s) >> 8); // число: 565 — поля R, G, B
    }
  }
}
