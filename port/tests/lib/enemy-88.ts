// Этап 88 (замечание 57): вторжение игрока в провинцию ИИ — ход порта и мера «плотности прихода» врага, одна и та же для
// записи эталона и для порта. Записи — stages/88-enemy-tactics/src/oracle88.py: work/88-enemy-tactics/oracle/<сцена>/
// (start.tsg, rnd.json — count ГСЧ после кадра, trace.jsonl.gz — люди провинции по кадрам, meta.json).
// Описание меры и сцен — stages/88-enemy-tactics/out/research-oracle.md.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { loadGame, stepInPlace, type Command, type GameState } from '../../src/core/index.ts';
import { groupTargets } from '../../src/app/combat-orders.ts';
import { liveOf } from '../../src/combat/index.ts';
import { workDir } from './data.ts';
import { END, menDiff, portFrame, portFrameNo, portMen, srvDiff, type ORow, type PortSim } from './rng-battles.ts';
import { selapParams } from './economy-oracle.ts';
import { gameFile } from './data.ts';
import { playMods, playWorld } from '../playthrough/lib/play.ts';
import { parseTextFile } from '@loaders/formats/rsa4096.ts';

export const SCENES88 = (): string => join(workDir(), '88-enemy-tactics/oracle');

/** Человек кадра для меры: поля trace.jsonl эталона (rng_oracle.py) и то же из порта (rowOf). */
export interface M88 { x: number; y: number; hp: number; tribe: number; caste: number; doing: number; mode: number; status: number; leader: number; building: number }
export type Row88 = Record<string, M88>;
export interface Frame88 { f: number; men: Row88 }

/** Люди провинции порта в полях трассы (leader — номер командира, 0 — нет). */
export function rowOf(s: GameState, prov: number): Row88 {
  const lead = new Map<number, number>();
  for (const l of s.save.game.realm.provinces.items[prov].men) for (const g of l?.groups ?? []) for (const m of g.members) lead.set(m.index, g.leader.index);
  const out: Row88 = {};
  for (const [i, m] of portMen(s, prov)) {
    const lv = m.combat ? liveOf(m) : null;
    out[i] = { x: m.x === 0xffff ? -1 : m.x, y: m.y === 0xffff ? -1 : m.y, hp: m.cur[0], tribe: m.tribe, caste: m.caste, doing: m.doing,
      mode: lv?.rt.mode ?? 6, status: lv?.rt.status ?? 0xd, leader: lead.get(i) ?? 0, building: m.building };
  }
  return out;
}

const DEAD = new Set([2, 10]); // число: doing 2 — гибнет, 10 — призрак (stages/4-balance/out/structs.md)
export const CONTACT = 10; // число: «в контакте» — враг в 10 клетках от ближайшего живого игрока (мера теста, не правило игры)
export const LINK = 3; // число: в одной кучке — до 3 клеток до соседа (мера теста)
export const WAVE_GAP = 25; // число: новая «волна» прихода — пауза больше 25 кадров (~2 с) (мера теста)
/** Расстояние в клетках людей: клетка 32×20 точек, ряд — 10 точек, т. е. два ряда — одна клетка по высоте. */
export const cells = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, (a.y - b.y) / 2);
const alive = (m: M88): boolean => m.hp > 0 && !DEAD.has(m.doing);
const onMap = (m: M88): boolean => m.x >= 0 && !m.building;

/** Кучки: связные группы по расстоянию ≤ LINK; размеры по убыванию. */
export function clumps(ms: { x: number; y: number }[], link = LINK): number[] {
  const left = new Set(ms.map((_, i) => i)), out: number[] = [];
  while (left.size) {
    const q = [left.values().next().value as number];
    left.delete(q[0]);
    for (let k = 0; k < q.length; k++) for (const j of [...left]) if (cells(ms[q[k]], ms[j]) <= link) { left.delete(j); q.push(j); }
    out.push(q.length);
  }
  return out.sort((a, b) => b - a);
}

export interface Density {
  own0: number; foe0: number; frames: number;
  /** Первый кадр «враг в CONTACT»; первая потеря HP у любой стороны. */
  contact: number; blood: number;
  /** Кадры прихода врагов (первый раз в CONTACT): сколько дошло, 10/50/90 %, последний — от первого. */
  arrived: number; t10: number; t50: number; t90: number; tLast: number;
  /** Волны прихода (пауза > WAVE_GAP): размеры. */
  waves: number[];
  /** За CONTACT_LEAD кадров до контакта и в контакт: враги, вышедшие в бой (из дошедших за T100 кадров) — кучки и средний разброс от центра. */
  clumpsAt: number[]; spread: number;
  /** Кривая [кадр от контакта, врагов в контакте, потери врага, потери игрока] с шагом STEP. */
  curve: [number, number, number, number][];
  /** Наибольшее число врагов в контакте разом. */
  peak: number; lostFoe: number; lostOwn: number; end: number;
}
const STEP = 50, T100 = 100; // число: шаг кривой и «первая сотня кадров после контакта» (мера теста)

/** Мера по кадрам (эталон или порт). `player` — племя игрока; враги — племена 0…7, кроме него. */
export function density(rows: Iterable<Frame88>, player = 0): Density {
  const first = new Map<number, number>();
  let contact = -1, blood = -1, peak = 0, last = 0, hp0: Map<string, number> | null = null, own0 = 0, foe0 = 0, lostFoe = 0, lostOwn = 0, end = -1;
  const curve: Density['curve'] = [];
  let at: { x: number; y: number }[] = [];
  let snap: Map<number, { x: number; y: number }> | null = null;
  for (const { f, men } of rows) {
    const own: M88[] = [], foe: [number, M88][] = [];
    for (const [i, m] of Object.entries(men)) {
      if (m.tribe > 7) continue; // число: 8 — животные, 9 — звери и птицы (племена 0…7 — державы)
      if (!alive(m) || !onMap(m)) continue;
      if (m.tribe === player) own.push(m); else foe.push([+i, m]);
    }
    if (!hp0) { hp0 = new Map(Object.entries(men).map(([i, m]) => [i, m.hp])); own0 = own.length; foe0 = foe.length; }
    if (blood < 0 && Object.entries(men).some(([i, m]) => m.tribe <= 7 && m.hp < (hp0!.get(i) ?? 0))) blood = f;
    let n = 0;
    for (const [i, m] of foe) {
      if (!own.some(o => Math.abs(o.x - m.x) <= CONTACT && cells(o, m) <= CONTACT)) continue;
      n++;
      if (!first.has(i)) first.set(i, f);
      if (contact < 0) { contact = f; snap = new Map(foe.map(([k, q]) => [k, { x: q.x, y: q.y }])); }
    }
    peak = Math.max(peak, n);
    lostFoe = foe0 - foe.length; lostOwn = own0 - own.length;
    if (contact >= 0 && (f - contact) >= curve.length * STEP) curve.push([f - contact, n, lostFoe, lostOwn]);
    if (end < 0 && (!foe.length || !own.length)) end = f;
    last = f;
  }
  const t = [...first.values()].sort((a, b) => a - b), q = (p: number): number => (t.length ? t[Math.min(t.length - 1, Math.floor(p * t.length))] - t[0] : -1);
  const waves: number[] = [];
  t.forEach((v, k) => { if (!k || v - t[k - 1] > WAVE_GAP) waves.push(1); else waves[waves.length - 1]++; });
  if (snap) at = [...first].filter(([, f]) => f - contact <= T100).map(([i]) => snap!.get(i)).filter(p => p !== undefined);
  const c = at.length ? { x: at.reduce((a, p) => a + p.x, 0) / at.length, y: at.reduce((a, p) => a + p.y, 0) / at.length } : { x: 0, y: 0 };
  const spread = at.length ? at.reduce((a, p) => a + cells(p, c), 0) / at.length : -1;
  return { own0, foe0, frames: last, contact, blood, arrived: t.length, t10: q(0.1), t50: q(0.5), t90: q(0.9), tLast: t.length ? t.at(-1)! - t[0] : -1, waves,
    clumpsAt: clumps(at), spread: Math.round(spread * 10) / 10, curve, peak, lostFoe, lostOwn, end };
}
export const brief = (d: Density): string => `людей ${d.own0}/${d.foe0}; контакт ${d.contact}, кровь ${d.blood}; дошло ${d.arrived}: 10/50/90 % +${d.t10}/+${d.t50}/+${d.t90}, последний +${d.tLast}; волны ${d.waves.join('+')}; к контакту кучки ${d.clumpsAt.join('+')} разброс ${d.spread}; пик в контакте ${d.peak}; потери враг ${d.lostFoe}, игрок ${d.lostOwn}; конец ${d.end}/${d.frames}\n    кривая ${d.curve.map(c => c.join(':')).join(' ')}`;

/** Единственный приказ сцены: выделенные (рамка — командиры и одиночки) и клетка правого щелчка; frame — кадр ввода: команда идёт перед
 *  телом кадра frame + 1 (exec — первый кадр записи, где у выделенного mode 0 «идёт»). */
export interface Order88 { sel: number[]; target: [number, number]; frame: number }
/** Приказ «идти» группе — как ввод (app/combat-orders.ts, FUN_081c0fb0): каждому своя клетка. */
export function giveOrder(p: PortSim, prov: number, o: Order88): void {
  const men = portMen(p.s, prov), ms = o.sel.map(i => men.get(i)!).filter(Boolean), c = { x: o.target[0], y: o.target[1] };
  const t = ms.length > 1 ? groupTargets(ms, c) : new Map(ms.map(m => [m.index, c]));
  const commands = [{ type: 'manSelect', tribe: 0, province: prov, men: o.sel }, ...ms.map(m => ({ type: 'manMove', tribe: 0, province: prov, men: [m.index], ...t.get(m.index)! }))] as Command[];
  p.events.push(...stepInPlace(p.s, { dtUs: 0, commands }, p.mods, selapParams(), p.world));
}

/** Вход сцены: щелчком по городу или (auto) по брифингу миссии — сутки Realm, пока порт сам не откроет провинцию. Мир — с
 *  текстами игры (отряды misiNNN.man миссий, как в /play.html). */
export async function enter88(start: string, prov: number, auto: boolean): Promise<PortSim> {
  const s = loadGame(new Uint8Array(readFileSync(start))), base = playMods(), events: PortSim['events'] = [];
  const world = { ...await playWorld(s, [prov]), gameText: (f: string) => parseTextFile(gameFile(f)).data };
  const p: PortSim = { s, world, mods: base, events, enterCount: -1 };
  p.mods = { ...base, combat: { ...base.combat, provinceFrame: (st: GameState, pr: number, ctx: Parameters<typeof base.combat.provinceFrame>[2]) => {
    if (p.enterCount! < 0) p.enterCount = st.rng.main.count; // ГСЧ после входа (до контрольной суммы кадра 1)
    base.combat.provinceFrame(st, pr, ctx);
  } } };
  const go = (dtUs: number, commands: Command[]) => events.push(...stepInPlace(s, { dtUs, commands }, p.mods, selapParams(), world));
  if (!auto) go(0, [{ type: 'enterProvince', province: prov }]);
  for (let d = 0; auto && d < 5 && s.screen.kind !== 'province'; d++) { s.timer.locks = 0; go(s.save.game.realm.msPerDay * 1000, []); } // число: сутки запаса; мс → мкс
  return p;
}

/** Сцена записи: провинция и кадр конца. */
export interface Rec88 { dir: string; prov: number; auto: boolean; order?: Order88; count: Map<number, number>; rows: () => Generator<ORow & { rs: number; la: number; queue: (number | string)[] }>; last: number }
export const hasScene = (n: string): boolean => ['start.tsg', 'rnd.json', 'trace.jsonl.gz', 'meta.json'].every(f => existsSync(join(SCENES88(), n, f)));
export function loadScene88(n: string): Rec88 {
  const dir = join(SCENES88(), n);
  const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as { prov: number; auto?: number; order?: { sel: number[]; target: [number, number]; exec: number; frame?: number } };
  const order = meta.order ? { sel: meta.order.sel, target: meta.order.target, frame: Number(process.env.E88_ORDER ?? meta.order.frame ?? meta.order.exec - 1) } : undefined;
  const buf = gunzipSync(readFileSync(join(dir, 'trace.jsonl.gz')), { maxOutputLength: 2 ** 31 });
  const nl = buf.indexOf(10), keys = (JSON.parse(buf.toString('utf8', 0, nl)) as { keys: string[] }).keys;
  let end = buf.length;
  if (buf[end - 1] === 10) end--;
  const lastLine = JSON.parse(buf.toString('utf8', buf.lastIndexOf(10, end - 1) + 1, end)) as { f: number };
  function* rows() {
    for (let a = nl + 1; a < end;) {
      let b = buf.indexOf(10, a); if (b < 0) b = end;
      const r = JSON.parse(buf.toString('utf8', a, b)) as { f: number; men: Record<string, number[]> };
      const men: Record<string, Record<string, number>> = {};
      for (const [i, v] of Object.entries(r.men)) { const o: Record<string, number> = {}; keys.forEach((k, j) => { o[k] = v[j]; }); men[i] = o; }
      yield { ...r, men } as never;
      a = b + 1;
    }
  }
  return { dir, prov: meta.prov, auto: !!meta.auto, order, count: new Map(JSON.parse(readFileSync(join(dir, 'rnd.json'), 'utf8')) as [number, number][]), rows, last: lastLine.f };
}

export interface Exact88 { enterPort: number; enterOracle: number; last: number; compared: number; rng: number; men: number; srv: number; why: string[]; oracle: Density; port: Density }
/** Порт против записи: первый кадр расхождения ГСЧ / людей / сервера шага 18 и мера плотности обеих сторон (на кадрах записи). */
export async function runScene88(n: string): Promise<Exact88> {
  const rec = loadScene88(n);
  const p = await enter88(join(rec.dir, 'start.tsg'), rec.prov, rec.auto);
  const oRows: Frame88[] = [], pRows: Frame88[] = [], why: string[] = [];
  let rng = 0, men = 0, srv = 0, compared = 0;
  const last = rec.last - 1; // последний снимок — во время выхода
  for (const r of rec.rows()) {
    if (r.f < 1) continue;
    if (r.f > last) break;
    while (portFrameNo(p.s) >= 0 && portFrameNo(p.s) < r.f) {
      const f = portFrameNo(p.s), o = rec.count.get(f);
      if (!rng && f > 0 && o !== undefined && o !== p.s.rng.main.count + 1) { rng = f; why.push(`ГСЧ @${f}: ${p.s.rng.main.count + 1} ≠ ${o}`); }
      if (rec.order?.frame === f) giveOrder(p, rec.prov, rec.order);
      portFrame(p);
    }
    if (portFrameNo(p.s) !== r.f) break;
    compared++;
    if (!men) { const d = menDiff(p.s, rec.prov, r); if (d.length) { men = r.f; why.push(`люди @${r.f} (${d.length}): ${d.slice(0, 6).join(' | ')}`); } }
    if (!srv) { const d = srvDiff(p.s, rec.prov, r); if (d) { srv = r.f; why.push(`сервер @${r.f}: ${d.slice(0, 300)}`); } }
    oRows.push({ f: r.f, men: slim(r.men as never) }); pRows.push({ f: r.f, men: rowOf(p.s, rec.prov) });
  }
  return { enterPort: p.enterCount ?? -1, enterOracle: (rec.count.get(0) ?? 0) - 1, last, compared, rng: rng || END, men: men || END, srv: srv || END, why, oracle: density(oRows), port: density(pRows) };
}
const slim = (men: Row88): Row88 => Object.fromEntries(Object.entries(men).map(([i, m]) => [i, { x: m.x, y: m.y, hp: m.hp, tribe: m.tribe, caste: m.caste, doing: m.doing, mode: m.mode, status: m.status, leader: m.leader, building: m.building }]));

// ---------------------------------------------------------------- выжимка записи (в git): out/records/enemy-88.json
export const DIGEST_STEP = 10; // число: кадров между строками выжимки
/** Выжимка сцены: rows — [кадр, count ГСЧ после кадра, хеш людей (peopleHash)]; density — мера плотности эталона по кадрам записи;
 *  seen — сами эти кадры, шагами от предыдущего через пробел (порт меряется по ним же: иначе волны делятся по-разному). */
export interface Digest88 { prov: number; auto?: boolean; startSha: string; battleAi: boolean; order?: Order88; last: number; rows: [number, number, string][]; seen: string; density: Density }
type H88 = { x: number; y: number; hp: number; tribe: number; dir: number; mode: number; status: number; doing: number };
/** FNV-1a по живым людям на карте: номер, клетка, HP, племя, направление, режим, статус, действие — по порядку номеров. */
export function peopleHash(men: Iterable<[number, H88]>): string {
  let h = 0x811c9dc5; // число: FNV-1a
  for (const [i, m] of [...men].filter(([, m]) => m.hp > 0 && m.x >= 0).sort((a, b) => a[0] - b[0]))
    for (const v of [i, m.x, m.y, m.hp, m.tribe, m.dir, m.mode, m.status, m.doing]) { h ^= v & 0xffff; h = Math.imul(h, 0x01000193) >>> 0; } // число: FNV-1a
  return h.toString(16);
}
export function portHash(s: GameState, prov: number): string {
  return peopleHash([...portMen(s, prov)].map(([i, m]): [number, H88] => {
    const lv = m.combat ? liveOf(m) : null;
    return [i, { x: m.x === 0xffff ? -1 : m.x, y: m.y, hp: m.cur[0], tribe: m.tribe, dir: m.dir, mode: lv?.rt.mode ?? 6, status: lv?.rt.status ?? 0xd, doing: m.doing }];
  }));
}
export function digestOf(n: string): Digest88 {
  const rec = loadScene88(n), rows: Digest88['rows'] = [], all: Frame88[] = [];
  const meta = JSON.parse(readFileSync(join(rec.dir, 'meta.json'), 'utf8')) as { startSha: string; torn?: number[] }; // torn — снимки, снятые посреди кадра (research-oracle.md)
  let next = 1, ai = false;
  for (const r of rec.rows()) {
    if (r.f < 1 || r.f >= rec.last) continue;
    ai ||= !!(r as unknown as { ai: unknown }).ai;
    all.push({ f: r.f, men: slim(r.men as never) });
    if (r.f < next || meta.torn?.includes(r.f)) continue;
    const c = rec.count.get(r.f);
    if (c === undefined) continue;
    rows.push([r.f, c, peopleHash(Object.entries(r.men).map(([i, m]): [number, H88] => [+i, m as unknown as H88]))]);
    next = r.f + DIGEST_STEP;
  }
  return { prov: rec.prov, ...(rec.auto ? { auto: true } : {}), startSha: meta.startSha, battleAi: ai, ...(rec.order ? { order: rec.order } : {}), last: rec.last - 1, rows, seen: all.map((x, i) => x.f - (all[i - 1]?.f ?? 0)).join(' '), density: density(all) };
}
/** Порт против выжимки: первый кадр расхождения ГСЧ и людей (END — нет) и мера плотности порта. */
export async function runDigest(n: string, d: Digest88): Promise<{ rng: number; men: number; battleAi: boolean; port: Density }> {
  const p = await enter88(join(SCENES88(), n, 'start.tsg'), d.prov, !!d.auto);
  const at = new Map(d.rows.map(r => [r[0], r])), rows: Frame88[] = [], battleAi = !!(p.s as { battleAi?: unknown }).battleAi;
  const seen = new Set<number>();
  d.seen.split(' ').reduce((a, x) => { seen.add(a + +x); return a + +x; }, 0);
  let rng = 0, men = 0;
  for (;;) {
    const f = portFrameNo(p.s);
    if (f < 0 || f > d.last) break;
    if (f > 0) {
      if (seen.has(f)) rows.push({ f, men: rowOf(p.s, d.prov) });
      const o = at.get(f);
      if (o && !rng && o[1] !== p.s.rng.main.count + 1) rng = f;
      if (o && !men && o[2] !== portHash(p.s, d.prov)) men = f;
    }
    if (f === d.last) break;
    if (d.order?.frame === f) giveOrder(p, d.prov, d.order);
    portFrame(p);
  }
  return { rng: rng || END, men: men || END, battleAi, port: density(rows) };
}
