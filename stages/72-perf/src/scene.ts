// Этап 72: сцена «провинция с тысячами людей, бой с пришедшим врагом» из сохранения человека (work/human-saves, в git нет).
// Враг — испанцы тем же кодом, что высадка миссий (src/missions/spain.ts landUnit: отряд Realm племени 6 с силой force и
// командой cUCMDEnter на город провинции); дальше всё — обычные такты всеми модулями игры (PLAY_MODULES): сутки Realm, пока
// отряд не осадит провинцию, затем вход игрока (enterProvince) — расстановка армии испанцев (AISpawnArmy) и бой.
// Отличие от игры: место высадки выбрано нами (у игры — таблица {15, 25, 32, 5}), а не жребием; сила — SPAIN_UNIT2_FORCE.
import { readFileSync } from 'node:fs';
import { createRunner, menOf, resolveModules, type GameEvent, type GameState, type Runner } from '../../../port/src/core/index.ts';
import { loadGame } from '../../../port/src/core/state.ts';
import { labWorld, type LabWorld } from '../../../port/src/lab/world.ts';
import { loadParams } from '../../../port/src/lab/session.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { landUnit } from '../../../port/src/missions/spain.ts';

export const HUMAN = `${process.env.HOME}/workspace/theocracy/work/human-saves`;
export const WORK = `${process.env.HOME}/workspace/theocracy/work/72-perf`;
export const files = diskFiles();
const SPAIN = 6; // число: племя испанцев (src/missions/handler.ts SPAIN)

export interface Scene { name: string; state: GameState; runner: Runner; world: LabWorld; province: number; log: string[] }

export async function openSave(save: string): Promise<{ state: GameState; runner: Runner; world: LabWorld }> {
  const state = loadGame(new Uint8Array(readFileSync(`${HUMAN}/${save}`)));
  const params = await loadParams({ files, async work() { return null; } });
  const world = labWorld(files, state);
  await world.ready;
  const runner = createRunner(state, resolveModules(PLAY_MODULES, REGISTRY), params, undefined, world);
  return { state, runner, world };
}

export function census(s: GameState, p: number): Record<number, number> {
  const by: Record<number, number> = {};
  s.save.game.realm.provinces.items[p].men.forEach((l, t) => { if (l) { const k = menOf(l).filter(m => m.cur[0] > 0).length; if (k) by[t] = k; } });
  return by;
}

/** Сцена: save, провинция, сила испанцев (0 — без врага: «спокойная провинция»). */
export async function buildScene(save: string, province: number, force: number, maxDays = 400, enter = true): Promise<Scene> {
  const { state, runner, world } = await openSave(save);
  const log: string[] = [];
  const say = (t: string) => { log.push(t); };
  const realm = state.save.game.realm;
  say(`${save}: день ${realm.day}, мс/сутки ${realm.msPerDay}; пр. ${province} люди ${JSON.stringify(census(state, province))}`);
  const step = (dt: number, ...cmds: Parameters<Runner['send']>[0][]): GameEvent[] => { for (const c of cmds) runner.send(c); return runner.stepBy(dt); };
  // снять паузу сохранения (Realm), если идёт
  step(0, { type: 'resume' });
  if (force > 0) {
    const town = realm.provinces.items[province].town;
    const u = landUnit(state, town, force);
    say(`высадка: отряд ${u}, город ${town}, сила ${force} (src/missions/spain.ts landUnit)`);
    let days = 0;
    while (days < maxDays && !realm.provinces.items[province].underAttack && realm.provinces.items[province].owner !== SPAIN) {
      const ev = step(realm.msPerDay * 1000);
      for (const e of ev) if (e.type === 'days') days += e.count;
      if (runner.halted) break;
      if (ev.some(e => e.type === 'outcome')) throw new Error('партия кончилась');
      if (realm.unk5c0 && !realm.provinces.items[province].underAttack) { /* осада другой провинции — время стоит */ }
      if (days === 0 && realm.unk5c0) { say('время заперто осадой — вход/выход'); break; }
    }
    say(`через ${days} суток: под атакой ${realm.provinces.items[province].underAttack}, владелец ${realm.provinces.items[province].owner}, осад ${realm.unk5c0}`);
  }
  if (!enter) return { name: `${save}/p${province}/f${force}`, state, runner, world, province, log };
  await world.prepare(province);
  const ev = step(0, { type: 'enterProvince', province });
  const bad = ev.filter(e => e.type === 'unhandled');
  if (bad.length) throw new Error(`вход: ${JSON.stringify(bad)}`);
  say(`вход в ${province}: люди ${JSON.stringify(census(state, province))}, edgeFramed ${state.edgeFramed}`);
  return { name: `${save}/p${province}/f${force}`, state, runner, world, province, log };
}

if (import.meta.main) {
  const [save = 'save02.tsg', prov = '16', force = '100'] = process.argv.slice(2);
  const sc = await buildScene(save, Number(prov), Number(force));
  for (const l of sc.log) console.log(l);
  for (let k = 0; k < 600; k++) {
    sc.runner.stepBy(83333);
    if (k % 60 === 0) console.log(`кадр ${k}: ${JSON.stringify(census(sc.state, sc.province))}`);
  }
}
