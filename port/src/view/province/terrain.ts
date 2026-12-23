// Земля провинции (ближний вид) — FUN_08075f40 theocracy.real («cMap::PaintTerrain», 📖; ✅ кадр province-new):
//   обход клеток окна (geometry.walkCells), для каждой клетки массива cMap (+0x40040, 15 байт):
//     [0] & 0x40 — не рисовать; u16 [2] & 0xfff — номер тайла; тайл → атлас (cMap+0x1c: тайлы 0… — data/8/terrainb.spn,
//     FUN_08075d70), кадр = тайл − первый номер атласа; рисуется в левый верхний угол клетки + {x, y} кадра
//     (cGD vslot 0x34 — PutAnimBitmap с ключом 0) с палитрой GetPalette(атлас, видимость = 0):
//     палитра 0 — видимая клетка, 1 — тёмная (u32 [4] & 0x1fff — счётчик «сколько глаз видят клетку» = 0).
//     Мягкий край тумана: байт [0xe] (стороны тьмы, FUN_08075040) → маска data/8/visible/vv*.raw (cGD vslot 0x38).
//   Анимированные тайлы (вода): если счётчик кадров (cMap+0x10) & 0xf даёт ненулевой шаг (таблица 0x84c76c3) и тайл есть
//   в таблице 0x85a0760 — номер тайла сдвигается (таблица 0x85a06e0; обе строятся при запуске из data/tdanim/tablejo2…5.txt)
//   — anim.ts (этап 25, stages/25-animations/out/anim.md §1). Дальний вид (FUN_08076d50) воду не двигает.
// Счётчик видимости и стороны тьмы — состояние времени выполнения (видимость от людей и построек, FUN_080759b0), в
// сохранении их нет: порт пересчитывает их при рисовании (fog.ts, computeVisibility) ✅ кадры дальнего вида.

import { mapEngineCells, type GameMap } from '@loaders/formats/map.ts';
import { blit, type Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { blitLMask, cellVisible, edgeMask, manToCell, type Visibility } from './fog.ts';
import { MAP_ANIM_SKIP, PASSABLE } from './tables.gen.ts';
import type { WaterTables } from './anim.ts';
import { waterTile } from './anim.ts';
import type { MapAnim } from '@loaders/formats/mapanim.ts';
import { CELL_H, CELL_W, cellIndex, inGrid, NEAR, walkCells, type Grid, type Pt, type Rect, type Scale } from './geometry.ts';

export const TERRAIN_NEAR = 'data/8/terrainb.spn'; // FUN_0807ae20: атлас ближнего вида
export const TERRAIN_FAR = 'data/8/terrains.spn';  // там же: атлас дальнего вида (клетка 18×12)

const CELL_BYTES = 15; // число: клетка массива cMap (FUN_08078330: ·0xf)
const SKIP_FLAG = 0x40; // число: [0] & 0x40 — клетку не рисовать (FUN_08075f40)
const TILE_MASK = 0xfff; // число: номер тайла — младшие 12 бит u16 [2] (FUN_08075f40)

/** Карта провинции в виде, удобном рисованию: сетка движка и номера тайлов. */
export interface ProvinceMap { grid: Grid; tiles: Uint16Array; flags: Uint8Array }

export function provinceMap(m: GameMap): ProvinceMap {
  const grid = { w: m.width - 1, h: m.height }; // cMap::SetupMap: W = width − 1
  const cells = mapEngineCells(m);
  const n = cells.length / CELL_BYTES;
  const tiles = new Uint16Array(n), flags = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * CELL_BYTES;
    flags[i] = cells[o];
    tiles[i] = (cells[o + 2] | (cells[o + 3] << 8)) & TILE_MASK; // число: u16 little-endian
  }
  return { grid, tiles, flags };
}

/** Пустой тайл: кадр 0 атласов (terrainb / terrains) — сплошной чёрный ромб (индекс 248, чёрный в обеих палитрах). Оригинал
 *  рисует его как есть (FUN_08075f40 — тайл без подмены; карта — FUN_08077ad0, тип и тайл из файла как есть) ✅ эталон этапа 92:
 *  провинция 41, клетки (88,64) и (80,16) — чёрный ромб, 2880 пикселей, как кадр 0. Такие клетки — изъян карт (41, 37, 38). */
export const BLANK_TILE = 0; // число: номер кадра атласа (данные игры)

/** Соседи клетки по сторонам ромба в постоянном порядке: верх-лево, верх-право, низ-лево, низ-право (нечётная строка сдвинута
 *  на полклетки влево — cellTopLeft). */
export function diamondNeighbours(g: Grid, x: number, y: number): Pt[] {
  const l = y & 1 ? x - 1 : x;
  return [{ x: l, y: y - 1 }, { x: l + 1, y: y - 1 }, { x: l, y: y + 1 }, { x: l + 1, y: y + 1 }].filter(p => inGrid(g, p.x, p.y));
}

/** Тайл вместо пустого (веб-режим, fillBlankTiles): тайл соседа (diamondNeighbours) с непустым тайлом, тип которого (байт [0] без
 *  бита постройки) чаще всех у таких соседей; при равенстве — первого по порядку. Ничего не выдумывается: копия существующего
 *  соседнего тайла. Непустых соседей нет — null (клетка остаётся как есть). */
export function blankSubstitute(pm: ProvinceMap, x: number, y: number): number | null {
  const ns = diamondNeighbours(pm.grid, x, y).map(p => cellIndex(pm.grid, p.x, p.y)).filter(j => pm.tiles[j] !== BLANK_TILE);
  if (!ns.length) return null;
  const type = (j: number) => pm.flags[j] & ~SKIP_FLAG, count = (j: number) => ns.filter(k => type(k) === type(j)).length;
  return pm.tiles[ns.reduce((b, j) => (count(j) > count(b) ? j : b), ns[0])];
}

const blankFilled = new WeakMap<ProvinceMap, ProvinceMap>();
/** Этап 92 (замечание 59) — модификация вида для веб-режима (ViewMode.fillBlankTiles): клетки с пустым тайлом рисуются тайлом
 *  соседа (blankSubstitute) вместо чёрного ромба оригинала. Типы клеток не меняются (симуляция и радар их не видят иначе). Кэш —
 *  по карте; нет пустых клеток — та же карта. */
export function fillBlankTiles(pm: ProvinceMap): ProvinceMap {
  let q = blankFilled.get(pm);
  if (q) return q;
  let tiles: Uint16Array | null = null;
  for (let y = 0; y < pm.grid.h; y++) for (let x = 0; x < pm.grid.w + (y & 1); x++) {
    const i = cellIndex(pm.grid, x, y);
    if (i >= pm.tiles.length || pm.tiles[i] !== BLANK_TILE) continue;
    const t = blankSubstitute(pm, x, y);
    if (t !== null) (tiles ??= pm.tiles.slice())[i] = t;
  }
  q = tiles ? { ...pm, tiles } : pm;
  blankFilled.set(pm, q);
  return q;
}

const EDGE_FRAMED = 0x10, EDGE_PLAIN_Y = 2; // число: cProvince 0x81c81d0 — FUN_08077f70(карта, рамка ? 16 : 0, рамка ? 16 : 2)

/** cMap::MakeEdgeOfTheWorld (FUN_08077f70): барьер (байт [0] |= 0x80) — первые и последние 2·oy + 2 строки целиком, в
 *  остальных — первые ox + 1 и последние ox + 1 клеток (у нечётной строки — и лишняя последняя). Провинции Prophecy — с
 *  рамкой (+0x40e80 ≠ 0: ox = oy = 16 ✅ кадры карты). */
export function edgeOfWorld(g: Grid, framed = true): Uint8Array {
  const ox = framed ? EDGE_FRAMED : 0, oy = framed ? EDGE_FRAMED : EDGE_PLAIN_Y;
  const rows = oy * 2 + 2, out = new Uint8Array(cellIndex(g, 0, g.h)); // число: 2·oy + 2 строки
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w + (y & 1); x++) {
    const full = y < rows || y >= g.h - rows;
    if (full || x <= ox || x >= g.w - ox - 1) out[cellIndex(g, x, y)] = 1;
  }
  return out;
}

const ANIM_TYPE = 0xb; // число: cProvince 0x81c81d0 — клетке под анимацией карты ставится тип 0xb
const ANIM_DIR = 'data/mapanim/', ANIM_EXT = '.spn';
const ISO_X = 5, ISO_Y = 8, ISO_DIV = 0xa0; // число: cProvince 0x81c81d0 — (8y ± 5x) / 0xa0 — пиксель → клетка людей

/** Анимации карты .anim (загрузчик 0x814e3d0: записи из MAP_ANIM_SKIP удаляются) → клетке под каждой — тип 0xb, если на
 *  неё можно встать (DAT_084c9320) — cProvince 0x81c81d0 после MakeEdgeOfTheWorld. Возвращает новую карту. */
export function markMapAnims(pm: ProvinceMap, anim: MapAnim | null, framed = true): ProvinceMap {
  if (!anim) return pm;
  const flags = pm.flags.slice(), edge = edgeOfWorld(pm.grid, framed), g = pm.grid;
  for (const e of anim.entries) {
    const name = e.path.startsWith(ANIM_DIR) ? e.path.slice(ANIM_DIR.length).replace(ANIM_EXT, '') : e.path;
    if (MAP_ANIM_SKIP.includes(name)) continue;
    const a = Math.floor((e.y * ISO_Y + e.x * ISO_X) / ISO_DIV), b = Math.floor((e.y * ISO_Y - e.x * ISO_X) / ISO_DIV);
    const c = manToCell((a - b) >> 1, a + b + 1);
    if (c.x < 0 || c.x >= g.w || c.y < 0 || c.y >= g.h) continue; // FUN: x < W (без лишней клетки нечётной строки)
    const i = cellIndex(g, c.x, c.y);
    if (!edge[i] && PASSABLE[flags[i]]) flags[i] = ANIM_TYPE;
  }
  return { ...pm, flags };
}

/** Мир в пикселях: прямоугольник, накрывающий все клетки (для ограничения камеры и мини-карты). */
export function worldSize(g: Grid): { w: number; h: number } {
  return { w: (g.w + 1) * CELL_W, h: (g.h + 1) * (CELL_H >> 1) };
}

/** Атлас тайлов вида: ближний — terrainb.spn, дальний — terrains.spn (тот же номер тайла: тайлы карт < 1019 —
 *  в обоих атласах, FUN_08075d70 заводит min(число кадров) номеров). Дальний вид — FUN_08076d50 (тот же обход). */
export const terrainAtlas = (s: Scale): string => s.id === 'near' ? TERRAIN_NEAR : TERRAIN_FAR;

/** `dark` — все клетки невидимы (палитра 1 атласа: счётчик видимости = 0) — для проверки тумана. `vis` — видимость
 *  (fog.ts): клетка без глаз — палитра 1, видимая с невидимым соседом — маска края (FUN_08075f40 / FUN_08076d50). */
/** `water` — таблицы воды и шаг (anim.ts waterStep; только ближний вид). */
export function paintTerrain(f: Frame, res: Resources, map: ProvinceMap, view: Pt, win: Rect, scale: Scale = NEAR, dark = false, vis?: Visibility,
  water?: { tables: WaterTables | null; step: number }): void {
  const atlas = res.sprite(terrainAtlas(scale)), far = scale.id === 'far';
  walkCells(view, win, scale.cw, scale.ch, (x, y, sx, sy) => {
    if (!inGrid(map.grid, x, y)) return;
    const i = cellIndex(map.grid, x, y);
    if (map.flags[i] & SKIP_FLAG || (vis && vis.owner[i] >= 0)) return; // клетки построек: FUN_081b2c30 ставит 0x40
    const fr = atlas.sprite.frames[water && !far ? waterTile(water.tables, map.tiles[i], water.step) : map.tiles[i]];
    if (!fr || !fr.width) return;
    const pal = atlas.pal[dark || !cellVisible(vis, i) ? 1 : 0];
    const m = dark ? null : edgeMask(vis, i, far);
    if (m && res.has(m)) blitLMask(f, fr, sx + fr.x, sy + fr.y, pal, res.image(m), win);
    else blit(f, fr, sx + fr.x, sy + fr.y, pal, 'key', win);
  });
}
