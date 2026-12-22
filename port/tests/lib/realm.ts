// Общее для тестов Realm (этап 10): новая партия, параметры, мир (tribe%d.dsc), контекст модуля, прогон суток.
import { parseDsc } from '@loaders/formats/dsc.ts';
import {
  resolveModules, type Command, type GameEvent, type GameState, type Man, type Params, type SimContext,
  type TribeDescr, type World, rngInit,
} from '../../src/core/index.ts';
import { REGISTRY } from '../../src/registry.ts';
import { gameFile } from './data.ts';
import { selap, start } from './economy.ts';
import { stepPastLetters } from './letters.ts';

export { selap, start };

const dscCache = new Map<number, TribeDescr | null>();
/** tribe%d.dsc из файлов игры (TRIBE_FIELDS загрузчика этапа 2). */
export function tribeDescr(t: number): TribeDescr | null {
  if (!dscCache.has(t)) {
    try {
      const d = parseDsc(gameFile(`data/descr/tribe/tribe${t}.dsc`));
      dscCache.set(t, d.kind === 'tribe' ? Object.values(d.values) : null);
    } catch { dscCache.set(t, null); }
  }
  return dscCache.get(t)!;
}

export const world = (): World => ({ terrain: () => null, tribeDescr });

/** Контекст модуля для прямых вызовов (ГСЧ — состояния). */
export function ctxOf(s: GameState, params: Params = selap(), events: GameEvent[] = [], withWorld = true): SimContext {
  const ctx: SimContext = {
    params, rng: s.rng.main, emit: e => { events.push(e); },
    dispatch: c => { events.push({ type: 'unhandled', command: c, reason: 'dispatch (тест)' }); },
    tribeDescr: withWorld ? tribeDescr : undefined,
  };
  return ctx;
}

/** Набор: realm настоящий, остальное — заглушки (экономика — по желанию). */
export const realmMods = (spec = 'realm=original') => resolveModules(spec, REGISTRY);

/** Прогнать `days` суток Realm по одному (dt = мс_на_сутки), команды — в первом такте. */
export function runDays(s: GameState, days: number, commands: Command[] = [], spec = 'realm=original', params: Params = selap()): GameEvent[] {
  const mods = realmMods(spec), ev: GameEvent[] = [];
  s.timer.locks = 0;
  for (let d = 0; d < days; d++) {
    ev.push(...stepPastLetters(s, { dtUs: s.save.game.realm.msPerDay * 1000, commands: d === 0 ? commands : [] }, mods, params, world()));
  }
  return ev;
}

/** Человек для собранных состояний: каста, племя, номер; HP/сытость — заданы. */
export function man(caste: number, tribe: number, index: number, o: Partial<Man> = {}): Man {
  return {
    caste, voidPosReason: 0, unk100: 0, patrol: new Array(18).fill(0), index, sphere: 5, bonus: [0, 0, 0, 0], leadPct: [100, 100, 100, 100],
    cur: [120, 12000, 40, 30], max: [120, 12000, 40, 30], xp: 0, food: 200, visionBase: 8, unk87: 0, magicRes: [0, 0, 0, 0, 0],
    meleeRes: 0, missileRes: 0, tribe, unk1a0: 0, casteField: caste, unkB1: 0, dir: 0, doing: 0, cargo: [0, 0, 0, 0, 0, 0, 0],
    items: [], unkDa: 0, unkDc: 0, poisoned: 0, poisonImmune: 0, building: 0, x: 10, y: 10, unkF8: 0, unkFa: 0, unk1bc: 0, unk1bd: 0,
    unk1be: [0, 0, 0, 0, 0, 0, 0, 0], unk28: 0, unk1fe: [0, 0, 0, 0, 0, 0, 0, 0], grids: null, ...o,
  };
}
export { rngInit };
