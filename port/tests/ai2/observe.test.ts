// Этап 44: наблюдение своего ИИ (src/ai2/observe.ts, stages/43-ai2-design/out/design.md §2.5) — чистая сводка племени: свои
// незапертые провинции; люди по кастам и занятости; постройки по цепочкам; свободные рабочие места; запасы и склады; еда в
// сутки; стройки и обучение. Знание правил (src/registry.ts AI2_RULES) — из таблиц экономики. Заодно — какие команды
// экономики годятся для закрытой провинции племени не-игрока (для правил хозяйства, кусок Б).
import { beforeAll, describe, expect, it } from 'vitest';
import {
  BUILDING_TYPES, CASTES, menOf, newGame, provinceStock, resolveModules, stepInPlace, storage,
  type Command, type GameEvent, type GameState, type ModuleSet, type Params,
} from '../../src/core/index.ts';
import { AI2_ENV, AI2_RULES, PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { CHAINS, liveMen, noRules, observe, observeProvince, type Chain } from '../../src/ai2/index.ts';
import { foodEaters, specOf, storeFreeSpace } from '../../src/economy/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { soakWorld, type SoakWorld } from '../playthrough/lib/soak-world.ts';
import { gameFile } from '../lib/data.ts';

const T = 1, OWN = [1, 2, 3, 4, 5]; // число: племя Axocopan; племена своего ИИ
const type = (n: string) => BUILDING_TYPES.indexOf(n), caste = (n: string) => CASTES.indexOf(n);
let sw: SoakWorld, mods: ModuleSet, params: Params, cur: GameState | null = null;

/** Старт Prophecy после материализации своих племён (команды ai2Materialize, как в первые сутки). */
function started(): GameState {
  const s = newGame(gameFile('data/campaign/init.dat'));
  cur = s;
  mods.economy.loaded?.(s, params);
  stepInPlace(s, { dtUs: 0, commands: OWN.map(t => ({ type: 'ai2Materialize', tribe: t }) as Command) }, mods, params, sw.world);
  return s;
}
const cmd = (s: GameState, c: Command): GameEvent[] => stepInPlace(s, { dtUs: 0, commands: [c] }, mods, params, sw.world)
  .filter(e => e.type !== 'paused' && e.type !== 'resumed');
const reasons = (ev: GameEvent[]) => ev.flatMap(e => (e.type === 'unhandled' ? [e.reason] : []));

beforeAll(async () => {
  sw = await soakWorld(diskFiles(), () => cur!);
  params = sw.params;
  mods = resolveModules(PLAY_MODULES.replace('ai=original', 'ai=own'), REGISTRY);
});

describe('observe: состав и люди', () => {
  it('свои незапертые провинции по порядку; люди — живые по кастам, занятость в сумме — все; казна, день', () => {
    const s = started(), o = observe(s, T, { rules: AI2_RULES, params, locked: AI2_ENV.locked });
    const P = s.save.game.realm.provinces.items;
    expect(o.provinces.map(p => p.index)).toEqual(P.flatMap((p, i) => (p.owner === T && !AI2_ENV.locked(s, i) ? [i] : [])));
    expect(o.provinces.length).toBeGreaterThan(3); // число: у Axocopan 7 провинций
    expect(o.tribe).toBe(T);
    expect(o.day).toBe(s.save.game.realm.day);
    expect(o.treasury).toBe(s.save.game.tribes[T].jewel);
    for (const p of o.provinces) {
      expect(p.people).toBe(liveMen(s, p.index, T));
      expect(Object.values(p.byCaste).reduce((a, b) => a + b, 0)).toBe(p.people);
      const oc = p.occupation;
      expect(oc.work + oc.study + oc.squad + oc.idle).toBe(p.people);
      expect(p.idleSlaves).toBeLessThanOrEqual(p.byCaste[caste('Slave')] ?? 0);
    }
    // PlaceWorkers оригинала ставит людей «внутрь» построек, но не назначает (assignedMen, workBuilding) — для экономики
    // они без дела: ни одной цепочки с работниками (это и видит наблюдение)
    expect(o.provinces.every(p => p.occupation.work === 0 && p.occupation.study === 0)).toBe(true);
    expect(o.provinces.every(p => CHAINS.every(c => p.chains[c].staffed === 0))).toBe(true);
  });
  it('запертые миссией не видны; без locked — все свои; чужое племя — пусто; без знания правил — всё «прочее», мест 0', () => {
    const s = started(), P = s.save.game.realm.provinces.items;
    const all = observe(s, 2); // число: Yaxuna
    expect(all.provinces.map(p => p.index)).toEqual(P.flatMap((p, i) => (p.owner === 2 ? [i] : [])));
    expect(observe(s, 99).provinces).toEqual([]); // число: такого племени нет
    const p = all.provinces[0];
    expect(CHAINS.filter(c => c !== 'other').every(c => p.chains[c].built === 0)).toBe(true);
    expect(p.chains.other.room).toBe(0);
    expect(p.food).toEqual({ eatPerDay: 0, satiety: 0, days: null });
    expect(p.stores.free).toBe(noRules.storeFree(P[p.index], params));
    // провинция чужого владельца для племени T: едоков нет (едят люди владельца)
    expect(observeProvince(s, T, p.index, { rules: AI2_RULES, params }).food.eatPerDay).toBe(0);
  });
});

describe('observe: постройки, склады, еда', () => {
  it('цепочки — по таблице экономики; места и свободные места; запасы, склады, предел; еда в сутки и на сколько суток', () => {
    const s = started(), o = observe(s, T, { rules: AI2_RULES, params, locked: AI2_ENV.locked });
    const P = s.save.game.realm.provinces.items;
    for (const po of o.provinces) {
      const p = P[po.index];
      const mine = p.buildings.filter(b => b.tribe === T && !b.unkB9);
      for (const c of CHAINS) {
        const of = mine.filter(b => AI2_RULES.building(b.type, params).chain === c);
        expect(po.chains[c].built + po.chains[c].building, `${po.index} ${c}`).toBe(of.length);
        expect(po.chains[c].building).toBe(of.filter(b => b.underConstruction).length);
      }
      const free: Partial<Record<Chain, number>> = {};
      for (const b of mine) {
        const r = AI2_RULES.building(b.type, params);
        if (!b.underConstruction && r.resource !== null) free[r.chain] = (free[r.chain] ?? 0) + r.room;
      }
      expect(po.freeJobs).toEqual(free); // никого не назначено — свободны все места
      expect(po.stock).toEqual(provinceStock(p));
      expect({ used: po.stores.used, total: po.stores.total }).toEqual(storage(p));
      expect(po.stores.free).toBe(storeFreeSpace(p, params));
      expect(po.storageLimit).toEqual(p.storageLimit);
      const eat = foodEaters(p).reduce((a, b) => a + b, 0);
      expect(po.food.eatPerDay).toBe(eat);
      const sat = po.stock[0] * params.CORNSTRENGTH + po.stock[1] * params.MEATSTRENGTH; // число: corn, meat
      expect(po.food.satiety).toBe(sat);
      expect(po.food.days).toBe(eat ? Math.floor(sat / eat) : null);
    }
    const p0 = o.provinces[0];
    expect(p0.chains.food.built).toBeGreaterThan(0);
    expect(p0.chains.food.room).toBeGreaterThan(0);
    expect(p0.chains.store.built).toBeGreaterThan(0);
  });
  it('знание правил: цепочки по классу и ресурсу (ферма — еда, хижина — дерево, каменоломня — камень, школа, казарма, дворец, склад, больница)', () => {
    const chain = (n: string) => AI2_RULES.building(type(n), params).chain;
    expect(['Farm1', 'Farm2', 'Farm3', 'Ranch', 'Boathouse'].map(chain)).toEqual(['food', 'food', 'food', 'food', 'food']);
    expect([chain('Hut'), chain('Quarry'), chain('GoldMine'), chain('JadeMine'), chain('Goldsmith1')]).toEqual(['wood', 'stone', 'gold', 'jade', 'jewel']);
    expect([chain('School1'), chain('Schoolb3'), chain('Barrack1'), chain('Barrackb2'), chain('Bossbld')]).toEqual(['school', 'school', 'barrack', 'barrack', 'palace']);
    expect([chain('Store1'), chain('Mstore'), chain('Hosp2'), chain('Lamal'), chain('PyramidA1'), chain('Armourer'), chain('Tent')])
      .toEqual(['store', 'store', 'heal', 'animal', 'pyramid', 'armoury', 'other']);
    const farm = AI2_RULES.building(type('Farm1'), params);
    expect(farm).toMatchObject({ resource: 0, master: caste('Farmer'), room: params.FARM1_ROOM_FOR_PEOPLE });
    expect(farm.cost[2]).toBe(params.FARM1_WOOD); // число: дерево
    expect(AI2_RULES.building(type('Barrack1'), params).learns).toEqual(Object.keys(specOf(type('Barrack1')).learn!).map(Number));
  });
});

describe('observe + команды игрока в закрытой провинции племени не-игрока (для правил хозяйства)', () => {
  it('assignWorkers: рабы и мастер на ферму — цепочка с работниками, свободных мест меньше, занятость «работа»', () => {
    const s = started(), o0 = observe(s, T, { rules: AI2_RULES, params }), p0 = o0.provinces[0];
    const P = s.save.game.realm.provinces.items[p0.index];
    const farm = P.buildings.find(b => b.tribe === T && AI2_RULES.building(b.type, params).chain === 'food' && !b.underConstruction)!;
    const ev = [...cmd(s, { type: 'assignWorkers', tribe: T, province: p0.index, building: farm.index, caste: caste('Slave'), count: 3 }), // число: рабов
      ...cmd(s, { type: 'assignWorkers', tribe: T, province: p0.index, building: farm.index, caste: caste('Farmer'), count: 1 })];
    expect(reasons(ev)).toEqual([]);
    const p1 = observe(s, T, { rules: AI2_RULES, params }).provinces[0];
    expect(p1.chains.food.staffed).toBe(1);
    expect(p1.chains.food.workers).toBe(4); // число: 3 раба + земледелец
    expect(p1.freeJobs.food).toBe(p0.freeJobs.food! - 4); // число: то же
    expect(p1.occupation.work).toBe(4); // число: то же
    expect(p1.idleSlaves).toBe(p0.idleSlaves - 3); // число: рабов
  });
  it('школа: educate меняет изучаемую касту, рабы-ученики видны; build ставит фундамент (без карты — без проверки места)', () => {
    const s = started(), p0 = observe(s, T, { rules: AI2_RULES, params }).provinces[0];
    const P = s.save.game.realm.provinces.items[p0.index];
    const school = P.buildings.find(b => b.tribe === T && b.school && AI2_RULES.building(b.type, params).chain === 'school')!;
    const ev = [...cmd(s, { type: 'educate', tribe: T, province: p0.index, building: school.index, caste: caste('Woodc'), count: 0 }),
      ...cmd(s, { type: 'assignWorkers', tribe: T, province: p0.index, building: school.index, caste: caste('Slave'), count: 2 })]; // число: учеников
    expect(reasons(ev)).toEqual([]);
    const sc = observe(s, T, { rules: AI2_RULES, params }).provinces[0].schools.find(x => x.building === school.index)!;
    expect(sc).toMatchObject({ caste: caste('Woodc'), students: 2, chain: 'school' }); // число: учеников
    expect(observe(s, T, { rules: AI2_RULES, params }).provinces[0].occupation.study).toBe(2); // число: то же
    // стройка: карты провинции в мире нет (её грузят перед входом) — место не проверяется ❓ (правило Б: грузить карты)
    expect(sw.world.terrain(p0.index)).toBeNull();
    const placed = cmd(s, { type: 'build', tribe: T, province: p0.index, building: type('Hut'), x: 60, y: 60 }); // число: клетка
    expect(placed.map(e => e.type)).toEqual(['buildingPlaced']);
    const p2 = observe(s, T, { rules: AI2_RULES, params }).provinces[0];
    expect(p2.chains.wood.building).toBe(p0.chains.wood.building + 1);
    expect(p2.construction.at(-1)).toMatchObject({ type: type('Hut'), chain: 'wood', left: params.HUT_WOOD });
  });
  it('чужое племя и не своя провинция — отказ; дворец без драгоценностей — отказ; Storage Limit — принят', () => {
    const s = started(), p0 = observe(s, T, { rules: AI2_RULES, params }).provinces[0];
    const P = s.save.game.realm.provinces.items[p0.index];
    const farm = P.buildings.find(b => b.tribe === T && AI2_RULES.building(b.type, params).chain === 'food')!;
    expect(reasons(cmd(s, { type: 'assignWorkers', tribe: 2, province: p0.index, building: farm.index, caste: caste('Slave'), count: 1 })))
      .toEqual(['экономика: нет здания']);
    expect(reasons(cmd(s, { type: 'build', tribe: 2, province: p0.index, building: type('Hut'), x: 60, y: 60 }))) // число: клетка
      .toEqual(['экономика: не своя провинция']);
    const pal = P.buildings.find(b => BUILDING_TYPES[b.type] === 'Bossbld');
    if (pal) expect(reasons(cmd(s, { type: 'upgradePalace', tribe: T, province: p0.index, building: pal.index }))[0]).toMatch(/дворец не улучшить/);
    expect(reasons(cmd(s, { type: 'setStoreLimit', tribe: T, province: p0.index, limits: [1, 2, 3, 4, 5, 6, 7] }))).toEqual([]); // число: пределы
    // предел — по 6 ресурсам каравана (realm/commands.ts CARGO), драгоценности не трогаются
    expect(observe(s, T, { rules: AI2_RULES, params }).provinces[0].storageLimit).toEqual([1, 2, 3, 4, 5, 6, P.storageLimit[6]]); // число: то же
    expect(menOf(P.men[T]).length).toBeGreaterThan(0);
  });
});
