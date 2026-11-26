// Состояния каталога этапа 24, кусок А: окно еды Province Info (cVOFoodWindow3, FoodWindow_RecalcBalance 0x808a560) с разным
// балансом еды и оружейная с числом «Days left» (cBld_Armourer::vslot64 0x827f830). Собраны поверх новой партии: команды
// assignWorkers / build (исполняет модуль экономики из env) и подмостки — правка полей (сказаны в описании): люди меняют касту
// на ламу (0x1c) или ягуара (2) — как консоль эталона `man lama|jaguar 0 N` (лама — e7-lama этапа 7 ✅; ягуары консолью
// начинают бой в провинции — этап 31 (кусок В) снял их правкой .tsg: кадры f31-* ✅, stages/31-ui-tails-2/out/scenarios.md);
// этап 31: мясо — рабы на ранчо (food-meat*, кадры f31-meat, f31-jagmeat, f31-all ✅); «лишние» люди
// убраны из списков провинции. Смотреть: вид `food` (окно еды отдельно и таблица расчёта) или `panel-info`; для чисел —
// modules=economy=original. Модуль `states` — слой sim: знает только ядро; модуль экономики приходит через env.

import {
  BUILDING_TYPES, CASTES, createRunner, homeProvince, startNewGame, type Building, type Command, type GameState, type Man, type Province,
  type Runner,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const SLAVE = CASTES.indexOf('Slave'), LAMA = CASTES.indexOf('Lama'), JAGUAR = CASTES.indexOf('Jaguar');
const FARM = BUILDING_TYPES.indexOf('Farm1'), ARMOURER = BUILDING_TYPES.indexOf('Armourer'), RANCH = BUILDING_TYPES.indexOf('Ranch');
const US_PER_MS = 1000; // число: мкс в мс (сутки Realm = msPerDay мс)
const AT = { x: 41, y: 109 }; // число: клетка оружейной (как этап 23: место эталона a4-s3)
const STAGE_DONE = 2; // число: стадия картинки «готово» (+0xa8)
/** Сколько людей и суток (своё, для показа — не баланс). */
const N = {
  farm: 4,    // число: рабов на каждую ферму (своё)
  lamas: 3,   // число: лам (своё)
  jaguars: 2, // число: ягуаров (своё)
  ranch: 4,   // число: рабов на ранчо (своё; эталон f31-meat — 4)
  armoury: 5, // число: рабов оружейной — рецепт H_ARMOURER_SLAVE_IN_CATAPULT = 5 (selap), шаг 4 суток
  days: 1,    // число: сутки Realm после назначения (своё)
};

class Script {
  readonly r: Runner;
  readonly p: Province;
  readonly i: number;
  readonly tribe: number;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env) throw new Error('состояние этапа 24 собирается командами: нужен BuildEnv (параметры и модули; каталог лаборатории даёт его сам)');
    this.s = startNewGame(start);
    this.r = createRunner(this.s, env.modules, env.params);
    this.p = homeProvince(this.s.save);
    this.i = this.s.save.game.realm.provinces.items.indexOf(this.p);
    this.tribe = this.s.save.game.playerTribe;
  }
  do(...cs: Command[]): this {
    for (const c of cs) this.r.send(c);
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  days(n: number): this {
    this.do({ type: 'resume' });
    for (let k = 0; k < n; k++) this.r.stepBy(this.s.save.game.realm.msPerDay * US_PER_MS);
    return this.do({ type: 'pause' });
  }
  assign(b: Building, count: number): Command {
    return { type: 'assignWorkers', tribe: this.tribe, province: this.i, building: b.index, caste: SLAVE, count };
  }
  /** Рабы на все фермы (assignWorkers). */
  farms(): this { return this.do(...this.p.buildings.filter(x => x.type === FARM).map(f => this.assign(f, N.farm))); }
  /** Рабы на первое ранчо провинции (этап 31): выработка мяса > 0. */
  ranch(): this { return this.do(this.assign(this.p.buildings.find(x => x.type === RANCH)!, N.ranch)); }
  /** Свободные рабы владельца (без работы и не в здании). */
  free(): Man[] { return this.p.men[this.tribe]!.singles.filter(m => m.caste === SLAVE && !m.workBuilding && !m.building); }
  /** Подмостки «консоль man <каста> 0 n»: свободные рабы становятся ламами / ягуарами (у них нет добавки cWorker). */
  recaste(caste: number, n: number): this {
    for (const m of this.free().slice(0, n)) { delete m.workBuilding; m.caste = caste; m.casteField = caste; }
    return this;
  }
  /** Подмостки: из списков провинции убраны все люди владельца, кроме тех, кого оставляет keep. */
  keepOnly(keep: (m: Man) => boolean): this {
    const l = this.p.men[this.tribe]!;
    l.groups = l.groups.filter(g => keep(g.leader));
    for (const g of l.groups) g.members = g.members.filter(keep);
    l.singles = l.singles.filter(keep);
    return this;
  }
}

const ORIGIN = 'Новая партия; провинция 25 (Halls of Freedom). ';
const FARMS = 'Фермам по 4 раба (assignWorkers), 1 сутки Realm — выработка кукурузы идёт (Province_RatePerPeriod). ';

export const FOOD_WINDOW_STATES: readonly BuiltState[] = [
  {
    id: 'food-red',
    title: 'Окно еды: людям не хватает (красная полоса)',
    description: ORIGIN + FARMS + 'Строка людей: выработка·CORNSTRENGTH / (люди·20) < 1 — полоса красная (cVOFoodLine::Paint) 📖; ' +
      'та же картина у эталона на кадрах e7-* этапа 7 ✅.',
    build: (start, env) => new Script(start, env).farms().days(N.days).s,
  },
  {
    id: 'food-green',
    title: 'Окно еды: еды вдоволь (зелёная полоса)',
    description: ORIGIN + FARMS + 'Подмостки: из провинции убраны все люди игрока, кроме работников ферм (как после голода): ' +
      'на едока выработки ≥ месячной потребности — полоса зелёная, длина trunc(v·46) ≤ 0x5c 📖 (зелёная и потолок у эталона — f24-green, f24-cap ✅).',
    build(start, env) {
      const sc = new Script(start, env).farms().days(N.days);
      const farms = new Set(sc.p.buildings.filter(x => x.type === FARM).map(f => f.index));
      return sc.keepOnly(m => farms.has(m.workBuilding ?? 0)).s;
    },
  },
  {
    id: 'food-animals',
    title: 'Окно еды: люди, ламы и ягуары (три строки)',
    description: ORIGIN + FARMS + 'Подмостки «man lama 0 3», «man jaguar 0 2»: три свободных раба стали ламами (0x1c), два — ' +
      'ягуарами (2). Мяса не добывают: ягуарам 0 (две точки Frame нулевой ширины), кукуруза делится людям и ламам ' +
      '(FoodWindow_RecalcBalance, ветвь «все трое»); люди + ламы ✅ e7-lama, все трое без мяса ✅ f31-jag (этап 31).',
    build: (start, env) => new Script(start, env).farms().days(N.days).recaste(LAMA, N.lamas).recaste(JAGUAR, N.jaguars).s,
  },
  {
    id: 'food-animals-only',
    title: 'Окно еды: только ламы и ягуары (строки людей нет)',
    description: ORIGIN + 'Подмостки: три свободных раба — ламы, два — ягуары; остальные люди игрока убраны из провинции. ' +
      'Людей нет — их строка −1, окно её прячет; выработки нет — ламам и ягуарам 0 (точки x − 1 и x) 📖.',
    build(start, env) {
      const sc = new Script(start, env).recaste(LAMA, N.lamas).recaste(JAGUAR, N.jaguars);
      return sc.keepOnly(m => m.caste === LAMA || m.caste === JAGUAR).s;
    },
  },
  {
    id: 'food-meat',
    title: 'Окно еды: люди и мясо (ранчо)',
    description: ORIGIN + FARMS + 'Этап 31: и 4 раба на ранчо (assignWorkers) — выработка мяса > 0: строка людей — ' +
      '(кукуруза·CORNSTRENGTH + мясо·MEATSTRENGTH)/(люди·20) (ветвь «только люди») ✅ кадр f31-meat.',
    build: (start, env) => new Script(start, env).farms().ranch().days(N.days).s,
  },
  {
    id: 'food-meat-animals',
    title: 'Окно еды: люди, ламы и ягуары, мясо есть',
    description: ORIGIN + FARMS + 'Этап 31: 4 раба на ранчо; подмостки — 3 свободных раба ламы, 2 ягуары: мясо делится людям и ' +
      'ягуарам, кукуруза — людям и ламам (ветвь «все трое» с мясом) ✅ кадры f31-all, f31-jagmeat.',
    build: (start, env) => new Script(start, env).farms().ranch().days(N.days).recaste(LAMA, N.lamas).recaste(JAGUAR, N.jaguars).s,
  },
  {
    id: 'food-armoury-days',
    title: 'Оружейная: 5 рабов — Days left 200',
    description: ORIGIN + 'Команда build — Hall of Wonders (Armourer) в клетке (41, 109), сразу готова — подмостки, как консоль ' +
      'эталона `building armoury` со Shift (этап 23); фермам по 4 раба, оружейной 5 (assignWorkers), 1 сутки: шаг ' +
      'itemTime/рабы = 4 суток, Days left = 50 единиц дерева · 4 = 200 (cBld_Armourer::vslot64 0x827f830 📖; число — кадр wb-cycle ✅).',
    build(start, env) {
      const sc = new Script(start, env);
      sc.do({ type: 'build', tribe: sc.tribe, province: sc.i, building: ARMOURER, x: AT.x, y: AT.y });
      const b = sc.p.buildings.at(-1)!;
      b.underConstruction = 0; b.stage = STAGE_DONE; b.needLeft.fill(0);
      return sc.farms().do(sc.assign(b, N.armoury)).days(N.days).s;
    },
  },
];
