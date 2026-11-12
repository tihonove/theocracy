// Общее для тестов экономики: новая партия Prophecy (newGame ядра: init.dat + playerTribe 0 …), параметры selap.txt
// (с подменой — как прогон B этапа 4), контекст модуля, провинция игрока, «консольные» люди.
import {
  defaultParams, homeProvince, newGame, paramsFromSelap, SELAP_PATH, BUILDING_TYPES, CASTES,
  type Building, type GameEvent, type GameState, type Man, type ParamKey, type Params, type Province, type SimContext,
} from '../../src/core/index.ts';
import { freeManIndex } from '../../src/economy/index.ts';
import { gameFile } from './data.ts';

let cachedSelap: Params | null = null;
/** Параметры из selap.txt игры. */
export function selap(): Params { return (cachedSelap ??= paramsFromSelap(gameFile(SELAP_PATH))); }
/** Параметры с подменой ключей (как изменённый selap.txt прогона B этапа 4). */
export const withParams = (over: Partial<Record<ParamKey, number>>, base: Params = selap()): Params => ({ ...base, ...over }) as Params;
export { defaultParams };

/** Стартовое состояние экономики — новая партия Prophecy (newGame ядра). */
export const start = (): GameState => newGame(gameFile('data/campaign/init.dat'));

/** Провинция игрока (Halls of Freedom, №25). */
export const hall = (s: GameState): Province => homeProvince(s.save);
export const hallIndex = (s: GameState): number => s.save.game.realm.provinces.items.indexOf(hall(s));

export interface TestCtx extends SimContext { events: GameEvent[] }
export function ctxOf(s: GameState, params: Params = selap()): TestCtx {
  const events: GameEvent[] = [];
  const ctx: TestCtx = { params, rng: s.rng.main, events, emit: e => { events.push(e); }, dispatch: () => { throw new Error('dispatch'); } };
  return ctx;
}

export const typeId = (name: string): number => BUILDING_TYPES.indexOf(name);
export const casteId = (name: string): number => CASTES.indexOf(name);
/** Первое здание типа в провинции. */
export const first = (p: Province, name: string): Building => {
  const b = p.buildings.find(x => x.type === typeId(name));
  if (!b) throw new Error(`нет здания ${name}`);
  return b;
};

/** Человек консольной команды эталона «man <каста> 0 n» (сценарии verified.md): копия любого человека сохранения с другой
 *  кастой — только подмостки теста (характеристики не важны проверке), не логика порта. */
export function consoleMan(s: GameState, p: Province, caste: string, tribe = 0): Man {
  const any = p.men[tribe].singles.find(m => m.workBuilding !== undefined)!;
  const m: Man = { ...structuredClone(any), caste: casteId(caste), casteField: casteId(caste), index: freeManIndex(s.save), workBuilding: 0, building: 0 };
  p.men[tribe].singles.push(m);
  return m;
}
