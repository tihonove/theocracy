// Состояния каталога этапа 70 (замечание человека 38: «немного мяса и побольше кукурузы, ламы, всем не хватает еды, а мясо
// копится»). Сцены пищи провинции 25 (Halls of Freedom) поверх новой партии: рабы на фермы и ранчо — команда assignWorkers
// (исполняет модуль экономики из env; = стрелкам панели эталона, К1 этапа 7 ✅); ламы — подмостки «консоль man lama»:
// свободные рабы с конца списка становятся ламами (каста 0x1c, как food-window этапа 24/31 ✅ эталон грузит такие .tsg);
// запас еды складов — правка поля stock (+0x1a) готовых складов, не больше их вместимости (capacity +0xae).
// Те же сцены (FOOD70_SCENES + buildFood70) собирает съёмка эталона stages/70-food/src/scene.ts поверх сохранения эталона
// start/t01 этапа 12 — записи work/70-food/scenes/<сцена>/, сверка — tests/food-70.test.ts. Числа сцен — свои (не баланс).
// Модуль `states` — слой sim: знает только ядро; модуль экономики приходит через env.
import {
  BUILDING_TYPES, CASTE_PROPS, CASTES, createRunner, menOf, startNewGame, type Building, type Command, type GameState, type ModuleSet, type Params,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const SLAVE = CASTES.indexOf('Slave'), LAMA = CASTES.indexOf('Lama');
const FARM = BUILDING_TYPES.indexOf('Farm1'), RANCH = BUILDING_TYPES.indexOf('Ranch');
const STORES = new Set(['Store1', 'Store2', 'Store3', 'Mstore'].map(n => BUILDING_TYPES.indexOf(n)));
export const FOOD70_PROV = 25; // число: Halls of Freedom
const TRIBE = 0; // число: племя игрока в Prophecy
const CORN = 0, MEAT = 1; // число: индексы ресурсов stock (structs.md)
const MS_PER_DAY = 200; // число: темп показа (как сцены этапа 28): сутки за кадр и у эталона, и у порта
const US_PER_MS = 1000; // число: мкс в мс

/** Сцена: рабы на фермы (по порядку ферм провинции) и ранчо, лам, запас в складах (null — как в новой партии:
 *  кукуруза 310, мясо 179), вехи — сутки от загрузки для сохранений эталона. */
export interface Food70Scene { desc: string; farms: number[]; ranch: number; lamas: number; corn: number | null; meat: number | null; days: number[] }
const MARKS = [20, 60, 120, 200]; // число: вехи (своё)
export const FOOD70_SCENES: Readonly<Record<string, Food70Scene>> = {
  human: {
    desc: 'Случай человека: немного мяса (ранчо 2 раба), больше кукурузы (фермы 4+4), 10 лам; в складах кукуруза 600, мяса нет — ' +
      'окно еды красное и у людей, и у лам, а мясо копится', farms: [4, 4], ranch: 2, lamas: 10, corn: 600, meat: 0, days: [30, 100, 200, 320, 450], // число: своё
  },
  'human-empty': { desc: 'Случай человека, склады без еды: ранчо 2, фермы 4+4, 10 лам', farms: [4, 4], ranch: 2, lamas: 10, corn: 0, meat: 0, days: MARKS }, // число: своё
  plenty: { desc: 'Достаток: все 5 ферм по 4 раба, ранчо 4, запас новой партии', farms: [4, 4, 4, 4, 4], ranch: 4, lamas: 0, corn: null, meat: null, days: MARKS }, // число: своё
  'meat-only': { desc: 'Только мясо: кукурузы нет, мясо новой партии, ранчо 2, фермы пусты', farms: [], ranch: 2, lamas: 0, corn: 0, meat: null, days: MARKS }, // число: своё
  'corn-only': { desc: 'Только кукуруза: мяса нет, кукуруза новой партии, ферма 4', farms: [4], ranch: 0, lamas: 0, corn: null, meat: 0, days: MARKS }, // число: своё
  'lamas-meat': { desc: 'Ламы при одном мясе: 20 лам, кукурузы нет, мясо новой партии — ламы голодают и мрут, люди сыты мясом', farms: [], ranch: 0, lamas: 20, corn: 0, meat: null, days: MARKS }, // число: своё
  empty: { desc: 'Пустой склад: еды нет, никто не работает — голод (Starving), −6 HP в сутки, смерть', farms: [], ranch: 0, lamas: 0, corn: 0, meat: 0, days: MARKS }, // число: своё
};

const sum6 = (b: Building): number => b.stock.slice(0, 6).reduce((a, x) => a + x, 0); // число: 6 ресурсов складов

/** Собрать сцену на месте поверх новой партии `s` (порт или сохранение эталона): назначения, ламы, запас еды. */
export function buildFood70(s: GameState, sc: Food70Scene, modules: ModuleSet, params: Params): GameState {
  const g = s.save.game, p = g.realm.provinces.items[FOOD70_PROV];
  g.realm.msPerDay = MS_PER_DAY;
  const farms = p.buildings.filter(b => b.type === FARM), ranch = p.buildings.find(b => b.type === RANCH)!;
  const cmd = (b: Building, count: number): Command =>
    ({ type: 'assignWorkers', tribe: TRIBE, province: FOOD70_PROV, building: b.index, caste: SLAVE, count });
  const cmds = [...sc.farms.map((n, i) => cmd(farms[i], n)), ...(sc.ranch ? [cmd(ranch, sc.ranch)] : [])];
  const r = createRunner(s, modules, params);
  for (const c of cmds) r.send(c);
  const bad = r.stepBy(0).filter(e => e.type === 'unhandled');
  if (bad.length) throw new Error(`food70: команда не исполнена: ${JSON.stringify(bad)}`);
  const free = p.men[TRIBE].singles.filter(m => m.caste === SLAVE && !m.workBuilding && !m.building);
  for (const m of free.slice(free.length - sc.lamas)) { delete m.workBuilding; m.caste = LAMA; m.casteField = LAMA; }
  lamaStats(s);
  for (const [res, n0] of [[CORN, sc.corn], [MEAT, sc.meat]] as const) {
    if (n0 === null) continue;
    for (const b of p.buildings) b.stock[res] = 0;
    let n = n0;
    for (const b of p.buildings) {
      if (!STORES.has(b.type) || b.underConstruction) continue;
      const k = Math.min(n, Math.max(0, b.capacity - sum6(b)));
      b.stock[res] += k; n -= k;
    }
    if (n > 0) throw new Error(`food70: в склады не влезло ${n} (ресурс ${res})`);
  }
  return s;
}

/** Ламам — HP/ST/ATT/DEF новичка своей касты (cur и max): так их ставит эталон при Load сохранения, где раб стал ламой
 *  правкой касты (✅ work/70-food/scenes/human/t1.tsg: у лам 120/25000/0/0 = CASTE_PROPS[Lama].novice, опыт 0). */
export function lamaStats(s: GameState): void {
  const st = CASTE_PROPS[LAMA]!.novice;
  for (const m of menOf(s.save.game.realm.provinces.items[FOOD70_PROV].men[TRIBE]))
    if (m.casteField === LAMA && m.max.some((x, i) => x !== st[i])) { m.max = [...st]; m.cur = [...st]; }
}

/** Пустить время Realm на `days` суток (сутки за кадр). */
function days(s: GameState, env: BuildEnv, n: number): GameState {
  const r = createRunner(s, env.modules, env.params);
  r.send({ type: 'resume' });
  r.stepBy(0);
  for (let k = 0; k < n; k++) r.stepBy(s.save.game.realm.msPerDay * US_PER_MS);
  r.send({ type: 'pause' });
  r.stepBy(0);
  return s;
}

const need = (env: BuildEnv | undefined): BuildEnv => {
  if (!env) throw new Error('состояние этапа 70 собирается командами: нужен BuildEnv (каталог лаборатории даёт его сам)');
  return env;
};
const LOOK = ' Смотреть: view=food (окно еды и таблица) или view=economy (запасы, сытость, голодные); modules=economy=original.';
const scene = (id: string, title: string): BuiltState => ({
  id: `food70-${id}`, title: `Пища: ${title}`, description: FOOD70_SCENES[id].desc + '.' + LOOK,
  build: (start, env) => { const e = need(env); return buildFood70(startNewGame(start), FOOD70_SCENES[id], e.modules, e.params); },
});
const after = (id: string, n: number, title: string, what: string): BuiltState => ({
  id: `food70-${id}-${n}`, title: `Пища: ${title}`, description: FOOD70_SCENES[id].desc + `; после ${n} суток Realm: ${what}.` + LOOK,
  build: (start, env) => { const e = need(env); return days(buildFood70(startNewGame(start), FOOD70_SCENES[id], e.modules, e.params), e, n); },
});

export const FOOD70_STATES: readonly BuiltState[] = [
  scene('human', 'случай человека — мало мяса, больше кукурузы, ламы, запас кукурузы'),
  after('human', 200, 'случай человека через 200 суток', 'мясо выросло с 0, кукуруза убывает; люди едят кукурузу, пока её вдвое больше мяса (по сытости больше) 📖 ✅'), // число: сутки (своё)
  scene('human-empty', 'случай человека с пустыми складами'),
  scene('plenty', 'достаток'),
  scene('meat-only', 'только мясо'),
  scene('corn-only', 'только кукуруза'),
  scene('lamas-meat', 'ламы при одном мясе'),
  after('lamas-meat', 120, 'ламы при одном мясе через 120 суток', 'ламы голодны (сытость < 100 — Starving), люди сыты, мясо убывает'), // число: сутки (своё)
  scene('empty', 'пустой склад'),
  after('empty', 150, 'пустой склад через 150 суток', 'голод: Starving, у части пустой желудок и −6 HP в сутки'), // число: сутки (своё)
];
