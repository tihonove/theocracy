// Общее для тестов экономики: новая партия Prophecy (newGame ядра: init.dat + playerTribe 0 …), параметры selap.txt
// (с подменой — как прогон B этапа 4), контекст модуля, провинция игрока, «консольные» люди.
import {
  defaultParams, homeProvince, newGame, paramsFromSelap, SELAP_PATH, BUILDING_TYPES, CASTES,
  type Building, type GameEvent, type GameState, type Man, type ParamKey, type Params, type Province, type SimContext,
} from '../../src/core/index.ts';
import { freeManIndex } from '../../src/economy/index.ts';
import { gameFile } from './data.ts';
import { RSA_MAGIC, rsaXor } from '@loaders/formats/rsa4096.ts';

let cachedSelap: Params | null = null;
/** Параметры из selap.txt игры. */
export function selap(): Params { return (cachedSelap ??= paramsFromSelap(gameFile(SELAP_PATH))); }
/** Параметры с подменой ключей (как изменённый selap.txt прогона B этапа 4). */
export const withParams = (over: Partial<Record<ParamKey, number>>, base: Params = selap()): Params => ({ ...base, ...over }) as Params;
export { defaultParams };

/** Байты selap.txt игры с изменёнными строками `КЛЮЧ=значение` — как файл прогона B этапа 4 и сценария Э7
 *  (stages/7-economy/src/economy_oracle.py selap_patch): расшифровать (RSA4096 = XOR двумя ключами), заменить строку,
 *  зашифровать. Каждый ключ должен встретиться ровно один раз. */
export function patchedSelap(changes: Partial<Record<ParamKey, number>>): Uint8Array {
  const raw = gameFile(SELAP_PATH), head = RSA_MAGIC.length;
  if (new TextDecoder('latin1').decode(raw.subarray(0, head)) !== RSA_MAGIC) throw new Error('selap.txt: не RSA4096');
  let txt = new TextDecoder('latin1').decode(rsaXor(raw.subarray(head)));
  for (const [k, v] of Object.entries(changes)) {
    const re = new RegExp(`^${k}=[^\\r\\n]*`, 'gm');
    const n = txt.match(re)?.length ?? 0;
    if (n !== 1) throw new Error(`selap.txt: ключ ${k} встречается ${n} раз`);
    txt = txt.replace(re, `${k}=${v}`);
  }
  const body = Uint8Array.from(txt, c => c.charCodeAt(0));
  const out = new Uint8Array(head + body.length);
  out.set(raw.subarray(0, head)); out.set(rsaXor(body), head);
  return out;
}
/** Параметры из изменённого selap.txt (тот же разбор, что у игры: paramsFromSelap). */
export const fromPatchedSelap = (changes: Partial<Record<ParamKey, number>>): Params => paramsFromSelap(patchedSelap(changes));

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
