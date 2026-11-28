// Карта провинции (вид 2, «мини-карта»): cRadarVO 0x8126580 / cRealRadarVO 0x81246c0. Источник — код theocracy.real 📖,
// сверка — кадры эталона province-*/map ✅ (tests/province-radar.test.ts).
//
// cRadarVO (окно (0, 0x1e, 800, 0x222), FUN_080bc060) рисует (vslot1 0x81268b0): пергамент data/radar/back800.raw в левый
// верхний угол окна, чёрную полосу Fill (0, 0x23a, 800, 5), украшения рамки (f1, dd2, d1, d2 — как у карты), затем
// ребёнка cRealRadarVO (то же окно) — vslot1 0x8124e10:
//   1. картинка радара (8 бит) с палитрой data/radar/palette.raw (cData_Palette, FUN_081272a0) в (окно + pos), где pos =
//      ((800 − ширина)/2, (0x222 − высота)/2), ширина = 3 + 4·W, высота = 4 + 2·H (FUN_08124a80: клетка 3×4, шаг 4×2);
//   2. люди — точка PutPixel цвета палитры радара [min(племя, 7)] в (pos + 2 + (x·4 − (y нечётная ? 2 : 0))/3,
//      pos + 2 + 2y/3) (клетка людей x, y); только живые (hp > 0, doing ≠ 2, ≠ 10) и видимые игроку
//      (Man_IsVisibleToPlayer ≠ 2); племя 9 мигает (яркость ·2 в нечётных кадрах экрана — в порте не мигает ❓).
// Картинка радара — два буфера (FUN_08124a80, заполнены 0xff):
//   земля (FUN_08125e80 → FUN_08124330, один раз при входе в провинцию): клетка (x, y) — ромб из 8 пикселей
//     (верх: +1; ряды 1 и 2: +0…+2; низ: +1) от p = 2 + 2y·ширина + (y чётная ? 2 : 0) + 4x; значение = тип клетки
//     (байт [0] & 0x3f; 11 → 5) + 0x10; у типов 2, 3, 6 — + 0x20·ROUND(2·Rnd()) на каждый пиксель (RandomServer,
//     8 вызовов на клетку) — состояние ГСЧ при входе в провинцию в сохранении нет (assumptions.md ❓);
//   показ (FUN_08124490 со «всё» = 1 при открытии карты, FUN_081d8ed0 → FUN_081260e0): 8 пикселей земли, поверх —
//     люди клетки (счётчики племён +6, по 4 бита, cProvince::Appear): по пикселю на человека цвета «племя» (по порядку
//     пикселей), если племя — игрок, или туман выключен (DAT_084c76e7 = 0), или клетка видна; клетка постройки (0x40) —
//     все 8 = племя постройки (биты 12…15 тайла, ≤ 7); затем: барьер (байт [0] & 0x80 — край мира, edgeOfWorld) —
//     v += (v & 0x20) + 0x20;
//     иначе видимая клетка — v += (v & 0x20) + (стороны тьмы ∉ {0, 0xff} ? 0x40 : 0x80); невидимая — как есть.

import { menOf, rngInit, rngNext, type Man, type Province, type Tribe } from '../../core/index.ts';
import { blit, fill, type Frame, type Rect } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { cellIndex, type Grid } from './geometry.ts';
import { manToCell, sameSide, SIGHT_NONE, type Visibility } from './fog.ts';
import { paintCorners } from './panel.ts';
import { edgeOfWorld, type ProvinceMap } from './terrain.ts';
import { FOG_ENABLED } from './tables.gen.ts';

export const RADAR_BACK = 'data/radar/back800.raw';
export const RADAR_PALETTE = 'data/radar/palette.raw';
export const RADAR_WIN: Rect = { x: 0, y: 0x1e, w: 800, h: 0x222 }; // число: cRadarVO (0, 0x1e, 800, 0x222) — FUN_080bc060
const BLACK_BAR: Rect = { x: 0, y: 0x23a, w: 800, h: 5 }; // число: cRadarVO::vslot1 — Fill (0, 0x23a, 800, 5) цветом 0

const CW = 3, CH = 4; // число: клетка радара 3×4 (cRealRadarVO +0x90/+0x94 = 3, 4)
const EMPTY = 0xff; // число: FUN_08124a80 — буферы заполнены 0xff
const TYPE_MASK = 0x3f; // число: тип клетки — байт [0] & 0x3f (FUN_08125e80)
const TYPE_BASE = 0x10; // число: FUN_08124330 — значение = тип + 0x10
const TYPE_11 = 11, TYPE_11_AS = 5; // число: FUN_08124330 — тип 11 рисуется как 5
const DITHER_TYPES = new Set([2, 3, 6]); // число: FUN_08124330 — (тип − 2) < 2 или тип = 6: пиксели с ГСЧ
const DITHER_STEP = 0x20; // число: FUN_08124330 — ROUND(2·Rnd())·0x20
const BUILDING = 0x40, BARRIER = 0x80; // число: байт [0] клетки: 0x40 постройка (FUN_081b2c30), 0x80 барьер
const TRIBE_SHIFT = 12, MAX_TRIBE = 7; // число: FUN_081b2c30 — племя постройки в битах 12…15 тайла, не больше 7
const LIT = 0x80, EDGE = 0x40, SHADE = 0x20; // число: FUN_08124490 — прибавки «видно» / «край» / барьер; бит 0x20 удваивается
const ALL_SIDES = 0xff; // число: стороны тьмы «все соседи видны»
const PX = 8; // число: пикселей в ромбе клетки (FUN_08124330 / FUN_08124490)
const MAN_PX = 4, MAN_PY = 2, MAN_DIV = 3, MAN_ODD = 2, MAN_OFF = 2; // число: cRealRadarVO::vslot1 — (x·4 − 2)/3, 2y/3, +2
const DOING_DYING = 2, DOING_GHOST = 10; // число: cRealRadarVO::vslot1 — не рисуются doing 2 и 10
const TRIBES = 8; // число: FUN_08124490 — счётчики племён 0…7 (+6, по 4 бита)


export interface RadarImage { w: number; h: number; px: Uint8Array }

export const radarSize = (g: Grid): { w: number; h: number } => ({ w: CW + (CW + 1) * g.w, h: (CH >> 1) + 2 + (CH >> 1) * g.h }); // число: FUN_08124a80 — 3 + 4W, 2 + 2 + 2H

/** Пиксели ромба клетки: смещения от p (FUN_08124330: +1; +w…+w+2; +2w…+2w+2; +3w+1). */
const diamond = (w: number): number[] => [1, w, w + 1, w + 2, 2 * w, 2 * w + 1, 2 * w + 2, 3 * w + 1]; // число: ромб 3×4
/** Левый верхний угол ромба клетки (x, y): обход FUN_08125e80 с шагом 4, в конце строки + (ширина + 5). */
export const cellOrigin = (w: number, x: number, y: number): number => 2 + 2 * y * w - (y & 1 ? 2 : 0) + 4 * x; // число: начало 2, строка — 2 ряда, шаг 4

const HIGH_BIT = 31; // число: ROUND(2·Rnd()) при RC = 11 (отсечение, ✅ кадры карты) = 1, если x ≥ 2^31 (Rnd = x/(2^32 − 1))

/** Сдвиги ГСЧ-пикселей земли: поток RandomServer (cRandom, core/random.ts) с зерна 0x2a после `skip` вызовов —
 *  сколько вызовов было до входа в провинцию, оригинал не хранит (❓ порт берёт 0; кадры эталона: 1361 у новой партии,
 *  1509/1449 у сохранений — найдены перебором в тестах). Значение — 0 или 1: (char)(int)(Rnd + Rnd) с отсечением. */
export function rngDither(skip = 0): (k: number) => number {
  const r = rngInit();
  for (let i = 0; i < skip; i++) rngNext(r);
  return () => rngNext(r) >>> HIGH_BIT;
}

/** Земля радара (FUN_08125e80). `dither(k)` — сдвиг k-го ГСЧ-пикселя (0, 1, 2 → ·0x20); нет — 0. */
export function radarTerrain(map: ProvinceMap, dither?: (k: number) => number): RadarImage {
  const { w, h } = radarSize(map.grid), px = new Uint8Array(w * h).fill(EMPTY), d = diamond(w);
  let k = 0;
  for (let y = 0; y < map.grid.h; y++) for (let x = 0; x < map.grid.w + (y & 1); x++) {
    let t = map.flags[cellIndex(map.grid, x, y)] & TYPE_MASK;
    if (t === TYPE_11) t = TYPE_11_AS;
    const p = cellOrigin(w, x, y);
    for (let i = 0; i < PX; i++) px[p + d[i]] = (t + TYPE_BASE + (DITHER_TYPES.has(t) && dither ? dither(k++) * DITHER_STEP : 0)) & EMPTY;
  }
  return { w, h, px };
}

/** Места ГСЧ-пикселей земли в картинке радара по порядку вызовов (для подбора сдвига ГСЧ в тестах кадров). */
export function ditherPixels(map: ProvinceMap): number[] {
  const { w } = radarSize(map.grid), d = diamond(w), out: number[] = [];
  for (let y = 0; y < map.grid.h; y++) for (let x = 0; x < map.grid.w + (y & 1); x++) {
    let t = map.flags[cellIndex(map.grid, x, y)] & TYPE_MASK;
    if (t === TYPE_11) t = TYPE_11_AS;
    if (DITHER_TYPES.has(t)) { const p = cellOrigin(w, x, y); for (const o of d) out.push(p + o); }
  }
  return out;
}

/** Люди по клеткам карты и племенам (счётчики +6, cProvince::Appear): ключ — индекс клетки. */
export function menPerCell(grid: Grid, men: readonly Man[]): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (const m of men) {
    const c = manToCell(m.x, m.y);
    if (c.x < 0 || c.y < 0 || c.y >= grid.h || c.x >= grid.w + (c.y & 1) || m.tribe >= TRIBES) continue;
    const i = cellIndex(grid, c.x, c.y);
    const a = out.get(i) ?? new Array<number>(TRIBES).fill(0);
    a[m.tribe]++;
    out.set(i, a);
  }
  return out;
}

export interface RadarInput {
  map: ProvinceMap;
  terrain: RadarImage;
  province: Pick<Province, 'men' | 'buildings'>;
  vis?: Visibility;
  playerTribe: number;
  tribes: readonly Tribe[];
  /** Man_IsVisibleToPlayer человека (fog.ts manSight, с невидимостью); нет — по клетке и стороне (без hideTime). */
  sight?: (m: Man) => number;
}

/** Показ радара (FUN_08124490 по всем клеткам). */
export function radarShow(inp: RadarInput): RadarImage {
  const { map, terrain, vis } = inp, g = map.grid, w = terrain.w, d = diamond(w);
  const px = new Uint8Array(terrain.px.length).fill(EMPTY);
  const men = menPerCell(g, onMapMen(inp.province));
  const tribeAt = buildingTribes(inp.province, g, vis), edge = edgeOfWorld(g);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w + (y & 1); x++) {
    const i = cellIndex(g, x, y), p = cellOrigin(w, x, y);
    const v = d.map(o => terrain.px[p + o]);
    const seen = !vis || vis.count[i] !== 0;
    const bt = tribeAt.get(i);
    if (bt !== undefined) v.fill(Math.min(bt, MAX_TRIBE));
    else {
      const cnt = men.get(i);
      let n = 0;
      if (cnt) for (let t = 0; t < TRIBES; t++) {
        if (!(t === inp.playerTribe || !FOG_ENABLED || seen)) continue;
        for (let k = 0; k < cnt[t] && n < PX; k++) v[n++] = t;
      }
    }
    if (map.flags[i] & BARRIER || edge[i]) for (let k = 0; k < PX; k++) v[k] = (v[k] + (v[k] & SHADE) + SHADE) & EMPTY;
    else if (seen) {
      const s = vis ? vis.sides[i] : ALL_SIDES;
      const add = s !== ALL_SIDES && s !== 0 ? EDGE : LIT;
      for (let k = 0; k < PX; k++) v[k] = (v[k] + (v[k] & SHADE) + add) & EMPTY;
    }
    for (let k = 0; k < PX; k++) px[p + d[k]] = v[k];
  }
  return { w, h: terrain.h, px };
}

const onMapMen = (p: Pick<Province, 'men'>): Man[] =>
  p.men.flatMap(menOf).filter(m => m.building === 0 && m.doing !== DOING_GHOST);

/** Клетки построек → племя (байт [0] |= 0x40, биты 12…15 тайла — FUN_081b2c30). */
function buildingTribes(p: Pick<Province, 'buildings'>, g: Grid, vis?: Visibility): Map<number, number> {
  const out = new Map<number, number>();
  if (!vis) return out;
  for (let i = 0; i < vis.owner.length; i++) if (vis.owner[i] >= 0) out.set(i, p.buildings[vis.owner[i]].tribe);
  return out;
}

function cellSeen(inp: RadarInput, m: Man): boolean {
  const c = manToCell(m.x, m.y), g = inp.map.grid;
  if (c.x < 0 || c.y < 0 || c.y >= g.h || c.x >= g.w + (c.y & 1)) return false;
  return !inp.vis || inp.vis.count[cellIndex(g, c.x, c.y)] !== 0;
}

/** Где радар на экране: окно + ((800 − ширина)/2, (0x222 − высота)/2) (FUN_08124a80). */
export function radarPos(g: Grid): { x: number; y: number } {
  const s = radarSize(g);
  return { x: RADAR_WIN.x + ((RADAR_WIN.w - s.w) >>> 1), y: RADAR_WIN.y + ((RADAR_WIN.h - s.h) >>> 1) };
}

export const radarFiles = (): string[] => [RADAR_BACK, RADAR_PALETTE];

/** Вид 2 целиком (без полос): пергамент, полоса, украшения, радар, люди. */
export function paintRadar(f: Frame, res: Resources, inp: RadarInput & { radar?: RadarImage }): void {
  const back = res.image(RADAR_BACK);
  blit(f, back, RADAR_WIN.x, RADAR_WIN.y, back.pal, 'copy', RADAR_WIN);
  fill(f, 0, BLACK_BAR);
  paintCorners(f, res);
  const img = inp.radar ?? radarShow(inp), pal = res.image(RADAR_PALETTE).pal, pos = radarPos(inp.map.grid);
  blit(f, { width: img.w, height: img.h, pixels: img.px }, pos.x, pos.y, pal, 'copy', RADAR_WIN);
  for (const m of onMapMen(inp.province)) {
    if (m.cur[0] <= 0 || m.doing === DOING_DYING) continue;
    if (inp.sight ? inp.sight(m) >= SIGHT_NONE : FOG_ENABLED && !sameSide(inp.tribes, inp.playerTribe, m.tribe) && !cellSeen(inp, m)) continue; // Man_IsVisibleToPlayer = 2
    const x = pos.x + MAN_OFF + Math.trunc((m.x * MAN_PX - (m.y & 1 ? MAN_ODD : 0)) / MAN_DIV);
    const y = pos.y + MAN_OFF + Math.trunc((m.y * MAN_PY) / MAN_DIV);
    if (x >= 0 && y >= 0 && x < f.width && y < f.height) f.px[y * f.width + x] = pal[Math.min(m.tribe, MAX_TRIBE)];
  }
}
