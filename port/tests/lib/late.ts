// Харнесс поздней игры (этап 28, кусок К1): сцены миссий 2–12 против эталона. Записи — work/28-verify-late/scenes/<сцена>/
// (снимает stages/28-verify-late/src/late_oracle.py; манифест stages/28-verify-late/out/manifest-late.sha256), срезы в git —
// stages/28-verify-late/out/records/<сцена>.json. Порт идёт со всеми настоящими модулями (PLAY_MODULES) от before.tsg
// (Load эталона: ГСЧ (0, 42) — как loadGame порта) теми же шагами, что эталон: сутки до той же даты, `date` (только дата),
// вход в провинцию (щелчком или автовход по брифингу) — столько же кадров провинции, выход (окно выхода при чужих:
// Return = Escape → MissionList_FailAll, Province_EmulatedEscape, выход). Сверка:
//   каждые сутки (строка day.jsonl с датой D — после суточного шага D−1): ГСЧ, владельцы, обработчик миссий целиком,
//   казна, мана, отношения и ИИ племён (хеш), отряды Realm;
//   события: окна-свитки (ключ текста порта — в какие сутки), люди провинции по племени и касте сразу после входа,
//   обработчик и владельцы после выхода.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  loadGame, menOf, resolveModules, PROVINCE_FRAME_US,
  type Command, type GameEvent, type GameState, type ModuleSet, type SimContext, type SpellBody, type World,
} from '../../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { landingsLeft, liveMission, timer } from '../../src/missions/index.ts';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { parseTextFile } from '@loaders/formats/rsa4096.ts';
import { gameFile, workDir } from './data.ts';
import { selap } from './realm.ts';
import { fnv, playWorld } from '../playthrough/lib/play.ts';
import { diffPaths } from '../playthrough/lib/control.ts';
import { stepPastLetters } from './letters.ts';

/** Суток сверх дня конца партии эталона, которые порт ещё может пройти (конец позже — расхождение видно в тесте). */
const END_SLACK = 2; // число: сутки запаса
/** Предел тактов «суток» одного шага (длинные сцены К2: голод — годы). */
const MAX_TICKS = 4000; // число: предел тактов
/** Сдвиг счётчика кадров эталона относительно кадров провинции порта (0 — по окнам итога М9/М11, scenarios.md). */
export const ENTRY_LAG = 0; // число: кадров сдвига счётчика эталона (не баланс)
export const RECREATE = 'python3 -I stages/28-verify-late/src/late_oracle.py <сцена> && … slice <сцена> (живой эталон; stages/28-verify-late/out/scenarios.md)';
export const sceneDir = (id: string): string => join(workDir(), '28-verify-late/scenes', id);
export const hasScene = (id: string): boolean => existsSync(join(sceneDir(id), 'before.tsg'));
const recPath = (id: string) => join(repoRoot, 'stages/28-verify-late/out/records', `${id}.json`);
export const hasRecord = (id: string): boolean => existsSync(recPath(id));

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Mh { cur: number; missions: number[][]; timers: (number | null)[][]; spainEntered: number }
export interface ProvWatch { men: Record<string, number>; stock: number[] }
export interface Daily { day: number; rng: [number, number]; owners: number[]; jewel: number[]; mana: number[][]; rel: string; ai: string; units: number[][]; mh: Mh; extra?: Record<string, ProvWatch> }
export interface Ev { kind: string; day: number; frame: number; rng: { count: number; x: number }; lines?: number; where?: string; prov?: any; by?: Record<string, number>; mh?: Mh; owners?: number[]; log?: string[]; items?: number[][] }
export interface Step { step: any[]; day: number; date: string; rng: { count: number; x: number }; frame: number }
export interface SceneRecord {
  id: string; desc: string; base: string; edited: string; prepSteps: Step[] | null; loaded: { day: number; rng: { count: number; x: number }; mh: Mh };
  steps: Step[]; events: Ev[]; missed: number[][]; err: string | null; gameEnd?: number; daily: Daily[];
}
export const sceneRecord = (id: string): SceneRecord => JSON.parse(readFileSync(recPath(id), 'utf8')) as SceneRecord;

/** Обработчик миссий порта в формате памяти оригинала (mlib.mh_state): миссия [день, complete, active, initialized,
 *  timeIsActive, endDelay, finished, firstTime], таймер [день, missionNo, fired, armed, landingsLeft|null]. */
export function mhOf(s: GameState): Mh {
  const h = s.save.game.missions, P = selap();
  return {
    cur: h.day,
    missions: h.missions.map((m, i) => {
      const l = liveMission(s, P, i + 1);
      return [m.day, m.flags[0], m.flags[1], m.flags[2], m.flags[3], l.endDelay, l.finished ? 1 : 0, m.flags[4]];
    }),
    timers: h.timers.map((t, k) => [t.day, ...t.flags, t.extra.length ? landingsLeft(timer(s, k)) : null]),
    spainEntered: s.save.game.realm.unk838,
  };
}

/** Канон ИИ и отношений (тот же, что late_oracle.py ai_key / rel_key). */
export function aiKey(s: GameState): string {
  const g = s.save.game;
  return fnv([1, 2, 3, 4, 5, 6, 7].map(t => { // число: племена с ИИ державы
    const a = g.empireAI[t];
    return !a ? '-' : `${a.state},${a.lastGrowthTime};` + a.provinces.map(p => [p.army | 0, p.armyRemainder | 0, p.days, p.capitalArmy, p.fadeDays].join(',')).join(';');
  }).join('|'));
}
export const relKey = (s: GameState): string => fnv(s.save.game.tribes.slice(0, 8).map(t => [...t.relation, ...t.modification].join(',')).join('|')); // число: племена 0…7

/** Строка трассы порта в формате среза. */
export function dailyOf(s: GameState): Daily {
  const g = s.save.game, r = g.realm;
  return {
    day: r.day, rng: [s.rng.main.count, s.rng.main.x >>> 0], owners: r.provinces.items.map(p => p.owner),
    jewel: g.tribes.slice(0, 8).map(t => t.jewel), mana: g.tribes.slice(0, 8).map(t => t.mana), rel: relKey(s), ai: aiKey(s), // число: племена 0…7
    units: r.realmUnits.items.map(u => [u.fields[12], u.fields[4], u.fields[0] - 1, u.id - 1, u.fields[3]]), // число: поля F realm/model.ts (army, tribe, province+1, town+1, bothEaters)
    mh: mhOf(s),
  };
}

/** Трасса К2 (late_oracle.py prov_watch): люди в списках провинции по племенам (отряды с членами + одиночки, живые и мёртвые)
 *  и Σ запаса построек провинции по 7 ресурсам. */
export function watchOf(s: GameState, provs: number[]): Record<string, ProvWatch> {
  const out: Record<string, ProvWatch> = {};
  for (const i of provs) {
    const p = s.save.game.realm.provinces.items[i], men: Record<string, number> = {};
    p.men.forEach((l, t) => { const n = l ? menOf(l).length : 0; if (n) men[String(t)] = n; });
    const stock = [0, 0, 0, 0, 0, 0, 0]; // число: 7 ресурсов
    for (const b of p.buildings) b.stock.forEach((v, r) => { stock[r] += v; });
    out[String(i)] = { men, stock };
  }
  return out;
}

/** Люди провинции по «племя:каста:alive|dead» (как prov_snapshot эталона: все, у кого prov — эта провинция). */
export function menBy(s: GameState, i: number): Record<string, number> {
  const p = s.save.game.realm.provinces.items[i], by: Record<string, number> = {};
  const all = [...p.men.flatMap(l => (l ? menOf(l) : [])), ...p.enterPositions.flatMap(e => menOf(e.men))];
  for (const m of all) {
    const k = `${m.tribe}:${m.caste}:${m.cur[0] > 0 && m.doing !== 2 && m.doing !== 10 ? 'alive' : 'dead'}`; // число: doing 2 умирает, 10 призрак
    by[k] = (by[k] ?? 0) + 1;
  }
  return by;
}
/** Предметы на земле провинции (cMitemObj, племя 9, живые): клетки [x, y] по порядку (как `items` среза эталона). */
export function itemsOn(s: GameState, i: number): number[][] {
  const p = s.save.game.realm.provinces.items[i];
  const l = p.men[9]; // число: племя 9 — предметы
  return (l ? menOf(l) : []).filter(m => m.cur[0] > 0).map(m => [m.x, m.y]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}
export const alive = (by: Record<string, number>): Record<string, number> =>
  Object.fromEntries(Object.entries(by).filter(([k]) => k.endsWith(':alive')).sort());

export interface SceneRun {
  s: GameState; ev: GameEvent[];
  /** Расхождения суток: [день, пути «порт ≠ эталон»]. */
  daily: { day: number; diff: string[] }[];
  lines: number;
  /** ГСЧ в провинции: [метка, порт, эталон]. */
  rngTrace: [string, number, number][];
  /** Окна-свитки порта: [сутки обработчика миссий в момент, ключ текста]. */
  windows: [number, string][];
  /** Конец партии у порта (событие outcome): сутки Realm, исход, код Realm_CheckGameEnd. */
  end?: { day: number; result: string; code?: number };
  /** Входы в провинцию: снимок порта после входа и после выхода. */
  visits: { prov: number; auto: boolean; itemsPort: number[][]; itemsOracle?: number[][]; byPort: Record<string, number>; byOracle: Record<string, number> | undefined; frames: number; mhInside: Mh; mhInsideOracle?: Mh; mhAfter: Mh; mhAfterOracle?: Mh; ownersAfter: number[]; ownersAfterOracle?: number[]; escape: boolean }[];
}

/** Повтор сцены портом. `fix` — правка состояния перед прогоном (подмостки, если нужны тесту). */
export async function replayScene(id: string, opts: {
  mods?: ModuleSet; world?: World; onEnter?: (s: GameState, prov: number) => void;
  /** Другой каталог сцен и срез (этап 41, кусок Б: work/41-verify-tails/b/scenes, stages/41-verify-tails/out/records-b). */
  dir?: string; rec?: SceneRecord;
  /** После каждого кадра провинции: номер кадра по счётчику эталона (подмостки консоли провинции — в свой кадр). */
  onFrame?: (s: GameState, prov: number, oracleFrame: number, body: SpellBody | null) => Command[] | void;
} = {}): Promise<SceneRun> {
  const rec = opts.rec ?? sceneRecord(id);
  const s = loadGame(new Uint8Array(readFileSync(join(opts.dir ?? sceneDir(id), 'before.tsg'))));
  const provs = [...new Set([...rec.events.filter(e => e.kind === 'inside0' || e.kind === 'enterClick').map(e => (e as any).prov ?? 0),
    ...rec.events.filter(e => e.kind === 'autoEnter').map(() => -1)].filter(p => p >= 0))];
  const enterProvs = rec.steps.filter(st => st.step[0] === 'enter').map(st => st.step[1] as number);
  const autoProvs = [28, 38]; // число: провинции автовхода М3/М4 (28) и М10 (38) — карты грузятся заранее
  // мир: карты провинций (вход), тексты игры (data/mission/mancfg/misiNNN.man — World.gameText, как /play.html)
  const world = opts.world ?? { ...await playWorld(s, [...new Set([...provs, ...enterProvs, ...autoProvs])]), gameText: (p: string) => parseTextFile(gameFile(p)).data };
  const mods = opts.mods ?? resolveModules(PLAY_MODULES, REGISTRY), P = selap();
  const out: SceneRun = { s, ev: [], daily: [], lines: 0, windows: [], visits: [], rngTrace: [] };
  // ГСЧ суток, в которые время встало на сообщении (событие message), — из события: строку day.jsonl DayTracer мог снять посреди
  // прохода провинций FUN_081faba0 ✅ b-m4, 523576 (этап 91; так же c6-years этапа 20, Р-3)
  const stopped = new Map(rec.events.filter(e => e.kind === 'message').map(e => [e.day, e.rng]));
  const lines = new Map(rec.daily.map(l => {
    const r = stopped.get(l.day);
    return [l.day, r ? { ...l, rng: [r.count, r.x] as [number, number] } : l];
  }));
  const tick = (cmds: Command[], dt: number): GameEvent[] => {
    const e = stepPastLetters(s, { dtUs: dt, commands: cmds }, mods, P, world);
    out.ev.push(...e);
    for (const x of e) if (x.type === 'missionInfo') out.windows.push([s.save.game.missions.day, (x as any).text]); // сутки обработчика (DailyTick)
    for (const x of e) if (x.type === 'outcome' && !out.end) out.end = { day: s.save.game.realm.day, result: (x as any).result, code: (x as any).code };
    return e;
  };
  const check = (): void => {
    const l = lines.get(s.save.game.realm.day);
    if (!l) return;
    out.lines++;
    const port = dailyOf(s);
    if (l.extra) port.extra = watchOf(s, Object.keys(l.extra).map(Number));
    const d = diffPaths(port, l);
    if (d.length) out.daily.push({ day: l.day, diff: d });
  };
  // события эталона по порядку: входы (щелчком и автовход) — снимки и выход
  const insides = rec.events.filter(e => e.kind === 'inside0');
  const exits = rec.events.filter(e => e.kind === 'exitStart');
  const exited = rec.events.filter(e => e.kind === 'exited');
  const exitWin = rec.events.filter(e => e.kind === 'exitWindow');
  let visit = 0;
  const handleProvince = (auto: boolean): void => {
    if (s.screen.kind !== 'province') return;
    const prov = s.screen.province;
    const o = insides[visit], x = exits[visit], xd = exited[visit];
    opts.onEnter?.(s, prov);
    let byPort = menBy(s, prov), itemsPort = itemsOn(s, prov);
    const mhInside = mhOf(s);
    // кадры провинции эталона от снимка после входа до выхода: окно выхода не модальное — кадры идут, пока игрок жмёт
    // Return; FailAll — в кадре окна итога (оно модальное); без окна выхода — до Escape
    // Return; FailAll — в кадре окна итога (оно модальное); без окна выхода — до кадра выхода
    const end = xd?.frame ?? x?.frame ?? 0;
    // кадр входа = счётчик кадров эталона в последнем событии на Realm перед входом (окно миссии и брифинг модальны)
    const oi = o ? rec.events.indexOf(o) : -1;
    const e0 = rec.events.slice(0, Math.max(0, oi)).reverse().find(e => ['enterClick', 'enterInfo', 'briefing'].includes(e.kind))?.frame ?? 0;
    out.rngTrace.push([`${prov}:enter@${e0}`, s.rng.main.count, -1]);
    // счётчик кадров эталона (0x84ca135, инкремент в начале cProvince::Do) = число кадров провинции порта (ENTRY_LAG = 0):
    // М9/М11 — исход в Start, окно итога эталона на кадре 27 = 1 + MISSION_END_SHOW_DELAY (как порт)
    const frames = o && x ? end - e0 + ENTRY_LAG : 0;
    const marks = rec.events.slice(Math.max(0, oi)).filter(e => ['inside0', 'inside1', 'exitStart', 'exitWindow', 'exitConfirm'].includes(e.kind));
    let mhAt: Mh | undefined;
    let pending: Command[] = []; // приказы подмостков (onFrame) — в следующий кадр
    // вход щелчком (enterProvince) исполняет кадр 1 сразу, автовход — нет ✅ m8 этапа 88: та же сцена по кадрам, счёт = эталону
    const entered = s.screen.frames;
    for (let k = entered + 1; k <= frames; k++) {
      tick(pending, PROVINCE_FRAME_US);
      pending = [];
      if (opts.onFrame) { // тело людей модуля боя (Man_Die и т. п.) — для подмостков консоли провинции
        const ctx = { params: P, terrain: (p: number) => world.terrain(p, s.edgeFramed ?? true), gameText: world.gameText, rng: s.rng.main, emit: (e: GameEvent) => { out.ev.push(e); }, dispatch: () => {} } as unknown as SimContext;
        pending = opts.onFrame(s, prov, e0 + k, mods.combat.spellBody?.(s, prov, ctx) ?? null) ?? [];
      }
      for (const at of marks.filter(e => e.frame === e0 + k - ENTRY_LAG)) {
        out.rngTrace.push([`${prov}:${at.kind}@${at.frame}`, s.rng.main.count, at.rng.count]);
      }
      // снимок эталона со счётчиком f сделан посреди кадра f (счётчик растёт в начале cProvince::Do, проверка миссий — шаг 13):
      // обработчик = порт после кадра f − e0
      // и люди с предметами — тоже (М10: к кадру 77 трое рабов уже убиты — это не «лишние» люди порта; этап 88)
      if (o && k === o.frame - e0) { mhAt = mhOf(s); byPort = menBy(s, prov); itemsPort = itemsOn(s, prov); }
    }
    const escape = !!(x && exitWin.some(w => w.frame >= x.frame && (!xd || w.frame <= xd.frame)));
    const player = s.save.game.playerTribe;
    if (escape) tick([{ type: 'missionsFailAll', tribe: player } as Command, { type: 'provinceEscape', tribe: player, province: prov } as Command], 0);
    tick([{ type: 'leaveProvince' }], 0);
    out.visits.push({ prov, auto, itemsPort, itemsOracle: o?.items, byPort, byOracle: o?.by, frames, mhInside: mhAt ?? mhInside, mhInsideOracle: o?.mh, mhAfter: mhOf(s), mhAfterOracle: xd?.mh,
      ownersAfter: s.save.game.realm.provinces.items.map(p => p.owner), ownersAfterOracle: xd?.owners, escape });
    visit++;
  };
  s.timer.locks = 0;
  let attacked = 0;
  for (const st of rec.steps) {
    const kind = st.step[0] as string;
    if (kind.startsWith('date')) { s.save.game.realm.day = st.day; continue; }
    if (kind === 'enter_attacked') { // вход в провинцию, где высадились испанцы (событие attacked эталона: какая; null — высадки к игроку нет)
      const a = rec.events.filter(e => e.kind === 'attacked')[attacked++];
      if (a?.prov == null) continue;
      tick([{ type: 'enterProvince', province: a.prov as number }], 0);
      handleProvince(false);
      continue;
    }
    if (kind === 'enter') {
      tick([{ type: 'enterProvince', province: st.step[1] as number }], 0);
      handleProvince(false);
      continue;
    }
    // сутки по одной на такт до даты, на которой эталон остановился
    days(st.day);
  }
  // конец партии у эталона (GameEnd: шаг не записан) — сутки до дня конца (+ запас), пока партия идёт
  if (rec.gameEnd != null) days(rec.gameEnd + END_SLACK);
  return out;
  function days(until: number): void {
    let guard = 0;
    while (s.save.game.realm.day < until && s.flow === 'playing' && guard++ < MAX_TICKS) {
      const d = s.save.game.realm.day;
      s.timer.locks = 0;
      tick([], s.save.game.realm.msPerDay * 1000); // число: мс → мкс
      if (s.screen.kind === 'province') { handleProvince(true); s.timer.locks = 0; tick([], 0); }
      if (s.save.game.realm.day !== d) check();
    }
  }
}

/** Окна эталона: [вид, сутки обработчика (или Realm), число строк] — свитки Realm (брифинги, окна миссий), окна при входе и итоги. */
export const oracleWindows = (rec: SceneRecord): [string, number, number | undefined][] =>
  rec.events.filter(e => ['briefing', 'enterInfo', 'scroll', 'outcome'].includes(e.kind)).map(e => [e.kind, e.mh?.cur ?? e.day, e.lines]);
export const firstDaily = (r: SceneRun): string => r.daily.length ? `${r.daily[0].day}: ${r.daily[0].diff.slice(0, 10).join('; ')}` : ''; // число: первые 10 путей
