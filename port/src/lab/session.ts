// Сессия лаборатории: состояние каталога + набор модулей + управляемый прогон. Чистый код (браузер и node).
// Время идёт только шагами фиксированной длины `dt` (runner.stepBy) — настенные часы в симуляцию не попадают,
// поэтому адрес с `t` воспроизводим. Первый такт несёт команды старта из адреса (resume / timeScale).

import {
  createRunner, describeModules, paramsFromSelap, resolveModules, SELAP_PATH,
  type Command, type GameEvent, type GameState, type ModuleRegistry, type ModuleSet, type Params, type Runner,
} from '../core/index.ts';
import type { LabAddress } from './address.ts';
import { findEntry, type CatalogEntry, type StateSource } from './catalog.ts';
import { REGISTRY } from '../registry.ts';

/** Сколько записей журнала событий держать. */
export const LOG_LIMIT = 200;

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
  runner: Runner;
  /** Журнал: такты, в которых были события (последние LOG_LIMIT). */
  log: LogRecord[];
  /** События последнего такта. */
  last: GameEvent[];
  /** Сделано тактов (= адресное t после открытия). */
  ticks: number;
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

/** Открыть сессию по адресу: состояние из каталога, модули, t тактов. */
export async function openSession(
  cat: readonly CatalogEntry[], src: StateSource, a: LabAddress, registry: ModuleRegistry = REGISTRY,
): Promise<Session> {
  const { entry, variant } = findEntry(cat, a.state);
  const state = await entry.load(src, variant);
  const modules = resolveModules(a.modules, registry);
  const params = await loadParams(src);
  const runner = createRunner(state, modules, params);
  runner.halted = true;
  const s: Session = {
    entry, variant, address: a, state, modules, params, files: src.files, runner, log: [], last: [], ticks: 0,
    step() {
      if (s.ticks === 0) for (const c of startCommands(a)) runner.send(c);
      const ev = runner.stepBy(a.dt);
      s.ticks++;
      s.last = ev;
      if (ev.length) {
        s.log.push({ tick: state.tick, events: ev });
        if (s.log.length > LOG_LIMIT) s.log.splice(0, s.log.length - LOG_LIMIT);
      }
      return ev;
    },
    stepDay(limit = dayStepLimit(state, a.dt)) {
      for (let i = 1; i <= limit; i++) if (s.step().some(e => e.type === 'days')) return i;
      return limit;
    },
  };
  for (let i = 0; i < a.t; i++) s.step();
  return s;
}

/** Какие аспекты настоящие, какие заглушки (по имени реализации). */
export const STUB_IMPLS: ReadonlySet<string> = new Set(['stub', 'mute', 'stopped']);

export function moduleRows(m: ModuleSet): { aspect: string; impl: string; stub: boolean }[] {
  return Object.entries(describeModules(m)).map(([aspect, impl]) => ({ aspect, impl: impl ?? '', stub: STUB_IMPLS.has(impl ?? '') }));
}
