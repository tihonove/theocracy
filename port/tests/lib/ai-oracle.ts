// Сверка ИИ державы с эталоном (этап 11, критерии 3 и 7): записи съёмки — work/11-ai/scenarios/<id>/ (снимает
// stages/11-ai/src/ai_oracle.py; манифест stages/11-ai/out/manifest-scenarios.sha256), срезы — stages/11-ai/out/records/.
// Нет записи в work/ — тест пропускается (срезы в git проверяются всегда).
// Схема: веха .tsg (Load: ГСЧ (0, 42)) + ГСЧ той же даты из ai.jsonl (трасса шла без перезагрузки) → сутки портом →
// сравнение с вехой/строкой ai.jsonl следующей даты.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, readSave, type EmpireAI, type GameEvent, type GameState, type SaveData } from '../../src/core/index.ts';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { workDir } from './data.ts';
import { realmMods, selap, world } from './realm.ts';
import { stepPastLetters } from './letters.ts';

export const RECREATE11 = 'stages/11-ai/src/run-tasks.sh <задачи> (живой эталон; stages/11-ai/out/scenarios.md, «Как пересоздать»)';
export const SPEC = 'realm=original,economy=original,ai=original';

export const aiDir = (id: string): string => join(workDir(), '11-ai/scenarios', id);
export const hasAi = (id: string, f = ''): boolean => existsSync(join(aiDir(id), f));
export function aiBytes(id: string, f: string): Uint8Array {
  const p = join(aiDir(id), f);
  if (!existsSync(p)) throw new Error(`нет ${p} — пересоздать: ${RECREATE11}`);
  const b = readFileSync(p);
  return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
}
export const aiSave = (id: string, f: string): SaveData => readSave(aiBytes(id, f));
export const aiJson = <T = any>(id: string, f: string): T => JSON.parse(new TextDecoder().decode(aiBytes(id, f))) as T;

/** Срез из stages/11-ai/out/records/ (в git). */
export const aiRecord = <T = any>(name: string): T =>
  JSON.parse(readFileSync(join(repoRoot, `stages/11-ai/out/records/${name}.json`), 'utf8')) as T;

/** Строка ai.jsonl (alib.AITracer): дата Realm, ГСЧ, племена (казна, отношения, ИИ), владельцы, отряды. */
export interface AiLine {
  day: number; rng: { count: number; x: number }; owners: number[];
  tribes: { id: number; jewel: number; relation: number[]; modification: number[]; ai?: { state: number; tribe: number; lastGrowthTime: number; provs: number[][] } }[];
  units: { armies: number; town: number | null; men: number; tribe: number; prov: number; exit: number; f48: number; f49: number; x: number; y: number }[];
}
const lineCache = new Map<string, AiLine[]>();
export function aiLines(id: string): AiLine[] {
  if (!lineCache.has(id)) lineCache.set(id, new TextDecoder().decode(aiBytes(id, 'ai.jsonl')).trim().split('\n').map(l => JSON.parse(l) as AiLine));
  return lineCache.get(id)!;
}
/** Строка трассы на дату (первая). */
export const lineAt = (id: string, day: number): AiLine | undefined => aiLines(id).find(l => l.day === day);

/** Веха + ГСЧ трассы той же даты (без строки — (0, 42), как Load). */
export function vehicle(id: string, f: string, rngFrom = id): GameState {
  const s = loadGame(aiBytes(id, f));
  const l = hasAi(rngFrom, 'ai.jsonl') ? lineAt(rngFrom, s.save.game.realm.day) : undefined;
  if (l) s.rng.main = { count: l.rng.count, x: l.rng.x >>> 0 };
  return s;
}

/** Сутки Realm по одной на такт (как эталон на шкале партии); onDay — после каждых суток. */
export function runTo(s: GameState, toDay: number, spec = SPEC, onDay?: (s: GameState, ev: GameEvent[]) => void | boolean): GameEvent[] {
  const mods = realmMods(spec), all: GameEvent[] = [];
  s.timer.locks = 0;
  while (s.save.game.realm.day < toDay && s.flow === 'playing') {
    const ev = stepPastLetters(s, { dtUs: s.save.game.realm.msPerDay * 1000, commands: [] }, mods, selap(), world()); // число: мс → мкс
    all.push(...ev);
    if (onDay?.(s, ev) === false) break;
  }
  return all;
}

const AI_TRIBES = [1, 2, 3, 4, 5, 6, 7]; // число: племена с ИИ в Prophecy (0 — игрок)
const NO_UNIT = 0xffffffff; // число: −1 в потоке

/** cAIProvince как в ai.jsonl: [army, rem, days, capitalArmy, fadeDays, отряд (−1 нет), transferTimer]. */
const provRow = (p: EmpireAI['provinces'][number]): number[] =>
  [p.army | 0, p.armyRemainder | 0, p.days, p.capitalArmy, p.fadeDays, p.realmUnit === NO_UNIT ? -1 : p.realmUnit, p.transferTimer | 0];

/** Срез ИИ из сохранения порта/эталона (то, что пишет .tsg): по племенам — шаг, lastGrowthTime, 44 записи, запас героев;
 *  казна, отношения, давность; владельцы; отряды Realm (племя, армия, город, провинция, поля). */
export function aiView(s: SaveData): Record<string, unknown> {
  const g = s.game;
  return {
    day: g.realm.day,
    owners: g.realm.provinces.items.map(p => p.owner),
    tribes: g.tribes.slice(0, 8).map(t => ({ jewel: t.jewel, relation: t.relation, modification: t.modification })), // число: племена 0…7
    ai: Object.fromEntries(AI_TRIBES.map(t => {
      const a = g.empireAI[t];
      return [t, a && {
        state: a.state, lastGrowthTime: a.lastGrowthTime, provs: a.provinces.map(provRow),
        heroes: a.men.groups.map(x => [x.leader.index, x.leader.casteField, x.members.length]),
      }];
    })),
    units: g.realm.realmUnits.items.map(u => ({
      tribe: u.fields[4], armies: u.fields[12] | 0, town: u.id ? u.id - 1 : null, prov: u.fields[0] - 1, // число: поля F Realm
      cmds: u.cmds.items.map(c => [c.cls, c.unk14, c.unk4, c.unk10]), men: u.men.groups.length + u.men.singles.length,
    })),
  };
}

/** Срез ИИ строки ai.jsonl в тех же полях, что aiView (без героев и команд отрядов — их в трассе нет). */
export function lineView(l: AiLine): Record<string, unknown> {
  return {
    day: l.day, owners: l.owners,
    tribes: l.tribes.slice(0, 8).map(t => ({ jewel: t.jewel, relation: t.relation, modification: t.modification })), // число: племена 0…7
    ai: Object.fromEntries(AI_TRIBES.map(t => {
      const a = l.tribes[t].ai!;
      return [t, { state: a.state, lastGrowthTime: a.lastGrowthTime, provs: a.provs.map(r => [r[0], r[1], r[2], r[3], r[4], r[5], r[6]]) }];
    })),
    units: l.units.map(u => ({ tribe: u.tribe, armies: u.armies, town: u.town, prov: u.prov })),
  };
}
/** aiView в полях строки трассы. */
export function asLine(v: Record<string, any>): Record<string, unknown> {
  return {
    ...v,
    ai: Object.fromEntries(Object.entries(v.ai as Record<string, any>).map(([t, a]) => [t, { state: a.state, lastGrowthTime: a.lastGrowthTime, provs: a.provs }])),
    units: (v.units as any[]).map(u => ({ tribe: u.tribe, armies: u.armies, town: u.town, prov: u.prov })),
  };
}

// ------------------------------------------------------------------ срезы records/trace-*.json (analyze.py compact_day / full_day)

/** Свои провинции племени: [prov, army, rem, days, timer, unit]. */
export function ownRows(s: SaveData, t: number): number[][] {
  const a = s.game.empireAI[t], o = s.game.realm.provinces.items;
  if (!a) return [];
  return a.provinces.flatMap((p, i) => (o[i].owner === t ? [[i, p.army | 0, p.armyRemainder | 0, p.days, p.transferTimer | 0, p.realmUnit === NO_UNIT ? -1 : p.realmUnit]] : []));
}
/** Отряд Realm в полях трассы (k — номер в коллекции). */
const unitRow = (u: SaveData['game']['realm']['realmUnits']['items'][number], k: number) => ({
  k, tribe: u.fields[4], armies: u.fields[12] | 0, town: u.id ? u.id - 1 : null, prov: u.fields[0] - 1, men: u.fields[3], // число: поля F Realm
  exit: u.fields[6], x: u.fields[10], y: u.fields[11], // число: поля F Realm
});
/** compact_day: ГСЧ, шаг (один у всех — иначе по племенам), Σармий своих, отряды. */
export function compactDay(s: GameState): Record<string, unknown> {
  const g = s.save.game, st = AI_TRIBES.map(t => g.empireAI[t]!.state);
  return {
    day: g.realm.day, rng: [s.rng.main.count, s.rng.main.x >>> 0], state: new Set(st).size === 1 ? st[0] : st,
    army: Object.fromEntries(AI_TRIBES.map(t => [String(t), ownRows(s.save, t).reduce((a, r) => a + r[1], 0)])),
    units: g.realm.realmUnits.items.map((u, k) => { const r = unitRow(u, k); return [r.k, r.tribe, r.armies, r.town, r.prov, r.men]; }),
  };
}
/** full_day: ГСЧ, владельцы, племена (казна, отношения, давность; у ИИ — шаг, lastGrowthTime, свои провинции), отряды. */
export function fullDay(s: GameState): Record<string, unknown> {
  const g = s.save.game;
  return {
    day: g.realm.day, rng: [s.rng.main.count, s.rng.main.x >>> 0], owners: g.realm.provinces.items.map(p => p.owner),
    tribes: Object.fromEntries(g.tribes.slice(0, 8).map((t, i) => [String(i), { // число: племена 0…7 (трасса)
      jewel: t.jewel, relation: t.relation, modification: t.modification,
      ...(g.empireAI[i] ? { state: g.empireAI[i]!.state, lastGrowthTime: g.empireAI[i]!.lastGrowthTime, own: ownRows(s.save, i) } : {}),
    }])),
    units: g.realm.realmUnits.items.map(unitRow),
  };
}
