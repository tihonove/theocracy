// Этап 44, критерий 1: правила хозяйства своего ИИ — чистые функции «наблюдение → команды». У каждого правила — describe
// с номером из stages/44-ai2-economy/out/design.md (Х-0…Х-8) и разделом проекта stages/43-ai2-design/out/design.md.
// Наблюдения собраны руками (типы построек и знание правил — настоящие: AI2_RULES из таблиц экономики, selap.txt), чтобы
// каждая ветка правила и каждый параметр были видны отдельно.
import { beforeAll, describe, expect, it } from 'vitest';
import {
  BUILDING_TYPES, CASTES, DAYS_PER_MONTH, newGame, paramsFromSelap, RESOURCE_NAMES, SELAP_PATH,
  type Command, type Params, type SimContext,
} from '../../src/core/index.ts';
import { AI2_ENV, AI2_RULES } from '../../src/registry.ts';
import {
  AI2_PARAMS, CHAINS, chainNeeded, findPlace, foodNeed, foodPerDay, foodYield, isDue, lackingExtraction, noStores, planBuild, planLabour, planTrash,
  provinceLayer, select, wantedCaste, type Ai2Params, type BuildingObservation, type Chain, type Planned, type ProvinceObservation,
} from '../../src/ai2/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { gameFile } from '../lib/data.ts';

const P = AI2_PARAMS;
const T = 1; // число: племя
const c = (n: string) => CASTES.indexOf(n as (typeof CASTES)[number]);
const r = (n: string) => RESOURCE_NAMES.indexOf(n as (typeof RESOURCE_NAMES)[number]);
const ty = (n: string) => BUILDING_TYPES.indexOf(n as (typeof BUILDING_TYPES)[number]);
const SLAVE = c('Slave'), FARMER = c('Farmer'), WOODC = c('Woodc'), MINER = c('Miner'), BUILDER = c('Builder');
const CORN = r('corn'), MEAT = r('meat'), WOOD = r('wood'), STONE = r('stone');
let params: Params;
beforeAll(async () => { params = paramsFromSelap(await diskFiles().read(SELAP_PATH)); });

/** Постройка наблюдения: тип по имени, свойства — из знания правил. */
function bo(name: string, building: number, x: Partial<BuildingObservation> = {}): BuildingObservation {
  const type = ty(name), rule = AI2_RULES.building(type, params);
  return {
    building, type, chain: rule.chain, resource: rule.resource, master: rule.master, room: rule.room, construction: false,
    needLeft: RESOURCE_NAMES.map(() => 0), assigned: CASTES.map(() => 0), full: false, exhausted: false,
    educates: rule.learns.length ? rule.learns[0] : null, ...x,
  };
}
const assigned = (m: Record<number, number>) => CASTES.map((_, k) => m[k] ?? 0);

/** Провинция наблюдения: цепочки — из построек. */
function po(buildings: BuildingObservation[], x: Partial<ProvinceObservation> & { days?: number | null; eat?: number } = {}): ProvinceObservation {
  const chains = Object.fromEntries(CHAINS.map(ch => [ch, { built: 0, building: 0, staffed: 0, workers: 0, room: 0 }])) as ProvinceObservation['chains'];
  for (const b of buildings) { if (b.construction) chains[b.chain].building++; else chains[b.chain].built++; }
  const eat = x.eat ?? 100; // число: едоков в сутки
  const days = x.days === undefined ? 600 : x.days; // число: запас еды в сутках — между порогами
  const { days: _d, eat: _e, ...rest } = x;
  return {
    index: 7, open: false, enabled: BUILDING_TYPES.map((_, k) => k), buildings, idle: {}, people: 100, byCaste: {}, // число: провинция, люди
    occupation: { work: 0, study: 0, squad: 0, idle: 0 }, idleSlaves: 0, chains, freeJobs: {},
    stock: RESOURCE_NAMES.map(() => 0), stores: { stored: [], used: 0, total: 10000, free: 5000 }, storageLimit: [], // число: склады
    food: { eatPerDay: eat, satiety: days === null ? 0 : eat * days, days }, construction: [], schools: [], ...rest,
  };
}
const cmds = (pl: readonly Planned[]) => pl.map(p => p.cmd);
const assignOf = (pl: readonly Planned[], building: number, caste: number) =>
  pl.map(p => p.cmd).find(x => x.type === 'assignWorkers' && x.building === building && x.caste === caste) as (Command & { count: number }) | undefined;
/** Старт после материализации своих племён (люди стоят без дела — решения есть у всех провинций). */
async function materialized() {
  const { soakWorld } = await import('../playthrough/lib/soak-world.ts');
  const { resolveModules, stepInPlace } = await import('../../src/core/index.ts');
  const { REGISTRY, PLAY_MODULES } = await import('../../src/registry.ts');
  const s = newGame(gameFile('data/campaign/init.dat'));
  const sw = await soakWorld(diskFiles(), () => s);
  const mods = resolveModules(PLAY_MODULES.replace('ai=original', 'ai=own'), REGISTRY);
  mods.economy.loaded?.(s, params);
  stepInPlace(s, { dtUs: 0, commands: [1, 2, 3, 4, 5].map(tribe => ({ type: 'ai2Materialize', tribe }) as Command) }, mods, params, sw.world); // число: свои племена
  return s;
}
const labour = (o: ProvinceObservation, p: Readonly<Ai2Params> = P, lacking: number[] = []) => planLabour(o, T, p, AI2_RULES, params, lacking);

describe('Х-0 ритм и отсев (design.md этапа 44 Х-0; проект этапа 43 §2.4)', () => {
  it('провинция решает в сутки day % ECON_PERIOD == province % ECON_PERIOD', () => {
    expect(isDue(100, 0, { ...P, ECON_PERIOD: 5 })).toBe(true); // число: сутки
    expect(isDue(101, 0, { ...P, ECON_PERIOD: 5 })).toBe(false);
    expect(isDue(103, 8, { ...P, ECON_PERIOD: 5 })).toBe(true);
    expect(isDue(103, 8, { ...P, ECON_PERIOD: 1 })).toBe(true);
  });
  it('отсев: снимающие раньше ставящих, потом еда > стройка > прочее, порядок внутри, не больше MAX_COMMANDS', () => {
    const mk = (n: number, prio: Planned['prio'], phase: number): Planned => ({ cmd: { type: 'demolish', tribe: T, province: n, building: 0 }, prio, phase });
    const pl = [mk(1, 'other', 1), mk(2, 'food', 1), mk(3, 'build', 0), mk(4, 'food', 0), mk(5, 'build', 1), mk(6, 'food', 1)];
    expect(select(pl, P).map(x => (x as { province: number }).province)).toEqual([4, 3, 2, 6, 5, 1]);
    expect(select(pl, { ...P, MAX_COMMANDS: 2 }).map(x => (x as { province: number }).province)).toEqual([4, 3]);
  });
  it('provinceLayer: решают свои, незапертые, в свой срок, без игрока в провинции; команды — от своего племени', async () => {
    const s = await materialized();
    const ctx = { params, rng: { count: 0, x: 0 }, emit: () => {}, dispatch: () => {} } as unknown as SimContext;
    const own = s.save.game.realm.provinces.items.flatMap((p, i) => (p.owner === T ? [i] : []));
    const provinces = (day: number, P2: Readonly<Ai2Params> = P, env = AI2_ENV) => {
      s.save.game.realm.day = day;
      return [...new Set(provinceLayer({ tribe: T, state: s, memory: null }, P2, ctx, env).map(x => (x as { province: number }).province))];
    };
    const all = { ...P, ECON_PERIOD: 1, MAX_COMMANDS: 10000 }; // число: каждые сутки, без отсева
    expect(provinces(0, all).sort((a, b) => a - b)).toEqual(own.filter(i => !AI2_ENV.locked(s, i))); // люди стоят без дела — решения есть у всех
    const day = own[0] + P.ECON_PERIOD * 100; // число: сутки, в которые решает первая своя провинция
    expect(provinces(day)).toEqual(own.filter(i => isDue(day, i, P) && !AI2_ENV.locked(s, i)));
    expect(provinces(0, all, { ...AI2_ENV, locked: (_s, i) => i === own[0] })).not.toContain(own[0]);
    s.screen = { kind: 'province', province: own[0] } as typeof s.screen;
    expect(provinces(0, all)).not.toContain(own[0]); // игрок в провинции — её не трогают
    s.screen = { kind: 'realm' };
    for (const x of provinceLayer({ tribe: T, state: s, memory: null }, all, ctx, AI2_ENV)) expect((x as { tribe: number }).tribe).toBe(T);
    expect(provinceLayer({ tribe: 99, state: s, memory: null }, all, ctx, AI2_ENV)).toEqual([]); // число: нет провинций
  });
});

describe('Х-1 еда (design.md этапа 44 Х-1; проект этапа 43 §2.7 «еда»)', () => {
  it('цель выработки: нет едоков — 0; запаса меньше FOOD_LOW_DAYS — все руки; больше FOOD_RICH_DAYS — 0; между — FOOD_MARGIN_PCT %', () => {
    expect(foodNeed(po([], { eat: 0 }), P)).toBe(0);
    expect(foodNeed(po([], { days: null }), P)).toBe(Infinity);
    expect(foodNeed(po([], { days: P.FOOD_LOW_DAYS - 1 }), P)).toBe(Infinity);
    expect(foodNeed(po([], { days: P.FOOD_LOW_DAYS }), P)).toBe(100 * P.FOOD_MARGIN_PCT / 100); // число: едоков, проценты
    expect(foodNeed(po([], { days: P.FOOD_RICH_DAYS }), P)).toBe(100 * P.FOOD_MARGIN_PCT / 100); // число: едоков, проценты
    expect(foodNeed(po([], { days: P.FOOD_RICH_DAYS + 1 }), P)).toBe(0);
  });
  it('сытость в сутки = выработка правил за месяц × сытость единицы / сутки месяца; не еда — 0', () => {
    const ranch = bo('Ranch', 1), farm = bo('Farm2', 2);
    expect(foodPerDay(ranch, 1, 0, AI2_RULES, params)).toBeCloseTo(AI2_RULES.rate(ranch.type, 1, 0, params) * params.MEATSTRENGTH / DAYS_PER_MONTH);
    expect(foodPerDay(farm, 2, 1, AI2_RULES, params)).toBeCloseTo(AI2_RULES.rate(farm.type, 2, 1, params) * params.CORNSTRENGTH / DAYS_PER_MONTH);
    expect(foodPerDay(bo('Hut', 3), 1, 1, AI2_RULES, params)).toBe(0);
  });
  it('голод: в каждую постройку еды раб и земледельцы (мясо раньше кукурузы), затем рабы до мест', () => {
    const farm = bo('Farm2', 10), ranch = bo('Ranch', 11);
    const o = po([farm, ranch], { days: 0 + 10, idle: { [SLAVE]: 30, [FARMER]: 5 } }); // число: запас 10 суток — голод
    const pl = labour(o).planned;
    expect(assignOf(pl, 11, FARMER)?.count).toBe(ranch.room - 1); // ранчо (мясо) — первым: земледельцы до мест без раба
    expect(assignOf(pl, 11, SLAVE)?.count).toBe(1);
    expect(assignOf(pl, 10, FARMER)?.count).toBe(5 - (ranch.room - 1)); // число: земледельцев
    expect(assignOf(pl, 10, SLAVE)?.count).toBe(farm.room - assignOf(pl, 10, FARMER)!.count);
    expect(labour(o).hungry).toBe(true);
    // все ставящие — фаза «ставит», приоритет еды
    expect(pl.filter(p => p.cmd.type === 'assignWorkers').every(p => p.prio === 'food' && p.phase === 1)).toBe(true);
  });
  it('между порогами — до цели: лишние руки не на еде; цель достигнута — остаток (руки) на еду, если склады просторны', () => {
    const farm = bo('Farm2', 10), ranch = bo('Ranch', 11);
    const per = foodPerDay(ranch, 1, 0, AI2_RULES, params);
    const o = po([farm, ranch], { eat: Math.floor(per / 2), idle: { [SLAVE]: 20 } }); // число: цель — меньше одного раба
    const pl = labour(o);
    expect(pl.foodPlan).toBeGreaterThanOrEqual(pl.foodNeed);
    // склады тесные — остаток не на еду: один раб на ранчо (цель достигнута), на ферме никого
    const tight = labour({ ...o, stores: { ...o.stores, free: 0 } });
    expect(assignOf(tight.planned, 11, SLAVE)?.count).toBe(1);
    expect(assignOf(tight.planned, 10, SLAVE)).toBeUndefined();
    // просторные — остаток рук впрок, до мест
    expect(assignOf(pl.planned, 11, SLAVE)?.count).toBe(ranch.room);
    expect(assignOf(pl.planned, 10, SLAVE)?.count).toBe(farm.room);
    // «богатый» запас — на еду никого
    expect(labour(po([farm, ranch], { days: P.FOOD_RICH_DAYS + 1, idle: { [SLAVE]: 20 } })).planned).toEqual([]);
  });
  it('«еды мало из-за мест»: постройки еды полны, выработка ниже цели, руки остались', () => {
    const ranch = bo('Ranch', 11);
    expect(labour(po([ranch], { days: 10, idle: { [SLAVE]: 20 } })).foodShort).toBe(true); // число: голод
    expect(labour(po([ranch], { days: 10, idle: { [SLAVE]: 2 } })).foodShort).toBe(false); // число: руки кончились раньше мест
    // места остались (на ферму нет раба-носильщика), земледельцы есть — это не «мало из-за мест»
    expect(labour(po([ranch, bo('Farm2', 12)], { days: 10, idle: { [SLAVE]: 1, [FARMER]: 10 } })).foodShort).toBe(false); // число: голод, руки
  });
  it('Х-1б: голодная — лучшие постройки еды до мест первыми, без одиночного носильщика в каждой', () => {
    const boat = bo('Boathouse', 11), farm = bo('Farm1', 12), farm2 = bo('Farm1', 13);
    const pl = labour(po([farm, boat, farm2], { days: 10, idle: { [SLAVE]: 9, [FARMER]: 2 } })).planned; // число: голод, руки
    expect(assignOf(pl, 11, FARMER)?.count).toBe(2); // мясо — лучше на голову: земледельцы и рабы туда
    expect(assignOf(pl, 11, SLAVE)?.count).toBe(boat.room - 2);
    expect(assignOf(pl, 12, SLAVE)?.count).toBe(9 - (boat.room - 2)); // остаток — в одну кукурузную, не по одному в каждую
    expect(assignOf(pl, 13, SLAVE)).toBeUndefined();
    // не голодная — по рабу-носильщику в каждую, пока цель не достигнута (Х-1)
    const fed = labour(po([farm, boat, farm2], { days: 600, eat: 1000, idle: { [SLAVE]: 9, [FARMER]: 2 } })).planned; // число: запас, едоки
    expect(assignOf(fed, 13, SLAVE)?.count).toBeGreaterThan(0);
  });
  it('снимают раньше, чем ставят: назначенный сверх цели — команда с фазой 0', () => {
    const farm = bo('Farm2', 10, { assigned: assigned({ [SLAVE]: 9 }) });
    const pl = labour(po([farm], { days: P.FOOD_RICH_DAYS + 1 })).planned;
    expect(pl).toEqual([{ cmd: { type: 'assignWorkers', tribe: T, province: 7, building: 10, caste: SLAVE, count: 0 }, prio: 'food', phase: 0 }]);
  });
  it('Х-1а: запаса меньше суток — ни ученика, ни добычи, ни стройки не еды; стройка еды — да', () => {
    const school = bo('School1', 1), hut = bo('Hut', 2), farm = bo('Farm2', 3);
    const store = bo('Store1', 4, { construction: true, needLeft: [0, 0, 10, 0, 0, 0, 0] }); // число: нужно дерева
    const newFarm = bo('Farm1', 5, { construction: true, needLeft: [0, 0, 10, 0, 0, 0, 0] }); // число: нужно дерева
    const o = po([school, hut, farm, store, newFarm], { days: 0, idle: { [SLAVE]: 40, [WOODC]: 1 }, byCaste: { [SLAVE]: 40 } }); // число: рабов
    o.stock[WOOD] = 100; // число: дерево есть
    const pl = labour(o, P, [WOOD]).planned;
    expect(assignOf(pl, 1, SLAVE)).toBeUndefined();
    expect(assignOf(pl, 2, SLAVE)).toBeUndefined();
    expect(assignOf(pl, 4, SLAVE)).toBeUndefined();
    expect(assignOf(pl, 5, SLAVE)?.count).toBeGreaterThan(0);
    // с запасом (сутки и больше) — ученик и добыча есть
    const fed = labour({ ...o, food: { ...o.food, days: 1, satiety: 100 } }, P, [WOOD]).planned;
    expect(assignOf(fed, 1, SLAVE)?.count).toBe(1);
    expect(assignOf(fed, 2, WOODC)?.count).toBe(1);
  });
});

describe('Х-2 люди на стройки (design.md этапа 44 Х-2; проект этапа 43 §2.7 «стройка»)', () => {
  const site = (needLeft: number[], name = 'Farm2') => bo(name, 5, { construction: true, needLeft });
  it('есть материал — строители и до CONSTRUCTION_SLAVES рабов; нет материала — никого', () => {
    const o = po([site([0, 0, 50, 0, 0, 0, 0])], { idle: { [SLAVE]: 20, [BUILDER]: 2 } }); // число: нужно дерева, рабов, строителей
    o.stock[WOOD] = 10; // число: дерево есть
    const pl = labour(o).planned;
    expect(assignOf(pl, 5, BUILDER)?.count).toBe(2);
    expect(assignOf(pl, 5, SLAVE)?.count).toBe(P.CONSTRUCTION_SLAVES);
    expect(assignOf(labour(o, { ...P, CONSTRUCTION_SLAVES: 3 }).planned, 5, SLAVE)?.count).toBe(3); // число: параметр
    o.stock[WOOD] = 0;
    expect(labour(o).planned.filter(p => (p.cmd as { building?: number }).building === 5)).toEqual([]);
    expect(labour(o).planned.every(p => p.prio !== 'build')).toBe(true);
  });
  it('цена в драгоценностях — только со строителем', () => {
    const o = po([site([0, 0, 50, 0, 0, 0, 10], 'Hosp3')], { idle: { [SLAVE]: 20 } }); // число: нужно дерева и драгоценностей
    o.stock[WOOD] = 10; // число: дерево есть
    expect(labour(o).planned).toEqual([]);
    const withB = labour({ ...o, idle: { [SLAVE]: 20, [BUILDER]: 1 } }).planned; // число: строитель
    expect(assignOf(withB, 5, BUILDER)?.count).toBe(1);
    expect(withB.find(p => (p.cmd as { building?: number }).building === 5)?.prio).toBe('build');
  });
  it('не голодная — стройка раньше добора еды; голодная — после', () => {
    const farm = bo('Farm2', 10), s5 = site([0, 0, 50, 0, 0, 0, 0]);
    const o = po([farm, s5], { idle: { [SLAVE]: 6 } }); // число: рабов мало
    o.stock[WOOD] = 10; // число: дерево есть
    expect(assignOf(labour(o).planned, 5, SLAVE)?.count).toBe(5); // 1 — на еду (раб в постройку), 5 — на стройку
    expect(assignOf(labour({ ...o, food: { ...o.food, days: 10 } }).planned, 5, SLAVE)).toBeUndefined(); // число: голод — все на ферму
  });
});

describe('Х-2а голодная провинция строит еду всеми рабами, какие влезут (design.md этапа 44 Х-2)', () => {
  it('стройка еды в голод — рабы до мест постройки (больше CONSTRUCTION_SLAVES); не еды или не голод — до CONSTRUCTION_SLAVES', () => {
    const site = bo('Farm2', 5, { construction: true, needLeft: [0, 0, 50, 0, 0, 0, 0] }); // число: нужно дерева
    const o = po([site], { days: 10, idle: { [SLAVE]: 30 } }); // число: голод, рабов много
    o.stock[WOOD] = 10; // число: дерево есть
    expect(site.room).toBeGreaterThan(P.CONSTRUCTION_SLAVES);
    expect(assignOf(labour(o).planned, 5, SLAVE)?.count).toBe(site.room);
    expect(assignOf(labour({ ...o, food: { ...o.food, days: 600 } }).planned, 5, SLAVE)?.count).toBe(P.CONSTRUCTION_SLAVES); // число: не голод
    const store = bo('Store2', 6, { construction: true, needLeft: [0, 0, 50, 0, 0, 0, 0] }); // число: нужно дерева
    const os = po([store], { days: 10, idle: { [SLAVE]: 30 } }); // число: голод
    os.stock[WOOD] = 10; // число: дерево есть
    expect(assignOf(labour(os).planned, 6, SLAVE)?.count).toBe(P.CONSTRUCTION_SLAVES);
  });
});

describe('Х-3 обучение (design.md этапа 44 Х-3; проект этапа 43 §2.7 «люди»)', () => {
  it('ученик — если рабов не меньше STUDY_MIN_SLAVES; STUDENTS учеников; касту меняет без учеников', () => {
    const school = bo('School1', 1, { educates: FARMER });
    const o = po([school], { idle: { [SLAVE]: 5 }, byCaste: { [SLAVE]: P.STUDY_MIN_SLAVES } });
    expect(assignOf(labour(o).planned, 1, SLAVE)?.count).toBe(P.STUDENTS);
    expect(labour(po([school], { idle: { [SLAVE]: 5 }, byCaste: { [SLAVE]: P.STUDY_MIN_SLAVES - 1 } })).planned).toEqual([]);
    expect(assignOf(labour(o, { ...P, STUDENTS: 3 }).planned, 1, SLAVE)?.count).toBe(3); // число: параметр
    // нужна другая каста (построек еды нет — земледельцы не нужны → строители): educate, затем ученик
    const pl = labour({ ...o, buildings: [bo('School1', 1, { educates: WOODC })] }).planned;
    expect(cmds(pl)[0]).toEqual({ type: 'educate', tribe: T, province: 7, building: 1, caste: BUILDER, count: 0 });
    expect(select(pl, P)[0].type).toBe('educate');
    // ученик уже есть — касту не меняем
    const busy = labour({ ...o, buildings: [bo('School1', 1, { educates: WOODC, assigned: assigned({ [SLAVE]: 1 }) })] }).planned;
    expect(cmds(busy).some(x => x.type === 'educate')).toBe(false);
  });
  it('каста: земледельцы до FARMERS_PER_FOOD на постройку еды, строители до BUILDERS_WANT, лесорубы, рудокопы; голод — земледельцы', () => {
    const learns = AI2_RULES.building(ty('School1'), params).learns;
    const o = (byCaste: Record<number, number>) => po([bo('Farm2', 1), bo('Farm1', 2), bo('Hut', 3), bo('Quarry', 4)], { byCaste });
    expect(wantedCaste(o({}), P, learns)).toBe(FARMER);
    expect(wantedCaste(o({ [FARMER]: 2 }), P, learns)).toBe(BUILDER); // число: 2 постройки еды × 1
    expect(wantedCaste(o({ [FARMER]: 2 }), { ...P, FARMERS_PER_FOOD: 2 }, learns)).toBe(FARMER); // число: параметр
    expect(wantedCaste(o({ [FARMER]: 2, [BUILDER]: P.BUILDERS_WANT }), P, learns)).toBe(WOODC); // число: земледельцев
    expect(wantedCaste(o({ [FARMER]: 2, [BUILDER]: P.BUILDERS_WANT, [WOODC]: 1 }), P, learns)).toBe(MINER); // число: касты
    expect(wantedCaste(o({ [FARMER]: 2, [BUILDER]: 9, [WOODC]: 1, [MINER]: 1 }), P, learns)).toBe(FARMER); // число: всех хватает
    expect(wantedCaste(o({ [FARMER]: 2 }), P, learns, true)).toBe(FARMER); // голод
    expect(wantedCaste(o({}), P, [BUILDER])).toBe(BUILDER); // школа без земледельцев — первая, что учит
    expect(wantedCaste(o({}), P, [])).toBeNull();
  });
  it('Х-3: ученики во все школы — быстрые раньше (срок земледельца), k-я школа — при k·STUDY_MIN_SLAVES рабов; учат с учётом других школ', () => {
    const s1 = bo('School1', 1, { educates: FARMER }), s2 = bo('School2', 2, { educates: FARMER });
    const L = (n: string) => AI2_RULES.building(ty(n), params).learnDays[FARMER];
    expect(L('School2')).toBeLessThan(L('School1'));
    const farm = bo('Farm2', 9);
    const o = (slaves: number) => po([s1, s2, farm], { idle: { [SLAVE]: slaves }, byCaste: { [SLAVE]: slaves } });
    const both = labour(o(2 * P.STUDY_MIN_SLAVES)).planned;
    expect(assignOf(both, 1, SLAVE)?.count).toBe(P.STUDENTS);
    expect(assignOf(both, 2, SLAVE)?.count).toBe(P.STUDENTS);
    const one = labour(o(2 * P.STUDY_MIN_SLAVES - 1)).planned; // рабов на одну школу — быстрая (School2)
    expect(assignOf(one, 2, SLAVE)?.count).toBe(P.STUDENTS);
    expect(assignOf(one, 1, SLAVE)).toBeUndefined();
    // одна постройка еды × FARMERS_PER_FOOD: первая школа учит земледельца, вторая — уже строителя (учит первая — в счёт)
    const ed = cmds(labour(po([bo('School1', 1, { educates: WOODC }), bo('School2', 2, { educates: WOODC }), farm],
      { idle: { [SLAVE]: 20 }, byCaste: { [SLAVE]: 20 } })).planned).filter(x => x.type === 'educate'); // число: рабов
    expect(ed).toEqual([
      { type: 'educate', tribe: T, province: 7, building: 2, caste: FARMER, count: 0 },
      { type: 'educate', tribe: T, province: 7, building: 1, caste: BUILDER, count: 0 },
    ]);
  });
  it('Х-3а: голод — земледельцы, пока им есть места в постройках еды (одно — носильщику); мест нет — строители до BUILDERS_WANT', () => {
    const learns = AI2_RULES.building(ty('School1'), params).learns;
    const site = bo('Farm1', 2, { construction: true });
    const o = (byCaste: Record<number, number>, b = [bo('Ranch', 1), site]) => po(b, { byCaste });
    const room = bo('Ranch', 1).room - 1 + site.room - 1; // места земледельцев: готовая и строящаяся
    expect(wantedCaste(o({ [FARMER]: room - 1 }), P, learns, true)).toBe(FARMER);
    expect(wantedCaste(o({ [FARMER]: room }), P, learns, true)).toBe(BUILDER);
    expect(wantedCaste(o({ [FARMER]: room }), P, learns, true, { [BUILDER]: P.BUILDERS_WANT })).toBe(FARMER); // строителей учат
    expect(wantedCaste(o({ [FARMER]: 0 }, []), P, learns, true)).toBe(BUILDER); // построек еды нет — строить их
    expect(wantedCaste(o({ [FARMER]: room }), P, [FARMER], true)).toBe(FARMER); // строителей здесь не учат
  });
});

describe('Х-4 дерево и камень (design.md этапа 44 Х-4, Х-4б; проект этапа 43 §2.7 «стройка»)', () => {
  it('меньше WOOD_WANT — мастер, раб-носильщик и рабы до мест; склады полны — никого', () => {
    const hut = bo('Hut', 3);
    const o = po([hut], { days: P.FOOD_RICH_DAYS + 1, idle: { [SLAVE]: 20, [WOODC]: 1 } }); // число: рабов, лесоруб
    const pl = labour(o).planned;
    expect(assignOf(pl, 3, WOODC)?.count).toBe(1);
    expect(assignOf(pl, 3, SLAVE)?.count).toBe(hut.room - 1);
    expect(labour({ ...o, stores: { ...o.stores, free: 0 } }).planned).toEqual([]);
  });
  it('запаса хватает — в просторных складах только мастер и носильщик; в тесных — никого', () => {
    const q = bo('Quarry', 4);
    const o = po([q], { days: P.FOOD_RICH_DAYS + 1, idle: { [SLAVE]: 20, [MINER]: 2 } }); // число: рабов, рудокопов
    o.stock[STONE] = P.STONE_WANT;
    const pl = labour(o).planned;
    expect(assignOf(pl, 4, MINER)?.count).toBe(2);
    expect(assignOf(pl, 4, SLAVE)?.count).toBe(1);
    const tight = { ...o, stores: { ...o.stores, free: o.stores.total * P.STORE_LOW_PCT / 100 - 1 } }; // число: проценты
    expect(labour(tight).planned).toEqual([]);
    expect(labour(po([bo('Quarry', 4, { exhausted: true })], { days: P.FOOD_RICH_DAYS + 1, idle: { [SLAVE]: 20, [MINER]: 2 } })).planned).toEqual([]);
  });
  it('Х-4б: добычи нет в племени — мастер с носильщиком раньше еды даже в голод; мастера нет — один раб', () => {
    const farm = bo('Farm2', 10), hut = bo('Hut', 3), hut2 = bo('Hut', 4);
    const o = po([farm, hut, hut2], { days: 10, idle: { [SLAVE]: 3, [WOODC]: 1 } }); // число: голод, рабов мало
    const pl = labour(o, P, [WOOD]).planned;
    expect(assignOf(pl, 3, WOODC)?.count).toBe(1);
    expect(assignOf(pl, 3, SLAVE)?.count).toBe(1);
    expect(assignOf(pl, 4, SLAVE)).toBeUndefined(); // одна добыча ресурса
    expect(assignOf(pl, 10, SLAVE)?.count).toBe(2); // остальное — еда
    expect(assignOf(labour(o).planned, 3, SLAVE)).toBeUndefined(); // в племени добыча есть — голодная ставит на еду
    const noMaster = labour({ ...o, idle: { [SLAVE]: 3 } }, P, [WOOD]).planned; // число: рабов
    expect(assignOf(noMaster, 3, SLAVE)?.count).toBe(1);
  });
  it('Х-4а: носильщик — сначала постройке, где есть мастер; потом постройкам без мастера', () => {
    const hut = bo('Hut', 3), q = bo('Quarry', 4);
    const o = po([hut, q], { days: P.FOOD_RICH_DAYS + 1, idle: { [SLAVE]: 1, [MINER]: 1 } }); // число: один раб, рудокоп
    const pl = labour(o).planned;
    expect(assignOf(pl, 4, SLAVE)?.count).toBe(1); // каменоломня с рудокопом — раньше хижины без лесоруба
    expect(assignOf(pl, 4, MINER)?.count).toBe(1);
    expect(assignOf(pl, 3, SLAVE)).toBeUndefined();
    expect(assignOf(labour({ ...o, idle: { [SLAVE]: 2, [MINER]: 1 } }).planned, 3, SLAVE)?.count).toBeGreaterThan(0); // число: раб остался — и хижине
  });
  it('Х-4в: складов нет — мастера дерева и камня в свои постройки без рабов, пока кладовая не полна; и в голод', () => {
    const hut = bo('Hut', 3), q = bo('Quarry', 4), full = bo('Hut', 5, { full: true });
    const o = po([hut, q, full, bo('Farm2', 10)], { days: 0, idle: { [SLAVE]: 5, [WOODC]: 3, [MINER]: 1 }, stores: { stored: [], used: 0, total: 0, free: 0 } }); // число: без запаса
    const pl = labour(o).planned;
    expect(assignOf(pl, 3, WOODC)?.count).toBe(3);
    expect(assignOf(pl, 4, MINER)?.count).toBe(1);
    expect(assignOf(pl, 3, SLAVE)).toBeUndefined();
    expect(assignOf(pl, 5, WOODC)).toBeUndefined(); // кладовая полна
    expect(assignOf(labour({ ...o, stores: { stored: [], used: 0, total: 100, free: 0 } }).planned, 3, WOODC)).toBeUndefined(); // число: склад есть, полон
  });
  it('lackingExtraction: работающая добыча других провинций племени; своя — не в счёт', () => {
    const s = newGame(gameFile('data/campaign/init.dat')), Ps = s.save.game.realm.provinces.items;
    const own = Ps.flatMap((p, i) => (p.owner === T ? [i] : []));
    expect(lackingExtraction(s, T, AI2_ENV, params, own[0])).toEqual([WOOD, STONE]); // init.dat: никто не назначен
    const hutAt = own.find(i => Ps[i].buildings.some(b => b.tribe === T && b.type === ty('Hut')))!;
    Ps[hutAt].buildings.find(b => b.tribe === T && b.type === ty('Hut'))!.assignedMen[SLAVE] = 1;
    expect(lackingExtraction(s, T, AI2_ENV, params, own.find(i => i !== hutAt)!)).toEqual([STONE]);
    expect(lackingExtraction(s, T, AI2_ENV, params, hutAt)).toEqual([WOOD, STONE]);
    expect(lackingExtraction(s, T, { ...AI2_ENV, locked: (_s, i) => i === hutAt }, params, -1)).toEqual([WOOD, STONE]);
  });
});

describe('Х-5 что строить и где (design.md этапа 44 Х-5; проект этапа 43 §2.7 «стройка», порядок цепочек)', () => {
  const free = () => 0;
  const rich = (o: ProvinceObservation) => { o.stock[WOOD] = 5000; o.stock[STONE] = 5000; return o; }; // число: запасы
  const full = () => [bo('Farm2', 1), bo('Hut', 2), bo('Quarry', 3), bo('School1', 4), bo('Store2', 5), bo('Hosp2', 6)];
  const lab = { foodShort: false, hungry: false };
  const build = (o: ProvinceObservation, l = lab, place: ((t: number, x: number, y: number) => number) | null = free, p: Readonly<Ai2Params> = P) =>
    planBuild(o, T, p, AI2_RULES, params, l, place, [{ x: 40, y: 80 }]); // число: клетка своей постройки
  const typeOfCmd = (pl: Planned | null) => (pl ? BUILDING_TYPES[(pl.cmd as { building: number }).building] : null);
  it('цепочки по BUILD_ORDER: еда, дерево, школа, склад, больница; всё есть — ничего', () => {
    expect(typeOfCmd(build(rich(po([]))))).toBe('Farm2');
    expect(typeOfCmd(build(rich(po(full().filter(b => b.chain !== 'wood')))))).toBe('Hut');
    expect(typeOfCmd(build(rich(po(full().filter(b => b.chain !== 'school')))))).toBe('School1');
    expect(typeOfCmd(build(rich(po(full().filter(b => b.chain !== 'store')))))).toBe('Store2');
    expect(typeOfCmd(build(rich(po(full().filter(b => b.chain !== 'heal')))))).toBe('Hosp2');
    expect(build(rich(po(full())))).toBeNull();
    expect(build(rich(po(full())), { foodShort: true, hungry: false })?.prio).toBe('build'); // еды мало из-за мест
    // порядок — параметр
    expect(typeOfCmd(build(rich(po([])), lab, free, { ...P, BUILD_ORDER: ['heal'] }))).toBe('Hosp2');
  });
  it('chainNeeded: камень — нет каменоломни; склад — нет или места меньше STORE_LOW_PCT; голод — только еда', () => {
    const o = po(full());
    expect(chainNeeded('stone', po(full().filter(b => b.chain !== 'stone')), P, false)).toBe(true);
    expect(chainNeeded('store', { ...o, stores: { ...o.stores, free: o.stores.total * P.STORE_LOW_PCT / 100 - 1 } }, P, false)).toBe(true); // число: проценты
    expect(chainNeeded('store', o, P, false)).toBe(false);
    expect(chainNeeded('wood', po([]), P, false, true)).toBe(false);
    expect(chainNeeded('food', po([]), P, false, true)).toBe(true);
    expect(chainNeeded('food', o, P, false)).toBe(false);
  });
  it('тип: разрешённый в провинции, без драгоценностей, по карману; иначе следующий; карты нет — ничего; строек не больше MAX_CONSTRUCTIONS', () => {
    const o = rich(po([]));
    expect(typeOfCmd(build({ ...o, enabled: o.enabled.filter(t => t !== ty('Farm2')) }))).toBe('Ranch');
    const poor = po([]); poor.stock[WOOD] = 150; // число: на Farm2 (220) не хватает, на Ranch (130) — да
    expect(typeOfCmd(build(poor))).toBe('Ranch');
    const jewels = rich(po(full().filter(b => b.chain !== 'heal'))); jewels.stock[r('jewel')] = 5000; // число: драгоценности есть
    expect(typeOfCmd(build(jewels, lab, free, { ...P, BUILD_TYPES: { ...P.BUILD_TYPES, heal: ['Hosp3', 'Hosp1'] } }))).toBe('Hosp1'); // Hosp3 — с драгоценностями
    expect(build(o, lab, null)).toBeNull();
    expect(build(rich(po([bo('Farm2', 9, { construction: true })])))).toBeNull();
    expect(build(rich(po([bo('Farm2', 9, { construction: true })])), lab, free, { ...P, MAX_CONSTRUCTIONS: 2 })).not.toBeNull(); // число: параметр
    expect(build(o, lab, () => 1)).toBeNull(); // нигде нельзя
    const pl = build(o)!;
    expect(pl.cmd).toMatchObject({ type: 'build', tribe: T, province: 7 });
  });
  it('место: кольца вокруг своих построек с шагом PLACE_STEP (по y вдвое), первая клетка, где правило места даёт 0; не больше PLACE_TRIES', () => {
    const tried: string[] = [];
    const place = (_t: number, x: number, y: number) => { tried.push(`${x},${y}`); return x === 42 && y === 84 ? 0 : 1; }; // число: клетка
    expect(findPlace(0, T, place, { ...P, PLACE_STEP: 2, PLACE_RADIUS: 4 }, [{ x: 40, y: 80 }])).toEqual({ x: 42, y: 84 }); // число: шаг, радиус, якорь
    expect(tried[0]).toBe('38,76'); // первое кольцо r = 2: угол (−r, −2r)
    expect(tried).not.toContain('40,80'); // сам якорь — не кольцо
    tried.length = 0;
    expect(findPlace(0, T, place, { ...P, PLACE_STEP: 2, PLACE_RADIUS: 4, PLACE_TRIES: 3 }, [{ x: 40, y: 80 }])).toBeNull(); // число: параметры
    expect(tried).toHaveLength(3);
    expect(findPlace(0, T, () => 0, P, [{ x: 0, y: 0 }])).toEqual({ x: P.PLACE_STEP, y: 0 }); // отрицательные клетки пропускаются
    expect(findPlace(0, T, () => 0, { ...P, PLACE_RADIUS: 0 }, [{ x: 40, y: 80 }])).toBeNull(); // число: радиус
  });
  it('место проверяет правило игрока (Rules.placer = placeError экономики): на карте провинции свой ИИ ставит туда, где можно', async () => {
    const { soakWorld } = await import('../playthrough/lib/soak-world.ts');
    const s = newGame(gameFile('data/campaign/init.dat'));
    const sw = await soakWorld(diskFiles(), () => s);
    const i = s.save.game.realm.provinces.items.findIndex(p => p.owner === T);
    await sw.prepare(s, i);
    const t = sw.world.terrain(i)!;
    const place = AI2_RULES.placer(s, i, t, params);
    const anchors = s.save.game.realm.provinces.items[i].buildings.filter(b => b.tribe === T).map(b => ({ x: b.x, y: b.y }));
    for (const name of ['Farm2', 'Hut', 'School1']) {
      const at = findPlace(ty(name), T, place, P, anchors);
      expect(at, name).not.toBeNull();
      expect(place(ty(name), at!.x, at!.y, T)).toBe(0);
      // и команда build экономики эту клетку принимает (buildingPlaced, не buildRefused)
      const { resolveModules, stepInPlace } = await import('../../src/core/index.ts');
      const { REGISTRY, PLAY_MODULES } = await import('../../src/registry.ts');
      const ev = stepInPlace(structuredClone(s), { dtUs: 0, commands: [{ type: 'build', tribe: T, province: i, building: ty(name), x: at!.x, y: at!.y }] },
        resolveModules(PLAY_MODULES, REGISTRY), params, sw.world);
      expect(ev.map(e => e.type), name).toContain('buildingPlaced');
    }
    expect(place(ty('Farm2'), 0, 0, T)).not.toBe(0); // край карты (поля карты у построек ИИ)
  });
});

describe('Х-5а…в стройка в голод: еда разом, по выработке; склад, если его нет; больница (design.md этапа 44 Х-5а–Х-5в)', () => {
  const free = () => 0;
  const rich = (o: ProvinceObservation) => { o.stock[WOOD] = 5000; o.stock[STONE] = 5000; return o; }; // число: запасы
  const typeOfCmd = (pl: Planned | null) => (pl ? BUILDING_TYPES[(pl.cmd as { building: number }).building] : null);
  const all = () => [bo('Farm2', 1), bo('Hut', 2), bo('Quarry', 3), bo('School1', 4), bo('Store2', 5), bo('Hosp2', 6)];
  const build = (o: ProvinceObservation, l: Parameters<typeof planBuild>[5], p: Readonly<Ai2Params> = P) =>
    planBuild(o, T, p, AI2_RULES, params, l, free, [{ x: 40, y: 80 }]); // число: клетка
  it('Х-5а: голод, еды мало из-за мест, есть рабы без дела — строек еды до FOOD_CONSTRUCTIONS; иначе MAX_CONSTRUCTIONS', () => {
    const o = rich(po([...all(), bo('Farm1', 9, { construction: true })], { days: 10 })); // число: голод
    const rush = { foodShort: true, hungry: true, handsLeft: { slaves: 5, farmers: 0 }, idleSlaves: 5 }; // число: руки
    expect(P.FOOD_CONSTRUCTIONS).toBeGreaterThan(P.MAX_CONSTRUCTIONS);
    expect(typeOfCmd(build(o, rush))).not.toBeNull();
    expect(build(o, { ...rush, idleSlaves: 0 })).toBeNull(); // рабов без дела нет — не распыляем
    expect(build(o, { ...rush, hungry: false })).toBeNull();
    expect(build(o, rush, { ...P, FOOD_CONSTRUCTIONS: 1 })).toBeNull(); // число: параметр
  });
  it('Х-5а: тип еды — по выработке с оставшимися руками (foodYield); рук нет — по BUILD_TYPES', () => {
    const y = (n: string, h: { slaves: number; farmers: number }) => foodYield(ty(n), h, AI2_RULES, params);
    const ranch = AI2_RULES.building(ty('Ranch'), params);
    expect(y('Ranch', { slaves: 1, farmers: 9 })).toBeCloseTo(foodPerDay({ type: ty('Ranch'), resource: ranch.resource }, 1, ranch.room - 1, AI2_RULES, params));
    expect(y('Farm2', { slaves: 0, farmers: 9 })).toBe(0); // без раба-носильщика — 0
    const o = rich(po([], { days: 10 }));
    const lab = (h: { slaves: number; farmers: number }) => ({ foodShort: true, hungry: true, handsLeft: h, idleSlaves: h.slaves });
    expect(typeOfCmd(build(o, lab({ slaves: 3, farmers: 0 })))).toBe('Ranch'); // 3 раба: мясо 4 > кукуруза 3 на голову
    expect(typeOfCmd(build(o, lab({ slaves: 20, farmers: 0 })))).toBe('Farm2'); // 20 рабов: 15 мест кукурузы больше
    expect(typeOfCmd(build(o, lab({ slaves: 0, farmers: 0 })))).toBe(P.BUILD_TYPES.food[0]);
  });
  it('Х-5б: складов нет (вместимость 0, стройки нет) — склад раньше всего, самый дешёвый, без проверки запасов; и в голод с запасом', () => {
    const none = { stored: [], used: 0, total: 0, free: 0 };
    const o = po(all().filter(b => b.chain !== 'store'), { stores: none });
    expect(noStores(o)).toBe(true);
    expect(typeOfCmd(build(rich(po(o.buildings, { stores: none })), { foodShort: true, hungry: false }))).toBe('Mstore'); // раньше еды
    expect(typeOfCmd(build(o, { foodShort: false, hungry: false }))).toBe('Mstore'); // дерева нет — всё равно (подвезут)
    expect(typeOfCmd(build({ ...o, food: { ...o.food, days: 10 } }, { foodShort: false, hungry: true }))).toBe('Mstore'); // число: голод
    expect(chainNeeded('store', { ...o, food: { ...o.food, days: 0 } }, P, false, true)).toBe(false); // без запаса — только еда
    const building = po([...all().filter(b => b.chain !== 'store'), bo('Mstore', 8, { construction: true })], { stores: none });
    expect(noStores(building)).toBe(false); // склад строится — второй не ставим
    expect(noStores(po(all()))).toBe(false);
  });
  it('Х-5в: голодная провинция строит больницу (Hosp2), если её нет; прочее (дерево, школы) — нет', () => {
    const o = po(all().filter(b => b.chain !== 'heal'), { days: 10 }); // число: голод
    expect(chainNeeded('heal', o, P, false, true)).toBe(true);
    expect(chainNeeded('school', po([], { days: 10 }), P, false, true)).toBe(false); // число: голод
    expect(typeOfCmd(build(rich(o), { foodShort: false, hungry: true }))).toBe('Hosp2');
  });
});

describe('Х-6 склад полон — сброс лишнего (design.md этапа 44 Х-6; проект этапа 43 §2.7)', () => {
  it('места меньше STORE_LOW_PCT — камень и дерево сверх запаса, потом еда сверх «богатого» запаса, до STORE_TRASH_TO_PCT', () => {
    const o = po([], { eat: 1, days: 0, stores: { stored: [], used: 0, total: 1000, free: 0 } }); // число: едок, склады
    o.stock[STONE] = P.STONE_WANT + 30; o.stock[WOOD] = P.WOOD_WANT + 50; // число: излишки
    o.stock[CORN] = 400; o.food.satiety = 400 * params.CORNSTRENGTH; // число: кукуруза
    const want = 1000 * P.STORE_TRASH_TO_PCT / 100; // число: склады, проценты
    const pl = planTrash(o, T, P, params);
    expect(cmds(pl)).toEqual([
      { type: 'trashResource', tribe: T, province: 7, resource: STONE, amount: 30 },
      { type: 'trashResource', tribe: T, province: 7, resource: WOOD, amount: 50 },
      { type: 'trashResource', tribe: T, province: 7, resource: CORN, amount: want - 80 },
    ]);
    expect(pl.every(p => p.phase === 0 && p.prio === 'other')).toBe(true);
    // еда сверх «богатого» запаса: кукурузы мало — мясо
    const m = po([], { eat: 1, days: 0, stores: { stored: [], used: 0, total: 1000, free: 0 } }); // число: едок, склады
    m.stock[MEAT] = 200; m.food.satiety = 200 * params.MEATSTRENGTH; // число: мясо
    expect(cmds(planTrash(m, T, P, params))).toEqual([{ type: 'trashResource', tribe: T, province: 7, resource: MEAT, amount: Math.min(want, 200 - Math.ceil(P.FOOD_RICH_DAYS / params.MEATSTRENGTH)) }]); // число: мясо
  });
  it('еда сверх «богатого» запаса — не больше излишка (FOOD_RICH_DAYS суток потребления остаются)', () => {
    const o = po([], { eat: 10, days: 0, stores: { stored: [], used: 0, total: 1000, free: 0 } }); // число: едоков, склады
    o.stock[CORN] = 260; o.food.satiety = 260 * params.CORNSTRENGTH; // число: кукуруза
    const keep = 10 * P.FOOD_RICH_DAYS; // число: едоков
    expect(cmds(planTrash(o, T, P, params))).toEqual([{ type: 'trashResource', tribe: T, province: 7, resource: CORN, amount: Math.floor((o.food.satiety - keep) / params.CORNSTRENGTH) }]);
  });
  it('места хватает или складов нет — ничего; лишнего нет — ничего', () => {
    expect(planTrash(po([]), T, P, params)).toEqual([]);
    const roomy = po([], { stores: { stored: [], used: 0, total: 1000, free: 1000 * P.STORE_LOW_PCT / 100 } }); // число: склады, проценты
    roomy.stock[STONE] = P.STONE_WANT + 500; // число: излишек камня
    expect(planTrash(roomy, T, P, params)).toEqual([]);
    expect(planTrash(po([], { stores: { stored: [], used: 0, total: 0, free: 0 } }), T, P, params)).toEqual([]);
    expect(planTrash(po([], { days: 10, stores: { stored: [], used: 0, total: 1000, free: 0 } }), T, P, params)).toEqual([]); // число: склады
  });
});

describe('Х-8 наблюдение: постройки, свободные работники, разрешённые типы (design.md этапа 44 Х-8; проект этапа 43 §2.5)', () => {
  it('observeProvince: постройки с назначенными и стройкой, idle по кастам (workBuilding = 0), enabled = globalTable, open', async () => {
    const { observeProvince } = await import('../../src/ai2/index.ts');
    const s = newGame(gameFile('data/campaign/init.dat'));
    const i = s.save.game.realm.provinces.items.findIndex(p => p.owner === 0); // число: игрок — у него работники с назначением
    const p = s.save.game.realm.provinces.items[i];
    const o = observeProvince(s, 0, i, { rules: AI2_RULES, params });
    expect(o.enabled).toEqual(p.globalTable.flatMap((v, t) => (v ? [t] : [])));
    expect(o.buildings.map(b => b.building)).toEqual(p.buildings.filter(b => b.tribe === 0 && !b.unkB9).map(b => b.index));
    for (const b of o.buildings) {
      const src = p.buildings.find(x => x.index === b.building)!;
      expect(b.assigned).toEqual(src.assignedMen);
      expect(b.construction).toBe(!!src.underConstruction);
      expect(b.chain).toBe(AI2_RULES.building(src.type, params).chain as Chain);
    }
    const idle = p.men[0].singles.filter(m => m.workBuilding === 0 && m.cur[0] > 0);
    expect(Object.values(o.idle).reduce((a, n) => a + n, 0)).toBe(idle.length);
    idle[0].workBuilding = p.buildings[0].index; // назначен — уже не свободен
    expect(Object.values(observeProvince(s, 0, i, { rules: AI2_RULES, params }).idle).reduce((a, n) => a + n, 0)).toBe(idle.length - 1);
    expect(o.open).toBe(false);
    s.screen = { kind: 'province', province: i } as typeof s.screen;
    expect(observeProvince(s, 0, i, { rules: AI2_RULES, params }).open).toBe(true);
  });
});
