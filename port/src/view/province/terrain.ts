// Земля провинции (ближний вид) — FUN_08075f40 theocracy.real («cMap::PaintTerrain», 📖; ✅ кадр province-new):
//   обход клеток окна (geometry.walkCells), для каждой клетки массива cMap (+0x40040, 15 байт):
//     [0] & 0x40 — не рисовать; u16 [2] & 0xfff — номер тайла; тайл → атлас (cMap+0x1c: тайлы 0… — data/8/terrainb.spn,
//     FUN_08075d70), кадр = тайл − первый номер атласа; рисуется в левый верхний угол клетки + {x, y} кадра
//     (cGD vslot 0x34 — PutAnimBitmap с ключом 0) с палитрой GetPalette(атлас, видимость = 0):
//     палитра 0 — видимая клетка, 1 — тёмная (u32 [4] & 0x1fff — счётчик «сколько глаз видят клетку» = 0).
//     Мягкий край тумана: байт [0xe] (стороны тьмы, FUN_08075040) → маска data/8/visible/vv*.raw (cGD vslot 0x38).
//   Анимированные тайлы (вода): если счётчик кадров (cMap+0x10) & 0xf даёт ненулевой шаг (таблица 0x84c76c3) и тайл есть
//   в таблице 0x85a0760 — номер тайла сдвигается (таблица 0x85a06e0). Таблицы строятся при запуске — в порте не
//   восстановлены: вода рисуется неподвижным тайлом (assumptions.md ❓, маска «вода» в тестах кадров).
// Счётчик видимости и стороны тьмы — состояние времени выполнения (видимость от людей и построек, FUN_080759b0), в
// сохранении их нет: порт пересчитывает их при рисовании (fog.ts, computeVisibility) ✅ кадры дальнего вида.

import { mapEngineCells, type GameMap } from '@loaders/formats/map.ts';
import { blit, type Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { blitLMask, cellVisible, edgeMask, type Visibility } from './fog.ts';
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

/** Мир в пикселях: прямоугольник, накрывающий все клетки (для ограничения камеры и мини-карты). */
export function worldSize(g: Grid): { w: number; h: number } {
  return { w: (g.w + 1) * CELL_W, h: (g.h + 1) * (CELL_H >> 1) };
}

/** Атлас тайлов вида: ближний — terrainb.spn, дальний — terrains.spn (тот же номер тайла: тайлы карт < 1019 —
 *  в обоих атласах, FUN_08075d70 заводит min(число кадров) номеров). Дальний вид — FUN_08076d50 (тот же обход). */
export const terrainAtlas = (s: Scale): string => s.id === 'near' ? TERRAIN_NEAR : TERRAIN_FAR;

/** `dark` — все клетки невидимы (палитра 1 атласа: счётчик видимости = 0) — для проверки тумана. `vis` — видимость
 *  (fog.ts): клетка без глаз — палитра 1, видимая с невидимым соседом — маска края (FUN_08075f40 / FUN_08076d50). */
export function paintTerrain(f: Frame, res: Resources, map: ProvinceMap, view: Pt, win: Rect, scale: Scale = NEAR, dark = false, vis?: Visibility): void {
  const atlas = res.sprite(terrainAtlas(scale)), far = scale.id === 'far';
  walkCells(view, win, scale.cw, scale.ch, (x, y, sx, sy) => {
    if (!inGrid(map.grid, x, y)) return;
    const i = cellIndex(map.grid, x, y);
    if (map.flags[i] & SKIP_FLAG || (vis && vis.owner[i] >= 0)) return; // клетки построек: FUN_081b2c30 ставит 0x40
    const fr = atlas.sprite.frames[map.tiles[i]];
    if (!fr || !fr.width) return;
    const pal = atlas.pal[dark || !cellVisible(vis, i) ? 1 : 0];
    const m = dark ? null : edgeMask(vis, i, far);
    if (m && res.has(m)) blitLMask(f, fr, sx + fr.x, sy + fr.y, pal, res.image(m), win);
    else blit(f, fr, sx + fr.x, sy + fr.y, pal, 'key', win);
  });
}
