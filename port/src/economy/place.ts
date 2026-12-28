// Постановка здания на карту провинции: проверка места, след, места выхода (кусок Г2 этапа 7). Источник — псевдокод
// theocracy.real (stages/4-balance/out/readable: cBuilding.c, cBld_Hut.c, cBld_Boathouse.c, cProvince.c,
// _other/081a0000…, _other/081b0000…) 📖. Пометки: 📖 код, ✅ эталон, ❓ предположение.
//
// Как ставит игрок (📖): кнопка панели → cProvince::vslot10 0x81d0960 — cBldReg_<тип>::CreateAt (хэндл — первый
// свободный в buildingByIndex[1…0x1fff], cBuilding::cBuilding 0x81b4db0, иначе Fatal «Out of Building Array»); мышь двигает
// (+0x98, +0x9c) — vslot12 0x81d0a30; щелчок (cProvince 0x81e1290, mouseState 5) — проверка места vslot5
// (cBuilding::vslot5 0x81b3900; у Hut и Boathouse — свои, сначала зовут базовую). Нельзя — cWarningMsg с текстом
// warning_bldplace_* по коду ошибки DAT_0865a120 (1…8), здание остаётся «в руке». Можно — FUN_0813bbf0 (в конец списка
// построек провинции + Province_UpdateBirthRate) и vslot10 0x81b5be0: стадия 0, «строится» (без чита), Place
// FUN_081b3850 — флаг 0x40 клеток следа (FUN_081b2c30), матрица людей (FUN_081b2d80), туман, перемешивание мест
// выхода типа FUN_081b0410 (RandomServer), Building_FindNearestSources. Ничего не списывается: needLeft = цена (CreateAt).
//
// Сетка (cMap 0x80781d0, 📖): индекс клетки (x, y) = W·y + x + (y >> 1); шаг столбца следа +W+1 (вправо-вниз), строки +W
// (влево-вниз). Матрица людей (FUN_081495c0) — та же раскладка с W·3.

import type { GameState, Man, Params, Province, ProvinceTerrain, SimContext } from '../core/index.ts';
import { BUILDING_TYPES, menOf, rngInit, rndScaled, type RngState } from '../core/index.ts';
import { FOOTPRINTS, STANDABLE, type Footprint } from './footprints.gen.ts';

/** Код ошибки места DAT_0865a120 и строка локали cWarningMsg (cProvince.c: cLocaleEntry «warning_bldplace_*»; текст — sdb). */
export const PLACE = {
  ok: 0,
  nonpassable: 1, // число: код DAT_0865a120 — «You can only build on grassed plain» (и край карты: FUN_081b0610, поля ИИ)
  building: 2,    // число: код DAT_0865a120 — «Buildings cannot touch»
  obstruct: 3,    // число: код DAT_0865a120 — «Cannot close down areas»
  men: 4,         // число: код DAT_0865a120 — «Cannot place a building on units»
  hutForest: 5,   // число: код DAT_0865a120 — «Must place next to a forest»
  hutClose: 6,    // число: код DAT_0865a120 — «Too close to another Lumberyard»
  boatWater: 7,   // число: код DAT_0865a120 — «Must place next to water»
  boatClose: 8,   // число: код DAT_0865a120 — «Too close to another Fishing Hut»
} as const; // число: коды DAT_0865a120 (cBuilding::vslot5, cBld_Hut/Boathouse::vslot5)
export const PLACE_WARNING: readonly { key: string; text: string }[] = [
  { key: '', text: '' },
  { key: 'warning_bldplace_nonpassable', text: 'You can only build on grassed plain' },
  { key: 'warning_bldplace_building', text: 'Buildings cannot touch' },
  { key: 'warning_bldplace_obstruct', text: 'Cannot close down areas' },
  { key: 'warning_bldplace_men', text: 'Cannot place a building on units' },
  { key: 'warning_bldplace_hutforest', text: 'Must place next to a forest' },
  { key: 'warning_bldplace_hutclose', text: 'Too close to another Lumberyard' },
  { key: 'warning_bldplace_boathousewater', text: 'Must place next to water' },
  { key: 'warning_bldplace_boathouseclose', text: 'Too close to another Fishing Hut' },
];

const BUILDING_FLAG = 0x40, EDGE_FLAG = 0x80; // число: байт [0] клетки — 0x40 постройка (FUN_081b2c30), 0x80 край мира
const GRASS = 2, FOREST = 3; // число: тип клетки — 2 трава (vslot5: *клетка != 2 → ошибка 1), 3 лес (cBld_Hut::vslot5)
const WATER = [4, 9, 10]; // число: типы «вода» cBld_Boathouse::vslot5 (== 4 или (тип − 9) < 2)
const EXT_IN = 2, EXT_RING = 1, EXT_BITS = 3; // число: расширенная маска +0x60 (FUN_081aff40): 2 — след, 1 — сосед
const CELL_W = 0x60, CELL_H = 0x3c; // число: клетка ближнего вида cMap+0x40064/+0x40068 (FUN_081b0a10 — прямоугольник постройки)
const RECT_MIN = 1, RECT_GAP = 3; // число: FUN_081b0610 — left > 1, right ≤ view1W − 3 (и так же по y)
const AI_MARGIN_X = 0x11, AI_MARGIN_Y = 0x21; // число: cBuilding::vslot5 — поля карты для построек ИИ (tribe ≠ игрока)
const MAN_X = 3; // число: клетка карты = 3 клетки людей (FUN_081b2d80, FUN_081b0060)
const MAX_HANDLE = 0x2000; // число: buildingByIndex — 0x2000 записей, 0 не используется (cBuilding::cBuilding)
const HUT = BUILDING_TYPES.indexOf('Hut'), BOATHOUSE = BUILDING_TYPES.indexOf('Boathouse');

/** Маска следа типа (+0x5c). */
export function footprintOf(type: number): Footprint {
  const f = FOOTPRINTS[type];
  if (!f) throw new Error(`economy: no footprint for type ${type}`);
  return f;
}

type Cell = { x: number; y: number };
/** Шаг столбца следа (вправо-вниз, +W+1) и строки (влево-вниз, +W) в координатах клетки 📖. */
const colStep = (c: Cell): Cell => ({ x: c.x + (c.y & 1 ? 0 : 1), y: c.y + 1 });
const rowStep = (c: Cell): Cell => ({ x: c.x - (c.y & 1 ? 1 : 0), y: c.y + 1 });

/** Клетки карты под следом (FUN_081b2c30: от (x, y) строки «влево-вниз», столбцы «вправо-вниз», ненулевые байты маски). */
export function footprintCells(type: number, x: number, y: number): Cell[] {
  const f = footprintOf(type), out: Cell[] = [];
  let row = { x, y };
  for (let r = 0; r < f.h; r++) {
    let q = row;
    for (let c = 0; c < f.w; c++) {
      if (f.mask[r * f.w + c]) out.push(q);
      q = colStep(q);
    }
    row = rowStep(row);
  }
  return out;
}

const inGrid = (t: { w: number; h: number }, c: Cell) => c.x >= 0 && c.y >= 0 && c.y < t.h && c.x < t.w + (c.y & 1);
const cellIndex = (w: number, c: Cell) => w * c.y + c.x + (c.y >> 1);

/** Байт [0] клеток провинции с постройками списка: флаг 0x40 снимается и ставится заново по следу каждой постройки
 *  (Place → FUN_081b2c30), кроме `except` (её хэндл) — карта «как будто её убрали». В файлах карт флага 0x40 нет. */
export function mapFlags(t: ProvinceTerrain, p: Province, except?: number): Uint8Array {
  const f = t.flags.map(b => b & ~BUILDING_FLAG);
  for (const b of p.buildings) {
    if (b.index === except) continue;
    for (const c of footprintCells(b.type, b.x, b.y)) if (inGrid(t, c)) f[cellIndex(t.w, c)] |= BUILDING_FLAG;
  }
  return f;
}

/** Расширенная маска (w+2)×(h+2) +0x60: клетка следа — 2, её 8 соседей — 1 (FUN_081aff40) 📖. */
export function extendedMask(f: Footprint): Uint8Array {
  const W = f.w + 2, e = new Uint8Array(W * (f.h + 2)); // число: рамка по 1 клетке с каждой стороны
  for (let r = 0; r < f.h; r++) for (let c = 0; c < f.w; c++) {
    if (!f.mask[r * f.w + c]) continue;
    for (let dr = 0; dr < 3; dr++) for (let dc = 0; dc < 3; dc++) e[(r + dr) * W + c + dc] |= EXT_RING; // число: 3×3 соседей
    e[(r + 1) * W + c + 1] |= EXT_IN;
  }
  return e;
}

/** FUN_081b0610 + FUN_081b0a10: прямоугольник постройки в пикселях ближнего вида внутри мира с запасом 📖. */
export function insideWorld(t: { w: number; h: number }, w: number, h: number, x: number, y: number): boolean {
  const left = x * CELL_W - (y & 1 ? CELL_W >> 1 : 0) + (CELL_W >> 1) - ((h * CELL_W) >> 1);
  const top = (CELL_H >> 1) * y - (CELL_H >> 1);
  const rw = (CELL_W * (w + h)) >> 1, rh = (CELL_H * (w + h)) >> 1;
  const viewW = t.w * CELL_W - (CELL_W >> 1), viewH = ((t.h * CELL_H) >> 1) - (CELL_H >> 1); // FUN_080781d0
  return left > RECT_MIN && left + rw <= viewW - RECT_GAP && top > RECT_MIN && top + rh <= viewH - RECT_GAP;
}

/** Клетки людей, занятые людьми на карте (не в здании, живые; индекс матрицы — как у карты, ширина W·3). */
export function menCells(p: Province, w3: number): Set<number> {
  const s = new Set<number>();
  for (const l of p.men) for (const m of menOf(l)) if (onMap(m)) s.add(cellIndex(w3, m));
  return s;
}
const NO_POS = 0xffff, DOING_DIE = 2, DOING_GHOST = 10; // число: место пусто; cMan.doing 2 умирает, 10 призрак
const onMap = (m: Man) => m.x !== NO_POS && m.building === 0 && m.cur[0] > 0 && m.doing !== DOING_DIE && m.doing !== DOING_GHOST;

export interface PlaceArgs { type: number; x: number; y: number; tribe: number; index?: number }

/** cBuilding::vslot5 0x81b3900 (+ cBld_Hut::vslot5 0x8286d90, cBld_Boathouse::vslot5 0x82802c0): код ошибки места
 *  (PLACE; 0 — можно). `flags` — mapFlags без этой постройки. */
export function placeError(s: GameState, p: Province, a: PlaceArgs, t: ProvinceTerrain, flags: Uint8Array, params: Params): number {
  const f = footprintOf(a.type), { x, y } = a;
  if (!insideWorld(t, f.w, f.h, x, y)) return PLACE.nonpassable;
  if (a.tribe !== s.save.game.playerTribe) { // поля карты у построек ИИ (беззнаковые сравнения оригинала)
    const half = f.w >>> 1;
    if ((x - half) >>> 0 < AI_MARGIN_X || y < AI_MARGIN_Y) return PLACE.nonpassable;
    if (t.w - AI_MARGIN_X <= x + half || t.h - AI_MARGIN_Y <= y + f.h) return PLACE.nonpassable;
  }
  const byteAt = (i: number) => (i >= 0 && i < flags.length ? flags[i] : EDGE_FLAG); // вне массива — как край
  // проход по (h+2)×(w+2) от клетки (x, y − 2): шаги — линейный индекс, как в оригинале
  const ext = extendedMask(f), W = f.w + 2, H = f.h + 2; // число: рамка по 1 клетке
  const mark = new Uint8Array(ext.length); // 0 — нет, 1 — проходимый сосед, 2 — достигнут (биты 0x08 / 0x10 оригинала)
  let err = PLACE.ok as number, count = 0;
  const base = t.w * (y - 2) + x + ((y - 2) >> 1); // число: (x, y − 2) — левый верх расширенной маски
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const v = ext[r * W + c] & EXT_BITS, b = byteAt(base + r * t.w + c * (t.w + 1));
    if (v & EXT_IN) { if (!STANDABLE[b] || b !== GRASS) err = PLACE.nonpassable; }
    else if ((v & EXT_RING) && (b & BUILDING_FLAG) && err !== PLACE.nonpassable) err = PLACE.building;
    if (v === EXT_RING && STANDABLE[b]) { mark[r * W + c] = count === 0 ? 2 : 1; count++; } // число: 2 — первый достигнут
  }
  if (err) return err;
  // проходимые соседи должны быть связны (по 4 соседям в маске): иначе «Cannot close down areas»
  let left = count - 1, changed = true;
  while (changed) {
    changed = false;
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      if (mark[r * W + c] !== 1) continue;
      const reached = (r > 0 && mark[(r - 1) * W + c] === 2) || (c > 0 && mark[r * W + c - 1] === 2) // число: 2 — достигнут
        || (r < H - 1 && mark[(r + 1) * W + c] === 2) || (c < W - 1 && mark[r * W + c + 1] === 2); // число: 2 — достигнут
      if (reached) { mark[r * W + c] = 2; left--; changed = true; } // число: 2 — достигнут
    }
  }
  // люди под следом (матрица людей открытой провинции: 3×3 клетки людей на клетку маски) — раньше проверки связности
  const w3 = t.w * MAN_X, men = menCells(p, w3);
  const sx = x * MAN_X + (~y & 1), sy = y * MAN_X - 2; // число: FUN_081b2d80 / vslot5 — начало (3x + (~y & 1), 3y − 2)
  const mbase = cellIndex(w3, { x: sx, y: sy });
  for (let r = 0; r < f.h * MAN_X; r++) for (let c = 0; c < f.w * MAN_X; c++) {
    if (f.mask[Math.trunc(r / MAN_X) * f.w + Math.trunc(c / MAN_X)] && men.has(mbase + r * w3 + c * (w3 + 1))) return PLACE.men;
  }
  if (left !== 0) return PLACE.obstruct;
  if (a.type === HUT) return nearCheck(p, a, f, t, flags, b => b === FOREST, params.HUT_MIN_DISTANCE, PLACE.hutForest, PLACE.hutClose);
  if (a.type === BOATHOUSE)
    return nearCheck(p, a, f, t, flags, b => WATER.includes(b), params.BOATHOUSE_MIN_DISTANCE, PLACE.boatWater, PLACE.boatClose);
  return PLACE.ok;
}

/** cBld_Hut/Boathouse::vslot5: маска +0x18c над (h+2)×(w+2) от клетки (x, y − 2) (клетка под левой вершиной ромба
 *  (x, y − 2) — сама она, расчёт пикселей в коде) — первая клетка нужного типа; затем та же постройка ближе MIN (квадраты
 *  разностей x и y клеток, все племена, кроме себя) — ошибка `close`; клетки нет — `none` 📖. */
function nearCheck(p: Province, a: PlaceArgs, f: Footprint, t: ProvinceTerrain, flags: Uint8Array, ok: (b: number) => boolean,
  min: number, none: number, close: number): number {
  const W = f.w + 2, H = f.h + 2, base = t.w * (a.y - 2) + a.x + ((a.y - 2) >> 1); // число: (x, y − 2)
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const i = base + r * t.w + c * (t.w + 1);
    if (!f.near?.[r * W + c] || i < 0 || i >= flags.length || !ok(flags[i])) continue;
    const near = p.buildings.some(o => o.index !== a.index && o.type === a.type && (a.x - o.x) ** 2 + (a.y - o.y) ** 2 < min * min); // число: квадраты
    return near ? close : PLACE.ok;
  }
  return none;
}

/** Первый свободный хэндл здания (cBuilding::cBuilding 0x81b4db0: buildingByIndex[1…0x1fff] — по всем провинциям; при
 *  загрузке хэндлы — из файла) 📖; нет — 0 («Out of Building Array»). */
export function freeBuildingIndex(s: GameState): number {
  const used = new Set<number>();
  for (const p of s.save.game.realm.provinces.items) for (const b of p.buildings) used.add(b.index);
  for (let i = 1; i < MAX_HANDLE; i++) if (!used.has(i)) return i;
  return 0;
}

// ---------------------------------------------------------------- места выхода (cBuildingLeavePositions)

/** Места выхода типа (FUN_081b0060): сетка (3w+2)×(3h+2) вокруг маски в клетках людей; место — клетка, соседняя со следом
 *  и не в нём; порядок — по столбцам (внешний цикл x), внутри по строкам 📖. Координаты — в этой сетке. */
export function leavePositions(type: number): Cell[] {
  const f = footprintOf(type), GW = f.w * MAN_X + 2, GH = f.h * MAN_X + 2; // число: +2 — рамка сетки
  const g = new Uint8Array(GW * GH);
  for (let x = 1; x < GW - 1; x++) for (let y = 1; y < GH - 1; y++) {
    const m = f.mask[Math.trunc((y - 1) / MAN_X) * f.w + Math.trunc((x - 1) / MAN_X)] ? 1 : 0;
    if (!m) continue;
    g[y * GW + x] |= 1;
    for (const [dx, dy] of NEIGHBOURS) g[(y + dy) * GW + x + dx] |= 2; // число: 2 — сосед следа
  }
  const out: Cell[] = [];
  for (let x = 0; x < GW; x++) for (let y = 0; y < GH; y++) if (g[y * GW + x] === 2) out.push({ x, y }); // число: только сосед
  return out;
}
const NEIGHBOURS = [[-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]] as const; // число: 8 соседей

/** Порядок мест выхода типа — живой список оригинала (общий для всех построек типа, в .tsg его нет). */
declare module '../core/state.ts' {
  interface GameState { leaveOrder?: Record<number, number[]> }
}
/** Порядок статической инициализации списков мест выхода (конструкторы cBldReg_<тип>: FUN_081b0060 строит список и сразу
 *  перемешивает FUN_081b0410 ГСЧ RandomServer с зерна (0, 0x2a)) ✅ rndshim этапа 39 (work/39-province-enter/a/s3: 55 серий
 *  до Load, 2674 вызова, длины = числу мест). RoadStone_N/S/W/E — один список cBld_RoadStone (DAT_08671f68). Этап 39. */
export const LEAVE_STATIC_INIT: readonly string[] = [
  'Ring', 'Oracle', 'Vampire', 'Mhut4', 'Mhut3', 'Mhut2', 'Mhut1', 'Scroll', 'Monsta', 'Pyrame2', 'Pyrame1', 'Pyramd1', 'Pyramd2',
  'Pyramc1', 'Pyramc2', 'Bossbld', 'Pyramb2', 'Pyramb1', 'Pyrama2', 'Store3', 'Store2', 'Barracka2', 'Barracka1', 'Barrackb3',
  'Barrackb1', 'Schoolb3', 'Schoolb2', 'Schoolb1', 'School3', 'School2', 'Farm3', 'Farm2', 'Barrackb2', 'School1', 'Mstore', 'Hut',
  'GoldMine', 'JadeMine', 'PyramidA1', 'Lamal', 'Hosp3', 'Hosp2', 'Hosp1', 'Barrack1', 'Jaguarlair', 'Ranch', 'Boathouse',
  'Armourer', 'Blacksmith', 'Goldsmith1', 'Quarry', 'RoadStone_E', 'Tent', 'Store1', 'Farm1',
];
const ROADSTONES = new Set(['RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E']);
/** Ключ списка мест выхода типа: у дорожных камней — общий (RoadStone_E). */
export const leaveListKey = (type: number): number => (ROADSTONES.has(BUILDING_TYPES[type] ?? '') ? BUILDING_TYPES.indexOf('RoadStone_E') : type);
let staticOrders: Map<number, readonly number[]> | null = null;
/** Начальные порядки мест выхода всех типов — после статической инициализации процесса оригинала (см. LEAVE_STATIC_INIT). */
export function initialLeaveOrders(): Map<number, readonly number[]> {
  if (staticOrders) return staticOrders;
  const rng = rngInit(), out = new Map<number, readonly number[]>();
  for (const name of LEAVE_STATIC_INIT) {
    const type = BUILDING_TYPES.indexOf(name), order = leavePositions(type).map((_, i) => i);
    mixLeaveOrder(order, rng);
    out.set(type, order);
  }
  return (staticOrders = out);
}
/** Текущий порядок мест выхода типа: номера в leavePositions(type). Живой список оригинала, общий для всех построек типа
 *  (у дорожных камней — один на четыре типа); в сохранении его нет. Начальный — после статической инициализации процесса
 *  (initialLeaveOrders) — так у эталона, запущенного заново (Load / новая партия); дальше каждый Place перемешивает. Этап 39:
 *  до него начальным был порядок построения (допущение, закрыто этапом 39). */
export function leaveOrder(s: GameState, type: number): number[] {
  const o = (s.leaveOrder ??= {}), k = leaveListKey(type);
  return (o[k] ??= [...initialLeaveOrders().get(k)!]); // LEAVE_STATIC_INIT — списки всех типов (камни — один; тест feedback-50-k)
}

/** cBuildingLeavePositions::Mix FUN_081b0410 (Place): при n > 1 — n раз взять случайный (ROUND(0 + Rnd()·осталось),
 *  RandomServer) и переложить в новый список 📖. */
export function mixLeaveOrder(order: number[], rng: RngState): void {
  if (order.length < 2) return; // число: n > 1
  const rest = order.splice(0);
  while (rest.length) order.push(rest.splice(rndScaled(rng, rest.length), 1)[0]);
}

/** Вход в провинцию (cProvince::vslot1 +0xb27, FUN_0813c120): Place каждой постройки списка, кроме Tent (vslot 0x14 ≠ 0x34) —
 *  FUN_081b3850 → FUN_081b0410: порядок мест выхода типа перемешивается (RandomServer) 📖, число вызовов ✅ rndshim
 *  (stages/17-ai-tactics/out/notes-enter-rng.md: 970 в 31, 838 в 32). Предусловие FUN_081b0610 «можно поставить» — у
 *  построек из сохранения считается выполненным ❓ (этап 26). Затем палатки — FUN_0813c010 (placeTents, этап 35). */
export function placeBuildingsOnEnter(s: GameState, province: number, ctx: SimContext): void {
  const p = s.save.game.realm.provinces.items[province];
  if (!p) return;
  for (const b of p.buildings) if (b.type !== TENT) mixLeaveOrder(leaveOrder(s, b.type), ctx.rng);
  const t = ctx.terrain?.(province);
  if (t) placeTents(s, p, t, ctx); // без карты место не проверить — палатки остаются, где были (только тесты без мира)
}
const TENT = BUILDING_TYPES.indexOf('Tent');

/** Сдвиги линейного индекса клетки по направлениям cMap+0x40074 (FUN_080781d0) 📖, раскладка — view/province/fog.ts:
 *  1 — вправо-вверх −W, 3 — вправо-вниз W+1, 5 — влево-вниз W, 7 — влево-вверх −(W+1); 6 — влево −1. */
export const spiralSteps = (w: number): { ring: number[]; next: number } => ({ ring: [-w, w + 1, w, -(w + 1)], next: -1 }); // число: направления 1, 3, 5, 7 и 6
const SPIRAL_RINGS = 0x65; // число: FUN_0813be60 — local_20 < 0x65

/** FUN_0813c010 «Tent-Placer» (конец FUN_0813c120 при входе в провинцию, после Place остальных построек) 📖: центр —
 *  среднее (W/2, H/2) карты и (x, y) всех построек списка, кроме палаток (беззнаковое деление на их число + 1); каждой
 *  палатке по порядку списка — этот центр и FUN_0813be60: квадратная спираль по линейному индексу клетки (кольцо r — по 2r
 *  клеток направлениями 1, 3, 5, 7, проверка до шага; затем шаг 6; при r = 0 проверок нет), клетка годится, если индекс в
 *  [начало карты, клетка (W−1, H−1)); индекс → (x, y) — FUN_08074fb0; первая, где cBuilding::vslot5 разрешает (у Tent
 *  своего нет), — Place FUN_081b3850 (след — для следующих палаток; перемешивание мест выхода типа FUN_081b0410). Нет такой —
 *  Fatal «Tent: NoPlaced». Так встаёт на карту палатка отряда, вошедшего в свою провинцию (Realm_EnterOwnProvince ставит
 *  её в (0, 0), realm/enter.ts) — и любая палатка провинции при каждом входе. */
export function placeTents(s: GameState, p: Province, t: ProvinceTerrain, ctx: Pick<SimContext, 'params' | 'rng'>): void {
  const tents = p.buildings.filter(b => b.type === TENT);
  if (!tents.length) return;
  const { x: cx, y: cy } = tentCenter(p, t);
  if (!(cx < t.w && cy < t.h)) throw new Error('Tent: NoPlaced'); // uVar7 = 0: ни одна клетка не в пределах
  const { ring, next } = spiralSteps(t.w), last = cellIndex(t.w, { x: t.w - 1, y: t.h - 1 });
  const placed = new Set<number>();
  for (const tent of tents) {
    const flags = mapFlags(t, { ...p, buildings: p.buildings.filter(b => b.type !== TENT || placed.has(b.index)) });
    const at = spiral(cellIndex(t.w, { x: cx, y: cy }), ring, next, last, i => {
      const y = Math.trunc((2 * i + 1) / (2 * t.w + 1)), x = i - t.w * y - (y >> 1); // число: FUN_08074fb0
      return placeError(s, p, { type: TENT, x, y, tribe: tent.tribe, index: tent.index }, t, flags, ctx.params) === PLACE.ok ? { x, y } : null;
    });
    if (!at) throw new Error('Tent: NoPlaced');
    tent.x = at.x; tent.y = at.y;
    placed.add(tent.index);
    mixLeaveOrder(leaveOrder(s, TENT), ctx.rng); // Place → FUN_081b0410
  }
}
/** Центр палаток FUN_0813c010 (печать «Tent-Placer: center: (x;y)»): (W/2 + Σx) / (n + 1), (H/2 + Σy) / (n + 1) по n
 *  постройкам списка, кроме палаток, беззнаково 📖. */
export function tentCenter(p: Province, t: { w: number; h: number }): { x: number; y: number } {
  let sx = t.w >>> 1, sy = t.h >>> 1, n = 1; // число: центр карты — первое слагаемое (uVar3 = 1)
  for (const b of p.buildings) if (b.type !== TENT) { sx += b.x; sy += b.y; n++; }
  return { x: Math.trunc((sx >>> 0) / n), y: Math.trunc((sy >>> 0) / n) };
}
/** Спираль FUN_0813be60 от индекса `i`: первая клетка, где `fits` даёт место. */
export function spiral<T>(i: number, ring: readonly number[], next: number, last: number, fits: (i: number) => T | null): T | null {
  for (let r = 0; r < SPIRAL_RINGS; r++) {
    for (const d of ring) for (let k = 0; k < 2 * r; k++) { // число: 2r клеток на сторону кольца
      if (i >= 0 && i < last) { const v = fits(i); if (v) return v; }
      i += d;
    }
    i += next;
  }
  return null;
}

/** Направления по клетке людей (DAT_085c1060, по чётности строки): dx, dy; 3 — вправо-вниз, 5 — влево-вниз 📖. */
const DIR3: readonly (readonly [number, number])[] = [[1, 1], [0, 1]]; // число: DAT_085c1060 направление 3 (чётная, нечётная)
const DIR5: readonly (readonly [number, number])[] = [[0, 1], [-1, 1]]; // число: DAT_085c1060 направление 5 (чётная, нечётная)

/** Клетка людей места выхода (lx, ly) постройки в (x, y): от (3x + (~y & 1), 3y − 4) lx шагов направлением 3, затем ly —
 *  направлением 5 (FUN_081b4360) 📖. */
export function leaveCell(x: number, y: number, l: Cell): Cell {
  let c = { x: x * MAN_X + (~y & 1), y: y * MAN_X - 4 }; // число: 3y − 4 (сетка мест — с рамкой в 1 клетку)
  for (let i = 0; i < l.x; i++) { const d = DIR3[c.y & 1]; c = { x: c.x + d[0], y: c.y + d[1] }; }
  for (let i = 0; i < l.y; i++) { const d = DIR5[c.y & 1]; c = { x: c.x + d[0], y: c.y + d[1] }; }
  return c;
}

/** FUN_081b4360 (cBuilding::GetLeavingPos, из cProvince::LeaveBuilding vslot36 0x81d2ca0): по порядку мест типа — место,
 *  где человек стоял до входа (+0xef/+0xf3 = x, y при EnterBuilding), если оно свободно; иначе первое свободное (нет
 *  человека, можно встать); иначе первое, где можно встать, но стоит человек (оригинал его отталкивает — FUN_0809c070 ❓
 *  не сделано); выбранное место уходит в конец списка (предшествующие — за ним в обратном порядке). Нет — null.
 *  `standable(клетка людей)` — можно встать (DAT_084c9320 по байту клетки); `occupied` — индексы клеток людей. */
export function leavingPos(s: GameState, type: number, x: number, y: number, prefer: Cell, w3: number, h3: number,
  standable: (c: Cell) => boolean, occupied: Set<number>, push?: (c: Cell, dir: number) => void): Cell | null {
  const pos = leavePositions(type), order = leaveOrder(s, type);
  let exact = -1, free = -1, busy = -1;
  for (let k = 0; k < order.length; k++) {
    const c = leaveCell(x, y, pos[order[k]]);
    if (c.x < 0 || c.x >= w3 || c.y < 0 || c.y >= h3) continue;
    const st = standable(c), man = occupied.has(cellIndex(w3, c));
    if (st && !man) {
      if (c.x === prefer.x && c.y === prefer.y) { exact = k; break; }
      if (free < 0) free = k;
    } else if (st && busy < 0) { busy = k; push?.(c, leaveDir(type, order[k]) | 1); } // FUN_0809c070(человек, +0x14 места | 1)
  }
  const k = exact >= 0 ? exact : free >= 0 ? free : busy;
  if (k < 0) return null;
  const chosen = order[k], before = order.slice(0, k).reverse(), after = order.slice(k + 1);
  order.splice(0, order.length, ...after, ...before, chosen);
  // только занятые: порядок повёрнут по занятому, но место — (−1, −1): vslot36 вернёт 0, человек остаётся внутри (этап 50 📖)
  return exact >= 0 || free >= 0 ? leaveCell(x, y, pos[chosen]) : null;
}

/** Направление места выхода (cLeavePosition +0x14, FUN_081b0060): FUN_0820dc00 от центра сетки мест (GW >> 1, GH >> 1) к месту
 *  (таблица 0x84ca50a — та же, что у combat/grid.ts dirTo) 📖. */
export function leaveDir(type: number, k: number): number {
  const f = footprintOf(type), p = leavePositions(type)[k];
  const cx = (f.w * MAN_X + 2) >> 1, cy = (f.h * MAN_X + 2) >> 1; // число: +2 — рамка сетки
  const dy = p.y - cy, dx = p.x - cx;
  let a = (dy >> 1) + dx, b = (dy >> 1) - dx;
  if (dy & 1) { if ((cy & 1) === 0) b++; else a++; }
  let fl = 0;
  if (a < 0) fl |= 1;
  if (b < 0) fl |= 2; // число: флаг 2
  const aa = Math.abs(a), ab = Math.abs(b);
  if (aa < ab) fl |= 4; // число: флаг 4
  if (Math.max(aa, ab) > 2 * Math.min(aa, ab)) fl |= 8; // число: флаг 8
  return DIR_TABLE[fl];
}
const DIR_TABLE = [4, 6, 2, 0, 4, 6, 2, 0, 3, 7, 3, 7, 5, 5, 1, 1]; // число: таблица 0x84ca50a (FUN_0820dc00)
