// Сетка людей провинции (cManMatrix, «ромбы») и грубая сетка карты для поиска пути — mechanics.md §2.1, §3.1.
// Производные данные: тип клетки людей — из байта карты (FUN_08149310), занятость — из мест людей. В сохранении их нет;
// порт строит их заново (кэш на кадр, занятость — по запросу). Пометки: ✅ эталон / 📖 код / ❓ предположение.
// Этап 20: тип клеток — один раз на содержимое местности (кэш модуля, раздел «кэш сетки»), на кадр — только занятость.

import type { Building, GameState, Man, Province, ProvinceTerrain } from '../core/index.ts';

/** Соседи клетки людей и карты по направлению 0…7 (DAT_085c1060/64, по чётности строки): dx, dy 📖. 0 — вверх на 2 строки,
 *  2 — вправо, 4 — вниз, 6 — влево, нечётные — диагонали. */
export const DIRS: readonly (readonly (readonly [number, number])[])[] = [ // число: таблица DAT_085c1060 (16 × {dx, dy})
  [[0, -2], [1, -1], [1, 0], [1, 1], [0, 2], [0, 1], [-1, 0], [0, -1]], // число: чётная строка
  [[0, -2], [0, -1], [1, 0], [0, 1], [0, 2], [-1, 1], [-1, 0], [-1, -1]], // число: нечётная строка
];
export const NDIRS = 8; // число: направлений
export const NO_DIR = 8; // число: «нет направления» (rsDir = 8, план жадного шага)
/** Клетка людей → клетка карты: (x/3 + dx, (y/6)·2 + dy) по [x % 3 + (y % 6)·4] (DAT_0865a420) 📖. */
const MAN_TO_CELL: readonly (readonly [number, number])[] = [ // число: таблица DAT_0865a420
  [0, 0], [0, 0], [0, 0], [0, 0], [0, 1], [0, 0], [0, 0], [0, 0], [0, 1], [0, 0], [1, 1], [0, 0], // число: DAT_0865a420
  [0, 1], [0, 1], [1, 1], [0, 0], [0, 1], [0, 2], [1, 1], [0, 0], [0, 1], [0, 2], [0, 2], [0, 0], // число: DAT_0865a420
];
const MX = 3, MROWS = 6, ROW4 = 4, PAIR = 2; // число: 3 клетки людей по x, 6 строк людей на 2 строки карты, шаг таблицы 4
/** Проходимость байта клетки (DAT_084c9320): 1 у 1, 2, 3, 6…10 (весь байт, с флагами — 0x40/0x80 непроходимы) 📖. */
const PASS_TYPES = [1, 2, 3, 6, 7, 8, 9, 10]; // число: ненулевые записи DAT_084c9320
const PASS = new Uint8Array(256); // число: байт
for (const t of PASS_TYPES) PASS[t] = 1;
export const passable = (b: number): boolean => PASS[b & 0xff] !== 0; // число: байт
export const BORDER_TYPE = 0xe; // число: тип рамки сетки людей (FUN_08149310)
const BORDER = 2; // число: ширина рамки — 2 клетки (FUN_08149310)
export const BUILDING_FLAG = 0x40; // число: байт [0] клетки — постройка (FUN_081b2c30)
import { CELL_FOREST } from './heroes.ts';
export { CELL_FOREST };
export const NO_POS = 0xffff; // число: x = y = 0xffff — человека нет на карте

export interface Cell { x: number; y: number }

export const step = (x: number, y: number, dir: number): Cell => {
  const d = DIRS[y & 1][dir & 7]; // число: & 7 — направление по модулю 8
  return { x: x + d[0], y: y + d[1] };
};
/** Та же таблица по столбцам — без объекта на клетку (mapByteAt, построение типа). */
const MAN_DX = Int8Array.from(MAN_TO_CELL, c => c[0]), MAN_DY = Int8Array.from(MAN_TO_CELL, c => c[1]);
export const manToMapCell = (x: number, y: number): Cell => {
  const k = (x % MX) + (y % MROWS) * ROW4;
  return { x: Math.trunc(x / MX) + MAN_DX[k], y: Math.trunc(y / MROWS) * PAIR + MAN_DY[k] };
};
/** Клетка людей в центре клетки карты (3X + (~Y & 1), 3Y) 📖 (cProvince::vslot1, FUN_08153360). */
export const mapCellCenter = (X: number, Y: number): Cell => ({ x: X * MX + (~Y & 1), y: Y * MX });
/** Угол блока 3×3 клетки карты в окне поиска: (3X + (~Y & 1), 3Y − 2) (FUN_08150570) 📖. */
export const mapCellCorner = (X: number, Y: number): Cell => ({ x: X * MX + (~Y & 1), y: Y * MX - PAIR });

/** Расстояние в клетках людей (FUN_080add00): dy = |Δy|/2 (целочисленно), |dx − dy| + min(dx, dy) 📖. */
export function manDistance(a: Cell, b: Cell): number {
  const dx = Math.abs(a.x - b.x), dy = Math.trunc(Math.abs(a.y - b.y) / PAIR);
  return Math.abs(dx - dy) + Math.min(dx, dy);
}

/** Направление на точку (FUN_0809cf50) 📖: a = Δy>>1 + Δx, b = Δy>>1 − Δx (нечётный Δy: +1 к b при чётном y, иначе к a);
 *  флаги a<0 →1, b<0 →2, |a|<|b| →4, max > 2·min →8; ответ — DAT_084c7776[флаги]. */
const DIR_TABLE = [4, 6, 2, 0, 4, 6, 2, 0, 3, 7, 3, 7, 5, 5, 1, 1]; // число: таблица DAT_084c7776
export function dirTo(from: Cell, to: Cell): number {
  const dy = to.y - from.y, dx = to.x - from.x;
  let a = (dy >> 1) + dx, b = (dy >> 1) - dx;
  if (dy & 1) { if ((from.y & 1) === 0) b++; else a++; }
  let f = 0;
  if (a < 0) f |= 1;
  if (b < 0) f |= 2; // число: флаг 2
  const aa = Math.abs(a), ab = Math.abs(b);
  if (aa < ab) f |= 4; // число: флаг 4
  if (Math.max(aa, ab) > 2 * Math.min(aa, ab)) f |= 8; // число: флаг 8, «не диагональ» (max > 2·min)
  return DIR_TABLE[f];
}

/** Сетка людей открытой провинции. */
export interface MenGrid {
  /** Карта: W клеток в чётной строке, H строк; байт [0] (тип + флаги) — как в ProvinceTerrain. */
  W: number; H: number; map: Uint8Array;
  /** Сетка людей: w = 3W, h = 3H; тип клетки (FUN_08149310) и человек в ней (индекс, 0 — никого). */
  w: number; h: number; type: Uint8Array; occ: Int32Array;
  /** Клетки, где сейчас кто-то стоит (для быстрого сброса занятости). */
  used: number[];
  /** Люди провинции по индексу (manByIndex). */
  byIndex: Map<number, Man>;
}

export const mapIndex = (g: { W: number }, X: number, Y: number): number => Y * g.W + X + (Y >> 1);
export const inMap = (g: { W: number; H: number }, X: number, Y: number): boolean => X >= 0 && Y >= 0 && X < g.W + (Y & 1) && Y < g.H;
export const menIndex = (g: MenGrid, x: number, y: number): number => y * g.w + x + (y >> 1);
/** В пределах сетки людей (FUN_0814b3e0, проверка TryStep: 0 ≤ x < w, 0 ≤ y < h) 📖. */
export const inMen = (g: MenGrid, x: number, y: number): boolean => x >= 0 && y >= 0 && x < g.w && y < g.h;

/** Байт карты под клеткой людей (manToMapCell без объекта). */
export function mapByteAt(g: { W: number; H: number; map: Uint8Array }, x: number, y: number): number {
  const k = (x % MX) + (y % MROWS) * ROW4;
  const X = Math.trunc(x / MX) + MAN_DX[k], Y = Math.trunc(y / MROWS) * PAIR + MAN_DY[k];
  return inMap(g, X, Y) ? g.map[mapIndex(g, X, Y)] : 0;
}

/** Размер массивов сетки людей w × h (строки со сдвигом: + h/2 + 1). */
const gridSize = (w: number, h: number): number => h * w + (h >> 1) + 1;

/** Тип клеток сетки людей из карты (FUN_081495c0 тип 2 → FUN_08149310: рамка 2 клетки := 0xe, внутренние := байт карты
 *  под ней) 📖. Зависит только от W, H и байтов карты. */
function buildType(t: ProvinceTerrain): Uint8Array {
  const m = { W: t.w, H: t.h, map: t.flags }, w = t.w * MX, h = t.h * MX;
  const type = new Uint8Array(gridSize(w, h));
  for (let y = 0; y < h; y++) {
    const row = y * w + (y >> 1), edgeRow = y < BORDER || y >= h - BORDER;
    for (let x = 0; x < w; x++) {
      const border = edgeRow || x < BORDER || x >= w - BORDER;
      type[row + x] = border ? BORDER_TYPE : mapByteAt(m, x, y);
    }
  }
  return type;
}

function gridOf(t: ProvinceTerrain, type: Uint8Array): MenGrid {
  const w = t.w * MX, h = t.h * MX;
  return { W: t.w, H: t.h, map: t.flags, w, h, type, occ: new Int32Array(type.length), used: [], byIndex: new ManIndex() };
}

/** Сетка людей из карты, построенная заново (свои массивы — их можно менять). */
export function buildGrid(t: ProvinceTerrain): MenGrid {
  return gridOf(t, buildType(t));
}

/** Все люди провинции в порядке кадра: племена 0…10, в племени командиры → одиночки → подчинённые (FUN_08147c40) 📖. */
export function* menOfFrame(p: Province): Generator<{ man: Man; tribe: number; leader: Man | null }> {
  for (let t = 0; t < p.men.length; t++) {
    const l = p.men[t];
    for (const g of linked(l.groups)) yield { man: g.leader, tribe: t, leader: null };
    for (const m of linked(l.singles)) yield { man: m, tribe: t, leader: null };
    for (const g of linked(l.groups)) for (const m of linked(g.members)) yield { man: m, tribe: t, leader: g.leader };
  }
}

/** Обход списка как cManList::Do FUN_08147c40: следующий узел берётся ДО обработки текущего — ушедший из списка во время
 *  обработки (Man_SetTribe дикого ягуара, этап 41) не сдвигает обход (у массива for-of пропустил бы следующего) 📖 ✅ v41-jag-wild. */
function* linked<T>(arr: T[]): Generator<T> {
  for (let k = 0; k < arr.length;) {
    const x = arr[k], next = arr[k + 1];
    yield x;
    if (arr[k] === x) { k++; continue; }
    if (next === undefined) return; // был последним: следующего нет
    const j = arr.indexOf(next);
    if (j < 0) return;
    k = j;
  }
}

const DOING_GHOST = 10; // число: cMan.doing 10 — призрак (Man_Vaporize убрал с карты)
/** На карте (в сетке): есть место, не в здании, не призрак. */
export const onMap = (m: Man): boolean => m.x !== NO_POS && m.building === 0 && m.doing !== DOING_GHOST;

/** Люди провинции по номеру (manByIndex) с учётом правок: этап 72 — пересчёт занятости (на каждый шаг по пути) не строит
 *  словарь заново, если с прошлого построения в нём ничего не меняли (version) и обход людей дал ту же последовательность
 *  (те же люди с теми же номерами в том же порядке): тогда новый словарь был бы тем же — те же пары в том же порядке вставки. */
export class ManIndex extends Map<number, Man> {
  version = 0;
  /** version на момент последнего построения пересчётом и последовательность обхода (люди и их номера). */
  builtVersion = -1;
  readonly seqMen: Man[] = [];
  readonly seqIdx: number[] = [];
  override set(k: number, v: Man): this { this.version++; return super.set(k, v); }
  override delete(k: number): boolean { this.version++; return super.delete(k); }
  override clear(): void { this.version++; super.clear(); }
}

/** Занятость заново по местам людей (Man_PlaceOnMap / cProvince::Step пишут индекс человека в клетку) 📖. */
export function refreshOccupancy(g: MenGrid, p: Province): void {
  const occ = g.occ, used = g.used, by = g.byIndex;
  for (let k = 0; k < used.length; k++) occ[used[k]] = 0;
  used.length = 0;
  occStats.refreshes++;
  const tracked = by instanceof ManIndex ? by : null;
  if (!tracked) by.clear();
  const seqMen = tracked?.seqMen ?? [], seqIdx = tracked?.seqIdx ?? [], before = seqMen.length;
  let same = tracked !== null && tracked.version === tracked.builtVersion, n = 0;
  // порядок — как menOfFrame (племена 0…10: командиры → одиночки → подчинённые); здесь списки не меняются, поэтому обход
  // массивов по номеру — тот же, что linked, но без генераторов и объекта на человека (этап 72: зовётся на каждый шаг по пути)
  const place = (man: Man): void => {
    if (tracked) {
      if (same && (seqMen[n] !== man || seqIdx[n] !== man.index)) same = false;
      seqMen[n] = man; seqIdx[n] = man.index; n++;
    } else by.set(man.index, man);
    if (!onMap(man) || !inMen(g, man.x, man.y)) return;
    const i = menIndex(g, man.x, man.y);
    occ[i] = man.index;
    used.push(i);
  };
  for (let t = 0; t < p.men.length; t++) {
    const l = p.men[t], groups = l.groups, singles = l.singles;
    for (let k = 0; k < groups.length; k++) place(groups[k].leader);
    for (let k = 0; k < singles.length; k++) place(singles[k]);
    for (let k = 0; k < groups.length; k++) { const ms = groups[k].members; for (let j = 0; j < ms.length; j++) place(ms[j]); }
  }
  if (tracked) {
    seqMen.length = n; seqIdx.length = n;
    if (!same || n !== before) { // словарь заново — как раньше: clear и set по порядку обхода
      tracked.clear();
      for (let k = 0; k < n; k++) tracked.set(seqIdx[k], seqMen[k]);
      occStats.rebuilds++;
    }
    tracked.builtVersion = tracked.version;
  } else occStats.rebuilds++;
  occStats.people += n || by.size;
}
/** Этап 72 (замечание 42, скорость): счётчики пересчёта занятости — сколько раз, сколько раз словарь людей строился заново
 *  и сколько людей обойдено (страж сложности). */
const occStats = { refreshes: 0, rebuilds: 0, people: 0 };
export const occupancyCounters = (): { refreshes: number; rebuilds: number; people: number } => ({ ...occStats });

/** Перенести человека в клетку (cProvince::Step vslot34 0x81d20c0: снять со старой, поставить в новую) 📖. */
export function moveInGrid(g: MenGrid, m: Man, to: Cell): void {
  if (inMen(g, m.x, m.y)) { const i = menIndex(g, m.x, m.y); if (g.occ[i] === m.index) g.occ[i] = 0; }
  m.x = to.x; m.y = to.y;
  const j = menIndex(g, to.x, to.y);
  g.occ[j] = m.index;
  g.used.push(j);
}
export function removeFromGrid(g: MenGrid, m: Man): void {
  if (!inMen(g, m.x, m.y)) return;
  const i = menIndex(g, m.x, m.y);
  if (g.occ[i] === m.index) g.occ[i] = 0;
}

/** Человек в клетке (manByIndex[cell.man]) или null. */
export function manAt(g: MenGrid, x: number, y: number): Man | null {
  if (!inMen(g, x, y)) return null;
  const i = g.occ[menIndex(g, x, y)];
  return i ? g.byIndex.get(i) ?? null : null;
}
/** «Свободна»: никого и тип проходим (FUN_0809c890, FUN_08154460) 📖. Вне сетки — нет. */
export function freeCell(g: MenGrid, x: number, y: number): boolean {
  if (!inMen(g, x, y)) return false;
  const i = menIndex(g, x, y);
  return g.occ[i] === 0 && PASS[g.type[i]] !== 0;
}

// ------------------------------------------------------------------ след постройки

/** Шаг столбца следа (вправо-вниз) и строки (влево-вниз) по клеткам карты (FUN_081b2c30) 📖. */
const colStep = (c: Cell): Cell => ({ x: c.x + (c.y & 1 ? 0 : 1), y: c.y + 1 });
const rowStep = (c: Cell): Cell => ({ x: c.x - (c.y & 1 ? 1 : 0), y: c.y + 1 });

/** Клетки карты следа постройки: клетки прямоугольника w×h (+0xa0/+0xa4, в повёрнутых осях от (x, y)) с флагом 0x40.
 *  У оригинала — по маске +0x5c (FUN_081b2c30); маска — данные модуля экономики (footprints.gen.ts), бою недоступна:
 *  флаг 0x40 ставится по той же маске, поэтому совпадает, если в прямоугольник не заходит след соседней постройки ❓. */
export function footprintOf(g: { W: number; H: number; map: Uint8Array }, b: Building): { cell: Cell; r: number; c: number }[] {
  const out: { cell: Cell; r: number; c: number }[] = [];
  let row: Cell = { x: b.x, y: b.y };
  for (let r = 0; r < b.h; r++) {
    let q = row;
    for (let c = 0; c < b.w; c++) {
      if (inMap(g, q.x, q.y) && (g.map[mapIndex(g, q.x, q.y)] & BUILDING_FLAG)) out.push({ cell: q, r, c });
      q = colStep(q);
    }
    row = rowStep(row);
  }
  return out;
}
export function inFootprintOf(g: MenGrid, b: Building, x: number, y: number): boolean {
  const c = manToMapCell(x, y);
  return footprintOf(g, b).some(f => f.cell.x === c.x && f.cell.y === c.y);
}

// ------------------------------------------------------------------ кэш сетки

// Тип клеток зависит только от местности (W, H, байты карты: тип + флаги построек 0x40, края мира 0x80, анимаций 0xb), а
// местность меняют стройка и снос (экономика), шатры похода (Realm), рамка края при входе (GameState.edgeFramed), смена
// провинции, загрузка. Поэтому ключ кэша типа — само содержимое местности: на новом кадре шов terrain спрашивается, как и
// раньше, его байты сравниваются с запомненными (≈ 13,7 тыс. байт — микросекунды), тип строится заново только при отличии.
// Пропустить смену местности так нельзя. Кэш — в модуле, не в GameState: в сохранение, structuredClone и сравнения
// состояний не попадает; клон, загрузка и другая провинция получают тип по своему содержимому. Массив типа общий и только
// читается (запись — только buildType). Занятость — своя у каждого состояния (WeakMap), на новом кадре обнуляется.

interface TypeEntry { W: number; H: number; flags: Uint8Array; type: Uint8Array }
const TYPE_CACHE = 4; // число: местностей в кэше (провинция, вход в бой без рамки, лаборатория с несколькими состояниями)
const types: TypeEntry[] = [];
const stats = { builds: 0, hits: 0 };

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};

/** Тип клеток для местности: из кэша, если байты те же, иначе — построить. */
function typeFor(t: ProvinceTerrain): Uint8Array {
  for (let i = 0; i < types.length; i++) {
    const e = types[i];
    if (e.W !== t.w || e.H !== t.h || !sameBytes(e.flags, t.flags)) continue;
    if (i) { types.splice(i, 1); types.unshift(e); }
    stats.hits++;
    return e.type;
  }
  const e: TypeEntry = { W: t.w, H: t.h, flags: t.flags.slice(), type: buildType(t) };
  types.unshift(e);
  if (types.length > TYPE_CACHE) types.length = TYPE_CACHE;
  stats.builds++;
  return e.type;
}

/** Счётчики кэша типа (тесты, профиль): сколько раз тип построен и сколько раз взят из кэша. */
export const gridCacheStats = (): { builds: number; hits: number } => ({ ...stats });
/** Забыть кэш типа (тесты). */
export function resetGridCache(): void { types.length = 0; stats.builds = 0; stats.hits = 0; }
/** Наблюдатель за сеткой нового кадра (тесты сверки кэша): состояние, провинция, сетка, местность шва. */
export type GridProbe = (s: GameState, province: number, g: MenGrid, t: ProvinceTerrain) => void;
let probe: GridProbe | null = null;
export function setGridProbe(f: GridProbe | null): void { probe = f; }

const cache = new WeakMap<GameState, { key: string; grid: MenGrid }>();
/** Сетка провинции на этот кадр (карта — шов SimContext.terrain; нет карты — null). Занятость обновляется. */
export function gridFor(s: GameState, province: number, terrain: ((p: number) => ProvinceTerrain | null) | undefined): MenGrid | null {
  const frames = s.screen.kind === 'province' ? s.screen.frames : -1;
  const key = `${province}:${frames}:${s.tick}:${s.edgeFramed ?? true}`;
  if (!terrain) return null;
  let c = cache.get(s);
  if (!c || c.key !== key) {
    const t = terrain(province);
    if (!t) return null;
    const type = typeFor(t), old = c?.grid;
    let g: MenGrid;
    if (old && old.occ.length === type.length) { // та же величина: занятость с нуля, как у новой сетки
      g = old;
      g.W = t.w; g.H = t.h; g.w = t.w * MX; g.h = t.h * MX; g.map = t.flags; g.type = type;
      // занятость с нуля: ненулевые клетки занятости — только из used (каждая запись номера в occ кладёт клетку в used:
      // refreshOccupancy, moveInGrid, drop.ts, orders.ts, tactics-ops.ts), поэтому обнулить их = fill(0) (этап 72)
      for (let k = 0; k < g.used.length; k++) g.occ[g.used[k]] = 0;
      g.used.length = 0;
    } else g = gridOf(t, type);
    c = { key, grid: g };
    cache.set(s, c);
    probe?.(s, province, g, t);
  }
  refreshOccupancy(c.grid, s.save.game.realm.provinces.items[province]);
  return c.grid;
}
