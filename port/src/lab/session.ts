// Сессия лаборатории: состояние каталога + набор модулей + управляемый прогон. Чистый код (браузер и node).
// Время идёт только шагами фиксированной длины `dt` (runner.stepBy) — настенные часы в симуляцию не попадают,
// поэтому адрес с `t` воспроизводим. Первый такт несёт команды старта из адреса (resume / timeScale).

import {
  createRunner, describeModules, paramsFromSelap, resolveModules, SELAP_PATH,
  type Command, type GameEvent, type GameState, type ModuleRegistry, type ModuleSet, type Params, type Runner,
} from '../core/index.ts';
import type { LabAddress, TimedCommand } from './address.ts';
import { enteredProvinces, labWorld, type LabWorld } from './world.ts';
import { findEntry, type CatalogEntry, type StateSource, type WorkFile } from './catalog.ts';
import { REGISTRY } from '../registry.ts';

/** Сколько записей журнала событий держать. */
export const LOG_LIMIT = 200; // число: длина журнала лаборатории

export interface LogRecord { tick: number; events: GameEvent[] }

export interface Session {
  entry: CatalogEntry;
  variant?: string;
  address: LabAddress;
  state: GameState;
  modules: ModuleSet;
  params: Params;
  /** Файлы игры (ресурсы видов-кадров: картинки, шрифты — этап 6). */
  files: StateSource['files'];
  /** Источник состояний (этап 21: вид «звук» открывает по нему свой прогон того же адреса с первого такта). */
  src: StateSource;
  runner: Runner;
  /** Журнал: такты, в которых были события (последние LOG_LIMIT). */
  log: LogRecord[];
  /** События последнего такта. */
  last: GameEvent[];
  /** Сделано тактов (= адресное t после открытия). */
  ticks: number;
  /** Команды по тактам: из адреса (`cmd=`) и посланные из вида (send) — пишутся в адрес. */
  cmds: TimedCommand[];
  /** Карта провинций для правил входа (шов World, как в приложении). */
  world: LabWorld;
  /** Файлы work/ источника (записи эталона к состоянию — этап 26); нет источника — null. */
  work(f: WorkFile): Promise<Uint8Array | null>;
  /** Наблюдатели шага: зовутся после каждого такта (этап 26: сверка кадра с записью эталона). */
  observers: ((s: Session) => void)[];
  /** Послать команду ядра перед следующим тактом (запоминается в cmds — адрес воспроизводит её). */
  send(c: Command): Promise<void>;
  /** Один такт. */
  step(): GameEvent[];
  /** Такты до события `days` (не больше `limit`); вернёт число сделанных тактов. */
  stepDay(limit?: number): number;
}

/** Команды первого такта по адресу. */
export function startCommands(a: LabAddress): Command[] {
  const c: Command[] = [];
  if (a.game === 'run') c.push({ type: 'resume' });
  if (a.scale !== undefined) c.push({ type: 'timeScale', value: a.scale });
  return c;
}

/** Предел тактов «до суток»: сутки в мкс / dt + запас (если время заперто — суток не будет). */
export function dayStepLimit(s: GameState, dtUs: number): number {
  const msPerDay = Math.max(1, s.save.game.realm.msPerDay);
  return Math.ceil((msPerDay * 1000) / Math.max(1, dtUs)) + 2; // число: мкс в мс и запас в два такта (не баланс)
}

let paramsCache: { files: unknown; params: Params } | undefined;

export async function loadParams(src: StateSource): Promise<Params> {
  if (paramsCache?.files === src.files) return paramsCache.params;
  const params = paramsFromSelap(await src.files.read(SELAP_PATH));
  paramsCache = { files: src.files, params };
  return params;
}

/** Открыть сессию по адресу: состояние из каталога, модули, t тактов. `before` — до первого такта (вид ставит наблюдателей
 *  шага: этап 26 — сверка каждого кадра с записью эталона, включая первые t). */
export async function openSession(
  cat: readonly CatalogEntry[], src: StateSource, a: LabAddress, registry: ModuleRegistry = REGISTRY,
  before?: (s: Session) => Promise<void> | void,
): Promise<Session> {
  const { entry, variant } = findEntry(cat, a.state);
  const state = await entry.load(src, variant);
  const modules = resolveModules(a.modules, registry);
  const params = await loadParams(src);
  const world = labWorld(src.files, state);
  await world.ready;
  const cmds = [...a.cmds ?? []];
  for (const i of enteredProvinces(cmds.map(c => c.cmd))) await world.prepare(i);
  const runner = createRunner(state, modules, params, undefined, world);
  runner.halted = true;
  const s: Session = {
    entry, variant, address: a, state, modules, params, files: src.files, src, runner, log: [], last: [], ticks: 0, cmds, world,
    work: f => src.work(f), observers: [],
    async send(c) {
      for (const i of enteredProvinces([c])) await world.prepare(i);
      s.cmds.push({ tick: s.ticks, cmd: c });
    },
    step() {
      if (s.ticks === 0) for (const c of startCommands(a)) runner.send(c);
      for (const c of s.cmds) if (c.tick === s.ticks) runner.send(c.cmd);
      const ev = runner.stepBy(a.dt);
      s.ticks++;
      s.last = ev;
      if (ev.length) {
        s.log.push({ tick: state.tick, events: ev });
        if (s.log.length > LOG_LIMIT) s.log.splice(0, s.log.length - LOG_LIMIT);
      }
      for (const o of s.observers) o(s);
      return ev;
    },
    stepDay(limit = dayStepLimit(state, a.dt)) {
      for (let i = 1; i <= limit; i++) if (s.step().some(e => e.type === 'days')) return i;
      return limit;
    },
  };
  await before?.(s);
  for (let i = 0; i < a.t; i++) s.step();
  return s;
}

/** Какие аспекты настоящие, какие заглушки (по имени реализации). */
export const STUB_IMPLS: ReadonlySet<string> = new Set(['stub', 'mute', 'stopped']);

export function moduleRows(m: ModuleSet): { aspect: string; impl: string; stub: boolean }[] {
  return Object.entries(describeModules(m)).map(([aspect, impl]) => ({ aspect, impl: impl ?? '', stub: STUB_IMPLS.has(impl ?? '') }));
}
