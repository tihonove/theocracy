// Сверка Realm с эталоном (этап 10, критерии 3, 7–9): записи съёмки — work/10-realm/scenarios/<id>/ (снимает
// stages/10-realm/src/realm_oracle.py; манифест stages/10-realm/out/manifest-scenarios.sha256), срезы — stages/10-realm/out/records/.
// Нет записей в work/ — тест падает с понятной ошибкой (как у этапа 7), не пропускается молча.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  loadGame, readSave, rngNext, type Command, type GameEvent, type GameState, type Man, type ManList, type RealmUnit, type SaveData,
} from '../../src/core/index.ts';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { emulatedBattle, emulatedEscape, RATION_SLOT, realmCtx, storeGet, sweep, unitStore } from '../../src/realm/index.ts';
import { workDir } from './data.ts';
import { ctxOf, man, realmMods, selap, world } from './realm.ts';
import { stepPastLetters } from './letters.ts';

export const RECREATE = 'stages/10-realm/src/run-tasks.sh <задачи> (живой эталон; stages/10-realm/out/scenarios.md, «Пересоздать»)';
/** Каталог записей сценария: id от work/10-realm/scenarios или абсолютный путь (живая пересъёмка check:full). */
export const scenDir = (id: string): string => (id.startsWith('/') ? id : join(workDir(), '10-realm/scenarios', id));
export function scenBytes(id: string, f: string): Uint8Array {
  const p = join(scenDir(id), f);
  if (!existsSync(p)) throw new Error(`нет ${p} — пересоздать: ${RECREATE}`);
  const b = readFileSync(p);
  return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
}
export const hasScen = (id: string, f: string): boolean => existsSync(join(scenDir(id), f));
export const scenSave = (id: string, f: string): SaveData => readSave(scenBytes(id, f));
export const scenState = (id: string, f = 'before.tsg'): GameState => loadGame(scenBytes(id, f));
export const scenJson = <T = any>(id: string, f: string): T => JSON.parse(new TextDecoder().decode(scenBytes(id, f))) as T;
export const scenLines = <T = any>(id: string, f: string): T[] => new TextDecoder().decode(scenBytes(id, f)).trim().split('\n').map(l => JSON.parse(l) as T);

/** Срез из stages/10-realm/out/records/ (в git). */
export function records<T = any>(name: 'routes' | 'battles' | 'diplomacy' | 'time'): Record<string, T> {
  return JSON.parse(readFileSync(join(repoRoot, `stages/10-realm/out/records/${name}.json`), 'utf8')) as Record<string, T>;
}

export const flat = (l: ManList): Man[] => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles];

/** Отряд Realm — поля, сравниваемые с сохранением эталона. +0x49 (осталось точек) у стоящего в городе — мусор (scenarios.md). */
export function unitView(u: RealmUnit): Record<string, unknown> {
  return {
    cmds: u.cmds.items.map(c => [c.cls, c.unk14, c.unk4, c.unk10]), currentCmd: u.currentCmd, town: u.id, province: u.province,
    fields: u.fields.map((v, i) => (i === 8 && u.id ? '—' : v)), store: [...unitStore(u), storeGet(u, RATION_SLOT)], limit: u.unkC4,
    tail: u.tail, unk28: u.unk28, unk2e: u.unk2e,
    groups: u.men.groups.map(g => [g.leader.index, g.members.map(m => m.index)]),
    men: flat(u.men).map(m => [m.index, m.casteField, m.food, m.cur[0], m.cargo.join(',')]),
  };
}
/** Отряды племени (по порядку коллекции). */
export const tribeUnits = (s: SaveData, tribe: number): RealmUnit[] => s.game.realm.realmUnits.items.filter(u => u.fields[4] === tribe); // число: F.tribe

/** Отряды на дорогах: {road, unit, pos, dir}. */
export function roadUnits(s: SaveData): { road: number; unit: number; pos: number; dir: number }[] {
  return s.game.realm.roads.items.flatMap((r, road) => r.units.items.map(it => ({ road, unit: it.unit, pos: it.point[0], dir: it.point[1] | 0 })));
}

/** Строка trace.jsonl эталона об отряде (rlib.realm_state) ↔ отряд порта: город, провинция, выход (+0x44), +0x48, +0x49 (на
 *  дороге), точка, людей (+0x14), вместимость (+0x4e), армия (+0x4). */
export interface TraceUnit { k: number; armies: number; town: number | null; men: number; tribe: number; prov: number; exit: number; f48: number; f49: number; f4e: number; x: number; y: number }
export const traceView = (t: TraceUnit): Record<string, unknown> => ({
  town: t.town, prov: t.prov, exit: t.exit, f48: t.f48, f49: t.town === null ? t.f49 : '—', x: t.x, y: t.y, men: t.men, cap: t.f4e, armies: t.armies,
});
export const portTraceView = (u: RealmUnit): Record<string, unknown> => ({
  town: u.id ? u.id - 1 : null, prov: u.fields[0] - 1, exit: u.fields[6], f48: u.fields[7], f49: u.id ? '—' : u.fields[8], x: u.fields[10], y: u.fields[11], // число: номера полей F
  men: u.fields[3], cap: u.fields[9], armies: u.fields[12], // число: номера полей F
});

/** Сутки Realm по одной на такт (dt = мс_на_сутки, как у эталона на шкале партии: кадр короче суток); команды — в первом такте
 *  (в эталоне отданы на паузе до пуска времени); onDay — после каждого такта. */
export function runOracleDays(s: GameState, toDay: number, cmds: Command[], spec: string, onDay?: (day: number, ev: GameEvent[]) => void): GameEvent[] {
  const mods = realmMods(spec), all: GameEvent[] = [];
  s.timer.locks = 0;
  let first = true;
  while (s.save.game.realm.day < toDay) {
    const ev = stepPastLetters(s, { dtUs: s.save.game.realm.msPerDay * 1000, commands: first ? cmds : [] }, mods, selap(), world()); // число: мс → мкс
    first = false;
    all.push(...ev);
    onDay?.(s.save.game.realm.day, ev);
  }
  return all;
}

/** Запас ресурсов провинции: Σ stock всех построек (как summ.ts съёмки). */
export function provinceStock(s: SaveData, p: number): number[] {
  const st = [0, 0, 0, 0, 0, 0, 0];
  for (const b of s.game.realm.provinces.items[p].buildings) b.stock.forEach((v, k) => { st[k] += v; });
  return st;
}

// ------------------------------------------------------------------ автобой: кадр «до» из frames.jsonl

/** Человек в кадре эталона (rlib MAN_FIELDS): текущие/макс. HP/ST/ATT/DEF, бонусы, лидер (указатель), племя, каста, сфера. */
export interface FrameMan {
  leader: number; bonus: number[]; lead: number[]; hp: number; st: number; att: number; def: number; mhp: number; mst: number; matt: number;
  mdef: number; xp: number; food: number; tribe: number; caste: number; x: number; y: number; mode: number; doing: number; sphere: number;
}
export interface Frame { f: number; rng: { count: number; x: number }; men: Record<string, FrameMan> }

/** Человек порта по кадру эталона: характеристики — из кадра (они и решают бой), прочее — нейтрально. */
export function frameMan(idx: number, m: FrameMan): Man {
  return man(m.caste, m.tribe, idx, {
    cur: [m.hp, m.st, m.att, m.def], max: [m.mhp, m.mst, m.matt, m.mdef], sphere: m.sphere, bonus: m.bonus, leadPct: m.lead,
    food: m.food, doing: m.doing, xp: m.xp,
  });
}

/** Разница двух срезов: путь → [порт, эталон]. */
export function diff(port: unknown, oracle: unknown, path = '', out: Record<string, [unknown, unknown]> = {}): Record<string, [unknown, unknown]> {
  if (typeof port !== 'object' || port === null || typeof oracle !== 'object' || oracle === null) {
    if (port !== oracle) out[path] = [port, oracle];
    return out;
  }
  for (const k of new Set([...Object.keys(port), ...Object.keys(oracle)]))
    diff((port as Record<string, unknown>)[k], (oracle as Record<string, unknown>)[k], `${path}.${k}`, out);
  return out;
}
export const show = (d: Record<string, [unknown, unknown]>, n = 30): string =>
  Object.entries(d).slice(0, n).map(([k, [a, b]]) => `${k}: порт ${JSON.stringify(a)} / эталон ${JSON.stringify(b)}`).join('\n');

// ------------------------------------------------------------------ автобой: состояние «до», бой, смещение ГСЧ
export interface BattleRec {
  how: 'emulate' | 'escape'; mana: string | null;
  turns: { before: [number, number]; after: [number, number] }[];
  preFrame: Frame; lastFrame: Frame;
  after: { jewel: number[]; mana0: number[]; owners: Record<string, number>; men: Record<string, [number, number][]> };
  arrived: { day: number } | null;
}
const MAX_SHIFT = 40; // число: сколько вызовов ГСЧ кадра провинции перебирать до автобоя
const SUN_MOON = 100; // число: консоль «mannaking 100» (А3) — мана всех сфер

/** Состояние боя: сохранение «до» + люди и ГСЧ кадра «до». Вход Е: отряд Е0 стоит в точках входа провинции 31 — на входе игрок ставит их в провинцию (порядок точек входа);
 *  армия ИИ — из кадра: группы по указателю лидера (лидеры — командиры без лидера, по возрастанию номера ❓). */
function battleSetup(id: string, r: BattleRec, prov: number, shift: number, aiGroups: boolean): { s: GameState; made: Map<number, Man> } {
  const s = scenState(id), p = s.save.game.realm.provinces.items[prov];
  const order: number[] = [];
  for (const e of p.enterPositions) { order.push(...flat(e.men).map(m => m.index)); e.men = { groups: [], singles: [] }; }
  const ents = Object.entries(r.preFrame.men).filter(([, m]) => m.tribe !== 9).map(([i, m]) => [+i, m] as [number, FrameMan]); // число: племя 9 — предметы
  ents.sort((a, b) => (order.includes(a[0]) && order.includes(b[0]) ? order.indexOf(a[0]) - order.indexOf(b[0]) : a[0] - b[0]));
  const made = new Map(ents.map(([i, m]) => [i, frameMan(i, m)]));
  const used = new Set<number>();
  if (aiGroups) {
    const ptrs = [...new Set(ents.map(([, m]) => m.leader).filter(x => x))].sort((a, b) => a - b);
    const leaders = ents.filter(([, m]) => !m.leader && m.caste === 10).map(([i]) => i); // число: каста 10 — командир
    ptrs.forEach((ptr, k) => {
      const L = made.get(leaders[k])!, members = ents.filter(([, m]) => m.leader === ptr).map(([i]) => made.get(i)!);
      p.men[L.tribe].groups.push({ leader: L, members });
      used.add(L.index); for (const m of members) used.add(m.index);
    });
  }
  for (const [i] of ents) if (!used.has(i)) p.men[made.get(i)!.tribe].singles.push(made.get(i)!);
  if (r.mana) s.save.game.tribes[0].mana = s.save.game.tribes[0].mana.map(() => SUN_MOON);
  s.rng.main = { ...r.preFrame.rng };
  for (let k = 0; k < shift; k++) rngNext(s.rng.main);
  return { s, made };
}

export function fight(id: string, r: BattleRec, prov: number, shift: number, aiGroups = false) {
  const { s, made } = battleSetup(id, r, prov, shift, aiGroups), ev: GameEvent[] = [];
  const rc = realmCtx(s, ctxOf(s, selap(), ev));
  if (r.how === 'escape') emulatedEscape(rc, prov); else emulatedBattle(rc, prov);
  sweep(rc);
  const turns = ev.filter(e => e.type === 'battleTurn').map(e => [(e as { player: number }).player, (e as { enemy: number }).enemy]);
  // в кадре «после» есть те, кто ещё в памяти провинции (А4: ушедшие отрядом в Realm — нет)
  const seen = [...made].filter(([i]) => r.lastFrame.men[String(i)]);
  const hp = seen.map(([i, m]) => [i, m.cur[0]]), want = seen.map(([i]) => [i, r.lastFrame.men[String(i)].hp]);
  return { s, turns, hp, want, count: s.rng.main.count };
}
export const wantTurns = (r: BattleRec): number[][] => r.turns.flatMap(t => [t.before, t.after]);

/** Смещение ГСЧ, при котором ходы совпали с журналом эталона (первое), или −1. */
export function findShift(id: string, r: BattleRec, prov: number, aiGroups = false): number {
  for (let k = 0; k <= MAX_SHIFT; k++) if (JSON.stringify(fight(id, r, prov, k, aiGroups).turns) === JSON.stringify(wantTurns(r))) return k;
  return -1;
}

/** Запись автобоя из каталога съёмки (как records/battles.json делает analyze.py): meta.json, frames.jsonl, журнал. */
export function battleRecFromDir(id: string): BattleRec {
  const meta = scenJson<{ how: 'emulate' | 'escape'; mana: string | null; log: string[] }>(id, 'meta.json');
  const rows = scenLines<Frame>(id, 'frames.jsonl');
  const turns: BattleRec['turns'] = [];
  for (const l of meta.log) {
    if (l.includes('Battle turn started')) turns.push({ before: [0, 0], after: [0, 0] });
    const m = /Player\s*:\s*(\d+)\s*Enemy\s*:\s*(\d+)/.exec(l);
    if (m && turns.length) turns[turns.length - 1][l.includes('Before') ? 'before' : 'after'] = [+m[1], +m[2]];
  }
  return { how: meta.how, mana: meta.mana, turns, preFrame: rows[rows.length - 2], lastFrame: rows[rows.length - 1], after: null as unknown as BattleRec['after'], arrived: null };
}
