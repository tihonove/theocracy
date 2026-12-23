// Харнесс сквозной партии (этап 13): записи эталона — work/13-playthrough/play/<кусок>/ (снимает
// stages/13-playthrough/src/play_oracle.py; манифест stages/13-playthrough/out/manifest-play.sha256), срезы в git —
// stages/13-playthrough/out/records/. Порт идёт со всеми настоящими модулями (PLAY_MODULES).
// Схема куска: «до» (before.tsg, Load эталона — ГСЧ (0, 42); или веха внутри куска + ГСЧ из meta.json) → те же команды →
// сутки Realm по одной на такт (как эталон на шкале 200 мс/сутки) → на датах вех: control() против .tsg эталона, каждые
// сутки: ГСЧ, владельцы, казна, мана, ИИ (44 записи) против day.jsonl.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  loadGame, readSave, resolveModules, stepInPlace, PROVINCE_FRAME_US, type Command, type GameEvent, type GameState, type ModuleSet,
  type SaveData, type World,
} from '../../../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../../../src/registry.ts';
import { repoRoot } from '../../../src/platform/node/gamedir.ts';
import { provinceTerrain } from '../../../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../../../src/view/province/index.ts';
import { workDir } from '../../lib/data.ts';
import { selap, tribeDescr } from '../../lib/realm.ts';
import { formsOf } from '../../lib/ai-tactics.ts';
import { provRes } from '../../lib/province-frames.ts';
import { control, diffPaths, type Control } from './control.ts';
import { stepPastLetters } from '../../lib/letters.ts';

/** Чья партия: записи в work/ и срезы в git. По умолчанию — этап 13 (без звука); этап 30 (со звуком, своя съёмка той же
 *  партии) переключает источник в начале своего файла теста (`setPlaySource(PLAY30)`; у vitest модуль — на файл). */
export interface PlaySource { work: string; records: string; recreate: string }
export const PLAY13: PlaySource = { work: '13-playthrough/play', records: 'stages/13-playthrough/out/records', recreate: 'python3 -I stages/13-playthrough/src/play_oracle.py c0 c1 c2 c3 c4 c6 (живой эталон; stages/13-playthrough/out/scenarios.md)' };
export const PLAY30: PlaySource = { work: '30-playthrough-2/play', records: 'stages/30-playthrough-2/out/records', recreate: 'python3 -I stages/30-playthrough-2/src/play2_oracle.py c0 c1 c2 c3 c4 c6 c7 b32 (живой эталон; stages/30-playthrough-2/out/scenarios.md)' };
export const PLAY49: PlaySource = { work: '49-playthrough-3/play', records: 'stages/49-playthrough-3/out/records', recreate: 'python3 -I stages/49-playthrough-3/src/play3_oracle.py c0 c1 c2 c3 c4 c6 c7 b32 e1 e2 e3 (живой эталон; stages/49-playthrough-3/out/scenarios.md)' };
let SRC = PLAY13;
export function setPlaySource(s: PlaySource): void { SRC = s; recCache = undefined; }
export const playSource = (): PlaySource => SRC;
export const RECREATE = PLAY13.recreate;
export const playDir = (chunk: string): string => join(workDir(), SRC.work, chunk);
export const hasPlay = (chunk: string, f = 'meta.json'): boolean => existsSync(join(playDir(chunk), f));

export function playBytes(chunk: string, f: string): Uint8Array {
  const p = join(playDir(chunk), f);
  if (!existsSync(p)) throw new Error(`нет ${p} — пересоздать: ${SRC.recreate}`);
  const b = readFileSync(p);
  return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
}
export const playSave = (chunk: string, f: string): SaveData => readSave(playBytes(chunk, f));
export const playMeta = <T = any>(chunk: string): T => JSON.parse(new TextDecoder().decode(playBytes(chunk, 'meta.json'))) as T;
export const playJson = <T = any>(chunk: string, f: string): T => JSON.parse(new TextDecoder().decode(playBytes(chunk, f))) as T;

/** Срез из out/records/ этапа-источника (в git). */
export const playRecord = <T = any>(name: string): T =>
  JSON.parse(readFileSync(join(repoRoot, SRC.records, `${name}.json`), 'utf8')) as T;

/** Веха куска: день, ГСЧ из памяти в момент сохранения. */
export interface Mark { file: string; day: number; rng: { count: number; x: number } }
export const marks = (chunk: string): Mark[] => chunkRecord(chunk).marks;

/** Строка day.jsonl (DayTracer): дата, ГСЧ, племена (казна, отношения, давность, ИИ), владельцы, мана, отряды, миссии. */
export interface DayLine {
  day: number; rng: { count: number; x: number }; owners: number[]; mana: number[][];
  tribes: { id: number; jewel: number; relation: number[]; modification: number[]; ai?: { state: number; lastGrowthTime: number; provs: number[][] } }[];
  units: { armies: number; town: number | null; men: number; tribe: number; prov: number }[];
  mh: { cur: number; missions: number[][]; timers: (number | null)[][]; spainEntered: number };
}
export function dayLines(chunk: string): DayLine[] {
  if (!hasPlay(chunk, 'day.jsonl')) return [];
  return new TextDecoder().decode(playBytes(chunk, 'day.jsonl')).trim().split('\n').filter(Boolean).map(l => JSON.parse(l) as DayLine);
}

/** Состояние порта из файла куска; ГСЧ — (0, 42) у before.tsg (Load), у вехи внутри куска — из meta.json. */
export function playState(chunk: string, f: string): GameState {
  const s = loadGame(playBytes(chunk, f));
  if (f !== 'before.tsg') {
    const m = marks(chunk).find(x => x.file === f);
    if (!m) throw new Error(`нет вехи ${chunk}/${f} в meta.json`);
    s.rng.main = { count: m.rng.count, x: m.rng.x >>> 0 };
  }
  return s;
}

export const playMods = (): ModuleSet => resolveModules(PLAY_MODULES, REGISTRY);

/** Мир с картой провинций (для кадров провинции и построек); карта грузится по требованию. */
export async function playWorld(s: GameState, provinces: number[]): Promise<World> {
  const { res } = await provRes();
  for (const p of provinces) await res.load(screenFiles(screenFromState(s, p).province));
  return { terrain: (i, framed = true) => provinceTerrain(res, s.save.game.realm.provinces.items[i], framed), tribeDescr, tribeForms: formsOf };
}
export const realmWorld = (): World => ({ terrain: () => null, tribeDescr, tribeForms: formsOf });

/** Такт с командами (без времени). */
export function apply(s: GameState, cmds: Command[], world: World, mods = playMods()): GameEvent[] {
  return stepInPlace(s, { dtUs: 0, commands: cmds }, mods, selap(), world);
}
/** n кадров провинции. */
export function frames(s: GameState, n: number, world: World, mods = playMods(), until?: (s: GameState, ev: GameEvent[]) => boolean): { ev: GameEvent[]; n: number } {
  const ev: GameEvent[] = [];
  let k = 0;
  for (; k < n; k++) {
    const e = stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, mods, selap(), world);
    ev.push(...e);
    if (until?.(s, e)) { k++; break; }
  }
  return { ev, n: k };
}

/** Вид строки трассы в полях порта: ГСЧ, владельцы, казна/отношения/давность, мана, ИИ (шаг, lastGrowthTime, 44 × 7). */
export function lineOf(l: DayLine): Record<string, unknown> {
  return {
    rng: { count: l.rng.count, x: l.rng.x >>> 0 }, owners: l.owners,
    tribes: l.tribes.slice(0, 8).map(t => ({ jewel: t.jewel, relation: t.relation, modification: t.modification })), // число: племена 0…7
    mana: l.mana,
    ai: Object.fromEntries(l.tribes.slice(1, 8).map(t => [t.id, t.ai && { state: t.ai.state, lastGrowthTime: t.ai.lastGrowthTime, provs: t.ai.provs.map(r => r.slice(0, 5)) }])), // число: племена 1…7 с ИИ, ИИ — первые 5 полей записи cAIProvince (не баланс)
  };
}
export function portLine(s: GameState): Record<string, unknown> {
  const g = s.save.game;
  return {
    rng: { count: s.rng.main.count, x: s.rng.main.x >>> 0 }, owners: g.realm.provinces.items.map(p => p.owner),
    tribes: g.tribes.slice(0, 8).map(t => ({ jewel: t.jewel, relation: t.relation, modification: t.modification })), // число: племена 0…7
    mana: g.tribes.slice(0, 8).map(t => t.mana), // число: племена 0…7 (не баланс)
    ai: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(t => { // число: племена с ИИ
      const a = g.empireAI[t];
      return [t, a && { state: a.state, lastGrowthTime: a.lastGrowthTime, provs: a.provinces.map(p => [p.army | 0, p.armyRemainder | 0, p.days, p.capitalArmy, p.fadeDays]) }];
    })),
  };
}

/** FNV-1a 32 строки (сжатие ИИ трассы для срезов в git). */
export function fnv(t: string): string {
  let h = 0x811c9dc5; // число: FNV-1a offset basis
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193) >>> 0; // число: FNV prime
  return h.toString(16).padStart(8, '0'); // число: 16-ричная запись, 8 знаков 32-битного хеша (не баланс)
}
/** Сжатая строка трассы (срез в git): ГСЧ, владельцы, казна, мана игрока, ИИ — хеш (44 × 7 × [армия, остаток, дни, столица, затухание]). */
export interface Compact { day: number; rng: { count: number; x: number }; owners: string; jewel: number[]; mana: number[]; rel: string; ai: string }
export function compact(day: number, v: Record<string, any>): Compact {
  return {
    day, rng: v.rng, owners: (v.owners as number[]).join(','), jewel: v.tribes.map((t: any) => t.jewel), mana: v.mana[0],
    rel: fnv(JSON.stringify(v.tribes.map((t: any) => [t.relation, t.modification]))), ai: fnv(JSON.stringify(v.ai)),
  };
}

/** Срез куска (out/records/play.json → chunks[id]). */
export interface ChunkRecord {
  src: string; edited: string | null; err: string | null; missed: number[][];
  events: { kind: string; day: number; date: string; rng: { count: number; x: number }; cmd?: string; out?: string[]; log?: string[] }[];
  marks: (Mark & { control: Control })[]; daily: Compact[];
  /** Поля meta.json куска (бой c2, заклинание c3, missionstat c6 …). */
  extra: Record<string, any>;
}
let recCache: { chunks: Record<string, ChunkRecord> } | undefined;
export function chunkRecord(chunk: string): ChunkRecord {
  recCache ??= playRecord<{ chunks: Record<string, ChunkRecord> }>('play');
  const r = recCache.chunks[chunk];
  if (!r) throw new Error(`нет куска ${chunk} в ${SRC.records}/play.json — ${SRC.recreate}, затем src/analyze.ts`);
  return r;
}

export interface RunResult {
  s: GameState; ev: GameEvent[];
  /** Расхождения по суткам (day.jsonl) и на вехах (.tsg): [день, путь: порт ≠ эталон]. */
  daily: { day: number; diff: string[] }[];
  marks: { file: string; day: number; diff: string[] }[];
  lines: number;
}

/** Сутки Realm по одной на такт до `toDay`; cmds[day] — команды в начале такта этого дня; на каждой дате — сверка с
 *  трассой и вехами куска (кроме файла `from`). */
export function runChunk(chunk: string, s: GameState, toDay: number, opts: { from?: string; cmds?: Record<number, Command[]>; world?: World; mods?: ModuleSet; control?: (c: Control) => Control } = {}): RunResult {
  const mods = opts.mods ?? playMods(), world = opts.world ?? realmWorld(), P = selap();
  const rec = chunkRecord(chunk);
  const lines = new Map(rec.daily.map(l => [l.day, l]));
  const ms = rec.marks.filter(m => m.file !== opts.from);
  const cv = opts.control ?? (c => c);
  const r: RunResult = { s, ev: [], daily: [], marks: [], lines: 0 };
  const check = (): void => {
    const d = s.save.game.realm.day;
    const l = lines.get(d);
    if (l) {
      r.lines++;
      const x = diffPaths(compact(d, portLine(s)), l);
      if (x.length) r.daily.push({ day: d, diff: x });
    }
    for (const m of ms.filter(x => x.day === d)) r.marks.push({ file: m.file, day: d, diff: diffPaths(cv(control(s.save)), cv(m.control)) });
  };
  s.timer.locks = 0;
  while (s.save.game.realm.day < toDay && s.flow === 'playing') {
    const d = s.save.game.realm.day;
    const ev = stepPastLetters(s, { dtUs: s.save.game.realm.msPerDay * 1000, commands: opts.cmds?.[d] ?? [] }, mods, P, world); // число: мс → мкс
    if (opts.cmds?.[d]) delete opts.cmds[d];
    r.ev.push(...ev);
    if (s.save.game.realm.day !== d) check();
  }
  return r;
}

/** Первое расхождение трассы (день и пути) — для сообщений. */
export const firstDaily = (r: RunResult): string => r.daily.length ? `${r.daily[0].day}: ${r.daily[0].diff.slice(0, 8).join('; ')}` : ''; // число: первые 8 путей расхождения в сообщении (не баланс)
