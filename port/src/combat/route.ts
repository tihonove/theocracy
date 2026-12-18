// Поиск пути — mechanics.md §3: жадная прямая с обходом (FUN_08151a10 по клеткам карты, FUN_0814f540 по клеткам людей),
// волна с тремя корзинами-стеками (FUN_08151800 TD, FUN_0814f370 окно 96×96), восстановление пути (FUN_0814ecc0),
// свободные места (FUN_081508e0 / FUN_08151160 / FUN_08150e50). Путь — массив направлений «к старту», path[0] — у цели;
// читается с конца: шаг = path[i] ^ 4 (как у оригинала). Пометки: ✅ эталон / 📖 код / ❓ предположение.

import type { Building } from '../core/index.ts';
import {
  DIRS, NO_DIR, freeCell, footprintOf, inMap, inMen, manToMapCell, mapCellCorner, mapIndex, menIndex, passable, step,
  type Cell, type MenGrid,
} from './grid.ts';

export const TARGET = 0x7ffe; // число: метка цели в сетке расстояний (cDistanceMap: 0x7ffe)
const FREE = 0x7fff; // число: «не посещено» (0x7fff)
const BARRIER = -1; // число: барьер (0xffff как short)
const MAX_STEPS = 999; // число: предел шагов жадной прямой (local_46c ≤ 999, массив 1000)
const ODD = [7, 5, 3, 1], EVEN = [6, 4, 2, 0]; // число: порядок соседей волны (FUN_08151800: нечётные +1, чётные +2)
const BACK_EVEN = [0, 2, 4, 6], BACK_ODD = [1, 3, 5, 7]; // число: порядок восстановления пути (FUN_0814ecc0)
const BUDGET_BASE = 10000, BUDGET_K = 4; // число: бюджет волны 10000 + 4·|dX| + 4·⌊|dY|/2⌋ (FUN_081520e0, FUN_0814fd20)
const PAIR = 2; // число: строки парами
export const WIN = 96, WIN_C = 48, WIN_RANGE = 46; // число: окно cRouteSearch 96×96, центр (48, 48), цель в |u|,|v| ≤ 46
const MX = 3; // число: клетка карты = 3 клетки людей
const LOCAL_K = 2, LOCAL_C = 15, LOCAL_Y = 4; // число: бюджет FUN_08150570: 2·|dx| + 15 + 4·|dy|
export const FREE_MAX = 0x2d; // число: предел стоимости свободных мест (FUN_08151160: < 0x2d)
const RING_DIRS = [1, 3, 5, 7]; // число: стороны кольца FUN_081508e0
const RING_MAX = 0x100; // число: предел колец порта (у оригинала цикл без предела) ❓

export type Path = number[];

// ------------------------------------------------------------------ общая волна

/** Узел графа: индекс клетки в массиве расстояний и её координаты. */
interface Graph {
  size: number;
  /** Сосед по направлению: индекс или −1 (вне сетки/окна — барьер). */
  next(i: number, dir: number): number;
  /** Ленивая проверка проходимости соседа (окно: людей и тип); null — проходимость уже в dist (TD). */
  open?(i: number): boolean;
}

/** Волна (FUN_08151800 / FUN_0814f370): три корзины-стека — текущая, +1, +2; соседи 7, 5, 3, 1 (+1), затем 6, 4, 2, 0 (+2);
 *  цель кладётся всегда; найдена — dist[цели] := level. Возврат: найденная клетка и level или null 📖. */
/** Уровень последней волны (TD — DAT_08641168, окно — DAT_086411c8): цена поиска в квоте очереди путей (FUN_081534f0:
 *  2·уровень² и 5·уровень²). Пишется при каждом запуске волны. Волна по карте (FUN_081520e0, FUN_081522b0) обнуляет свой
 *  уровень первой строкой (+8 := 0) — и при раннем отказе (цель непроходима) цена 0 📖, ✅ трасса B1 этапа 26 (кадр 29:
 *  жадный путь 9 клеток к скале — цена 19, без волны); окно при раннем отказе уровень не трогает ❓. */
export const waveLevel = { last: 0 };
function wave(g: Graph, dist: Int16Array, start: number, budget: number): { found: number; level: number } | null {
  let level = 0;
  waveLevel.last = 0;
  if (dist[start] !== TARGET) { if (dist[start] < 1) return null; dist[start] = 0; } // «Man standing on barrier» (Fatal у TD)
  let cur: number[] = [start], plus1: number[] = [], plus2: number[] = [];
  const relax = (c: number, d: number, nd: number, into: number[]) => {
    const n = g.next(c, d);
    if (n < 0) return;
    if (dist[n] === TARGET) { into.push(n); return; }
    if (dist[n] <= nd) return;
    dist[n] = nd;
    if (g.open && !g.open(n)) { dist[n] = BARRIER; return; }
    into.push(n);
  };
  while (cur.length && level < budget) {
    while (cur.length) {
      const c = cur.pop()!;
      if (dist[c] === TARGET) { dist[c] = level; waveLevel.last = level; return { found: c, level }; }
      for (const d of ODD) relax(c, d, level + 1, plus1);
      for (const d of EVEN) relax(c, d, level + PAIR, plus2);
    }
    // FUN_082d2290/082d2300: сдвиг корзин; новая текущая пуста — ещё раз (не больше двух)
    for (let k = 0; k < PAIR; k++) {
      cur = plus1; plus1 = plus2; plus2 = []; level++;
      if (cur.length) break;
    }
  }
  waveLevel.last = level;
  return null;
}

/** FUN_0814ecc0: от найденной клетки к старту — сосед с D−2 по 0, 2, 4, 6, иначе D−1 по 1, 3, 5, 7; записывается
 *  направление «к старту» (path[0] — у цели) 📖. Сравнение — как ushort (барьер 0xffff не подходит). */
function backtrack(g: Graph, dist: Int16Array, found: number): Path | null {
  const path: Path = [];
  let c = found;
  const u = (i: number) => dist[i] & 0xffff; // число: ushort
  while (dist[c] !== 0) {
    const D = u(c);
    let n = -1, dir = -1;
    for (const d of BACK_EVEN) { const k = g.next(c, d); if (k >= 0 && u(k) + PAIR === D) { n = k; dir = d; break; } }
    if (n < 0) for (const d of BACK_ODD) { const k = g.next(c, d); if (k >= 0 && u(k) + 1 === D) { n = k; dir = d; break; } }
    if (n < 0) return null; // «Itt valami doom van»
    path.push(dir);
    c = n;
  }
  return path;
}

// ------------------------------------------------------------------ грубая сетка (клетки карты, cRouteSearchTD)

/** Граф по клеткам карты; индекс — линейный (Y·W + X + (Y>>1)), соседи по DIRS. */
export function tdGraph(g: MenGrid): { graph: Graph; dist: Int16Array; xy: (i: number) => Cell } {
  const size = g.H * g.W + (g.H >> 1) + 1;
  const { X, Y } = tdCoords(g.W, g.H, size);
  const dist = tdDist(g, size, X);
  const graph: Graph = {
    size,
    next(i, d) { // = step(X[i], Y[i], d) без объекта на клетку (этап 72)
      const x = X[i], y = Y[i], dd = DIRS[y & 1][d & 7]; // число: & 7 — направление по модулю 8 (как step)
      const nx = x + dd[0], ny = y + dd[1];
      return inMap(g, nx, ny) ? mapIndex(g, nx, ny) : -1;
    },
  };
  return { graph, dist, xy: i => ({ x: X[i], y: Y[i] }) };
}

// Этап 72 (замечание 42, скорость): граф строился заново на каждый поиск пути. Координаты клеток (X, Y) зависят только от
// W, H — один раз на размер (массивы только читаются); начальные расстояния (барьер / свободно) — от байтов карты: запоминаются
// по их содержимому и отдаются копией (волна их портит). Кэш — в модуле, не в состоянии; смену карты пропустить нельзя.
const coords = new Map<string, { X: Int32Array; Y: Int32Array }>();
function tdCoords(W: number, H: number, size: number): { X: Int32Array; Y: Int32Array } {
  const key = `${W}x${H}`;
  let c = coords.get(key);
  if (!c) {
    const X = new Int32Array(size).fill(-1), Y = new Int32Array(size).fill(-1);
    const m = { W };
    for (let y = 0; y < H; y++) for (let x = 0; x < W + (y & 1); x++) { const i = mapIndex(m, x, y); X[i] = x; Y[i] = y; }
    c = { X, Y };
    coords.set(key, c);
  }
  return c;
}
interface DistMemo { W: number; H: number; map: Uint8Array; dist: Int16Array }
const DIST_MEMO = 4; // число: карт в кэше (как TYPE_CACHE сетки)
const dists: DistMemo[] = [];
const tdStats = { builds: 0, hits: 0 };
/** Счётчики кэша графа TD (страж сложности, тесты). */
export const tdGraphCounters = (): { builds: number; hits: number } => ({ ...tdStats });
function tdDist(g: MenGrid, size: number, X: Int32Array): Int16Array {
  for (let k = 0; k < dists.length; k++) {
    const e = dists[k];
    if (e.W !== g.W || e.H !== g.H || e.map.length !== g.map.length) continue;
    let same = true;
    for (let i = 0; i < e.map.length; i++) if (e.map[i] !== g.map[i]) { same = false; break; }
    if (!same) continue;
    if (k) { dists.splice(k, 1); dists.unshift(e); }
    tdStats.hits++;
    return e.dist.slice();
  }
  const dist = new Int16Array(size).fill(BARRIER);
  for (let i = 0; i < size; i++) if (X[i] >= 0) dist[i] = passable(g.map[i]) ? FREE : BARRIER; // барьер — из текущего байта карты (FUN_08154340) ❓ см. §3.2
  dists.unshift({ W: g.W, H: g.H, map: g.map.slice(), dist: dist.slice() });
  if (dists.length > DIST_MEMO) dists.length = DIST_MEMO;
  tdStats.builds++;
  return dist;
}

/** План жадного шага FUN_0814eea0 📖: b — «диагональ» (нечётное), s — «прямая» (чётное), bc/sc — сколько. */
interface Plan { b: number; bc: number; s: number; sc: number }
function plan(c: Cell, t: Cell): Plan {
  let b = NO_DIR, s = NO_DIR, sc = 0;
  const sameParity = (c.y & 1) === (t.y & 1);
  const side = (d: number) => c.x + DIRS[c.y & 1][d][0] === t.x;
  if (t.y < c.y) {
    if (t.x < c.x) b = 7; // число: направление 7
    else if (t.x > c.x) b = 1;
    else if (!sameParity) b = side(7) ? 7 : 1; // число: направление 7
  } else if (t.y > c.y) {
    if (t.x < c.x) b = 5; // число: направление 5
    else if (t.x > c.x) b = 3; // число: направление 3
    else if (!sameParity) b = side(5) ? 5 : 3; // число: направления 5, 3
  } else if (t.x < c.x) { s = 6; sc = c.x - t.x; } // число: направление 6
  else { s = 2; sc = t.x - c.x; } // число: направление 2
  // имитация хода по b: пока строка ≠ t.y и не (x = t.x и та же чётность строки)
  let px = c.x, py = c.y, bc = 0;
  if (py !== t.y) {
    while (py !== t.y) {
      if (px === t.x && (py & 1) === (t.y & 1)) break;
      bc++;
      const d = DIRS[py & 1][b & 7]; // число: & 7 — b = 8 у оригинала читает за таблицей ❓ (не встречается: b задан при py ≠ t.y)
      px += d[0]; py += d[1];
    }
  }
  if (py === t.y) { if (t.x < px) { s = 6; sc = px - t.x; } else { s = 2; sc = t.x - px; } } // число: направления 6, 2
  else if (t.y < py) { s = 0; sc = py - t.y; }
  else { s = 4; sc = t.y - py; } // число: направление 4
  return { b, bc, s, sc };
}

/** Жадная прямая с обходом (FUN_08151a10 по карте, FUN_0814f540 по людям) 📖: план (FUN_0814eea0) считается в начале и
 *  заново только после шага в обход — FUN_0814eea0 сбрасывает флаг пересчёта (+10 = 0), обход ставит его (local_6 = 1);
 *  шаг по b или s только уменьшает их счётчик (local_a−−, local_f−−) — план прежний ✅ B4x р11 @183 (кусок И). Порядок:
 *  ход по b, иначе по s, иначе первый проходимый из b−1, b+1, s−1, s+1; вернулся в начало или больше 999 шагов — неудача. */
function greedyWalk(from: Cell, to: Cell, ok: (c: Cell, d: number) => boolean): { path: Path | null; ok: boolean } {
  let c = from;
  const steps: number[] = [];
  let p: Plan | null = null; // null — пересчитать (флаг local_6)
  while ((c.x !== to.x || c.y !== to.y) && steps.length <= MAX_STEPS) {
    if (c.x === from.x && c.y === from.y && steps.length) return { path: null, ok: false }; // вернулся в начало — пути нет
    p ??= plan(c, to);
    const { b, bc, s, sc } = p;
    let dir = -1;
    if (b < NO_DIR && bc && ok(c, b)) { dir = b; p.bc--; }
    else if (s < NO_DIR && sc && ok(c, s)) { dir = s; p.sc--; }
    else {
      const bm = (b - 1) & 7, bp = (b + 1) & 7, sm = (s - 1) & 7, sp = (s + 1) & 7; // число: & 7 — по модулю 8
      if (b < NO_DIR && bc && (s !== bm || !sc) && ok(c, bm)) dir = bm;
      else if (b < NO_DIR && bc && (s !== bp || !sc) && ok(c, bp)) dir = bp;
      else if (s < NO_DIR && sc && (b !== sm || !bc) && ok(c, sm)) dir = sm;
      else if (s < NO_DIR && sc && (b !== sp || !bc) && ok(c, sp)) dir = sp;
      p = null; // шаг в обход — план заново
    }
    if (dir < 0) break;
    steps.push(dir);
    c = step(c.x, c.y, dir);
  }
  const path = steps.length ? steps.reverse().map(d => (d - 4) & 7) : null; // число: (d − 4) & 7 — направление «к старту»
  return { path, ok: c.x === to.x && c.y === to.y };
}
/** FUN_08151a10: жадная прямая по клеткам карты; проходимо = не барьер (байт карты), людей не видит 📖. Не дошла — путь
 *  всё равно пишется (сколько прошла), если шагов > 0 и не вернулась в начало (0x8151ff2…0x81520ac) — по нему человек и
 *  идёт, если волна откажет ✅ R7, R1 (эталон: цель на скалах — идёт до упора, потом перезапрос). */
export function greedyMap(g: MenGrid, from: Cell, to: Cell): { path: Path | null; ok: boolean } {
  return greedyWalk(from, to, (c, d) => { const n = step(c.x, c.y, d); return inMap(g, n.x, n.y) && passable(g.map[mapIndex(g, n.x, n.y)]); });
}
/** FUN_0814f540: жадная прямая по клеткам людей; проходимо = свободна (никого и тип) или это цель 📖. Путь — только при успехе. */
export function greedyMen(g: MenGrid, from: Cell, to: Cell): Path | null {
  const r = greedyWalk(from, to, (c, d) => { const n = step(c.x, c.y, d); return (n.x === to.x && n.y === to.y) || freeCell(g, n.x, n.y); });
  return r.ok ? r.path ?? [] : null;
}

const budgetOf = (a: Cell, b: Cell) => BUDGET_BASE + BUDGET_K * Math.abs(a.x - b.x) + BUDGET_K * Math.trunc(Math.abs(a.y - b.y) / PAIR);

/** FUN_081520e0: волна по клеткам карты к клетке; цель непроходима — сразу отказ 📖. */
export function waveMap(g: MenGrid, from: Cell, to: Cell): Path | null {
  waveLevel.last = 0; // FUN_081520e0: param_1[2] := 0
  if (!inMap(g, to.x, to.y) || !inMap(g, from.x, from.y)) return null;
  const { graph, dist } = tdGraph(g);
  const t = mapIndex(g, to.x, to.y);
  if (dist[t] === BARRIER) return null;
  dist[t] = TARGET;
  const r = wave(graph, dist, mapIndex(g, from.x, from.y), budgetOf(from, to));
  waveLevel.last++; // конец FUN_081520e0: param_1[2] + 1 (радиус очистки FUN_08154230) — по нему и цена 📖, ✅ B1 этапа 26
  return r ? backtrack(graph, dist, r.found) : null;
}
/** FUN_081522b0: волна по клеткам карты к любой клетке следа постройки 📖. */
export function waveMapBuilding(g: MenGrid, from: Cell, b: Building): Path | null {
  waveLevel.last = 0; // FUN_081522b0: param_1[2] := 0
  if (!inMap(g, from.x, from.y)) return null;
  const { graph, dist } = tdGraph(g);
  const fp = footprintOf(g, b);
  if (!fp.length) return null;
  for (const f of fp) dist[mapIndex(g, f.cell.x, f.cell.y)] = TARGET;
  const r = wave(graph, dist, mapIndex(g, from.x, from.y), budgetOf(from, { x: b.x, y: b.y }));
  waveLevel.last++; // конец FUN_081522b0: param_1[2] + 1 📖
  return r ? backtrack(graph, dist, r.found) : null;
}

// ------------------------------------------------------------------ окно 96×96 по клеткам людей (cRouteSearch)

/** Клетка людей → клетка окна относительно старта (FUN_08150570, FUN_0814fd20) 📖:
 *  u = ⌊y/2⌋ − ⌊y0/2⌋ + (x − x0), v = ⌊(y+1)/2⌋ − ⌊(y0+1)/2⌋ − (x − x0). */
export function toWindow(o: Cell, c: Cell): { u: number; v: number } {
  const dx = c.x - o.x;
  return { u: Math.floor(c.y / PAIR) - Math.floor(o.y / PAIR) + dx, v: Math.floor((c.y + 1) / PAIR) - Math.floor((o.y + 1) / PAIR) - dx };
}
const inWindowRange = (w: { u: number; v: number }) => Math.abs(w.u) <= WIN_RANGE && Math.abs(w.v) <= WIN_RANGE;

/** Граф окна: индекс — (48+v)·96 + (48+u); рамка (0 и 95) — барьер; сосед проходим, если свободен (FUN_08154460) 📖. */
function windowGraph(g: MenGrid, o: Cell, isFree: (x: number, y: number) => boolean = (x, y) => freeCell(g, x, y)): { graph: Graph; dist: Int16Array; idx: (c: Cell) => number } {
  const size = WIN * WIN;
  const X = new Int32Array(size), Y = new Int32Array(size);
  const dist = new Int16Array(size).fill(FREE);
  const idx = (c: Cell): number => {
    const w = toWindow(o, c);
    const cu = WIN_C + w.u, cv = WIN_C + w.v;
    if (cu < 0 || cv < 0 || cu >= WIN || cv >= WIN) return -1;
    const i = cv * WIN + cu;
    X[i] = c.x; Y[i] = c.y;
    return i;
  };
  for (let k = 0; k < WIN; k++) { // рамка окна
    for (const i of [k, (WIN - 1) * WIN + k, k * WIN, k * WIN + WIN - 1]) dist[i] = BARRIER;
  }
  const graph: Graph = {
    size,
    next(i, d) { const n = step(X[i], Y[i], d); return idx(n); },
    open(i) { return isFree(X[i], Y[i]); },
  };
  return { graph, dist, idx };
}

/** Блок 3×3 клетки карты в клетках людей (угол mapCellCorner, оси окна: dir 3 — u, dir 5 — v) 📖. */
function block(corner: Cell, wCols: number, hRows: number, mask?: (r: number, c: number) => boolean): Cell[] {
  const out: Cell[] = [];
  let row = corner;
  for (let r = 0; r < hRows; r++) {
    let q = row;
    for (let c = 0; c < wCols; c++) {
      if (!mask || mask(Math.trunc(r / MX), Math.trunc(c / MX))) out.push(q);
      q = step(q.x, q.y, 3); // число: направление 3 — ось u окна
    }
    row = step(row.x, row.y, 5); // число: направление 5 — ось v окна
  }
  return out;
}

function windowSearch(g: MenGrid, from: Cell, targets: Cell[], budget: number, isFree?: (x: number, y: number) => boolean): Path | null {
  const { graph, dist, idx } = windowGraph(g, from, isFree);
  let any = false;
  for (const t of targets) {
    if (!inWindowRange(toWindow(from, t))) continue; // «Target out of range»
    const i = idx(t);
    if (i >= 0) { dist[i] = TARGET; any = true; }
  }
  if (!any) return null;
  const r = wave(graph, dist, idx(from), budget);
  return r ? backtrack(graph, dist, r.found) : null;
}

/** FUN_0814fd20: точный поиск к клетке людей в окне 📖. `isFree` — своя матрица людей (расстановка при входе, этап 39). */
export function waveWindow(g: MenGrid, from: Cell, to: Cell, isFree?: (x: number, y: number) => boolean): Path | null {
  return windowSearch(g, from, [to], budgetOf(from, to), isFree);
}
/** FUN_0814ffa0: точный поиск к постройке — блок 3w×3h с углом (3·bx + (~by&1), 3·by − 2) по следу 📖 (след — по флагам ❓). */
export function waveWindowBuilding(g: MenGrid, from: Cell, b: Building): Path | null {
  const fp = new Set(footprintOf(g, b).map(f => `${f.r},${f.c}`));
  const cells = block(mapCellCorner(b.x, b.y), b.w * MX, b.h * MX, (r, c) => fp.has(`${r},${c}`));
  return windowSearch(g, from, cells, budgetOf(from, mapCellCorner(b.x, b.y)));
}
/** FUN_08150570: обход затора — к блоку 3×3 клетки карты, бюджет 2·|dx| + 15 + 4·|dy| (dx, dy — от угла блока) 📖. */
export function waveWindowCell(g: MenGrid, from: Cell, X: number, Y: number): Path | null {
  const c = mapCellCorner(X, Y);
  const budget = LOCAL_K * Math.abs(c.x - from.x) + LOCAL_C + LOCAL_Y * Math.abs(c.y - from.y);
  return windowSearch(g, from, block(c, MX, MX), budget);
}

// ------------------------------------------------------------------ свободные места (§3.6)

/** FUN_081508e0: начало поиска — сама клетка, если на неё можно встать (или постройка 0x40 при viaBld); иначе первая такая
 *  на кольцах r = 1, 2, …: от (x − r, y) по 2r шагов в направлениях 1, 3, 5, 7 📖. */
function freeStart(g: MenGrid, s: Cell, viaBld: boolean): Cell | null {
  const ok = (x: number, y: number) => {
    if (!inMen(g, x, y)) return false;
    const t = g.type[menIndex(g, x, y)];
    return passable(t) || (viaBld && (t & BLD) !== 0 && (t & EDGE) === 0);
  };
  if (ok(s.x, s.y)) return s;
  for (let r = 1; r < RING_MAX; r++) {
    let c = { x: s.x - r, y: s.y };
    for (const d of RING_DIRS) for (let i = 0; i < PAIR * r; i++) {
      if (ok(c.x, c.y)) return c;
      c = step(c.x, c.y, d);
    }
  }
  return null;
}
const BLD = 0x40, EDGE = 0x80; // число: флаги байта клетки — постройка, край мира

/** FUN_08151160 / FUN_08150e50: свободные места волной от клетки (до стоимости FREE_MAX или radius). mode 0 — идти только по
 *  свободным; 1 — люди не мешают; 2 — в результат и любая клетка без 0x40. Начальная клетка в результат не входит 📖. */
export function freePositions(g: MenGrid, at: Cell, need: number, mode = 1, viaBld = true, radius = -1): Cell[] {
  const st = freeStart(g, at, viaBld);
  if (!st) return [];
  const key = (c: Cell) => menIndex(g, c.x, c.y);
  const dist = new Map<number, number>([[key(st), 0]]);
  const out: Cell[] = [];
  let cur: Cell[] = [st], plus1: Cell[] = [], plus2: Cell[] = [];
  let level = 0;
  const limit = radius >= 0 ? radius + 1 : FREE_MAX;
  while (level < limit && out.length < need) {
    while (cur.length && out.length < need) {
      const c = cur.pop()!;
      for (const [dirs, cost, into] of [[ODD, 1, plus1], [EVEN, PAIR, plus2]] as const) {
        for (const d of dirs) {
          const n = step(c.x, c.y, d);
          if (!inMen(g, n.x, n.y)) continue;
          const k = key(n), nd = level + cost, was = dist.get(k);
          if (was !== undefined && was <= nd) continue;
          dist.set(k, nd);
          const t = g.type[k], man = g.occ[k] !== 0;
          const through = mode === 0 ? (!man && passable(t)) : (passable(t) || (viaBld && (t & BLD) !== 0));
          if (!through) { dist.set(k, BARRIER); continue; }
          into.push(n);
          if ((!man && passable(t)) || (mode === PAIR && (t & BLD) === 0)) out.push(n); // FUN_08151490: без проверки радиуса — у FUN_08150e50 в ответ идут и соседи стоимости R+1, R+2 (раскрываются уровни 0…R) 📖 этап 17
        }
      }
    }
    if (out.length >= need || (!cur.length && !plus1.length && !plus2.length)) break;
    cur = plus1; plus1 = plus2; plus2 = []; level++;
  }
  return out;
}

/** Клетка людей → клетка карты (для запросов: грубый путь от MAN_TO_CELL). */
export const cellOf = (c: Cell): Cell => manToMapCell(c.x, c.y);
export { menIndex };
