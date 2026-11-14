// Запись эталона «сдача игрока → захват дворца» (этап 8, кусок В2: stages/8-combat/src/capture2.py surrender) в порте.
// Запись: work/8-combat/capture/surrender/rep<k>/{meta.json, trace.jsonl (люди по кадрам), blds.jsonl (племя 20 зданий и
// флаги провинции по кадрам)}. Эталон: новая партия Prophecy → провинция 25 (кадр входа — 1, счётчик 0x84ca135) →
// консоль `killtribe 0` (все люди игрока погибли; от убитых остались два cMitemObj) → раб игрока → враг-мечник (кадр 514/515)
// → разведчик игрока (549/550) → мечник игрока (753/757) → рамка вокруг разведчика и мечника → правый клик по дворцу (№477).
//
// Порт: новая партия (init.dat) → вход в провинцию 25 → люди провинции убираются (`killtribe 0`: консоль эталона — подмостки,
// в порте её нет) → люди из трассы ставятся в кадр первого появления в трассе (каста, племя, клетка, HP/ST, номер —
// как spawnDue боёв) → в кадр приказа эталона (первый кадр с mode 1 у выделенных) — приказ manToBuilding(477) обоим в
// порядке списка (разведчик создан раньше) → кадры. Свободный параметр — направление (dir) разведчика и мечника: в трассе
// записи В2 его нет (поля FIELDS capture2.py), у эталона его задаёт Rnd конструктора (cMan::cMan) ❓, а от него зависит
// поворот перед первым шагом — подбирается (8 × 8) по клеткам до захвата. Второй свободный параметр — фаза анимации стояния
// врага (как в боях, tests/lib/battles.ts: у эталона её задаёт Rnd в Man_GoToWork(1) консоли): от неё зависит, в какой
// кадр стоящий «думает» (раз в 4 кадра) — смена Guard ↔ Rest при появлении/исчезновении людей игрока и первый шаг к ним;
// подбирается по первому расхождению врага до приказа.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  menOf, newGame, resolveModules, stepInPlace, PROVINCE_FRAME_US, type Command, type GameEvent, type GameState, type Man, type Params, type World,
} from '../../src/core/index.ts';
import { REGISTRY } from '../../src/registry.ts';
import { provinceTerrain } from '../../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../../src/view/province/index.ts';
import { createMan } from '../../src/economy/index.ts';
import { goToWork, gridFor, liveOf, moveCtx, provLive } from '../../src/combat/index.ts';
import { selapParams } from './economy-oracle.ts';
import { setPhase, standN } from './battles.ts';
import { ctxOf } from './economy.ts';
import { provRes } from './province-frames.ts';
import { gameFile, workDir } from './data.ts';

export const SURRENDER = join(workDir(), '8-combat/capture/surrender');
export const HOME = 25; // число: провинция 25 — capture2.py
export const PALACE = 477; // число: дворец провинции 25 (meta.buildings: «Palace» (42,67) 6×6)

export interface CMan { x: number; y: number; mode: number; status: number; doing: number; hp: number; st: number; mhp: number; xp: number;
  tribe: number; caste: number; building: number; target: number; atkTarget: number }
export interface CRow { f: number; men: Record<string, CMan> }
export interface BRow { f: number; tribe: Record<string, number>; prov: { owner: number; battleSituation: number; battleEnding: number;
  battleStatFrames: number; hostilesPresent: number } }
export interface CMeta { rep: number; ok: boolean; foe: number[]; spy: number[]; own: number[]; slave: number[]; tribesAfterSurrender: Record<string, number>;
  tribesAfterCapture: Record<string, number>; frameOrderClick: number; frameOrderClickAfter: number }
export interface CRec { meta: CMeta; trace: CRow[]; blds: BRow[]; byF: Map<number, CRow>; bldF: Map<number, BRow>;
  /** Кадр приказа: первый кадр после клика, где у выделенных mode 1 (Move) — приказ принят. */
  order: number;
  /** Выделенные рамкой (разведчик и мечник) в порядке списка племени. */
  sel: number[];
  /** Кадр захвата: первая строка blds.jsonl после приказа с дворцом племени 0. */
  capture: number;
  /** Кадр сдачи игрока: первая строка blds.jsonl, где здания уже племени 1. */
  surrender: number }

const read = <T>(p: string): T[] => readFileSync(p, 'utf8').trim().split('\n').map(l => JSON.parse(l) as T);

export function surrenderRecords(): CRec[] {
  if (!existsSync(SURRENDER)) return [];
  const out: CRec[] = [];
  for (const rep of readdirSync(SURRENDER).filter(d => /^rep\d+$/.test(d)).sort()) {
    const d = join(SURRENDER, rep);
    if (!['meta.json', 'trace.jsonl', 'blds.jsonl'].every(f => existsSync(join(d, f)))) continue;
    const meta = JSON.parse(readFileSync(join(d, 'meta.json'), 'utf8')) as CMeta;
    if (!meta.ok) continue;
    const trace = read<CRow>(join(d, 'trace.jsonl')), blds = read<BRow>(join(d, 'blds.jsonl'));
    const sel = [...meta.spy, ...meta.own];
    const order = trace.find(r => r.f >= meta.frameOrderClick && sel.every(i => r.men[String(i)]?.mode === 1))!.f; // число: mode 1 — Move
    const capture = blds.find(r => r.f >= order && r.tribe[String(PALACE)] === 0)!.f;
    const surrender = blds.find(r => r.tribe[String(PALACE)] === 1)!.f;
    out.push({ meta, trace, blds, byF: new Map(trace.map(r => [r.f, r])), bldF: new Map(blds.map(r => [r.f, r])), order, sel, capture, surrender });
  }
  return out;
}

export interface CSim { s: GameState; world: World; P: Params; mods: ReturnType<typeof resolveModules>; events: GameEvent[]; rec: CRec;
  men: Map<number, Man>; spawned: Set<number>;
  /** Фаза анимации стояния, которую получает человек при появлении (номер → кадр 0…endFrame−1); нет — Rnd порта. */
  phases: Map<number, number> }

export const frameOf = (sim: CSim): number => (sim.s.screen.kind === 'province' ? sim.s.screen.frames : Number.POSITIVE_INFINITY);
const prov = (sim: CSim) => sim.s.save.game.realm.provinces.items[HOME];

/** Люди, впервые появившиеся в трассе в этот кадр: каста, племя, клетка, HP/ST/максимум HP, опыт, номер — из трассы. */
function spawnDue(sim: CSim): void {
  const row = sim.rec.byF.get(frameOf(sim));
  if (!row) return;
  const p = prov(sim), fresh: Man[] = [];
  for (const [id, t] of Object.entries(row.men)) {
    const n = Number(id);
    if (sim.spawned.has(n)) continue;
    sim.spawned.add(n);
    const m = createMan(sim.s, p, t.caste, t.tribe, 3, ctxOf(sim.s, sim.P)); // число: причина 3 — стоит
    m.index = n;
    m.x = t.x; m.y = t.y;
    m.cur[0] = t.hp; m.cur[1] = t.st; m.max[0] = t.mhp; m.xp = t.xp;
    if (m.mitem) m.mitem.item = null; // cMitemObj — препятствие; предмет в трассе не пишется
    else fresh.push(m);
    sim.men.set(n, m);
  }
  if (!fresh.length) return;
  // консоль `man …` ставит человека и зовёт Man_GoToWork(1) 📖 (как у врагов боёв, tests/lib/battles.ts): при врагах в
  // провинции боец встаёт в Guard (mode 7 — ✅ мечник №285 в кадре появления), иначе Rest (6 — ✅ разведчик №284)
  const c = moveCtx(sim.s, HOME, gridFor(sim.s, HOME, sim.world.terrain)!, { ...ctxOf(sim.s, sim.P), terrain: sim.world.terrain, dispatch: () => {} });
  for (const m of fresh) {
    goToWork(c, m, true);
    const k = sim.phases.get(m.index);
    if (k !== undefined) setPhase(m, k);
  }
}

/** Порт до кадра `until` (по умолчанию — кадр перед приказом): вход, `killtribe 0`, люди трассы в свои кадры. */
export async function simTo(rec: CRec, until = rec.order - 1): Promise<CSim> {
  const s: GameState = newGame(gameFile('data/campaign/init.dat'));
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, HOME).province));
  const world: World = { terrain: i => provinceTerrain(res, s.save.game.realm.provinces.items[i]) };
  const mods = resolveModules({ economy: 'original', combat: 'original' }, REGISTRY);
  const P = selapParams();
  const sim: CSim = { s, world, P, mods, events: [], rec, men: new Map(), spawned: new Set(), phases: new Map() };
  sim.events.push(...stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, P, world));
  for (const l of prov(sim).men) if (l) { l.groups = []; l.singles = []; } // консоль эталона: killtribe 0 (подмостки)
  while (frameOf(sim) < until) step(sim);
  return sim;
}

export function step(sim: CSim, commands: Command[] = []): void {
  sim.events.push(...stepInPlace(sim.s, { dtUs: PROVINCE_FRAME_US, commands }, sim.mods, sim.P, sim.world));
  spawnDue(sim);
}

/** Копия (подбор направлений гоняет отрезок «приказ → захват» много раз). */
export function cloneSim(sim: CSim): CSim {
  const s = structuredClone(sim.s);
  const men = new Map<number, Man>();
  for (const l of s.save.game.realm.provinces.items[HOME].men) if (l) for (const m of menOf(l)) men.set(m.index, m);
  return { ...sim, s, events: [], men, spawned: new Set(sim.spawned), phases: new Map(sim.phases) };
}

export const palaceTribe = (sim: CSim): number => prov(sim).buildings.find(b => b.index === PALACE)!.tribe;
export const tribes = (sim: CSim): Record<string, number> => Object.fromEntries(prov(sim).buildings.map(b => [String(b.index), b.tribe]));
/** Флаги боя провинции (battleSituation, battleStatFrames, hostilesPresent — mechanics.md §6.8). */
export const battle = (sim: CSim) => provLive(prov(sim)).battle;
export const modeOf = (m: Man): number => liveOf(m).rt.mode;

/** Приказ эталона: правый клик по дворцу при выделенных разведчике и мечнике. */
export const orderCmd = (rec: CRec): Command => ({ type: 'manToBuilding', tribe: 0, province: HOME, men: rec.sel, building: PALACE });

export interface Run { capture: number | null; cells: Record<number, [number, number, number][]> }
/** Отрезок «приказ → захват (+ `after` кадров)» с направлениями `dirs` выделенных; клетки по кадрам (смены клетки). */
export function runOrder(base: CSim, dirs: number[] | null, after = 0, limit = 300): Run & { sim: CSim } {
  const sim = cloneSim(base);
  const rec = sim.rec;
  if (dirs) rec.sel.forEach((id, i) => { sim.men.get(id)!.dir = dirs[i]; });
  const cells: Record<number, [number, number, number][]> = {};
  for (const id of rec.sel) { const m = sim.men.get(id)!; cells[id] = [[frameOf(sim), m.x, m.y]]; }
  step(sim, [orderCmd(rec)]);
  let capture: number | null = null;
  while (frameOf(sim) < rec.order + limit) {
    for (const id of rec.sel) {
      const m = sim.men.get(id)!, c = cells[id], l = c[c.length - 1];
      if (l[1] !== m.x || l[2] !== m.y) c.push([frameOf(sim), m.x, m.y]);
    }
    if (capture == null && palaceTribe(sim) === 0) capture = frameOf(sim);
    if (capture != null && frameOf(sim) >= capture + after) break;
    step(sim);
  }
  return { capture, cells, sim };
}

/** Клетки выделенного в трассе с кадра перед приказом до `until`. */
export function traceCells(rec: CRec, id: number, until: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const r of rec.trace) {
    if (r.f < rec.order - 1 || r.f > until) continue;
    const t = r.men[String(id)];
    if (!t) continue;
    const l = out[out.length - 1];
    if (!l || l[1] !== t.x || l[2] !== t.y) out.push([r.f, t.x, t.y]);
  }
  return out;
}

const DIRS = 8; // число: направлений
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** Подбор направлений выделенных (8 × 8): клетки обоих с кадрами до захвата эталона = трассе, иначе — ближе всех по кадру
 *  захвата. Возвращает все направления с полным совпадением (первое — выбранное). */
export function fitDirs(base: CSim): { dirs: number[]; exact: number[][]; run: Run & { sim: CSim } } {
  const rec = base.rec, exact: number[][] = [];
  let best: { dirs: number[]; run: Run & { sim: CSim }; d: number } | null = null;
  for (let a = 0; a < DIRS; a++) for (let b = 0; b < DIRS; b++) {
    const run = runOrder(base, [a, b]);
    const ok = run.capture === rec.capture && rec.sel.every(id => same(run.cells[id], traceCells(rec, id, rec.capture)));
    if (ok) exact.push([a, b]);
    const d = ok ? -1 : Math.abs((run.capture ?? 1e9) - rec.capture);
    if (!best || d < best.d) best = { dirs: [a, b], run, d };
  }
  return { dirs: best!.dirs, exact, run: best!.run };
}

export type CKey = 'x' | 'y' | 'mode' | 'status' | 'doing' | 'tribe' | 'hp' | 'building';
export const CKEYS: readonly CKey[] = ['x', 'y', 'mode', 'status', 'doing', 'tribe', 'hp', 'building'];
export function portC(m: Man): Record<CKey, number> {
  return { x: m.x, y: m.y, mode: liveOf(m).rt.mode, status: liveOf(m).rt.status, doing: m.doing, tribe: m.tribe, hp: m.cur[0], building: m.building };
}
/** Отличия человека от трассы (ключи). */
export const cdiff = (m: Man, t: CMan, keys: readonly CKey[] = CKEYS): CKey[] => {
  const p = portC(m);
  return keys.filter(k => p[k] !== t[k]);
};

const FOE_KEYS: readonly CKey[] = ['x', 'y', 'mode', 'status', 'doing'];
/** Первый кадр расхождения человека `id` (ключи FOE_KEYS) на отрезке до `until`; `until` — расхождения нет. */
function firstDiffOf(start: CSim, id: number, until: number): number {
  const sim = cloneSim(start);
  while (frameOf(sim) < until) {
    step(sim);
    const t = sim.rec.byF.get(frameOf(sim))?.men[String(id)], m = sim.men.get(id);
    if (t && m && cdiff(m, t, FOE_KEYS).length) return frameOf(sim);
  }
  return until;
}

export interface Prepared {
  /** Порт в первом кадре трассы (люди трассы этого кадра стоят). */
  start: CSim;
  /** Порт в кадре перед приказом (направление врага — подобранное). */
  base: CSim;
  /** Фаза стояния врага: выбранная и все, при которых враг до приказа идёт как в трассе. */
  phase: number; phaseExact: number[];
  /** Направления выделенных (порядок rec.sel) и все пары с полным совпадением клеток до захвата. */
  dirs: number[]; exact: number[][];
  /** Направление врага на кадр приказа и первый кадр его расхождения по каждому из 8 (до конца трассы). */
  foeDir: number; foeFirst: number[];
  /** Направления на кадр перед приказом: номер → dir (выделенные и враг). */
  dirMap: Map<number, number>;
  run: Run & { sim: CSim };
}
const prepared = new Map<CRec, Promise<Prepared>>();
/** Подготовка записи (кэш на прогон файла): старт, фаза врага, кадр перед приказом, направления выделенных и врага. */
export function prepare(rec: CRec): Promise<Prepared> {
  let p = prepared.get(rec);
  if (!p) { p = doPrepare(rec); prepared.set(rec, p); }
  return p;
}
async function doPrepare(rec: CRec): Promise<Prepared> {
  const start = await simTo(rec, rec.trace[0].f);
  const foe = rec.meta.foe[0];
  const at = rec.trace.find(r => r.men[String(foe)])!.f;
  const pre = cloneSim(start);
  while (frameOf(pre) < at - 1) step(pre);
  const caste = rec.byF.get(at)!.men[String(foe)].caste;
  let phase = 0, best = -1;
  const phaseExact: number[] = [];
  for (let k = 0; k < standN(caste); k++) {
    pre.phases.set(foe, k);
    const d = firstDiffOf(pre, foe, rec.order - 1);
    if (d === rec.order - 1) phaseExact.push(k);
    if (d > best) { best = d; phase = k; }
  }
  start.phases.set(foe, phase);
  const base = cloneSim(start);
  while (frameOf(base) < rec.order - 1) step(base);
  const { dirs, exact } = fitDirs(base);
  // направление врага: он стоит до приказа, а после замечает людей игрока и идёт навстречу (поворот перед первым шагом)
  const end = rec.trace.at(-1)!.f, foeFirst: number[] = [];
  let foeDir = 0;
  for (let d = 0; d < DIRS; d++) {
    const b = cloneSim(base);
    b.men.get(foe)!.dir = d;
    rec.sel.forEach((id, i) => { b.men.get(id)!.dir = dirs[i]; });
    step(b, [orderCmd(rec)]);
    foeFirst.push(firstDiffOf(b, foe, end));
    if (foeFirst[d] > foeFirst[foeDir]) foeDir = d;
  }
  base.men.get(foe)!.dir = foeDir;
  const dirMap = new Map<number, number>([...rec.sel.map((id, i) => [id, dirs[i]] as [number, number]), [foe, foeDir]]);
  const run = runOrder(base, dirs);
  return { start, base, phase, phaseExact, dirs, exact, foeDir, foeFirst, dirMap, run };
}
