// Правки карты открытой провинции поверх файла карты (этап 41, кусок Д). У оригинала карта провинции — память cProvince
// (cMapItem по 15 байт: [0] тип клетки с флагами, u16 [2] номер тайла), читается из файла .map при каждом входе
// (cProvince::vslot1) и в .tsg не пишется 📖 (Province.mapFile — только путь). Меняет её во время визита FUN_08215c30 (стена
// М11 — cWallDestruct; М12 Start повторяет её при каждом входе, если стена разрушена). Порт держит такие правки в живом
// состоянии (GameState.mapEdits): шов SimContext.terrain (step.ts) и вид (screenFromState) накладывают их на карту файла.
// Ядро не знает, кто и зачем правит, — только «клетка (x, y): байт [0] := type, тайл := tile».
import type { GameState } from './state.ts';
import type { ProvinceTerrain } from './placemen.ts';

/** Запись в клетку карты (x, y): байт [0] := type (весь байт: тип и флаги), u16 [2] := tile. */
export interface MapCellEdit { readonly x: number; readonly y: number; readonly type: number; readonly tile: number }
/** Правки карты открытой провинции `province` (по порядку записи; позднейшая запись в ту же клетку — поверх). */
export interface MapEdits { province: number; cells: MapCellEdit[] }

declare module './state.ts' {
  interface GameState {
    /** Правки карты открытой провинции (mapedit.ts). Вне .tsg: вход и выход снимают их (карта — заново из файла) 📖. */
    mapEdits?: MapEdits | null;
  }
}

/** Записать клетки в карту открытой провинции `province` (FUN_08215c30 и т. п.). Другая провинция в правках — сброс. */
export function editMap(s: GameState, province: number, cells: readonly MapCellEdit[]): void {
  const cur = s.mapEdits?.province === province ? s.mapEdits.cells : [];
  const keep = cur.filter(c => !cells.some(n => n.x === c.x && n.y === c.y));
  s.mapEdits = { province, cells: [...keep, ...cells.map(c => ({ ...c }))] };
}

/** Правки для провинции `province` (пусто — нет). */
export const mapEditsOf = (s: Pick<GameState, 'mapEdits'>, province: number): readonly MapCellEdit[] =>
  s.mapEdits && s.mapEdits.province === province ? s.mapEdits.cells : [];

const inGrid = (w: number, h: number, x: number, y: number): boolean => x >= 0 && y >= 0 && y < h && x < w + (y & 1);
/** Индекс клетки карты: W·y + x + (y >> 1) (строки со сдвигом) 📖. */
const cellAt = (w: number, x: number, y: number): number => w * y + x + (y >> 1);

/** Наложить правки на массивы карты (байт [0] и номер тайла): копии, исходные не меняются. Нет правок — те же массивы. */
export function patchMapArrays<F extends Uint8Array, T extends Uint16Array>(w: number, h: number, flags: F, tiles: T,
  cells: readonly MapCellEdit[]): { flags: F; tiles: T } {
  if (!cells.length) return { flags, tiles };
  const f = flags.slice() as F, t = tiles.slice() as T;
  for (const c of cells) {
    if (!inGrid(w, h, c.x, c.y)) continue;
    const i = cellAt(w, c.x, c.y);
    f[i] = c.type;
    t[i] = c.tile;
  }
  return { flags: f, tiles: t };
}

/** Карта провинции для правил с правками (шов SimContext.terrain): байт [0] пишется целиком — поверх флагов постройки и края,
 *  которые карта шва уже несёт (у оригинала FUN_08215c30 пишет байт целиком, после Place построек входа) 📖. */
export function withMapEdits(t: ProvinceTerrain | null, cells: readonly MapCellEdit[]): ProvinceTerrain | null {
  if (!t || !cells.length) return t;
  const p = patchMapArrays(t.w, t.h, t.flags, t.tiles, cells);
  return { ...t, flags: p.flags, tiles: p.tiles };
}
