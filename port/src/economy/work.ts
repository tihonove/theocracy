// Люди экономики в открытой провинции (realMode = 1) — покадрово 📖 (разбор: cMan::Process 0x80a0c60, cWorker::vslot52
// 0x80b3000, cMan_Slave::vslot52 0x8250a90, Building_DispatchCarriers 0x81b6d70 / SendCarrier 0x81b6ff0 /
// DispatchCarriersFor 0x81b7110 / FindNearestSources 0x81b7390, шаг FUN_0809c890, скорость Man_UpdateSpeed 0x80995f0).
//
// Главное (📖 код, ✅ time.md этапа 1): в открытой провинции время Realm заперто, Building_Emulate не зовётся — выработка,
// стройка и обучение стоят; stock/needLeft/progress в кадре не меняются. Носильщики и походы работников — только то, что
// видно: человек выходит, идёт к зданию-цели, «касается» его (не входит), меняет картинку груза (shape +0xb1 — unkB1
// сохранения) и идёт обратно. Груза (cargo +0xb4) у рабов нет — его пишут только ламы (Man_DropResource 0x80aaee0).
//
// Что в порте упрощено (❓, stages/7-economy/out/assumptions.md):
//   • путь — не поиск (cRouteSearch, этап 8), а жадный шаг к цели по 8 направлениям (шов `moveToward`); занятость клеток
//     людьми и непроходимость не учитываются;
//   • выход из здания — FUN_081b4360 (place.ts): порядок мест выхода типа у оригинала перемешан с начала процесса — в порте
//     начальный порядок — порядок построения ❓; человека на занятом месте оригинал отталкивает (FUN_0809c070) — нет ❓;
//     вход — без проверки мест (vslot7: menInside < room) ❓;
//   • длина анимации ходьбы E (endFrame, из .idx касты) — 8 для всех (файлы игры симуляции недоступны);
//   • состояние команды раба (+0x210…+0x21c), шаг (+0x120, +0x168), источники/склад здания (+0x114, +0x130, +0x134) —
//     живые поля оригинала, в .tsg их нет: в порте — поле `work` у человека и здания (не пишется в сохранение).

import { CASTE_PROPS, manExtraOf, rndScaled, STEP_WAIT, type Building, type EnterCells, type GameState, type Man, type Province, type SimContext, type WalkAnim } from '../core/index.ts';
import { C, R } from './ids.ts';
import { consumes, isDemolished, masterCasteOf, produces, roomOf, specOf, isStoreType } from './buildings.ts';
import { alive, buildingByIndex, isWorker } from './men.ts';
import { footprintCells, leaveCell, leaveOrder, leavePositions, leavingPos, mapFlags, menCells, mixLeaveOrder } from './place.ts';
import { STANDABLE } from './footprints.gen.ts';
import { addToSlots, removeFromSlots } from '../core/index.ts';

/** Живое состояние человека в открытой провинции (в .tsg нет). */
export interface ManWork {
  /** Команда раба-носильщика (+0x210 цель, +0x214 res1 «несёт туда», +0x218 res2 «несёт обратно», +0x21c stage). */
  cmd: { target: number; res1: number; res2: number; stage: number } | null;
  /** Куда идёт: здание (хэндл) или клетка людей; null — стоит. */
  goal: { building: number } | { x: number; y: number } | null;
  /** Шаг: накопитель +0x168 и кадр анимации +0x120 (шаг кончается при frame ≥ E; стоящий — +1 за кадр). */
  stepAcc: number; frame: number;
  /** Длина текущей анимации +0x121 (endFrame): у идущего — E, у стоящего — анимация стояния касты (шов animLength);
   *  нет — ещё не считана (этап 50: ворота логики cMan::Process). */
  end?: number;
  /** Цель выдана в этом кадре — новый приказ (Man_CmdToBuilding / FUN_080a85d0): шов stepToward начинает путь заново. */
  order?: boolean;
  /** Скорость шага (+0x166), считается перед шагом (Man_UpdateSpeed). */
  speed: number;
  /** «Выйти из здания» (userCmd 5). */
  leave: boolean;
  /** Приказ «стоп» (Man_CmdStop(1), userCmd 0xd — «+» панели постройки): открывает ворота cMan::Process в ближайший кадр (этап 50). */
  stop?: boolean;
}
/** Живое состояние здания: источники ресурсов (+0x114), склад (+0x130), курсор переноски (+0x134). */
export interface BuildingWork { sources: number[]; store: number; cursor: number }

declare module '../core/save/types.ts' {
  interface Man { work?: ManWork }
  interface Building { work?: BuildingWork }
}

const RES_NONE = R.none;
const E = 8; // число: длина анимации ходьбы (endFrame) ❓ — у оригинала из .idx касты (FUN_0809bef0)
const STEP_FULL = 100, STEP_START = 50; // число: накопитель шага — кадр анимации на 100, старт шага 50 (FUN_0809c890)
const STEP_SHIFT = 3; // число: (E·k·speed) >> 3 (cMan::Process)
const NO_POS = 0xffff; // число: «нет места» x = y = 0xffff
const PERCENT = 100; // число: проценты
const TRIES = 8; // число: попыток SendCarrier (курсор ресурса по кругу)
const DOING_WALK = 1; // число: cMan.doing — 1 идёт

/** Соседи клетки людей (DAT_085c1060/64, по чётности строки): dx, dy по направлению 0…7 📖. */
const DIRS: readonly (readonly [number, number])[][] = [ // число: таблица DAT_085c1060 (16 × {dx, dy})
  [[0, -2], [1, -1], [1, 0], [1, 1], [0, 2], [0, 1], [-1, 0], [0, -1]], // число: чётная строка
  [[0, -2], [0, -1], [1, 0], [0, 1], [0, 2], [-1, 1], [-1, 0], [-1, -1]], // число: нечётная строка
];
/** Клетка людей → клетка карты: (x/3 + dx, (y/6)·2 + dy) по [x % 3 + (y % 6)·4] (DAT_0865a420) 📖. */
const MAN_TO_CELL: readonly (readonly [number, number])[] = [ // число: таблица DAT_0865a420
  [0, 0], [0, 0], [0, 0], [0, 0], [0, 1], [0, 0], [0, 0], [0, 0], [0, 1], [0, 0], [1, 1], [0, 0], // число: DAT_0865a420
  [0, 1], [0, 1], [1, 1], [0, 0], [0, 1], [0, 2], [1, 1], [0, 0], [0, 1], [0, 2], [0, 2], [0, 0], // число: DAT_0865a420
];
const MX = 3, MROWS = 6, ROW4 = 4, PAIR = 2; // число: 3 клетки людей по x, 6 строк людей на 2 строки карты, шаг таблицы 4
const PX_W = 32, PX_HALF = 16, PX_H = 10; // число: клетка людей 32×20, центр (32·x − (y нечётн. ? 16 : 0) + 16, 10·y)
const ODD_STEP = 2; // число: k = 2 у нечётного направления (диагональ) в cMan::Process
/** Картинка груза по ресурсу (FUN_082509d0): кукуруза 3, мясо 4, дерево 1, камень 2, золото 5, нефрит 7, нет — 0 📖
 *  (рыба 6 — по флагу здания ❓ не сделано; драгоценности — нет в таблице ❓ 0). */
const SHAPE: readonly number[] = [3, 4, 1, 2, 5, 7, 0, 0]; // число: таблица FUN_082509d0 по ресурсу 0…7
/** Тип клетки карты → скорость, % (Man_GetTerrainSpeed 0x8099400): 3 лес, 6 болото, 7 пустыня 📖. */
const TERRAIN_FOREST = 3, TERRAIN_SWAMP = 6, TERRAIN_DESERT = 7; // число: типы клетки (байт [0] карты)

export const manToMapCell = (x: number, y: number): { x: number; y: number } => {
  const [a, b] = MAN_TO_CELL[(x % MX) + (y % MROWS) * ROW4];
  return { x: Math.trunc(x / MX) + a, y: Math.trunc(y / MROWS) * PAIR + b };
};
/** Клетка людей в центре клетки карты (X, Y): (3X + (~Y & 1), 3Y) 📖 (cProvince::vslot1, placemen). */
export const mapCellCenter = (X: number, Y: number): { x: number; y: number } => ({ x: X * MX + (~Y & 1), y: Y * MX });
const px = (x: number, y: number) => ({ x: PX_W * x - ((y & 1) ? PX_HALF : 0) + PX_HALF, y: PX_H * y });

/** Клетка людей (x, y) — в следе здания: её клетка карты — под маской +0x5c (FUN_081b2c30) 📖. */
const inFootprint = (b: Building, x: number, y: number): boolean => {
  const c = manToMapCell(x, y);
  return footprintCells(b.type, b.x, b.y).some(q => q.x === c.x && q.y === c.y);
};
/** Середина здания — цель похода (клетка людей в центре клетки (x + w/2, y + h/2)) ❓. */
const centerOf = (b: Building) => mapCellCenter(b.x + (b.w >> 1), b.y + (b.h >> 1));

/** Шов «куда шагнуть»: направление 0…7 к клетке цели или −1 (дошёл / ближе некуда). Порт: жадно по расстоянию на экране
 *  ❓ (поиск пути cRouteSearch, обход препятствий — этап 8 подставит свою функцию). */
export type MoveToward = (from: { x: number; y: number }, to: { x: number; y: number }) => number;
export const greedyToward: MoveToward = (from, to) => {
  const t = px(to.x, to.y);
  const d2 = (x: number, y: number) => { const p = px(x, y); return (p.x - t.x) ** 2 + (p.y - t.y) ** 2; }; // число: квадраты расстояния (Dist2)
  let best = -1, bestD = d2(from.x, from.y);
  DIRS[from.y & 1].forEach(([dx, dy], dir) => {
    const d = d2(from.x + dx, from.y + dy);
    if (d < bestD) { best = dir; bestD = d; }
  });
  return best;
};
let moveToward: MoveToward = greedyToward;
/** Подставить свой поиск пути (этап 8). */
export function setMoveToward(f: MoveToward): void { moveToward = f; }

// Вход (Man_PlaceOnMap → Man_GoToWork → SetDoing(0)): кадр анимации 0, длина — анимации стояния (ставится в первом кадре)
const workOf = (m: Man): ManWork => (m.work ??= { cmd: null, goal: null, stepAcc: 0, frame: 0, speed: 0, leave: false });
const GATE_MASK = 3; // число: (index + кадр) & 3 — ворота cMan::Process (cMan.c 8765)
/** FUN_0809bf60 SetDoing(0) 📖: длина — анимации стояния; кадр := 0, если старая кончилась, человек шёл или длина сменилась. */
function standUp(m: Man, w: ManWork, ctx: SimContext): void {
  const old = w.end ?? 0;
  w.end = ctx.animLength?.(m, 0) ?? 1; // число: doing 0 — стоит; нет шва — длина 1
  if (old <= w.frame || m.doing !== 0 || old !== w.end) w.frame = 0;
  m.doing = 0;
}

/** Скорость: байт касты +0x34 × местность (SPEED_PERCENT_IN_FOREST/SWAMP/DESERT) / 100 (Man_GetTerrainSpeed 0x8099400,
 *  у работников бонуса бега нет) 📖. Нет карты — по касте. */
export function speedOf(m: Man, province: number, ctx: SimContext): number {
  const base = CASTE_PROPS[m.caste]?.speed ?? 0;
  const t = ctx.terrain?.(province);
  if (!t) return base;
  const c = manToMapCell(m.x, m.y);
  const type = t.flags[t.w * c.y + c.x + (c.y >> 1)];
  const pct = type === TERRAIN_FOREST ? ctx.params.SPEED_PERCENT_IN_FOREST : type === TERRAIN_SWAMP ? ctx.params.SPEED_PERCENT_IN_SWAMP
    : type === TERRAIN_DESERT ? ctx.params.SPEED_PERCENT_IN_DESERT : PERCENT;
  return Math.trunc((base * pct) / PERCENT);
}

/** Кадров на шаг: ⌈(100·E − 50) / ((E·k·speed) >> 3)⌉, k = 2 у нечётного направления (cMan::Process) 📖. */
export function framesPerStep(speed: number, dir: number): number {
  const inc = (E * ((dir & 1) ? ODD_STEP : 1) * speed) >> STEP_SHIFT;
  return inc <= 0 ? Infinity : Math.ceil((STEP_FULL * E - STEP_START) / inc);
}

// ------------------------------------------------------------------ здания: носильщики

/** *_TRANSPORT_PERCENT (+0xbd) по производимому ресурсу (<Тип>_InitCommon) 📖; Hall of Wonders — WOOD_TRANSPORT_PERCENT
 *  (Armourer_InitCommon 0x827e9c0, носят дерево — этап 23) 📖; у прочих — 0 ❓. */
export function transportPercent(b: Building, ctx: SimContext): number {
  const P = ctx.params;
  if (b.underConstruction) return P.BUILD_TRANSPORT_PERCENT;
  const s = specOf(b.type);
  if (s.kind === 'jewelry') return P.JEWELRY_TRANSPORT_PERCENT;
  if (s.kind === 'armoury') return P.WOOD_TRANSPORT_PERCENT;
  switch (s.prod?.resource) {
    case R.corn: return P.CORN_TRANSPORT_PERCENT;
    case R.meat: return P.MEAT_TRANSPORT_PERCENT;
    case R.wood: return P.WOOD_TRANSPORT_PERCENT;
    case R.stone: return P.STONE_TRANSPORT_PERCENT;
    case R.gold: return P.GOLD_TRANSPORT_PERCENT;
    case R.jade: return P.JADE_TRANSPORT_PERCENT;
    default: return 0;
  }
}

/** Сколько назначенных рабов остаются внутри: q = min(⌊base·pct/100⌋, рабов), base = рабы + строители (стройка) +
 *  мастера (Building_DispatchCarriers) 📖. Числа — назначенные (+0xbe) ❓. */
function stayQuota(b: Building, ctx: SimContext): number {
  const n = b.assignedMen[C.Slave];
  const master = masterCasteOf(b);
  const base = n + (b.underConstruction ? b.assignedMen[C.Builder] : 0) + (master !== C.none ? b.assignedMen[master] : 0);
  return Math.min(Math.trunc((base * transportPercent(b, ctx)) / PERCENT), n);
}

/** Building_FindNearestSources 0x81b7390: ближайший склад с местом (+0x130) и ближайший источник каждого ресурса (+0x114):
 *  d = (Δx)² + (Δ(y + h/2))² >> 2 📖. В порте — при входе в провинцию и по требованию (у оригинала — при Place и сносе) ❓. */
export function findNearestSources(p: Province, b: Building): BuildingWork {
  const dist = (t: Building) => ((b.x - t.x) ** 2 + ((b.y + (b.h >>> 1)) - (t.y + (t.h >>> 1))) ** 2) >> 2; // число: >> 2 — деление на 4 (код)
  const ok = (t: Building) => t !== b && !t.underConstruction && !isDemolished(t);
  let store = 0, sd = Infinity;
  for (const t of p.buildings) {
    if (!ok(t) || !isStoreType(t) || t.stock.slice(0, R.jewel).reduce((s, x) => s + x, 0) === t.capacity) continue;
    const d = dist(t);
    if (d < sd) { sd = d; store = t.index; }
  }
  const sources = new Array<number>(R.count).fill(0);
  for (let r = 0; r < R.count; r++) {
    let bd = Infinity;
    for (const t of p.buildings) {
      if (!ok(t) || consumes(t, r) || !(t.stock[r] !== 0 || produces(t, r))) continue; // темп выработки > 0 ❓ — «производит»
      const d = dist(t);
      if (d < bd) { bd = d; sources[r] = t.index; }
    }
  }
  return { sources, store, cursor: 0 };
}
const bwork = (p: Province, b: Building): BuildingWork => (b.work ??= findNearestSources(p, b));

/** Building_SendCarrier 0x81b6ff0: до 8 попыток по курсору ресурса — нужное сырьё (у источника) или своя продукция (на склад);
 *  стройка — недостающий материал. Есть команда — раб выходит с картинкой res1 📖. */
function sendCarrier(p: Province, b: Building, m: Man): boolean {
  const w = bwork(p, b);
  for (let k = 0; k < TRIES; k++) {
    const r = w.cursor;
    w.cursor = (w.cursor + 1) % R.count;
    let cmd: ManWork['cmd'] = null;
    if (b.underConstruction) {
      if (b.needLeft[r] !== 0 && b.stock[r] === 0 && w.sources[r]) cmd = { target: w.sources[r], res1: RES_NONE, res2: r, stage: 0 };
    } else if (consumes(b, r) && b.stock[r] === 0) {
      if (w.sources[r]) cmd = { target: w.sources[r], res1: RES_NONE, res2: r, stage: 0 };
    } else if (produces(b, r) && w.store) cmd = { target: w.store, res1: r, res2: RES_NONE, stage: 0 };
    if (!cmd) continue;
    const mw = workOf(m);
    mw.cmd = cmd;
    m.unkB1 = SHAPE[cmd.res1];
    mw.leave = true;
    return true;
  }
  return false;
}

/** hostilesPresent провинции (cProvince::vslot43, vtbl +0xb4; флаг +0x40e7c — шаг 4 кадра, модуль боя) через шов ядра
 *  battleOps (этап 17). Нет шва (экономика без боя) — врагов нет. Этап 73 (замечание 44). */
const hostiles = (st: GameState, province: number, ctx: SimContext): boolean => !!ctx.battleOps?.(st, province)?.hostiles();

/** Building_DispatchCarriers 0x81b6d70 (кадр здания): внутри остаются первые (рабов − q) назначенных рабов, остальные
 *  идут носить 📖. При тревоге (prov vslot43 — первым делом) — ничего: новых носильщиков нет 📖 ✅ этап 73 (a-newgame, a-visits:
 *  за тревогу ни один раб не вышел носить). */
function dispatchCarriers(p: Province, b: Building, ctx: SimContext, all: () => Map<number, Man>, alarm: () => boolean): void {
  if (isDemolished(b) || alarm()) return;
  const n = b.assignedMen[C.Slave];
  let q = stayQuota(b, ctx);
  for (const idx of [...b.workers]) {
    const m = all().get(idx);
    if (!m || m.caste !== C.Slave || m.workBuilding !== b.index || workOf(m).cmd || workOf(m).leave) continue;
    if (q < n) { q++; continue; }
    sendCarrier(p, b, m);
  }
}

// ------------------------------------------------------------------ люди

function menOfProvince(p: Province): Map<number, Man> {
  const all = new Map<number, Man>();
  for (const l of p.men) {
    for (const g of l.groups) { for (const m of g.members) all.set(m.index, m); all.set(g.leader.index, g.leader); }
    for (const m of l.singles) all.set(m.index, m);
  }
  menMapStats.builds++; menMapStats.inserts += all.size;
  return all;
}
/** Этап 72 (замечание 42, скорость): счётчики словаря людей провинции — сколько раз построен и сколько в нём людей всего
 *  (страж сложности tests/perf72-guard.test.ts: на кадр — не больше одного построения на кадр зданий и одного на приход). */
const menMapStats = { builds: 0, inserts: 0, alarms: 0 };
/** …и сколько раз кадр зданий спросил тревогу (шов battleOps — пересчёт занятости сетки боя). */
export const menMapCounters = (): { builds: number; inserts: number; alarms: number } => ({ ...menMapStats });
/** Словарь людей провинции, построенный при первом обращении: внутри кадра зданий списки людей не меняются (sendCarrier
 *  пишет только живые поля человека и +0xb1), поэтому один словарь на кадр — те же люди под теми же номерами, что словарь,
 *  построенный заново на каждого работника (этап 72: было O(работники × люди) за кадр). */
function lazyMen(p: Province): () => Map<number, Man> {
  let all: Map<number, Man> | null = null;
  return () => (all ??= menOfProvince(p));
}

/** Выйти из здания (cProvince::LeaveBuilding vslot36 0x81d2ca0 в открытой провинции): место — FUN_081b4360 (предпочтение —
 *  клетка до входа: EnterBuilding пишет +0xef/+0xf3 = x, y, а x, y в здании не обнуляются); подклетка по DAT_0865a360,
 *  +0xfc = 3 «стоит», +0x100 = 0 📖. Места нет — остаётся внутри (оригинал: return 0), false. Нет карты — «можно встать» везде ❓.
 *  Зовёт и наместник (Palace_BuyGovernor → userCmd 5 «выйти», этап 34). */
export function leaveBuildingOpen(st: GameState, province: number, p: Province, m: Man, ctx: SimContext): boolean {
  const b = buildingByIndex(p, m.building);
  if (!b) { workOf(m).leave = false; m.building = 0; return true; }
  const e = leavingCell(st, province, b, m, ctx, (at, d) => ctx.battleOps?.(st, province)?.pushAside?.(at, d)); // FUN_0809c070 — шов боя
  if (!e) return false; // места нет — остаётся внутри, «выйти» — в следующий раз
  workOf(m).leave = false;
  if (removeFromSlots(b, m.index) && b.menInside > 0) b.menInside--; // FUN_081b4220: слот — дыра (этап 50, п. 16)
  const s = SUBCELL[(e.x % MX) + (e.y % MROWS) * ROW4];
  m.building = 0; m.x = e.x; m.y = e.y; m.voidPosReason = VOID_PLACED; m.unk100 = 0;
  m.unkF8 = (m.unkF8 & F8_HIGH) | ((s[1] << SUB_SHIFT) | s[0]);
  ctx.battleOps?.(st, province)?.appear?.(m); // vslot36 → cProvince::Appear: «в лесу» по клетке выхода (шов боя; этап 87, Б)
  return true;
}
/** FUN_081b4360 cBuilding::GetLeavingPos для человека `m` в постройке `b` открытой провинции (шов EconomyModule.leavingPos —
 *  его зовёт и модуль боя, cProvince::LeaveBuilding vslot36 по приказу «выйти», этап 50): матрица людей — люди провинции на
 *  карте, «можно встать» — байт клетки карты (нет карты — везде ❓); предпочтение — x, y человека (+0xef/+0xf3 = место до входа:
 *  x, y в постройке не обнуляются). Порядок мест типа поворачивается (leavingPos). Нет места — null. */
export function leavingCell(st: GameState, province: number, b: Building, m: Man, ctx: SimContext,
  push?: (at: { x: number; y: number }, dir: number) => void): { x: number; y: number } | null {
  const p = st.save.game.realm.provinces.items[province];
  const t = ctx.terrain?.(province) ?? null;
  const W = t ? t.w : NO_MAP, H = t ? t.h : NO_MAP, w3 = W * MX, h3 = H * MX;
  const flags = t ? mapFlags(t, p) : null;
  const standable = (c: { x: number; y: number }) => {
    if (!flags) return true;
    const q = manToMapCell(c.x, c.y); // тип клетки людей = байт клетки карты под ней ❓ (как core/placemen.ts)
    return q.x >= 0 && q.y >= 0 && q.y < H && q.x < W && STANDABLE[flags[W * q.y + q.x + (q.y >> 1)]] !== 0;
  };
  return leavingPos(st, b.type, b.x, b.y, { x: m.x, y: m.y }, w3, h3, standable, menCells(p, w3), push);
}
const VOID_PLACED = 3; // число: +0xfc — 3 «стоит на карте»
const NO_MAP = 0x10000; // число: без карты — матрица людей «без границ» (u16 координат)
const F8_HIGH = 0xf0, SUB_SHIFT = 2; // число: cMan +0xf8 — младшие 4 бита — подклетка (b << 2 | a) (vslot36)
/** Подклетка (a, b) по [x % 3 + (y % 6)·4] (DAT_0865a360/64, статическая инициализация cProvince.c) 📖. */
const SUBCELL: readonly (readonly [number, number])[] = [ // число: таблица DAT_0865a360
  [0, 2], [1, 1], [2, 0], [0, 0], [0, 0], [1, 2], [2, 1], [0, 0], [1, 0], [2, 2], [0, 1], [0, 0], // число: DAT_0865a360
  [1, 1], [2, 0], [0, 2], [0, 0], [2, 1], [0, 0], [1, 2], [0, 0], [2, 2], [0, 1], [1, 0], [0, 0], // число: DAT_0865a360
];

/** cProvince::EnterBuilding (vslot35 0x81d2b70): мест нет (cBuilding::vslot7 AddMan: menInside < room) — 0, и TryStep зовёт
 *  Man_GoToWork (стоит у следа, простой снова ведёт к постройке); есть — убрать с карты, +0xe9 = здание (x, y не обнуляются) 📖.
 *  Этап 50 (п. 11): до него экономика входила без мест (у оригинала вход в кадре один для всех — TryStep → vslot35 → vslot7). */
function enterBuilding(b: Building, m: Man, ctx: SimContext): void {
  workOf(m).goal = null;
  if (!addMan(b, m, ctx)) { m.doing = 0; return; } // Man_GoToWork: FUN_0809bf60(this, 0) — doing 0, цель снята
  m.building = b.index;
}

/** Дошёл до здания-цели (FUN_0809c890: следующая клетка — в следе здания) 📖. */
function arrive(st: GameState, province: number, p: Province, m: Man, b: Building, ctx: SimContext): void {
  const w = workOf(m);
  w.goal = null;
  if (m.caste === C.Slave && w.cmd && w.cmd.stage === 0 && b.index === w.cmd.target) {
    w.cmd.stage = 1; m.unkB1 = SHAPE[w.cmd.res2]; // FUN_08250cd0: не входит; TryStep → Man_GoToWork — простой, обратно
    return; //  выдаст vslot52 в кадр ворот (этап 50, п. 13 ✅ c/walk)
  }
  if (m.caste === C.Slave && b.index === m.workBuilding) { // FUN_08250d40 → Building_DispatchCarriersFor 0x81b7110
    w.cmd = null; m.unkB1 = SHAPE[RES_NONE];
    let q = stayQuota(b, ctx);
    const all = lazyMen(p); // этап 72: словарь один на приход (в цикле списки людей не меняются), а не на каждого работника
    for (const idx of b.workers) {
      const x = all().get(idx);
      if (x && x.caste === C.Slave && x.workBuilding === b.index && q < b.assignedMen[C.Slave]) q++;
    }
    // команда есть (FUN_08250d40 → 1) — TryStep → Man_GoToWork: простой, к цели пойдёт по vslot52 в кадр ворот (этап 50, п. 13 ✅
    // c/walk: 976 у 629 — кадр 17 mode 6, цель 468)
    // Building_DispatchCarriersFor 0x81b7110 начинается с prov vslot43: при тревоге команды нет — раб входит и остаётся 📖 ✅ этап 73
    if (b.assignedMen[C.Slave] <= q && !hostiles(st, province, ctx) && sendCarrier(p, b, m)) { w.leave = false; return; }
  }
  enterBuilding(b, m, ctx);
}

/** Логика простоя работника (cWorker::vslot52 0x80b3000 / cMan_Slave::vslot52 0x8250a90): выйти, идти к цели команды или
 *  к своему зданию 📖. */
function think(st: GameState, province: number, p: Province, m: Man, ctx: SimContext): void {
  const w = workOf(m);
  // cMan_Slave::vslot61 0x8251e20 (man vslot 0xfc из cProvince::vslot61 — снять с работы: Stop, «идти», «−», выход с флагом):
  // команда носильщика сброшена, картинка груза 0, к цели не идёт 📖 ✅ b39-carrier (этап 39). Снимает модуль боя (картинку —
  // сам), команду — здесь: раб с командой, но без места работы, бывает только после vslot61
  if (m.caste === C.Slave && w.cmd && !m.workBuilding) { w.cmd = null; w.goal = null; m.unkB1 = SHAPE[RES_NONE]; }
  // cMan_Slave::vslot52 0x8250a90: при тревоге (prov vslot43) — vslot61 0x8251e20: команда носильщика (+0x210 цель := 0,
  // +0x214/+0x218 := 7, стадия 0) и картинка груза (+0xb1 := 0) сброшены; дальше cWorker::vslot52 ведёт к месту работы 📖
  // ✅ этап 73 (a-newgame: носильщики с грузом в кадре тревоги и через 1–3 кадра — цель 0, картинка 0, идут к стройке). Куда
  // идёт (mode 1, цель +0x174) vslot61 не трогает: шёл — идёт дальше (у оригинала цель стирает Man_GoToWork начала боя)
  if (m.caste === C.Slave && w.cmd && hostiles(st, province, ctx)) { w.cmd = null; m.unkB1 = SHAPE[RES_NONE]; }
  if (w.leave && m.building !== 0) { leaveBuildingOpen(st, province, p, m, ctx); }
  if (m.building !== 0) {
    // cWorker::vslot52 0x80b3000: «в чужом здании — выйти» только при заданном здании работы (+0x20c ≠ 0) 📖, ✅ трасса
    // rndshim B2/B3 этапа 26 (рабочие PlaceWorkers без здания работы, укрытые cBattleAI Asylums в пирамиде, сидят там)
    if (m.workBuilding && m.building !== m.workBuilding && !(w.cmd && m.building === w.cmd.target)) leaveBuildingOpen(st, province, p, m, ctx);
    if (m.building !== 0) return;
  }
  if (w.goal) return;
  if (w.cmd) w.goal = { building: w.cmd.stage === 0 ? w.cmd.target : m.workBuilding ?? 0 };
  else if (m.workBuilding) w.goal = { building: m.workBuilding };
  if (w.goal) w.order = true; // Man_CmdToBuilding: приказ — путь заново (mode 1 status 3)
}

/** Один кадр человека (cMan::Process 0x80a0c60, часть экономики): шаг анимации, затем, когда шаг кончился, — логика и
 *  следующий шаг к цели 📖 (путь — шов moveToward ❓). */
function manFrame(st: GameState, province: number, p: Province, m: Man, ctx: SimContext): void {
  const w = workOf(m);
  w.end ??= ctx.animLength?.(m, 0) ?? 1; // число: doing 0 — стоит; нет шва — 1
  if (m.doing === DOING_WALK) {
    w.stepAcc += (E * ((m.dir & 1) ? ODD_STEP : 1) * w.speed) >> STEP_SHIFT;
    while (w.stepAcc >= STEP_FULL) { w.stepAcc -= STEP_FULL; w.frame++; }
    if (w.frame < E) return;
  } else {
    // ворота cMan::Process 0x80a0c60 (cMan.c 8749…8769) 📖, ✅ a/s3, c/walk (этап 50, п. 13): стоящий — кадр анимации +1; в простое
    // (mode 6 status 0xd — цели нет) без приказа (userCmd — здесь «выйти») логика только в кадр, где (номер + кадр) & 3 = 0,
    // или когда анимация стояния кончилась
    w.frame++;
    if (w.frame < w.end && !w.goal && !w.leave && !w.stop && ((m.index + w.frame) & GATE_MASK) !== 0) return;
  }
  w.stop = false; // Man_ProcessUserCommand: «стоп» — Man_GoToWork (простой); vslot52 до него уже выдал приказ к постройке
  standUp(m, w, ctx); // FUN_0809bf60(this, 0) в начале логики
  think(st, province, p, m, ctx);
  if (!w.goal || m.building !== 0 || m.x === NO_POS) return;
  const g = w.goal;
  const b = 'building' in g ? buildingByIndex(p, g.building) : null;
  if ('building' in g && (!b || isDemolished(b))) { w.goal = null; return; }
  const to = b ? centerOf(b) : (g as { x: number; y: number });
  const order = w.order ? { order: true as const } : {};
  w.order = false;
  const touch = b ? () => enterStep(st, p, m, b, province, ctx) : undefined; // TryStep в след цели (этап 50): после него шов отвечает STEP_WAIT
  const dir = ctx.stepToward?.(st, province, m, b ? { building: b.index, ...order } : { ...to, ...order }, touch) ?? moveToward({ x: m.x, y: m.y }, to); // шов ядра (этап 8)
  if (dir === STEP_WAIT) return;
  if (dir < 0) { if (b) arrive(st, province, p, m, b, ctx); else w.goal = null; return; }
  const [dx, dy] = DIRS[m.y & 1][dir];
  if (b && inFootprint(b, m.x + dx, m.y + dy)) { m.dir = dir; enterStep(st, p, m, b, province, ctx); return; }
  w.speed = speedOf(m, province, ctx);
  if (w.speed <= 0) { w.goal = null; return; }
  m.x += dx; m.y += dy; m.dir = dir; m.doing = DOING_WALK;
  // cProvince::Step vslot34 0x81d20c0: подклетка +0xf8 — по новой клетке (DAT_0865a360) 📖, ✅ c/walk (этап 50: 976 — 10)
  const sub = SUBCELL[(m.x % MX) + (m.y % MROWS) * ROW4];
  m.unkF8 = (m.unkF8 & F8_HIGH) | ((sub[1] << SUB_SHIFT) | sub[0]);
  w.stepAcc = STEP_START; w.frame = 0; w.end = E;
}

/** FUN_0809c890 TryStep в след целевой постройки 📖: носильщик касается / вошёл / отказ (arrive). Вошёл — TryStep 1: SetDoing(1)
 *  идёт дальше — шаг (анимация ходьбы доигрывает внутри, логика — после неё; как у модуля боя, этап 50 п. 10), true. */
function enterStep(st: GameState, p: Province, m: Man, b: Building, province: number, ctx: SimContext): boolean {
  const w = workOf(m);
  w.speed = speedOf(m, province, ctx); // Man_UpdateSpeed в начале WalkToTarget — по клетке до входа
  arrive(st, province, p, m, b, ctx);
  if (m.building === 0) return false;
  m.doing = DOING_WALK; w.stepAcc = STEP_START; w.frame = 0; w.end = E;
  return true;
}

/** Шаг идущего работника для вида (сдвиг между клетками FUN_080997e0, кадр анимации): кадр +0x120, длина E (константа
 *  выше), накопитель +0x168; живого состояния нет — null. */
export function workWalkAnim(m: Man): WalkAnim | null {
  const w = m.work;
  return w ? { frame: w.frame, endFrame: E, stepAcc: w.stepAcc } : null;
}

/** Man_GoToWork 0x80a02b0 — у оригинала «встать в простой» (mode 6, status 0xd); дальше простой работника сам ведёт его к
 *  workBuilding. В порте: сбросить цель — следующий кадр простоя выберет её заново 📖. */
export function goToWork(_st: GameState, _province: number, m: Man): void {
  if (!alive(m)) return;
  m.doing = 0; // FUN_0809bf60(this, 0): doing = 0 📖 ✅ e7-govon (12 шедших к работе — 1 → 0)
  if (m.work) { m.work.goal = null; }
}

/** Man_CmdStop(1) (userCmd 0xd с флагом) — «+» панели постройки (труба 0x1d, cVOBldMIB::Notify 0x80e1f70) 📖. */
export function stopOrder(m: Man): void { workOf(m).stop = true; }

/** Идти к клетке (FUN_080a85d0; «скучающие» наместника) — к самой клетке ❓ (поиск свободного места FUN_08151160 — этап 8). */
export function sendToCell(_st: GameState, _province: number, m: Man, cell: { x: number; y: number }): void {
  const w = workOf(m);
  if (m.building !== 0) w.leave = true;
  w.goal = { x: cell.x, y: cell.y }; w.order = true;
}

/** Работники (cWorker) списка: командиры-работники (погонщик 0x1e, хозяин ягуаров 0x1d — касты-командиры с полем +0x20c, список
 *  +0x40b98), затем одиночки (+0x40bb0) 📖; порядок списков в кадре ❓. Этап 47 (замечание 21): без командиров готовый
 *  погонщик после «+» не шёл в логово. */
const workersOf = (l: Province['men'][number]): Man[] => [...l.groups.map(g => g.leader).filter(isWorker), ...l.singles];

/** Кадр людей экономики открытой провинции: работники (cWorker) всех племён, живые и на карте или в здании 📖. */
export function workersFrame(st: GameState, province: number, ctx: SimContext): void {
  const p = st.save.game.realm.provinces.items[province];
  for (const l of p.men) for (const m of workersOf(l)) {
    if (!alive(m) || !isWorker(m) || (m.x === NO_POS && m.building === 0)) continue;
    // жрец (cWorker с этапа 76) без места работы — простой ведёт модуль боя, как до этапа 76 (✅ сцены magic-exact этапа 27
    // сходятся покадрово); у оригинала один автомат cMan::Process — шов модулей ❓ (stages/76-pyramid-priest/out/assumptions.md)
    if (!m.workBuilding && manExtraOf(m.caste) === 'priest') continue;
    if (ctx.manOrdered?.(m)) continue; // идёт по приказу (шов ядра, этап 8): его ведёт модуль боя
    manFrame(st, province, p, m, ctx);
  }
}

/** Кадр зданий (FUN_0813c1b0 → FUN_081b5ba0): носильщики (стадия шахты — frame.ts) 📖. */
export function buildingsCarriersFrame(st: GameState, province: number, ctx: SimContext): void {
  const p = st.save.game.realm.provinces.items[province];
  const all = lazyMen(p); // этап 72: один словарь людей на кадр зданий (был — на каждого работника каждой постройки)
  // этап 72: тревога — один раз на кадр зданий (при первой неснесённой постройке, как раньше первый вызов). Флаг hostilesPresent
  // пишет кадр боя (шаг 4), рассылка носильщиков его не меняет и людей не двигает, а каждый вызов шва battleOps пересчитывал
  // занятость сетки (gridFor) — 99 построек × все люди за кадр; повторные вызовы дали бы то же
  let alarm: boolean | null = null;
  const alarmOnce = () => (alarm ??= (menMapStats.alarms++, hostiles(st, province, ctx)));
  for (const b of p.buildings) dispatchCarriers(p, b, ctx, all, alarmOnce);
}

/** Вход в провинцию: живые поля людей и зданий — заново (у оригинала конструктор/ChangeToEmuMode сбрасывает команды рабов,
 *  источники ищет Place) 📖. */
export function resetWork(p: Province): void {
  for (const l of p.men) for (const m of workersOf(l)) delete m.work;
  for (const b of p.buildings) b.work = findNearestSources(p, b);
}

// ------------------------------------------------------------------ вход в провинцию: работники обратно (этап 39)

const MAX_CURSOR = 6; // число: Building_CanTakeWorker — курсор переноски 0…6 (++, > 6 → 0)
const CARRY_TRIES = 7; // число: local_19 > 7 — восемь попыток (0…7)
const MIN_ROUTE = 2; // число: FUN_081b7c40 — путь короче 2 шагов не годится
const STAGES = 2; // число: FUN_081b7c40 — стадия ⌊2·Rnd⌋ ≠ 0 → 1 (идёт обратно)

/** cBuilding::vslot7 AddMan 0x81b40d0 📖: menInside < room — в первое свободное место списка людей, menInside + 1. */
export function addMan(b: Building, m: Man, ctx: SimContext): boolean {
  if (!(b.menInside < roomOf(b.type, ctx.params))) return false;
  addToSlots(b, m.index); // первый пустой слот (этап 50, п. 16); проверки «уже в списке» у оригинала нет (0x81b40d0)
  b.menInside++;
  return true;
}

/** Расстановка при входе (FUN_081ca040, проходы работников) 📖: вернуть работника `m` в постройку работы `b`.
 *  Не раб — FUN_081b78e0: menInside + 1 < room и AddMan → внутрь (+0xe9; место x, y не меняется).
 *  Раб — Building_CanTakeWorker 0x81b7930: q = min(⌊(рабы + строители (стройка) + мастера) · pct / 100⌋, рабы) по назначенным
 *  (+0xbe), pct — BUILD_TRANSPORT_PERCENT у стройки, иначе +0xbd; при menInside + 1 < room и q + рабов внутри < рабов
 *  назначено — AddMan, внутрь. Иначе до 8 попыток: курсор переноски +0x134 (++, > 6 → 0); у постройки — нужное сырьё
 *  (vslot 0x50) без запаса — за ним к источнику (+0x114), иначе своя продукция (vslot 0x54) — на склад (+0x130); у стройки —
 *  недостающий материал; FUN_081b7c40 ставит носильщиком — true. Не вышло — AddMan (вошёл или нет) и false: ядро ставит его
 *  у постройки (FUN_081ce810), хоть он и внутри. */
export function takeWorker(s: GameState, province: number, b: Building, m: Man, cells: EnterCells, ctx: SimContext): boolean {
  const p = s.save.game.realm.provinces.items[province];
  const room = roomOf(b.type, ctx.params);
  const enter = () => { if (!addMan(b, m, ctx)) return false; m.building = b.index; return true; };
  if (m.caste !== C.Slave) return b.menInside + 1 < room && enter(); // FUN_081b78e0
  const n = b.assignedMen[C.Slave];
  const master = masterCasteOf(b);
  const base = n + (b.underConstruction ? b.assignedMen[C.Builder] : 0) + (master !== C.none ? b.assignedMen[master] : 0);
  const q = Math.min(Math.trunc((base * transportPercent(b, ctx)) / PERCENT), n);
  if (b.menInside + 1 < room) {
    const all = menOfProvince(p);
    const inside = b.workers.filter(i => all.get(i)?.caste === C.Slave).length;
    if (q + inside < n && enter()) return true;
  }
  const w = bwork(p, b);
  for (let k = 0; k <= CARRY_TRIES; k++) {
    w.cursor = w.cursor + 1 > MAX_CURSOR ? 0 : w.cursor + 1;
    const r = w.cursor;
    let ok: boolean | null = null;
    if (!b.underConstruction) {
      if (consumes(b, r) && b.stock[r] === 0) { if (w.sources[r]) ok = carrierOnRoute(s, province, b, m, w.sources[r], RES_NONE, r, cells, ctx); }
      else if (produces(b, r) && w.store) ok = carrierOnRoute(s, province, b, m, w.store, r, RES_NONE, cells, ctx);
    } else if (b.needLeft[r] !== 0 && b.stock[r] === 0 && w.sources[r]) ok = carrierOnRoute(s, province, b, m, w.sources[r], RES_NONE, r, cells, ctx);
    if (ok) return true;
  }
  enter();
  return false;
}

/** FUN_081b7c40 📖: носильщик сразу «на пути». Место выхода постройки — первое по порядку типа, где никого и можно встать
 *  (матрица расстановки); затем порядок мест перемешивается (FUN_081b0410, ГСЧ). Нет места — false. Путь TD от клетки карты
 *  места к следу цели (FUN_081522b0); короче 2 — false; шагов по нему ⌊Rnd·(длина − 1)⌋; от центра клетки — первая свободная
 *  (FUN_08151160) — место человека, +0xfc = 3; стадия ⌊2·Rnd⌋ ≠ 0 (идёт обратно с res2, иначе — к цели с res1), картинка
 *  груза (FUN_082509d0), команда раба (vslot60 0xf8). */
function carrierOnRoute(s: GameState, province: number, b: Building, m: Man, target: number, res1: number, res2: number, cells: EnterCells, ctx: SimContext): boolean {
  const p = s.save.game.realm.provinces.items[province];
  const pos = leavePositions(b.type), order = leaveOrder(s, b.type);
  let at: { x: number; y: number } | null = null;
  for (const k of order) {
    const c = leaveCell(b.x, b.y, pos[k]);
    if (cells.inMen(c.x, c.y) && cells.free(c.x, c.y)) { at = c; break; }
  }
  mixLeaveOrder(order, ctx.rng);
  const tb = buildingByIndex(p, target);
  if (!at || !tb) return false;
  const route = ctx.battleOps?.(s, province)?.bldRoute?.(manToMapCell(at.x, at.y), tb) ?? null;
  if (!route || route.length < MIN_ROUTE) return false;
  let c = manToMapCell(at.x, at.y);
  for (let i = 0, k = rndScaled(ctx.rng, route.length - 1); i < k; i++) { const d = DIRS[c.y & 1][route[i]]; c = { x: c.x + d[0], y: c.y + d[1] }; }
  const ctr = mapCellCenter(c.x, c.y);
  const f = cells.search(ctr.x, ctr.y);
  if (!f) return false;
  const sub = SUBCELL[(f.x % MX) + (f.y % MROWS) * ROW4];
  m.x = f.x; m.y = f.y; m.voidPosReason = VOID_PLACED; m.unk100 = 0;
  m.unkF8 = (m.unkF8 & F8_HIGH) | ((sub[1] << SUB_SHIFT) | sub[0]);
  const stage = rndScaled(ctx.rng, STAGES) !== 0 ? 1 : 0;
  const w = workOf(m);
  w.cmd = { target, res1, res2, stage };
  w.goal = null; w.leave = false;
  m.unkB1 = SHAPE[stage ? res2 : res1];
  return true;
}
