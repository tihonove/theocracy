// Кэш земли провинции (этап 52, кусок 3 — веб-модификация «без тормозов»; картинка та же, что у paintTerrain).
//
// paintTerrain рисует все клетки окна каждый кадр — 70–85 % времени кадра при прокрутке (stages/52-smooth-scroll/out/research.md
// §4). Здесь земля окна держится в своём буфере (цвет 565 + «покрыт ли пиксель землёй»), а кадр получает её копией:
//   - камера сдвинулась — буфер сдвигается, дорисовываются только открывшиеся полосы;
//   - у клеток сменился вид (вода — шаг waterStep, туман — палитра и маска края, постройка заняла клетку) — перерисовываются
//     только прямоугольники этих клеток;
//   - смена атласа (он же масштаб: у ближнего и дальнего вида свои атласы), карты (правки М11 — новая карта), окна — буфер с нуля
//     (размер кадра не меняется: буфер привязан к объекту кадра).
// Почему пиксели те же: кадр атласа не выходит за прямоугольник своей клетки (проверено скриптом этапа
// src/atlas-bounds.ts: 0 из 1940 / 1019 кадров), обход walkCells берёт все клетки, задевающие окно, в одном порядке (строки
// сверху вниз, клетки слева направо) — значит пиксель земли зависит только от точки мира и клеток над ней, а не от камеры.
// Перерисовка прямоугольника — все задевающие его клетки в том же порядке с отсечением по нему. Пиксели, не покрытые
// землёй (клетки построек, клетки вне сетки, прозрачные места тайлов), в кадре не трогаются — как у paintTerrain, там
// остаётся прошлый кадр. Равенство «кэш == с нуля» на прокрутке, смене вида, воде, тумане, Load — tests/terrain-cache.test.ts.

import type { Frame, Indexed, Rect } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { cellVisible, edgeMask, fogFiles, type Visibility } from './fog.ts';
import type { WaterTables } from './anim.ts';
import { waterTile } from './anim.ts';
import { cellIndex, inGrid, walkCells, type Pt, type Scale } from './geometry.ts';
import { paintTerrain, terrainAtlas, type ProvinceMap } from './terrain.ts';

/** Выключатель кэша (тесты сравнивают кадры с кэшем и без; без — прежний paintTerrain). */
export const TERRAIN_CACHE = { on: true };
/** Счётчики путей (для тестов: что кэш действительно сдвигал буфер и перерисовывал клетки). */
export const TERRAIN_CACHE_STATS = { rebuilds: 0, shifts: 0, cells: 0, jumps: 0 };

const SKIP_FLAG = 0x40; // число: [0] & 0x40 — клетку не рисовать (FUN_08075f40; как в terrain.ts)
const SIG_NONE = -1; // клетка не рисуется (постройка, вне сетки, нет кадра)
const SIG_UNSET = -2; // число: метка «клетку буфер ещё не видел»

interface Cache {
  atlas: object; map: ProvinceMap; far: boolean; win: Rect;
  view: Pt;
  buf: Uint16Array; cov: Uint8Array;
  /** Вид клетки на момент рисования (по индексу клетки карты): тайл, палитра, маска края. */
  sig: Int32Array;
  /** Что входило в вид клеток при последней сверке. */
  vis: Visibility | undefined; step: number; tables: WaterTables | null; dark: boolean; masks: number;
}
const caches = new WeakMap<Frame, Cache>();

type Water = { tables: WaterTables | null; step: number } | undefined;

/** Как paintTerrain (те же аргументы, те же пиксели кадра), но через буфер земли окна, привязанный к кадру `f`. */
export function paintTerrainCached(f: Frame, res: Resources, map: ProvinceMap, view: Pt, win: Rect, scale: Scale, dark = false,
  vis?: Visibility, water?: Water): void {
  if (!TERRAIN_CACHE.on || win.x < 0 || win.y < 0 || win.w <= 0 || win.h <= 0 || win.x + win.w > f.width || win.y + win.h > f.height) {
    paintTerrain(f, res, map, view, win, scale, dark, vis, water);
    return;
  }
  const atlas = res.sprite(terrainAtlas(scale)), far = scale.id === 'far';
  // вода — только в ближнем виде (как paintTerrain): одно условие на таблицы и шаг
  const tables = water && !far ? water.tables : null, step = water && tables ? water.step : 0;
  const masks = fogFiles().reduce((n, p) => n + (res.has(p) ? 1 : 0), 0);
  let c = caches.get(f);
  // размер кадра не сверяется: кэш привязан к объекту кадра (WeakMap), а его width / height — readonly
  if (!c || c.atlas !== atlas || c.map !== map
    || c.win.x !== win.x || c.win.y !== win.y || c.win.w !== win.w || c.win.h !== win.h) {
    c = {
      atlas, map, far, win: { ...win }, view: { ...view },
      buf: new Uint16Array(win.w * win.h), cov: new Uint8Array(win.w * win.h), sig: new Int32Array(map.tiles.length).fill(SIG_UNSET),
      vis, step, tables, dark, masks,
    };
    caches.set(f, c);
    TERRAIN_CACHE_STATS.rebuilds++;
    repaint(c, res, scale, 0, 0, win.w, win.h);
  } else {
    // 1) вид клеток сменился — перерисовать их на старой камере (до сдвига буфер должен быть верен целиком)
    if (c.vis !== vis || c.step !== step || c.tables !== tables || c.dark !== dark || c.masks !== masks) {
      c.vis = vis; c.step = step; c.tables = tables; c.dark = dark; c.masks = masks;
      refreshChanged(c, res, scale);
    }
    // 2) сдвиг камеры — сдвиг буфера и открывшиеся полосы
    const dx = view.x - c.view.x, dy = view.y - c.view.y;
    if (dx || dy) {
      c.view = { ...view };
      if (Math.abs(dx) >= win.w || Math.abs(dy) >= win.h) { TERRAIN_CACHE_STATS.jumps++; repaint(c, res, scale, 0, 0, win.w, win.h); }
      else {
        TERRAIN_CACHE_STATS.shifts++;
        shift(c, dx, dy);
        if (dy > 0) repaint(c, res, scale, 0, win.h - dy, win.w, dy);
        else if (dy < 0) repaint(c, res, scale, 0, 0, win.w, -dy);
        const y0 = dy > 0 ? 0 : -dy, h = win.h - Math.abs(dy);
        if (dx > 0) repaint(c, res, scale, win.w - dx, y0, dx, h);
        else if (dx < 0) repaint(c, res, scale, 0, y0, -dx, h);
      }
    }
  }
  copyOut(f, c);
}

/** Вид клетки: SIG_NONE — не рисуется; иначе (тайл·2 + палитра)·256 + номер маски края (0 — без маски). */
function cellSig(c: Cache, res: Resources, x: number, y: number): number {
  const map = c.map;
  if (!inGrid(map.grid, x, y)) return SIG_NONE;
  const i = cellIndex(map.grid, x, y), vis = c.vis;
  if (map.flags[i] & SKIP_FLAG || (vis && vis.owner[i] >= 0)) return SIG_NONE;
  const tile = c.step ? waterTile(c.tables, map.tiles[i], c.step) : map.tiles[i];
  const fr = (c.atlas as { sprite: { frames: { width: number }[] } }).sprite.frames[tile];
  if (!fr) return SIG_NONE; // кадр нулевой ширины не рисует ни пикселя — отдельной метки не нужно
  const pal = c.dark || !cellVisible(vis, i) ? 1 : 0;
  const m = c.dark ? null : edgeMask(vis, i, c.far);
  const mk = m && res.has(m) ? maskNo(m) : 0;
  return ((tile << 1 | pal) << 8) | mk; // число: 8 бит под номер маски (масок 26)
}

const maskNos = new Map<string, number>();
function maskNo(path: string): number {
  let n = maskNos.get(path);
  if (n === undefined) { n = maskNos.size + 1; maskNos.set(path, n); }
  return n;
}

/** Клетки окна, чей вид сменился с последнего рисования, — перерисовать их прямоугольники (сначала сверка всех клеток, потом
 *  рисование: перерисовка прямоугольника пишет подписи задетых клеток). */
function refreshChanged(c: Cache, res: Resources, scale: Scale): void {
  const changed: Rect[] = [];
  const w = c.win.w, h = c.win.h;
  walkCells(c.view, { x: 0, y: 0, w, h }, scale.cw, scale.ch, (x, y, sx, sy) => {
    if (!inGrid(c.map.grid, x, y)) return;
    const i = cellIndex(c.map.grid, x, y), s = cellSig(c, res, x, y);
    if (s === c.sig[i]) return; // подпись запишет repaint ниже (его прямоугольник — эта клетка)
    // walkCells даёт только клетки, задевающие окно, — прямоугольник не пуст
    const x0 = Math.max(0, sx), y0 = Math.max(0, sy), x1 = Math.min(w, sx + scale.cw), y1 = Math.min(h, sy + scale.ch);
    changed.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  });
  TERRAIN_CACHE_STATS.cells += changed.length;
  for (const r of changed) repaint(c, res, scale, r.x, r.y, r.w, r.h);
}

/** Перерисовать прямоугольник буфера (координаты окна): покрытие — заново, все клетки, задевающие его, — в порядке обхода. */
function repaint(c: Cache, res: Resources, scale: Scale, rx: number, ry: number, rw: number, rh: number): void {
  const bw = c.win.w, buf = c.buf, cov = c.cov, map = c.map, frames = (c.atlas as { sprite: { frames: (Indexed & { x: number; y: number })[] } }).sprite.frames;
  const pals = (c.atlas as { pal: Uint16Array[] }).pal;
  for (let y = ry; y < ry + rh; y++) cov.fill(0, y * bw + rx, y * bw + rx + rw);
  const x1 = rx + rw, y1 = ry + rh;
  walkCells({ x: c.view.x + rx, y: c.view.y + ry }, { x: rx, y: ry, w: rw, h: rh }, scale.cw, scale.ch, (x, y, sx, sy) => {
    if (!inGrid(map.grid, x, y)) return;
    const i = cellIndex(map.grid, x, y), s = cellSig(c, res, x, y);
    c.sig[i] = s;
    if (s === SIG_NONE) return;
    const tile = s >> 9, pal = pals[(s >> 8) & 1], mk = s & 0xff; // число: раскладка cellSig
    const fr = frames[tile];
    const m = mk ? edgeMask(c.vis, i, c.far) : null;
    paintCell(buf, cov, bw, fr, sx + fr.x, sy + fr.y, pal, m ? res.image(m) : null, rx, ry, x1, y1);
  });
}

/** blit 'key' / blitLMask (fog.ts) в буфер окна с отсечением [x0, x1) × [y0, y1) и отметкой покрытия. */
function paintCell(buf: Uint16Array, cov: Uint8Array, bw: number, src: Indexed, x: number, y: number, pal: Uint16Array, mask: Indexed | null,
  cx0: number, cy0: number, cx1: number, cy1: number): void {
  const xa = Math.max(x, cx0), ya = Math.max(y, cy0), xb = Math.min(x + src.width, cx1), yb = Math.min(y + src.height, cy1);
  const sp = src.pixels, sw = src.width;
  for (let yy = ya; yy < yb; yy++) {
    const so = (yy - y) * sw - x, d = yy * bw;
    if (!mask) {
      for (let xx = xa; xx < xb; xx++) {
        const k = sp[so + xx];
        if (k !== 0) { buf[d + xx] = pal[k]; cov[d + xx] = 1; }
      }
      continue;
    }
    const sy = yy - y, mw = mask.width, mp = mask.pixels, inMy = sy < mask.height;
    for (let xx = xa; xx < xb; xx++) {
      const k = sp[so + xx];
      if (k === 0) continue;
      const sx = xx - x;
      const s = (inMy && sx < mw ? mp[sy * mw + sx] : 0) + 1;
      const col = pal[k];
      buf[d + xx] = (((col >> 11) * s) >> 8) << 11 | ((((col >> 5) & 0x3f) * s) >> 8) << 5 | (((col & 0x1f) * s) >> 8); // число: 565 — как blitLMask
      cov[d + xx] = 1;
    }
  }
}

/** Сдвиг буфера и покрытия: новый (x, y) = старый (x + dx, y + dy) — одним переносом всего буфера на dy·w + dx: то, что
 *  при этом переезжает через край строки, попадает в открывшиеся столбцы, а их потом перерисовывают. */
function shift(c: Cache, dx: number, dy: number): void {
  const k = dy * c.win.w + dx, n = c.buf.length;
  for (const a of [c.buf, c.cov]) {
    if (k > 0) a.copyWithin(0, k, n);
    else a.copyWithin(-k, 0, n + k);
  }
}

const ALL = 0x01010101; // число: 4 байта покрытия подряд — все покрыты

/** Земля в кадр: покрытые пиксели — из буфера, непокрытые — как были в кадре. Покрытие — по 4 байта: подряд покрытые
 *  слова — одним копированием отрезка, слово с дырой — попиксельно. */
function copyOut(f: Frame, c: Cache): void {
  const w = c.win.w, h = c.win.h, buf = c.buf, cov = c.cov, px = f.px;
  if (w % 4) { // число: 4 байта в слове — строки не по словам (окно посреди выезда панели): попиксельно
    for (let y = 0; y < h; y++) {
      const o = y * w, d = (c.win.y + y) * f.width + c.win.x - o, e = o + w;
      for (let x = o; x < e; x++) if (cov[x]) px[d + x] = buf[x];
    }
    return;
  }
  const words = new Uint32Array(cov.buffer, cov.byteOffset, cov.length >> 2); // число: 4 байта в слове
  for (let y = 0; y < h; y++) {
    const o = y * w, d = (c.win.y + y) * f.width + c.win.x - o, e = o + w;
    let x = o;
    while (x < e) {
      if (words[x >> 2] === ALL) { // число: 4 байта в слове (x >> 2)
        const s = x;
        x += 4; // число: слово
        while (x < e && words[x >> 2] === ALL) x += 4; // число: то же
        px.set(buf.subarray(s, x), d + s);
      } else for (const z = x + 4; x < z; x++) if (cov[x]) px[d + x] = buf[x]; // число: то же
    }
  }
}
