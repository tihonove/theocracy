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

import { countFog, fogOnMap, manSight as coreSight, manToCell, sameSide, type FogEye, type ManHide, type Visibility } from '../../core/fog.ts';
import { menOf, type Man, type Params, type Province, type Tribe } from '../../core/index.ts';
import { intersect, type Frame, type Indexed, type Rect } from '../frame.ts';
import { cellIndex, type Grid } from './geometry.ts';
import { BUILDING_GFX, BUILDING_VISION, CAP_VISION, FOG_ENABLED, FOG_MASKS } from './tables.gen.ts';

// Счёт тумана — в ядре (core/fog.ts, этап 41: им же пользуется миссия М3); здесь — обёртка вида (таблицы этапа 6) и рисование.
export { CIRCLE, circleX, manToCell, ringMask, sameSide, SIGHT_HIDDEN, SIGHT_NONE, SIGHT_SEEN } from '../../core/fog.ts';
export type { FogEye, ManHide, Visibility } from '../../core/fog.ts';

const FOREST = 3; // число: тип клетки «лес» — байт [0] = 3 (cProvince::Appear: +0xe8 = клетка == 3)
const PERCENT = 100; // число: проценты VRADIUS_PERCENT_IN_FOREST (Man_UpdateVision: /100)

/** Радиус обзора человека (Man_UpdateVision 0x8093cd0) на клетке типа `terrain`. */
export function manVision(visionBase: number, terrain: number, params: Pick<Params, 'VRADIUS_PERCENT_IN_FOREST'>): number {
  let r = Math.min(visionBase, CAP_VISION);
  if (terrain === FOREST) r = Math.max(1, Math.trunc((r * params.VRADIUS_PERCENT_IN_FOREST) / PERCENT));
  return r;
}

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

/** Видимость (core/fog.ts countFog) с таблицами вида: маска следа BUILDING_GFX, обзор постройки BUILDING_VISION, радиус
 *  человека — Man_UpdateVision по клетке под ним (лес). */
export function computeVisibility(inp: FogInput): Visibility {
  const { grid } = inp, W = grid.w, H = grid.h;
  return countFog({
    province: inp.province, grid, tribes: inp.tribes, playerTribe: inp.playerTribe, eyes: inp.eyes,
    mask: b => BUILDING_GFX[b.type]?.mask ?? [], buildingVision: BUILDING_VISION,
    radius: m => {
      const c = manToCell(m.x, m.y);
      const terr = c.x >= 0 && c.y >= 0 && c.y < H && c.x < W + (c.y & 1) ? inp.terrain[cellIndex(grid, c.x, c.y)] : 0;
      return manVision(m.visionBase, terr, inp.params);
    },
  });
}

/** Ключ видимости: всё, от чего зависят счётчики (постройки — места и племена; свои на карте — клетка и обзор; круги
 *  Nature1). Сменился — счётчики пересчитываются (у оригинала — снятие и постановка по событиям, см. шапку). */
export function fogKey(inp: Pick<FogInput, 'province' | 'tribes' | 'playerTribe' | 'eyes'>): string {
  const k: (string | number)[] = [inp.playerTribe];
  for (const b of inp.province.buildings) k.push(b.type, b.tribe, b.x, b.y);
  k.push('m');
  for (const l of inp.province.men) for (const m of menOf(l)) {
    if (fogOnMap(m) && sameSide(inp.tribes, inp.playerTribe, m.tribe)) k.push(m.x, m.y, m.visionBase);
  }
  k.push('e');
  for (const e of inp.eyes ?? []) k.push(e.x, e.y, e.r, e.n);
  return k.join(',');
}

const CASTE_NO_HIDE = 5; // число: cProvince::Appear 0x81d1a80 — каста 5 (+0xb3) в лесу hideTime не получает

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

/** Man_IsVisibleToPlayer 0x8099a30 (core/fog.ts manSight) при тумане оригинала (FOG_ENABLED, DAT_084c76e7). */
export const manSight = (m: Pick<Man, 'x' | 'y' | 'tribe'>, hide: ManHide, vis: Visibility | undefined, tribes: readonly Tribe[], player: number): number =>
  coreSight(m, hide, vis, tribes, player, FOG_ENABLED);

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
