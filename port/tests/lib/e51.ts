// Этап 51, кусок Э (критерий 11): автобой Emulate с выжившими не-бойцами побеждённого — сцены эталона e-win / e-lose
// (stages/51-verify-tails-2/src/e_oracle.py поверх съёмщика автобоя этапа 10; work/51-verify-tails-2/e/scenarios/<сцена>/:
// before.tsg = K0 этапа 10, frames.jsonl — люди и ГСЧ по кадрам провинции до Emulate, after.tsg — сохранение эталона после;
// срез в git — stages/51-verify-tails-2/out/records-e/<сцена>.json).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  createManObject, IS_LEADER_CASTE, loadGame, menOf, resolveModules, rngInit, rngNext, stepInPlace, PROVINCE_FRAME_US,
  type Command, type GameEvent, type GameState, type Man, type SaveData,
} from '../../src/core/index.ts';
import { readSave } from '../../src/core/save/index.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { workDir } from './data.ts';
import { selap } from './realm.ts';
import { playWorld } from '../playthrough/lib/play.ts';

export const E51_RECREATE = '…/0-oracle/out/lock python3 -I stages/51-verify-tails-2/src/e_oracle.py run e-win,e-lose && … slice';
export const PROV = 25; // число: провинция игрока Halls of Freedom (K0 этапа 10)
export const eDir = (id: string): string => join(workDir(), '51-verify-tails-2/e/scenarios', id);
const recPath = (id: string) => join(repoRoot, 'stages/51-verify-tails-2/out/records-e', `${id}.json`);
export const hasERecord = (id: string): boolean => existsSync(recPath(id));
export const hasEScene = (id: string): boolean => existsSync(join(eDir(id), 'before.tsg')) && existsSync(join(eDir(id), 'after.tsg'));

/** Человек кадра эталона «до» (rlib этапа 10): характеристики, племя, каста, сфера, лидер (указатель). */
export interface EMan { leader: number; hp: number; st: number; att: number; def: number; mhp: number; mst: number; matt: number; mdef: number; tribe: number; caste: number; sphere: number; food: number; xp: number }
/** Срез сцены: люди кадра «до» (созданные консолью; племя 9 — нет), журнал ходов, итог эталона по after.tsg. */
export interface ERecord {
  id: string; frame: number; rng: { count: number; x: number }; turns: [number, number][];
  pre: Record<string, EMan>;
  /** Кадр «после» (окно итогов): [племя, каста, HP] людей сцены и ГСЧ. */
  lastFrame: { f: number; rng: { count: number; x: number }; men: Record<string, number[]> };
  after: { owner: number; castes: Record<string, number>; men: Record<string, [number, number, number]> };
}
export const eRecord = (id: string): ERecord => JSON.parse(readFileSync(recPath(id), 'utf8')) as ERecord;

/** Живые люди провинции: «племя:каста» → число (призраки и мёртвые — нет). */
export function castesIn(save: SaveData, prov: number): Record<string, number> {
  const o: Record<string, number> = {};
  save.game.realm.provinces.items[prov].men.forEach(l => {
    for (const m of menOf(l)) if (m.cur[0] > 0 && m.doing !== 2 && m.doing !== 10) o[`${m.tribe}:${m.caste}`] = (o[`${m.tribe}:${m.caste}`] ?? 0) + 1; // число: doing 2, 10 — мёртв, призрак
  });
  return Object.fromEntries(Object.entries(o).sort());
}
/** Люди провинции по номеру: [племя, каста, жив]. */
export function menIn(save: SaveData, prov: number): Record<string, [number, number, number]> {
  const o: Record<string, [number, number, number]> = {};
  save.game.realm.provinces.items[prov].men.forEach(l => {
    for (const m of menOf(l)) o[m.index] = [m.tribe, m.caste, m.cur[0] > 0 && m.doing !== 2 && m.doing !== 10 ? 1 : 0]; // число: doing 2, 10
  });
  return o;
}

/** Состояние «до»: before.tsg + люди кадра эталона перед Emulate в списки закрытой провинции (касты-командиры — отрядом без членов) (без места — место даёт вход
 *  в провинцию, как после Load); характеристики — из кадра, прочее — конструктор касты. */
export function preState(id: string, rec: ERecord): GameState {
  const s = loadGame(new Uint8Array(readFileSync(join(eDir(id), 'before.tsg'))));
  const p = s.save.game.realm.provinces.items[PROV], P = selap(), rng = rngInit(0);
  const ents = Object.entries(rec.pre).map(([i, m]) => [+i, m] as [number, EMan]).sort((a, b) => a[0] - b[0]);
  for (const [i, f] of ents) {
    const m: Man = createManObject(f.caste, f.tribe, i, [100, 100, 100, 100], P, rng); // число: качество племени 100 % (не влияет: характеристики из кадра)
    m.cur = [f.hp, f.st, f.att, f.def]; m.max = [f.mhp, f.mst, f.matt, f.mdef]; m.food = f.food; m.xp = f.xp;
    m.x = VOID; m.y = VOID; m.voidPosReason = 0; m.building = 0;
    if (IS_LEADER_CASTE[f.caste]) p.men[f.tribe].groups.push({ leader: m, members: [] }); else p.men[f.tribe].singles.push(m); // погонщик — командир без отряда (как `man lamadriver`)
  }
  return s;
}
const VOID = 0xffff; // число: клетка «без места»

/** Модули сцены: все настоящие, кроме ИИ. Люди эталона созданы консолью ВНУТРИ провинции — в команды тактического ИИ
 *  (cAITeam, строятся при входе) не попадают: у эталона ни один мечник не стал командиром (кадр «до», after.tsg). У порта
 *  люди есть уже при входе — настоящий ИИ при входе повышает лучшего в Comm1 (cAITeam::Refresh), это меняет порядок списков,
 *  цели ударов и номера. Поэтому ИИ — заглушка (подмостки сцены, не правило игры). */
export const E_MODULES = PLAY_MODULES.split(',').filter(x => !x.startsWith('ai=')).join(',');

/** Игра вводом: вход в 25 (кнопкой Realm), `frames` кадров провинции, окно выхода → Emulate → Yes (команда provinceEmulate),
 *  выход в Realm. Все модули настоящие (PLAY_MODULES). Возврат — состояние и события. */
export async function playEmulate(s: GameState, frames = 1, rng?: { count: number; x: number }, shift = 0, spec = E_MODULES): Promise<{ s: GameState; ev: GameEvent[] }> {
  const world = await playWorld(s, [PROV]), mods = resolveModules(spec, REGISTRY), P = selap(), ev: GameEvent[] = [];
  const tick = (cmds: Command[], dt: number) => { ev.push(...stepInPlace(s, { dtUs: dt, commands: cmds }, mods, P, world)); };
  s.timer.locks = 0;
  tick([{ type: 'enterProvince', province: PROV }], 0);
  for (let k = 0; k < frames; k++) tick([], PROVINCE_FRAME_US);
  const player = s.save.game.playerTribe;
  if (rng) { s.rng.main = { ...rng }; for (let k = 0; k < shift; k++) rngNext(s.rng.main); } // ГСЧ эталона в кадре «до» (+ вызовы кадра кнопки)
  tick([{ type: 'provinceEmulate', tribe: player, province: PROV } as Command], 0);
  if (s.screen.kind === 'province') tick([{ type: 'leaveProvince' }], 0);
  return { s, ev };
}
export const oracleAfter = (id: string): SaveData => readSave(new Uint8Array(readFileSync(join(eDir(id), 'after.tsg'))));
