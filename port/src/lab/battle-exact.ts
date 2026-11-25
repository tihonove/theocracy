// Этап 26, критерий 4: бой порта против покадровой записи эталона — сравнение кадра и ход сверки. Чистый код (браузер и node).
// Запись — срез stages/26-battle-exact/src/lab_slice.py (work/26-battle-exact/lab/<бой>.json; описание состояния —
// port/states/battles/<бой>.json, раздаёт дев-сервер из work/): по кадру f — ГСЧ {count, x} порта после кадра f (у эталона —
// перед контрольной суммой кадра f + 1, выравнивание tests/lib/rng-battles.ts) и люди {номер: [x, y, hp]}.
// Сверяется: ГСЧ (count и x), у каждого человека записи — клетка и жизни (мёртвые с обеих сторон не сверяются; живой у
// эталона и нет у порта — «нет у порта»). Люди порта, которых нет в записи, не сверяются (эталон пишет всех людей провинции).

import { menOf, type GameState, type Man, type RngState } from '../core/index.ts';

/** Кадр записи: ГСЧ порта после кадра f и люди [x, y, hp] (x, y = −1 — не на карте). */
export interface BattleRecordFrame { f: number; rng: [number, number]; men: Record<string, [number, number, number]> }
export interface BattleRecord {
  battle: string;
  prov: number;
  /** Последний полный кадр записи. */
  last: number;
  source?: string;
  frames: BattleRecordFrame[];
}

/** Поле расхождения: rng — ГСЧ; у людей — клетка (x, y), жизни (hp), «нет у порта» (missing). */
export type DiffField = 'rng.count' | 'rng.x' | 'x' | 'y' | 'hp' | 'missing';
export interface FrameDiff {
  /** Номер человека; −1 — ГСЧ. */
  man: number;
  field: DiffField;
  port: number | null;
  oracle: number;
}

const NONE = 0xffff; // число: Man.x/y «не на карте» в порте (u16 −1)

/** Разбор среза (JSON) с проверкой формы. */
export function parseBattleRecord(bytes: Uint8Array | string): BattleRecord {
  const r = JSON.parse(typeof bytes === 'string' ? bytes : new TextDecoder().decode(bytes)) as BattleRecord;
  if (typeof r?.prov !== 'number' || !Array.isArray(r.frames)) throw new Error('запись боя: нет prov/frames');
  return r;
}

/** Кадр записи по номеру (кадры по возрастанию, возможны пропуски). */
export function recordFrame(r: BattleRecord, f: number): BattleRecordFrame | undefined {
  let lo = 0, hi = r.frames.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1, x = r.frames[m].f;
    if (x === f) return r.frames[m];
    if (x < f) lo = m + 1; else hi = m - 1;
  }
  return undefined;
}

/** Люди провинции порта: номер → человек. */
export function portMenOf(s: GameState, prov: number): Map<number, Man> {
  const out = new Map<number, Man>();
  const p = s.save.game.realm.provinces.items[prov];
  for (const l of p?.men ?? []) if (l) for (const m of menOf(l)) out.set(m.index, m);
  return out;
}

/** Кадр провинции порта (сколько кадров прошло с входа); не в провинции — −1. */
export const portFrameOf = (s: GameState, prov: number): number =>
  (s.screen.kind === 'province' && s.screen.province === prov ? s.screen.frames : -1);

/** Расхождения кадра: ГСЧ и люди записи против порта. Пусто — кадр совпал. */
export function diffFrame(rng: RngState, men: ReadonlyMap<number, Man>, rf: BattleRecordFrame): FrameDiff[] {
  const out: FrameDiff[] = [];
  if (rng.count !== rf.rng[0]) out.push({ man: -1, field: 'rng.count', port: rng.count, oracle: rf.rng[0] });
  if ((rng.x >>> 0) !== (rf.rng[1] >>> 0)) out.push({ man: -1, field: 'rng.x', port: rng.x >>> 0, oracle: rf.rng[1] >>> 0 });
  const ids = Object.keys(rf.men).map(Number).sort((a, b) => a - b);
  for (const id of ids) {
    const [ox, oy, ohp] = rf.men[String(id)];
    const m = men.get(id);
    if (!m) { if (ohp > 0 && ox >= 0) out.push({ man: id, field: 'missing', port: null, oracle: ohp }); continue; }
    const hp = m.cur[0];
    if (ohp <= 0 && hp <= 0) continue; // мёртвые с обеих сторон — поля не сверяются
    const x = m.x === NONE ? -1 : m.x, y = m.y === NONE ? -1 : m.y;
    if (x !== ox) out.push({ man: id, field: 'x', port: x, oracle: ox });
    if (y !== oy) out.push({ man: id, field: 'y', port: y, oracle: oy });
    if (hp !== ohp) out.push({ man: id, field: 'hp', port: hp, oracle: ohp });
  }
  return out;
}

/** Сверка текущего кадра порта: кадр, есть ли он в записи, расхождения. */
export interface FrameCheck { f: number; recorded: boolean; diffs: FrameDiff[] }
export function checkFrame(s: GameState, r: BattleRecord): FrameCheck {
  const f = portFrameOf(s, r.prov);
  const rf = f >= 1 ? recordFrame(r, f) : undefined;
  if (!rf) return { f, recorded: false, diffs: [] };
  return { f, recorded: true, diffs: diffFrame(s.rng.main, portMenOf(s, r.prov), rf) };
}

/** Ход сверки по шагам лаборатории: какие кадры сверены, первый расходящийся (ГСЧ и люди — отдельно). */
export interface BattleTrack {
  record: BattleRecord;
  /** Кадр, с которого идёт сверка (1 — с входа; больше — вид подключился позже и ранних кадров не видел). */
  from: number;
  /** Последний сверенный кадр (0 — ещё ни одного). */
  checked: number;
  /** Сверено кадров (есть в записи). */
  compared: number;
  /** Первый кадр с любым расхождением / с расхождением ГСЧ / людей; null — нет (среди сверенных). */
  first: number | null;
  firstRng: number | null;
  firstMen: number | null;
  /** Расхождения первого расходящегося кадра. */
  firstDiffs: FrameDiff[];
  /** Пропущенные кадры (шаг перескочил кадр — сверка не видела его). */
  skipped: number;
}

export function newTrack(record: BattleRecord, from = 1): BattleTrack {
  return { record, from, checked: from - 1, compared: 0, first: null, firstRng: null, firstMen: null, firstDiffs: [], skipped: 0 };
}

/** Сверить текущий кадр порта (зовётся после каждого шага); кадр не новый — ничего. Вернёт проверку кадра. */
export function trackStep(t: BattleTrack, s: GameState): FrameCheck {
  const c = checkFrame(s, t.record);
  if (c.f <= t.checked) return c;
  if (c.f > t.checked + 1) t.skipped += c.f - t.checked - 1;
  t.checked = c.f;
  if (!c.recorded) return c;
  t.compared++;
  const rng = c.diffs.some(d => d.man < 0), men = c.diffs.some(d => d.man >= 0);
  if (rng && t.firstRng === null) t.firstRng = c.f;
  if (men && t.firstMen === null) t.firstMen = c.f;
  if (c.diffs.length && t.first === null) { t.first = c.f; t.firstDiffs = c.diffs; }
  return c;
}

/** Строка расхождения для таблицы: «номер, поле, порт против эталона». */
export function diffText(d: FrameDiff): string {
  const who = d.man < 0 ? 'ГСЧ' : `№${d.man}`;
  return d.field === 'missing' ? `${who}: нет у порта (у эталона hp ${d.oracle})` : `${who} ${d.field}: порт ${d.port ?? '—'} / эталон ${d.oracle}`;
}

/** Номера людей с расхождениями (для пометок на карте). */
export const divergentMen = (ds: readonly FrameDiff[]): number[] => [...new Set(ds.filter(d => d.man >= 0).map(d => d.man))];
