// Сверка Realm с эталоном (этап 10, критерии 3, 7–9): записи съёмки — work/10-realm/scenarios/<id>/ (снимает
// stages/10-realm/src/realm_oracle.py; манифест stages/10-realm/out/manifest-scenarios.sha256), срезы — stages/10-realm/out/records/.
// Нет записей в work/ — тест падает с понятной ошибкой (как у этапа 7), не пропускается молча.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  loadGame, readSave, stepInPlace, type Command, type GameEvent, type GameState, type Man, type ManList, type RealmUnit, type SaveData,
} from '../../src/core/index.ts';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { RATION_SLOT, storeGet, unitStore } from '../../src/realm/index.ts';
import { workDir } from './data.ts';
import { man, realmMods, selap, world } from './realm.ts';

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
    const ev = stepInPlace(s, { dtUs: s.save.game.realm.msPerDay * 1000, commands: first ? cmds : [] }, mods, selap(), world()); // число: мс → мкс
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
