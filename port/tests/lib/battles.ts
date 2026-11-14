// Бои эталона в порте (этап 8, кусок Д1): запись куска В (work/8-combat/battles/<B>/rep<k>/{meta.json, trace.jsonl},
// старт — battles/<B>/start.tsg) → вход в провинцию 25 → кадры до кадра появления врагов (frameOrder: их ставила консоль
// эталона между кадрами) → враги ставятся на клетки и с полями из трассы → кадры до конца записи; покадровое сравнение.
//
// Свободный параметр — только фаза анимации стояния каждого человека на кадр появления врагов: её нет ни в трассе, ни в
// сохранении (кадр анимации не пишется), а от неё зависит, в какой кадр стоящий «думает» (раз в 4 кадра, mechanics §4.1
// п. 3). У врагов её задаёт Rnd эталона (Man_GoToWork(1) при создании консолью), у своих — переминание (Rnd) с входа:
// ГСЧ порта и эталона разные, поэтому фаза подбирается (20 значений на человека, по одному, по первому расхождению).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CASTES, loadGame, menOf, resolveModules, stepInPlace, PROVINCE_FRAME_US, type GameEvent, type GameState, type Man, type Params, type World,
} from '../../src/core/index.ts';
import { REGISTRY } from '../../src/registry.ts';
import { provinceTerrain } from '../../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../../src/view/province/index.ts';
import { createMan } from '../../src/economy/index.ts';
import { animOf, liveOf, MODE } from '../../src/combat/index.ts';
import { selapParams } from './economy-oracle.ts';
import { ctxOf } from './economy.ts';
import { provRes } from './province-frames.ts';
import { workDir } from './data.ts';

export const BATTLES = join(workDir(), '8-combat/battles');
export const HOME = 25; // число: провинция 25 — battles.py
const STAND_FRAMES = 20; // число: endFrame стояния мечника/лучника (mananim *_stand.idx); у прочих — из таблицы анимаций

export interface TMan { x: number; y: number; dir: number; mode: number; status: number; doing: number; hp: number; st: number; xp: number;
  att: number; def: number; mhp: number; mst: number; matt: number; mdef: number; tribe: number; caste: number; index?: number;
  speed: number; cooldown: number; target: number; atkTarget: number; bonus: number[]; lead: number[]; poisoned: number; building: number;
  /** Досъёмка B4x (кусок И, battles_x.py): кадр анимации +0x120/+0x121, запрос осмотра +0x19c, цель погони +0x111/+0x115,
   *  путь +0x158…+0x160 (с р8). */
  frame?: number; endFrame?: number; look?: TLook; tgtX?: number; tgtY?: number; route?: number[]; routePos?: number; routeLen?: number }
/** Запрос осмотра (cLookAroundInterface): q — в очереди, delay +0x40, ready +0x38, found +0x39, type +0x18. */
export interface TLook { q: number; type: number; delay: number; ready: number; found: number }
/** Кадр трассы; в B4x ещё очередь сервера осмотра (номера людей по порядку), цены шага 18 DAT_0865aa84 (rs) и
 *  DAT_0865aa88 (la), ГСЧ RandomServer {count, x}. */
export interface Row { f: number; men: Record<string, TMan>; queue?: (number | string)[]; rs?: number; la?: number; rng?: [number, number] }
export interface Meta { battle: string; rep: number; ok: boolean; desc: string; own: number[]; foe: number[]; frameOrder: number | null;
  frameEnd: number | null; survivors: { own: number[]; foe: number[] }; deaths: Record<string, number>; log: string[] }
export interface Rec { meta: Meta; trace: Row[]; start: string }

export function battleRecords(): Rec[] {
  if (!existsSync(BATTLES)) return [];
  const out: Rec[] = [];
  const num = (d: string) => parseInt(d.slice(1), 10);
  for (const b of readdirSync(BATTLES).filter(d => /^B\d+x?$/.test(d)).sort((a, z) => num(a) - num(z) || a.localeCompare(z))) // B4x — досъёмка B4 (кусок И)
    for (const rep of readdirSync(join(BATTLES, b)).filter(d => /^rep\d+$/.test(d)).sort((a, z) => +a.slice(3) - +z.slice(3))) {
      const d = join(BATTLES, b, rep);
      if (!existsSync(join(d, 'meta.json')) || !existsSync(join(d, 'trace.jsonl'))) continue;
      const meta = JSON.parse(readFileSync(join(d, 'meta.json'), 'utf8')) as Meta;
      if (!meta.ok || meta.frameOrder == null) continue;
      out.push({ meta, trace: readFileSync(join(d, 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as Row), start: join(BATTLES, b, 'start.tsg') });
    }
  return out;
}

export interface Sim { s: GameState; world: World; P: Params; mods: ReturnType<typeof resolveModules>; events: GameEvent[]; men: Map<number, Man>;
  rec: Rec; pending: { id: number; f: number }[];
  /** Фазы стояния людей, которые появятся позже (вторая и следующие группы консоли): ставятся при создании. */
  late?: Map<number, number> }

/** Враги, появившиеся у эталона в этот кадр (консоль — после шага 4 кадра): человек касты и племени из трассы, клетка,
 *  направление, характеристики, опыт, бонусы — из трассы. */
export function spawnDue(sim: Sim): void {
  const s = sim.s, f = s.screen.kind === 'province' ? s.screen.frames : 0;
  const p = s.save.game.realm.provinces.items[HOME];
  for (const x of sim.pending) {
    if (x.f !== f) continue;
    const t = sim.rec.trace.find(r => r.f === f)!.men[String(x.id)];
    const m = createMan(s, p, t.caste, t.tribe, 3, ctxOf(s, sim.P)); // число: причина 3 — стоит
    m.index = x.id;
    Object.assign(m, { x: t.x, y: t.y, dir: t.dir, xp: t.xp, cur: [t.hp, t.st, t.att, t.def], max: [t.mhp, t.mst, t.matt, t.mdef],
      bonus: [...t.bonus], leadPct: [...t.lead] });
    // Man_GoToWork(1) при создании консолью (mechanics §4.2): «надо охранять» (FUN_080a0400: боец и в провинции враги —
    // hostilesPresent) → Guard на месте (FUN_080aa450), иначе Rest. Первая группа ставится до появления врагов (Rest),
    // следующие — в идущий бой (Guard сразу, ✅ трасса B4: mode 7 в кадре появления).
    if (p.combat?.battle?.hostiles) {
      const lv = liveOf(m);
      lv.rt.mode = MODE.guard; lv.rt.status = 0xd; lv.rt.guardFlag = 0; lv.rt.shooter = 0; // число: 0xd — стоит
      lv.mv.guardX = m.x; lv.mv.guardY = m.y; lv.mv.findRouteCounter = 0; lv.mv.destX = -1; lv.mv.destY = -1; lv.mv.destBuilding = 0; // FUN_0809c5e0: цели нет
    }
    const k = sim.late?.get(x.id);
    if (k !== undefined && k >= 0) setPhase(m, k);
    sim.men.set(m.index, m);
  }
}

/** Порт до кадра появления врагов включительно (кадр f порта = кадр f эталона: вход — кадр 1). */
export async function simToSpawn(rec: Rec): Promise<Sim> {
  const s: GameState = loadGame(new Uint8Array(readFileSync(rec.start)));
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, HOME).province));
  const world: World = { terrain: i => provinceTerrain(res, s.save.game.realm.provinces.items[i]) };
  const mods = resolveModules({ economy: 'original', combat: 'original' }, REGISTRY);
  const P = selapParams();
  const events: GameEvent[] = [];
  events.push(...stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, P, world));
  const at = (id: number) => rec.trace.find(r => r.men[String(id)])!.f; // консоль ставит врагов группами — в разные кадры
  const first = Math.min(...rec.meta.foe.map(at));
  const sim: Sim = { s, world, P, mods, events, men: new Map(), rec,
    pending: rec.meta.foe.map(id => ({ id, f: at(id) })).filter(x => rec.trace.find(r => r.f === x.f)!.men[String(x.id)].hp > 0) };
  while ((s.screen.kind === 'province' ? s.screen.frames : 0) < first) events.push(...stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, mods, P, world));
  spawnDue(sim);
  const row = rec.trace.find(r => r.f === first)!;
  for (const l of s.save.game.realm.provinces.items[HOME].men) for (const m of menOf(l)) sim.men.set(m.index, m);
  for (const id of rec.meta.own) { const m = sim.men.get(id), t = row.men[String(id)]; if (m && t) m.dir = t.dir; } // переминание эталона крутит (Rnd)
  return sim;
}

/** Копия состояния (подбор фаз гоняет бой много раз с кадра появления врагов). */
export function cloneSim(sim: Sim): Sim {
  const s = structuredClone(sim.s);
  const men = new Map<number, Man>();
  for (const l of s.save.game.realm.provinces.items[HOME].men) for (const m of menOf(l)) men.set(m.index, m);
  return { ...sim, s, events: [], men };
}

const FIT_KEYS: readonly Key[] = ['x', 'y', 'dir', 'status', 'doing', 'hp'];
/** Кадры первого расхождения каждого человека (до `until`) при фазах `ph` (−1 — как в порте). */
export function firstDiffs(base: Sim, rec: Rec, ids: number[], ph: number[], until: number): number[] {
  const sim = cloneSim(base);
  sim.late = new Map(base.late);
  ids.forEach((id, i) => { const m = sim.men.get(id); if (!m) sim.late!.set(id, ph[i]); else if (ph[i] >= 0) setPhase(m, ph[i]); });
  const byF = new Map(rec.trace.map(r => [r.f, r]));
  const out = ids.map(() => until);
  let open = ids.length;
  while (frameOf(sim) < until && open) {
    step(sim);
    const row = byF.get(frameOf(sim));
    if (!row) continue;
    ids.forEach((id, i) => {
      const t = row.men[String(id)], m = sim.men.get(id);
      if (out[i] === until && t && m && diff(m, t, FIT_KEYS).length) { out[i] = frameOf(sim); open--; }
    });
  }
  return out;
}
export const firstDiff = (base: Sim, rec: Rec, ids: number[], ph: number[], until: number): number => Math.min(...firstDiffs(base, rec, ids, ph, until));
const score = (v: number[]): number => v.reduce((a, b) => a + b, 0);
/** Кадры логики стоящего с фазой k с кадра `from` (cMan::Process: кадр < endFrame и (index + кадр) & 3 ≠ 0 — логики нет;
 *  кадр = endFrame — логика и кадр := 0). */
function ticks(index: number, n: number, k: number, from: number, until: number): Set<number> {
  const out = new Set<number>();
  let fr = k;
  for (let f = from + 1; f <= until; f++) {
    fr++;
    if (fr >= n || ((index + fr) & 3) === 0) { out.add(f); if (fr >= n) fr = 0; }
  }
  return out;
}
/** endFrame стояния касты (mananim, anims.gen.ts). */
export const standN = (caste: number): number => animOf({ caste, casteField: caste, unkB1: 0 } as Man, 0)?.n ?? STAND_FRAMES;
/** Фазы, при которых первый в трассе кадр смены status стоящего (13 → иное, после появления врагов; у позже появившихся —
 *  после их появления) — кадр логики. */
export function phaseCandidates(rec: Rec, id: number): number[] {
  const first = Math.min(...rec.meta.foe.map(i => rec.trace.find(r => r.men[String(i)])!.f));
  const F = Math.max(first, rec.trace.find(r => r.men[String(id)])!.f);
  const i = rec.trace.findIndex(r => r.f > F + 1 && r.men[String(id)] && r.men[String(id)].status !== 0xd); // число: 0xd — стоит
  const caste = rec.trace.find(r => r.men[String(id)])!.men[String(id)].caste, n = standN(caste);
  const all = Array.from({ length: n }, (_, k) => k);
  if (i < 0) return all;
  const T = rec.trace[i].f, lo = rec.trace[i - 1].f + 1; // пропущенные кадры трассы: смена могла быть в любом из (lo…T)
  return all.filter(k => { const t = ticks(id, n, k, F, T); for (let f = lo; f <= T; f++) if (t.has(f)) return true; return false; });
}

/** Подбор фаз по одному человеку (порядок own, foe): варианты — phaseCandidates; лучший — позже всех расходится
 *  (сумма кадров первого расхождения по людям). */
export function fitPhases(base: Sim, rec: Rec, ids: number[], until: number): { ids: number[]; ph: number[]; at: number } {
  // ранние (на кадр появления первой группы врагов) — по окну до `until`
  const out = fitAll(base, rec, ids.filter(id => base.men.has(id)), until);
  // позже появившиеся (вторая и следующие группы консоли, Man_GoToWork(1) — свой случайный кадр): по группам, окно той же
  // длины от кадра появления группы; фазы ранних уже стоят
  const at = (id: number) => rec.trace.find(r => r.men[String(id)])!.f;
  const ph0 = new Map(out.ids.map((id, i) => [id, out.ph[i]] as const));
  base.late = new Map();
  const groups = [...new Set(ids.filter(id => !base.men.has(id)).map(at))].sort((a, b) => a - b);
  for (const G of groups) {
    const gids = ids.filter(id => !base.men.has(id) && at(id) === G);
    const u = Math.min(rec.trace.at(-1)!.f - 1, G + (until - rec.meta.frameOrder!)); // число: последний кадр записи не сравнивается
    if (u <= G) break;
    const sub = withPhases(base, ph0);
    const r = fitAll(sub, rec, gids, u);
    r.ids.forEach((id, i) => base.late!.set(id, r.ph[i]));
  }
  return out;
}
/** Копия с выставленными фазами ранних (для подбора поздних групп). */
function withPhases(base: Sim, ph: Map<number, number>): Sim {
  const sim = cloneSim(base);
  sim.late = new Map(base.late);
  for (const [id, k] of ph) { const m = sim.men.get(id); if (m && k >= 0) setPhase(m, k); }
  return sim;
}
function fitAll(base: Sim, rec: Rec, ids: number[], until: number): { ids: number[]; ph: number[]; at: number } {
  const cand = ids.map(id => phaseCandidates(rec, id));
  const ph = cand.map(c => c[0] ?? -1);
  let best = score(firstDiffs(base, rec, ids, ph, until));
  const full = until * ids.length;
  for (let pass = 0; pass < 2 && best < full; pass++) // число: два прохода
    for (let i = 0; i < ids.length && best < full; i++) {
      if (cand[i].length < 2) continue;
      for (const k of cand[i]) {
        const t = [...ph]; t[i] = k;
        const r = score(firstDiffs(base, rec, ids, t, until));
        if (r > best) { best = r; ph[i] = k; }
      }
    }
  // яд (раз в 10 кадров общего счётчика игры): сдвиг счётчика — тоже неизвестен (в .tsg нет) — подбор 0…9, если кто-то отравлен
  if (rec.trace.some(r => Object.values(r.men).some(m => m.poisoned))) {
    const pc = base.s.save.game.realm.provinces.items[HOME].combat!;
    let bestV = 0, bestS = -1;
    for (let v = 0; v < 10; v++) { pc.vmBase = v; const r = score(firstDiffs(base, rec, ids, ph, until)); if (r > bestS) { bestS = r; bestV = v; } } // число: период яда
    pc.vmBase = bestV;
  }
  return { ids, ph, at: firstDiff(base, rec, ids, ph, until) };
}

/** Запись с кадром анимации (B4x): фазы стояния — из трассы, без подбора: у ранних — кадр анимации в кадре появления
 *  первой группы врагов, у поздних — в кадре своего появления (base.late). */
export const hasAnim = (rec: Rec): boolean => rec.trace.some(r => Object.values(r.men).some(t => t.frame !== undefined));
export function recordPhases(base: Sim, rec: Rec, ids: number[]): { ids: number[]; ph: number[] } {
  const f0 = frameOf(base), row0 = rec.trace.find(r => r.f === f0)!;
  const firstRow = (id: number) => rec.trace.find(r => r.men[String(id)])!;
  const early = ids.filter(id => base.men.has(id));
  base.late = new Map(ids.filter(id => !base.men.has(id)).map(id => [id, firstRow(id).men[String(id)].frame ?? -1]));
  return { ids: early, ph: early.map(id => row0.men[String(id)]?.frame ?? -1) };
}

/** Фаза анимации стояния человека: кадр (0…endFrame−1). */
export function setPhase(m: Man, k: number): void {
  const mv = liveOf(m).mv;
  mv.endFrame = standN(m.caste); mv.frame = k % mv.endFrame;
  m.doing = 0;
}

/** Кадр капитуляции записи — первая смена племени человека в трассе (null — не было). */
export function surrenderAt(rec: Rec): number | null {
  const first = new Map<string, number>();
  for (const r of rec.trace) for (const [id, t] of Object.entries(r.men)) {
    if (!first.has(id)) first.set(id, t.tribe);
    else if (first.get(id) !== t.tribe) return r.f;
  }
  return null;
}
const surrenders = new WeakMap<Rec, number | null>();
/** Счётчик капитуляции DAT_084ca13d (байт, общий на игру): у эталона момент проверки задаёт ГСЧ (trunc(20 + 31·Rnd)), поэтому
 *  в записи с капитуляцией порт проверяет ровно в её кадре (счётчик 1 перед ним), а до того — не проверяет (2); в записи без
 *  капитуляции порт не проверяет вовсе (иначе его ГСЧ назначит проверку в кадр, где у эталона её не было: B1 р3 — враг с HP 10
 *  сдавался в кадре 253, у эталона погиб в 254). */
function forceSurrender(sim: Sim): void {
  if (!surrenders.has(sim.rec)) surrenders.set(sim.rec, surrenderAt(sim.rec));
  const at = surrenders.get(sim.rec);
  if (sim.s.screen.kind !== 'province') return;
  if (at == null) { (sim.s.save.game.realm.combat ??= {}).surrender = 2; return; } // число: 2 — проверки в следующем кадре нет
  if (sim.s.screen.frames >= at) return;
  (sim.s.save.game.realm.combat ??= {}).surrender = sim.s.screen.frames + 1 === at ? 1 : 2; // число: 1 — проверка в следующем кадре
}
export const step = (sim: Sim): void => { forceSurrender(sim); sim.events.push(...stepInPlace(sim.s, { dtUs: PROVINCE_FRAME_US }, sim.mods, sim.P, sim.world)); spawnDue(sim); };
/** Кадр провинции; после выхода в Realm (конец боя: флаг +0x40aad) — «бесконечность», чтобы циклы до кадра закончились. */
export const frameOf = (sim: Sim): number => (sim.s.screen.kind === 'province' ? sim.s.screen.frames : Number.POSITIVE_INFINITY);
export const casteName = (c: number): string => CASTES[c] ?? String(c);

const KEYS = ['x', 'y', 'dir', 'mode', 'status', 'doing', 'hp', 'st', 'xp'] as const;
export type Key = (typeof KEYS)[number];
export function portMan(m: Man): Record<Key, number> {
  const lv = m.combat;
  return { x: m.x, y: m.y, dir: m.dir, mode: lv?.rt.mode ?? 6, status: lv?.rt.status ?? 0xd, doing: m.doing, hp: m.cur[0], st: m.cur[1], xp: m.xp };
}
/** Отличия человека в кадре (ключи). */
export function diff(m: Man, t: TMan, keys: readonly Key[] = KEYS): Key[] {
  const p = portMan(m);
  return keys.filter(k => p[k] !== (t as unknown as Record<Key, number>)[k]);
}
export { KEYS };
