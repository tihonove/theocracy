// Этап 44, критерий 3: сценарии своего ИИ из состояний каталога (port/states/built/ai2.ts — трудный старт хозяйства одного
// племени): партия Prophecy без игрока 3 года; пороги журнала STAGE.md — по испорченному племени (scripts/ai2-scenarios-lib.ts
// `checks`). Состояния трогают каждое своё племя, поэтому идут партиями по нескольку (каталог A — 5 состояний, B — 3);
// каждое отдельно — tests/full/ai2-arena.test.ts (THEO_FULL). Здесь же — что каждое состояние меняет то, что обещает.
import { beforeAll, describe, expect, it } from 'vitest';
import { BUILDING_TYPES, menOf, provinceStock, resolveModules, RESOURCE_NAMES, storage, type GameState } from '../../src/core/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { CHECK_SCENARIOS, checks, runScenario } from '../../scripts/ai2-scenarios-lib.ts';
import { arenaModules, arenaStart } from '../../scripts/arena-lib.ts';
import { AI2_STATE_TRIBE, AI2_STATES } from '../../states/built/ai2.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { isMaterialized } from '../../src/ai2/index.ts';
import { soakWorld } from '../playthrough/lib/soak-world.ts';
import type { BuildEnv } from '../../states/built/index.ts';

const files = diskFiles();
let env: BuildEnv, start: () => GameState;
beforeAll(async () => {
  const init = await files.read('data/campaign/init.dat');
  start = () => arenaStart(init);
  const sw = await soakWorld(files, () => start());
  env = { params: sw.params, modules: resolveModules(PLAY_MODULES, REGISTRY), own: resolveModules(arenaModules('own'), REGISTRY), world: sw.world };
});
const res = (n: string) => RESOURCE_NAMES.indexOf(n as (typeof RESOURCE_NAMES)[number]);
const of = (s: GameState, t: number) => s.save.game.realm.provinces.items.filter(p => p.owner === t);
const build = (id: string) => AI2_STATES.find(x => x.id === id)!.build(start(), env);
const types = (s: GameState, t: number, names: string[]) =>
  of(s, t).reduce((a, p) => a + p.buildings.filter(b => b.tribe === t && !b.unkB9 && names.includes(BUILDING_TYPES[b.type])).length, 0);

describe('состояния каталога своего ИИ (states/built/ai2.ts)', () => {
  it('все — после материализации; каждое меняет только своё племя и то, что обещает', () => {
    const base = build('ai2-start');
    for (const t of [1, 2, 3, 4, 5]) expect(isMaterialized(base, t)).toBe(true); // число: свои племена
    const stock = (s: GameState, t: number, r: string) => of(s, t).reduce((a, p) => a + provinceStock(p)[res(r)], 0);
    const famine = build('ai2-famine'), t1 = AI2_STATE_TRIBE['ai2-famine'];
    expect(stock(famine, t1, 'corn') + stock(famine, t1, 'meat')).toBe(0);
    expect(stock(famine, 2, 'corn')).toBe(stock(base, 2, 'corn')); // число: чужое племя не тронуто
    const poor = build('ai2-poor'), t2 = AI2_STATE_TRIBE['ai2-poor'];
    expect(stock(poor, t2, 'wood') + stock(poor, t2, 'stone')).toBe(0);
    expect(stock(poor, t2, 'corn')).toBe(stock(base, t2, 'corn'));
    for (const [id, names] of [['ai2-no-schools', ['School1', 'School2', 'School3', 'Schoolb1', 'Schoolb2', 'Schoolb3']], ['ai2-no-wood', ['Hut']],
      ['ai2-no-farms', ['Farm1', 'Farm2', 'Farm3', 'Ranch', 'Boathouse']]] as const) {
      const t = AI2_STATE_TRIBE[id];
      expect(types(base, t, [...names]), id).toBeGreaterThan(0);
      expect(types(build(id), t, [...names]), id).toBe(0);
    }
    for (const id of ['ai2-stores-full', 'ai2-stores-food']) {
      const s = build(id);
      for (const p of of(s, AI2_STATE_TRIBE[id])) { const st = storage(p); expect(st.used, id).toBeGreaterThanOrEqual(st.total); }
    }
    const few = build('ai2-few-people'), tf = AI2_STATE_TRIBE['ai2-few-people'];
    const people = (s: GameState, t: number) => of(s, t).reduce((a, p) => a + menOf(p.men[t]).length, 0);
    expect(people(few, tf)).toBeLessThan(people(base, tf) / 2); // число: мало людей
    const workers = (s: GameState, t: number) => of(s, t).reduce((a, p) => a + p.men[t].singles.filter(m => m.workBuilding !== undefined).length, 0);
    expect(workers(few, tf)).toBe(workers(base, tf));
  }, 120_000);
});

describe('сценарии своего ИИ: состояния каталога, 3 года (пороги журнала STAGE.md)', () => {
  for (const sc of CHECK_SCENARIOS.filter(x => x.states.length))
    it(`${sc.id}: ${sc.states.join(', ')}`, async () => {
      const r = await runScenario(files, sc);
      const rows = checks(r);
      expect(new Set(rows.map(c => c.tribe))).toEqual(new Set(sc.states.map(id => AI2_STATE_TRIBE[id])));
      expect(rows.filter(c => !c.ok).map(c => `${c.tribe}: ${c.threshold} — ${c.value}`)).toEqual([]);
    }, 300_000);
});
