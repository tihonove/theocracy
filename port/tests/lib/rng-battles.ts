// Этап 26: бой эталона с трассой ГСЧ (rndshim этапа 17: каждый вызов cRandom::Rnd с кадром провинции и цепочкой вызывающих)
// против порта кадр в кадр. Записи — work/26-battle-exact/rng/<бой>/ (stages/26-battle-exact/src/rng_oracle.py) и
// work/17-ai-tactics/battle/B1–B3/ (rnd.py этапа 17): start.tsg, rnd.jsonl, trace.jsonl.
// Выравнивание кадров (📖 cProvince::Do 0x81da420, ✅ rnd.jsonl): контрольная сумма кадра FUN_081d7770 идёт в начале Do до
// `incl` счётчика кадров, поэтому вызовы с pf = k — тело кадра k и контрольная сумма кадра k + 1; снимок trace f — после
// тела кадра f, ГСЧ — с контрольной суммой f + 1. У порта контрольная сумма — первый вызов кадра (combatFrame), значит
// count эталона «после кадра f» = count порта после кадра f + 1.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, menOf, stepInPlace, PROVINCE_FRAME_US, type GameEvent, type GameState, type Man, type RngState, type World } from '../../src/core/index.ts';
import { liveOf, provLive } from '../../src/combat/index.ts';
import { playMods, playWorld } from '../playthrough/lib/play.ts';
import { selapParams } from './economy-oracle.ts';
import { workDir } from './data.ts';

export interface Call { count: number; pf: number; at: string[] }
export interface OMan { x: number; y: number; hp: number; tribe: number; caste: number; doing: number; dir: number; mode: number; status: number; st: number; xp: number; prov: number }
export interface ORow { f: number; rng: [number, number]; men: Record<string, OMan> }
export interface OBattle { dir: string; prov: number; calls: Call[]; trace: ORow[]; start: string }

export const rngDirs = (): Record<string, string> => ({
  c2: join(workDir(), '26-battle-exact/rng/c2'),
  B1: join(workDir(), '26-battle-exact/rng/B1'),
  B2: join(workDir(), '26-battle-exact/rng/B2'),
  B3: join(workDir(), '26-battle-exact/rng/B3'),
  B4: join(workDir(), '26-battle-exact/rng/B4'),
  C5: join(workDir(), '26-battle-exact/rng/C5'),
  SQ: join(workDir(), '26-battle-exact/rng/SQ'),
  'B1-17': join(workDir(), '17-ai-tactics/battle/B1'),
  'B2-17': join(workDir(), '17-ai-tactics/battle/B2'),
  'B3-17': join(workDir(), '17-ai-tactics/battle/B3'),
});
export const hasRng = (d: string): boolean => ['start.tsg', 'rnd.jsonl', 'trace.jsonl'].every(f => existsSync(join(d, f)));

/** Вызовы RandomServer после последнего сброса (Load: count 1). */
export function oracleCalls(dir: string): Call[] {
  const rows = readFileSync(join(dir, 'rnd.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as { obj: string; count: number; pf: number; at: string[] }).filter(r => r.obj === 'S');
  let i = 0;
  rows.forEach((r, k) => { if (r.count === 1) i = k; });
  return rows.slice(i).map(r => ({ count: r.count, pf: r.pf, at: r.at }));
}
export function loadBattle(dir: string, prov: number): OBattle {
  const trace = readFileSync(join(dir, 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as ORow);
  return { dir, prov, calls: oracleCalls(dir), trace, start: join(dir, 'start.tsg') };
}
/** count эталона после вызовов кадра pf = k (тело k + контрольная сумма k + 1). */
export function countAfter(calls: Call[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const c of calls) m.set(c.pf, c.count);
  return m;
}

export interface PortSim { s: GameState; world: World; mods: ReturnType<typeof playMods>; events: GameEvent[]; enterCount?: number }
export async function portEnter(b: OBattle, rng?: (r: RngState) => RngState): Promise<PortSim> {
  const s = loadGame(new Uint8Array(readFileSync(b.start)));
  if (rng) s.rng.main = rng(s.rng.main);
  const world = await playWorld(s, [b.prov]);
  const base = playMods();
  let enterCount = -1;
  const mods = { ...base, combat: { ...base.combat, provinceFrame: (st: GameState, pr: number, ctx: Parameters<typeof base.combat.provinceFrame>[2]) => {
    if (enterCount < 0) enterCount = st.rng.main.count; // ГСЧ после входа (до контрольной суммы кадра 1)
    base.combat.provinceFrame(st, pr, ctx);
  } } };
  const events = stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: b.prov }] }, mods, selapParams(), world);
  return { s, world, mods, events, enterCount };
}
export function portFrame(p: PortSim): GameEvent[] {
  const e = stepInPlace(p.s, { dtUs: PROVINCE_FRAME_US }, p.mods, selapParams(), p.world);
  p.events.push(...e);
  return e;
}
export const portFrameNo = (s: GameState): number => (s.screen.kind === 'province' ? s.screen.frames : -1);

const KEYS = ['x', 'y', 'hp', 'tribe', 'caste', 'doing', 'dir', 'mode', 'status', 'st', 'xp'] as const;
export function portMen(s: GameState, prov: number): Map<number, Man> {
  const out = new Map<number, Man>();
  const p = s.save.game.realm.provinces.items[prov];
  for (const l of p.men) if (l) for (const m of menOf(l)) out.set(m.index, m);
  return out;
}
/** Отличия людей кадра: живые у эталона (hp > 0) и все у порта на карте. */
export function menDiff(s: GameState, prov: number, row: ORow, keys: readonly string[] = KEYS): string[] {
  const men = portMen(s, prov), out: string[] = [];
  for (const [id, o] of Object.entries(row.men)) {
    const m = men.get(+id);
    if (!m) { if (o.hp > 0 && o.x >= 0) out.push(`${id}: нет у порта`); continue; }
    if (o.hp <= 0 && m.cur[0] <= 0) continue; // мёртвые с обеих сторон — поля не сверяются
    const lv = m.combat ? liveOf(m) : null;
    const p: Record<string, number> = { x: m.x === 0xffff ? -1 : m.x, y: m.y === 0xffff ? -1 : m.y, hp: m.cur[0], tribe: m.tribe, caste: m.caste, doing: m.doing, dir: m.dir,
      mode: lv?.rt.mode ?? 6, status: lv?.rt.status ?? 0xd, st: m.cur[1], xp: m.xp };
    const d = keys.filter(k => p[k] !== (o as unknown as Record<string, number>)[k]);
    if (d.length) out.push(`${id}:${d.map(k => `${k} ${p[k]}/${(o as unknown as Record<string, number>)[k]}`).join(',')}`);
  }
  return out;
}

/** Отладка: ГСЧ с записью места каждого вызова (стек JS) — только тесты/отладка, не продуктовый путь. */
export function tracedRng(r: RngState, log: string[], depth = 4): RngState {
  return new Proxy(r, {
    set(t, k, v) {
      if (k === 'count') {
        const st = (new Error().stack ?? '').split('\n').slice(3, 3 + depth).map(l => l.trim().replace(/^at /, '').replace(/\(.*\/src\//, '(').replace(/\(.*\/tests\//, '(t/')).join(' < ');
        log.push(`${v} ${st}`);
      }
      (t as unknown as Record<string | symbol, unknown>)[k] = v;
      return true;
    },
  });
}

/** Сервер шага 18 кадра: цены DAT_0865aa84/88 и очередь осмотра (запросы строя — 'F'). */
export function srvDiff(s: GameState, prov: number, row: ORow & { rs?: number; la?: number; queue?: (number | string)[] }): string | null {
  if (row.rs === undefined) return null;
  const pc = provLive(s.save.game.realm.provinces.items[prov]);
  const pq = (pc.looks ?? []).map(k => (k <= -0x10000 ? 'F' : String(k))).join(','); // число: ключ запроса строя
  const oq = (row.queue ?? []).map(k => (typeof k === 'string' ? 'F' : String(k))).join(',');
  return pc.routeSpent === row.rs && pc.lookSpent === row.la && pq === oq ? null : `rs/la ${pc.routeSpent}/${pc.lookSpent} ≠ ${row.rs}/${row.la}${pq === oq ? '' : ' очередь'}`;
}

/** «Расхождения нет до конца записи». */
export const END = Number.POSITIVE_INFINITY;
export interface Exact { enterPort: number; enterOracle: number; last: number; rng: number; men: number; srv: number; why: string[] }
/** Порт против записи: ГСЧ входа и первый кадр расхождения ГСЧ / людей / сервера шага 18 (last — кадр конца сверки). */
export async function exactRun(b: OBattle): Promise<Exact> {
  const ca = countAfter(b.calls);
  const p = await portEnter(b); // вход + кадр 1
  const enterOracle = ca.get(0)! - 1; // до контрольной суммы кадра 1
  const byF = new Map(b.trace.map(r => [r.f, r]));
  const last = b.trace.at(-1)!.f - 1; // последний снимок — во время выхода
  let rng = 0, men = 0, srv = 0;
  const why: string[] = [];
  const enterPort = p.enterCount ?? -1;
  for (;;) {
    const f = portFrameNo(p.s);
    if (f < 0 || f > last) break;
    const o = ca.get(f);
    if (!rng && o !== undefined && o !== p.s.rng.main.count + 1) { rng = f; why.push(`ГСЧ @${f}: ${p.s.rng.main.count + 1} ≠ ${o}`); }
    const r = byF.get(f);
    if (r && !men) { const d = menDiff(p.s, b.prov, r); if (d.length) { men = f; why.push(`люди @${f}: ${d.slice(0, 3).join(' | ')}`); } }
    if (r && !srv) { const d = srvDiff(p.s, b.prov, r as never); if (d) { srv = f; why.push(`сервер @${f}: ${d}`); } }
    if ((rng && men && srv) || f === last) break;
    portFrame(p);
  }
  return { enterPort, enterOracle, last, rng: rng || END, men: men || END, srv: srv || END, why };
}
