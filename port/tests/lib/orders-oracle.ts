// Записи эталона «атака по приказу и бег» (этап 8, кусок В2: stages/8-combat/src/orders.py) в порте.
// Запись: work/8-combat/orders/A<n>/rep<k>/{meta.json, trace.jsonl}; старт — battles/B1/start.tsg (свой мечник №280 в
// (118,240)). Эталон: Load → провинция 25 (кадр входа 1) → консолью враг-мечник племени 1 вне радиуса охраны → правый
// клик по клетке ног врага (meta.frameOrder — первый кадр с mode 4 у своего) → запись до гибели одного.
//
// Порт — как бои (tests/lib/battles.ts: старт, вход, враг ставится в кадр первого появления в трассе с полями из трассы,
// капитуляция в записи без неё не проверяется) + приказ manAttack(280 → враг) в кадр приказа эталона. Свободный
// параметр боёв — фаза анимации стояния — здесь не подбирается: со стоянием «как в порте» обе записи сходятся (проверено
// подбором по одному (20 фаз на человека, два прохода): лучше варианта «как в порте» нет), runO принимает её только для исследования.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROVINCE_FRAME_US, stepInPlace, type Command } from '../../src/core/index.ts';
import { liveOf } from '../../src/combat/index.ts';
import { cloneSim, setPhase, simToSpawn, step, frameOf, type Meta, type Rec, type Sim, type TMan } from './battles.ts';
import { workDir } from './data.ts';

export const ORDERS = join(workDir(), '8-combat/orders');
const HOME = 25; // число: провинция 25 — orders.py

/** Поля трассы orders.py (FIELDS): без бонусов, процентов командира и максимумов ATT/DEF — их у бойцов без предметов нет. */
export interface OMan { x: number; y: number; dir: number; mode: number; status: number; doing: number; hp: number; st: number; att: number;
  def: number; mhp: number; mst: number; xp: number; tribe: number; caste: number; speed: number; run: number; atkTarget: number; target: number;
  cooldown: number; routePos: number; routeLen: number }
export interface OMeta { setup: string; rep: number; ok: boolean; desc: string; own: number; foe: number[]; frameOrder: number; frameFirstHit: number;
  hits: [number, number, number, number][]; runFrames: [number, number, number]; missing: number }
export interface ORec { meta: OMeta; rec: Rec; trace: { f: number; men: Record<string, OMan> }[] }

export function orderRecords(): ORec[] {
  if (!existsSync(ORDERS)) return [];
  const out: ORec[] = [];
  for (const a of readdirSync(ORDERS).filter(d => /^A\d+$/.test(d)).sort())
    for (const rep of readdirSync(join(ORDERS, a)).filter(d => /^rep\d+$/.test(d)).sort()) {
      const d = join(ORDERS, a, rep);
      if (!existsSync(join(d, 'meta.json')) || !existsSync(join(d, 'trace.jsonl'))) continue;
      const meta = JSON.parse(readFileSync(join(d, 'meta.json'), 'utf8')) as OMeta & { start: string };
      if (!meta.ok || meta.frameOrder == null) continue;
      const trace = readFileSync(join(d, 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as { f: number; men: Record<string, OMan> });
      // в формат записи боя (spawnDue боёв): максимумы ATT/DEF = текущим, бонусов нет, проценты командира 100
      const bt = trace.map(r => ({ f: r.f, men: Object.fromEntries(Object.entries(r.men).map(([id, t]) => [id, {
        ...t, matt: t.att, mdef: t.def, bonus: [0, 0, 0, 0], lead: [100, 100, 100, 100], poisoned: 0, building: 0 } as unknown as TMan])) })); // число: 100 %
      const bm = { battle: meta.setup, rep: meta.rep, ok: true, desc: meta.desc, own: [meta.own], foe: meta.foe, frameOrder: meta.frameOrder,
        frameEnd: null, survivors: { own: [], foe: [] }, deaths: {}, log: [] } as Meta;
      out.push({ meta, trace, rec: { meta: bm, trace: bt, start: join(workDir(), '8-combat', meta.start) } });
    }
  return out;
}

/** Приказ эталона: правый клик по клетке врага — атаковать его (FUN_080a8be0, userCmd 7). */
export const attackCmd = (o: ORec): Command => ({ type: 'manAttack', tribe: 0, province: HOME, men: [o.meta.own], target: o.meta.foe[0] });

/** Кадр порта; в кадр приказа (переход в frameOrder) — приказ. Капитуляцию в этих записях не проверяем (её нет; как в боях). */
export function stepO(sim: Sim, o: ORec): void {
  if (frameOf(sim) === o.meta.frameOrder - 1) {
    (sim.s.save.game.realm.combat ??= {}).surrender = 2; // число: 2 — проверки в следующем кадре нет (battles.ts forceSurrender)
    sim.events.push(...stepInPlace(sim.s, { dtUs: PROVINCE_FRAME_US, commands: [attackCmd(o)] }, sim.mods, sim.P, sim.world));
  } else step(sim);
}

export type OKey = 'x' | 'y' | 'dir' | 'mode' | 'status' | 'doing' | 'hp' | 'st' | 'speed' | 'run';
export const OKEYS: readonly OKey[] = ['x', 'y', 'dir', 'mode', 'status', 'doing', 'hp', 'st', 'speed', 'run'];
export function portO(sim: Sim, id: number): Record<OKey, number> | null {
  const m = sim.men.get(id);
  if (!m) return null;
  const lv = m.combat ? liveOf(m) : null;
  return { x: m.x, y: m.y, dir: m.dir, mode: lv?.rt.mode ?? 6, status: lv?.rt.status ?? 0xd, doing: m.doing, hp: m.cur[0], st: m.cur[1], // число: Rest
    speed: lv?.rt.speed ?? 0, run: lv?.rt.runBonus ?? 0 };
}

export interface ORun { sim: Sim; first: Record<number, { f: number; keys: OKey[] } | null>;
  /** Порт: кадр начала бега (run 50), первый удар (HP одного из двух изменился), смены клетки своего с кадра перед приказом
   *  до первого удара эталона. */
  runAt: number | null; hitAt: number | null; cells: [number, number, number][] }
/** Прогон с кадра появления врага до конца записи (или `until`) с фазами `ph` [свой, враг] (−1 — как в порте). Скорость и бег
 *  сравниваются только у своего: у врага, пока он стоит, поле speed эталона — остаток прежнего движения (16299, 35466). */
export function runO(base: Sim, o: ORec, ph: number[], keys: readonly OKey[] = OKEYS, until = o.trace.at(-1)!.f): ORun {
  const sim = cloneSim(base);
  const ids = [o.meta.own, o.meta.foe[0]];
  ids.forEach((id, i) => { if (ph[i] >= 0) setPhase(sim.men.get(id)!, ph[i]); });
  const byF = new Map(o.trace.map(r => [r.f, r]));
  const first: ORun['first'] = { [ids[0]]: null, [ids[1]]: null };
  let runAt: number | null = null, hitAt: number | null = null;
  const own = sim.men.get(o.meta.own)!, cells: [number, number, number][] = [];
  const hp0 = ids.map(id => sim.men.get(id)!.cur[0]);
  while (frameOf(sim) < until) {
    stepO(sim, o);
    const f = frameOf(sim);
    const p = portO(sim, o.meta.own)!;
    if (runAt == null && p.run) runAt = f;
    if (hitAt == null && ids.some((id, i) => sim.men.get(id)!.cur[0] !== hp0[i])) hitAt = f;
    const l = cells[cells.length - 1];
    if (f >= o.meta.frameOrder - 1 && f <= o.meta.frameFirstHit && (!l || l[1] !== own.x || l[2] !== own.y)) cells.push([f, own.x, own.y]);
    const row = byF.get(f);
    if (!row) continue;
    for (const id of ids) {
      if (first[id]) continue;
      const t = row.men[String(id)], q = portO(sim, id);
      if (!t || !q) continue;
      const d = keys.filter(k => (id === o.meta.own || (k !== 'speed' && k !== 'run')) && q[k] !== t[k]);
      if (d.length) first[id] = { f, keys: d };
    }
  }
  return { sim, first, runAt, hitAt, cells };
}
const prepared = new Map<ORec, Promise<Sim>>();
/** Порт в кадре появления врага (кэш на прогон файла). */
export function prepareO(o: ORec): Promise<Sim> {
  let p = prepared.get(o);
  if (!p) { p = simToSpawn(o.rec); prepared.set(o, p); }
  return p;
}

/** Эталон: кадр начала бега (run 50), первый удар (meta.frameFirstHit), смены клетки своего с кадра перед приказом. */
export function refO(o: ORec): { runAt: number | null; hitAt: number; cells: [number, number, number][] } {
  const id = String(o.meta.own);
  const runAt = o.trace.find(r => r.men[id]?.run)?.f ?? null;
  const cells: [number, number, number][] = [];
  for (const r of o.trace) {
    const t = r.men[id];
    if (!t || r.f < o.meta.frameOrder - 1 || r.f > o.meta.frameFirstHit) continue;
    const l = cells[cells.length - 1];
    if (!l || l[1] !== t.x || l[2] !== t.y) cells.push([r.f, t.x, t.y]);
  }
  return { runAt, hitAt: o.meta.frameFirstHit, cells };
}
