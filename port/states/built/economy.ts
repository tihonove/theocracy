// Состояния каталога этапа 7 (экономика провинции), собранные кодом поверх «новой партии» (startNewGame ядра).
// Собираются КОМАНДАМИ (build, demolish, assignWorkers, educate, buyGovernor, governor, setJob — исполняет модуль
// экономики, который даёт env.modules) и сутками Realm через прогон ядра (createRunner: resume → сутки → pause), так
// что всё, что в состоянии изменилось, сделали правила порта. Правкой полей — только то, для чего команды у игрока нет
// (наполнить или опустошить склады, «консольные» рабы, раны, пустая провинция) — это сказано в описании с пометкой.
// Модуль `states` — слой sim: знает только ядро; модуль экономики приходит через env (BuildEnv, каталог лаборатории).
// Клетки построек — свободная земля карты провинции 25 (типы клетки 1, 2, 3, 6…10 без постройки — app/terrain.ts),
// найдены по карте один раз и проходят проверку места оригинала (economy/place.ts, tests/economy-place.test.ts); сама
// сборка идёт без карты (закрытая провинция) — build ставит без проверки (assumptions.md этапа 7, «Кусок Г2»).

import {
  BUILDING_TYPES, CASTES, createRunner, homeProvince, isStore, menOf, RESOURCE_NAMES, startNewGame,
  type Building, type Command, type GameState, type Man, type Province, type Runner,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const caste = (n: string): number => CASTES.indexOf(n);
const btype = (n: string): number => BUILDING_TYPES.indexOf(n);
const res = (n: (typeof RESOURCE_NAMES)[number]): number => RESOURCE_NAMES.indexOf(n);

const SLAVE = caste('Slave'), WOODC = caste('Woodc'), TRADER = caste('Trader');
const STONE = res('stone');
const US_PER_MS = 1000; // число: мкс в мс (сутки Realm = msPerDay мс)
const NO_POS = 0xffff; // число: x = y = 0xffff — места нет (cMan +0xeb/+0xed), расставит вход в провинцию (placemen.ts)
const REASON_BORN = 0; // число: cMan +0xfc = 0 «родился» (structs.md)

/** Клетки новых построек (карта провинции 25): проходят проверку места (economy/place.ts, cBuilding::vslot5) —
 *  tests/economy-place.test.ts. */
const AT = {
  hut: { x: 50, y: 47 },    // число: клетка карты провинции 25 (трава, рядом лес, другие лесопилки дальше HUT_MIN_DISTANCE)
  school: { x: 47, y: 47 }, // число: клетка карты провинции 25 (трава 3×2)
  store: { x: 30, y: 97 },  // число: клетка карты провинции 25 (трава 3×2)
};
/** Сколько людей (своё, для показа — не баланс). */
const N = {
  hut: 8,          // число: мест лесопилки HUT_ROOM_FOR_PEOPLE = 8 (selap) — полная бригада, как сценарии L9/L10 verified.md
  farm: 6,         // число: рабов на ферму (своё)
  ranch: 4,        // число: рабов на ранчо (своё)
  build: 8,        // число: рабов на стройку (своё)
  store: 10,       // число: рабов на стройку склада (своё)
  school: 20,      // число: рабов в школу (своё; мест SCHOOLA1_ROOM_FOR_PEOPLE = 20)
  students: 5,     // число: учеников готовой школы (своё)
  feed: 5,         // число: рабов на ферму, пока строится школа (своё — чтобы не голодали)
  palace: 2,       // число: рабов во дворец (своё)
  quarry: 8,       // число: рабов в каменоломню (своё)
  console: 90,     // число: «man slave 0 90» сценария P1 verified.md: 110 взрослых + 90 = 200
  wounded: 10,     // число: раненых рабов (своё)
};
/** Сколько суток Realm прокрутить (своё, для показа). */
const D = {
  work: 30,        // число: суток работы (своё)
  short: 5,        // число: суток (своё)
  learn: 70,       // число: суток учёбы — половина срока лесоруба в School1 (FAVAGO_LEARN_IN_DAYS_IN_SMALL = 140)
  max: 600,        // число: предел ожидания условия, суток (своё)
  emptyDays: 9,    // число: «9 < emptyDays» — следующей ночью провинция уходит нейтралам (population.md)
};
const JOBS_20 = [0, 1, 2, 3, 8]; // число: работы cJob кукуруза, мясо, дерево, камень, rest (governor-jobs.md)
const JOBS_OFF = [4, 5, 6, 7]; // число: работы золото, нефрит, драгоценности, стройка
const WEIGHT_20 = 2000; // число: 20 % в сотых долях процента (cJobHandler, вес ≤ 10000)
const HALF = 2; // число: половина (готовность стройки, HP раненых) — своё

/** Сценарий сборки: команды и сутки через прогон ядра с модулями env (настоящая экономика). */
class Script {
  readonly r: Runner;
  readonly p: Province;
  readonly i: number;
  readonly tribe: number;
  readonly s: GameState;
  constructor(s: GameState, env: BuildEnv) {
    this.s = s;
    this.r = createRunner(s, env.modules, env.params);
    this.p = homeProvince(s.save);
    this.i = s.save.game.realm.provinces.items.indexOf(this.p);
    this.tribe = s.save.game.playerTribe;
  }
  /** Исполнить команды (такт 0 мкс); команда, которую никто не исполнил, — ошибка сборки. */
  do(...cs: Command[]): this {
    for (const c of cs) this.r.send(c);
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  /** n суток Realm (пуск, n тактов по суткам, пауза). */
  days(n: number): this { return this.until(() => false, n); }
  /** Сутки, пока не выполнено условие (не больше max). */
  until(done: () => boolean, max = D.max): this {
    this.do({ type: 'resume' });
    for (let k = 0; k < max && !done(); k++) this.r.stepBy(this.s.save.game.realm.msPerDay * US_PER_MS);
    return this.do({ type: 'pause' });
  }
  first(name: string): Building {
    const b = this.p.buildings.find(x => x.type === btype(name));
    if (!b) throw new Error(`сборка состояния: нет здания ${name}`);
    return b;
  }
  all(name: string): Building[] { return this.p.buildings.filter(x => x.type === btype(name)); }
  assign(b: Building, c: number, count: number): Command {
    return { type: 'assignWorkers', tribe: this.tribe, province: this.i, building: b.index, caste: c, count };
  }
  build(name: string, at: { x: number; y: number }): Building {
    this.do({ type: 'build', tribe: this.tribe, province: this.i, building: btype(name), x: at.x, y: at.y });
    return this.p.buildings.at(-1)!;
  }
  men(c?: number): Man[] { return menOf(this.p.men[this.tribe]).filter(m => c === undefined || m.caste === c); }
}

function script(start: GameState, env: BuildEnv | undefined): Script {
  if (!env) throw new Error('состояние этапа 7 собирается командами: нужен BuildEnv (параметры и модули; каталог лаборатории даёт его сам)');
  return new Script(startNewGame(start), env);
}

/** Школа School1 построена (20 рабов строят, фермы кормят), учит лесоруба: 5 учеников (готовая школа снимает строителей —
 *  назначить заново) и educate. */
function schoolLearning(sc: Script): Building {
  const school = sc.build('School1', AT.school);
  sc.do(sc.assign(school, SLAVE, N.school), ...sc.all('Farm1').map(f => sc.assign(f, SLAVE, N.feed)));
  sc.until(() => !school.underConstruction);
  sc.do(sc.assign(school, SLAVE, N.students), { type: 'educate', tribe: sc.tribe, province: sc.i, building: school.index, caste: WOODC, count: 1 });
  return school;
}

const sumOf = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0);

/** Наибольший номер человека в сохранении (провинции и отряды Realm) — новые «консольные» люди берут следующие ❓. */
function maxManIndex(s: GameState): number {
  const g = s.save.game;
  const all = [...g.realm.provinces.items.flatMap(p => p.men.flatMap(menOf)), ...g.realm.realmUnits.items.flatMap(u => menOf(u.men))];
  return all.reduce((a, m) => Math.max(a, m.index), 0);
}

export const ECONOMY_STATES: readonly BuiltState[] = [
  {
    id: 'econ-hut-slaves',
    title: 'экономика: лесопилка, 8 рабов, 30 суток',
    description: 'Новая партия; лесопилке Hut провинции 25 командой assignWorkers назначено 8 рабов (мест HUT_ROOM_FOR_PEOPLE), ' +
      'затем 30 суток Realm: дерево идёт в склады (ProdBuilding_Produce 📖 ✅ L1–L3 verified.md). Смотреть Monthly Production, Stored.',
    build(start, env) {
      const sc = script(start, env);
      return sc.do(sc.assign(sc.first('Hut'), SLAVE, N.hut)).days(D.work).s;
    },
  },
  {
    id: 'econ-hut-masters',
    title: 'экономика: лесопилка, рабы и лесоруб (вытеснение)',
    description: 'Новая партия; командами построена школа School1 (20 рабов, ~250 суток), выбрано обучение лесоруба (educate), ' +
      'ждали выпуска (School_EducationEmulation 📖); лесопилке назначены 8 рабов, затем лесоруб — мест нет, мастер вытесняет ' +
      'раба (cBuilding::AssignMan 📖 ✅ L9, L10): на панели 7 рабов и 1 мастер.',
    build(start, env) {
      const sc = script(start, env);
      schoolLearning(sc);
      sc.until(() => sc.men(WOODC).length > 0);
      const hut = sc.first('Hut');
      return sc.do(sc.assign(hut, SLAVE, N.hut)).do(sc.assign(hut, WOODC, 1)).s;
    },
  },
  {
    id: 'econ-school',
    title: 'экономика: школа учит лесоруба (Days left 70)',
    description: 'Новая партия; командами построена школа School1 (build, 20 рабов, ~250 суток Realm), обучение — лесоруб ' +
      '(educate, срок FAVAGO_LEARN_IN_DAYS_IN_SMALL = 140), прошло 70 суток: Days left 70 (School_DaysLeft 📖 ✅ E1–E3).',
    build(start, env) {
      const sc = script(start, env);
      schoolLearning(sc);
      return sc.days(D.learn).s;
    },
  },
  {
    id: 'econ-farms',
    title: 'экономика: фермы и ранчо с рабами, 30 суток',
    description: 'Новая партия; пяти фермам Farm1 — по 6 рабов, ранчо — 4 (assignWorkers); 30 суток Realm: кукуруза и мясо в ' +
      'склады, люди едят (Province_EatHealBirth 📖). Смотреть Monthly Production ферм, Stored corn/meat.',
    build(start, env) {
      const sc = script(start, env);
      return sc.do(...sc.all('Farm1').map(f => sc.assign(f, SLAVE, N.farm)), sc.assign(sc.first('Ranch'), SLAVE, N.ranch)).days(D.work).s;
    },
  },
  {
    id: 'econ-build-hut',
    title: 'экономика: стройка лесопилки на середине',
    description: 'Новая партия; команда build — фундамент Hut (Need 100 дерева, HUT_WOOD), 8 рабов (assignWorkers); сутки Realm, ' +
      'пока не встроена половина цены (Building_ConstructStep 📖 ✅ C1–C5). Смотреть Need, готовность %, Finish in.',
    build(start, env) {
      const sc = script(start, env);
      const b = sc.build('Hut', AT.hut);
      const cost = sumOf(b.needLeft);
      return sc.do(sc.assign(b, SLAVE, N.build)).until(() => sumOf(b.needLeft) * HALF <= cost).s;
    },
  },
  {
    id: 'econ-build-store',
    title: 'экономика: стройка малого склада Store1, 30 суток',
    description: 'Новая партия; команда build — фундамент Store1 (цена STORE1_WOOD 280 и STORE1_STONE 40), 10 рабов, 30 суток Realm ' +
      '(Building_ConstructStep 📖). Склад на стройке держит не больше цены (Building_PutStock 📖).',
    build(start, env) {
      const sc = script(start, env);
      const b = sc.build('Store1', AT.store);
      return sc.do(sc.assign(b, SLAVE, N.store)).days(D.work).s;
    },
  },
  {
    id: 'econ-stores-full',
    title: 'экономика: склады забиты камнем, лесопилка и каменоломня работают',
    description: 'Новая партия; склады (Store1/2/3, Mstore) доведены до вместимости камнем — правка поля stock (+0x1a 📖; команды ' +
      'у игрока нет); лесопилке и каменоломне по 8 рабов, 30 суток: выработка — в здания ресурса, потом пропадает ' +
      '(Province_AddResource 📖), сообщение 4 (мало места ❓ смысл).',
    build(start, env) {
      const sc = script(start, env);
      for (const b of sc.p.buildings) if (isStore(b)) b.stock[STONE] += Math.max(0, b.capacity - sumOf(b.stock));
      return sc.do(sc.assign(sc.first('Hut'), SLAVE, N.hut), sc.assign(sc.first('Quarry'), SLAVE, N.quarry)).days(D.work).s;
    },
  },
  {
    id: 'econ-hunger',
    title: 'экономика: склады пусты — голод',
    description: 'Новая партия; запасы всех построек провинции обнулены — правка поля stock (+0x1a 📖; команды нет); сутки Realm, ' +
      'пока у кого-то сытость не дошла до 0 (−1 в сутки), и ещё 5: голодные теряют HP (STARVINGHPPERDAY в сутки), сообщение 3 ' +
      '«Starving» (Province_EatHealBirth 📖).',
    build(start, env) {
      const sc = script(start, env);
      for (const b of sc.p.buildings) b.stock.fill(0);
      return sc.until(() => sc.men().some(m => m.food === 0)).days(D.short).s;
    },
  },
  {
    id: 'econ-crowd',
    title: 'экономика: 200 взрослых (рождаемость 10 в год)',
    description: 'Новая партия; к 110 людям добавлены 90 рабов — копии раба провинции с новыми номерами и без места ' +
      '(x = y = 0xffff, причина 0 — встанут при входе) — как консоль эталона «man slave 0 90» сценария P1 ✅ (команды у игрока ' +
      'нет; характеристики — копии ❓); 1 сутки Realm. Births per year = 10 ✅ P1 verified.md.',
    build(start, env) {
      const sc = script(start, env);
      const proto = sc.men(SLAVE)[0];
      let next = maxManIndex(sc.s) + 1;
      for (let k = 0; k < N.console; k++)
        sc.p.men[sc.tribe].singles.push({
          ...structuredClone(proto), index: next++, x: NO_POS, y: NO_POS, voidPosReason: REASON_BORN, building: 0, workBuilding: 0,
          cargo: proto.cargo.map(() => 0),
        });
      return sc.days(1).s;
    },
  },
  {
    id: 'econ-barracks',
    title: 'экономика: раб в казарме (Days left 120)',
    description: 'Новая партия; казарме Barrack1 (учит мечника, KARDOS_LEARN_IN_DAYS_IN_SMALL = 120) назначен 1 раб ' +
      '(assignWorkers): обучение идёт, Days left 120 (School_DaysLeft 📖 ✅ E1).',
    build(start, env) {
      const sc = script(start, env);
      return sc.do(sc.assign(sc.first('Barrack1'), SLAVE, 1)).s;
    },
  },
  {
    id: 'econ-palace',
    title: 'экономика: дворец учит торговца, 30 суток',
    description: 'Новая партия; дворец Bossbld: обучение — торговец (educate; TRADER_LEARN_IN_DAYS = 240), 2 раба (assignWorkers), ' +
      '30 суток Realm: Days left 210 (School_DaysLeft 📖 ✅ E3 — разведчик 200).',
    build(start, env) {
      const sc = script(start, env);
      const boss = sc.first('Bossbld');
      return sc.do({ type: 'educate', tribe: sc.tribe, province: sc.i, building: boss.index, caste: TRADER, count: 1 },
        sc.assign(boss, SLAVE, N.palace)).days(D.work).s;
    },
  },
  {
    id: 'econ-governor',
    title: 'экономика: наместник куплен и включён, работы по 20 %',
    description: 'Новая партия; команды buyGovernor (казна 450 → 300 ✅ G1), governor (Governor_Enable 📖), setJob — веса ' +
      'кукуруза, мясо, дерево, камень, rest по 2000 (20 %), остальные 0; 1 сутки Realm — Governor_Run раздаёт 63 раба ' +
      '(фермы 3/2/3/2/3, каменоломня 12 📖, в эталоне не сверено).',
    build(start, env) {
      const sc = script(start, env);
      const job = (j: number, value: number): Command => ({ type: 'setJob', tribe: sc.tribe, province: sc.i, job: j, value });
      sc.do({ type: 'buyGovernor', tribe: sc.tribe, province: sc.i, building: sc.first('Bossbld').index });
      sc.do({ type: 'governor', tribe: sc.tribe, province: sc.i, on: true });
      return sc.do(...JOBS_20.map(j => job(j, WEIGHT_20)), ...JOBS_OFF.map(j => job(j, 0))).days(1).s;
    },
  },
  {
    id: 'econ-quarry',
    title: 'экономика: каменоломня, 8 рабов, 30 суток',
    description: 'Новая партия; каменоломне Quarry — 8 рабов (assignWorkers), 30 суток Realm: камень в склады, запас ' +
      'месторождения убывает (MineBuilding_Produce 📖 ✅ M1–M3).',
    build(start, env) {
      const sc = script(start, env);
      return sc.do(sc.assign(sc.first('Quarry'), SLAVE, N.quarry)).days(D.work).s;
    },
  },
  {
    id: 'econ-wounded',
    title: 'экономика: раненые рабы лечатся',
    description: 'Новая партия; у 10 рабов HP (cur[0] +0x60 ✅) — половина максимума (правка поля: ран без боя не бывает ❓); ' +
      '1 сутки Realm: лечение +1 HP в сутки без больницы (Province_EatHealBirth 📖 ✅ H1).',
    build(start, env) {
      const sc = script(start, env);
      for (const m of sc.men(SLAVE).slice(0, N.wounded)) m.cur[0] = Math.trunc(m.max[0] / HALF);
      return sc.days(1).s;
    },
  },
  {
    id: 'econ-empty',
    title: 'экономика: пустая провинция — последняя ночь до нейтралов',
    description: 'Новая партия; из провинции 25 убраны все люди (правка списков Province.men 📖, как built/no-people; команды нет); ' +
      'сутки Realm, пока счётчик пустых суток emptyDays не дошёл до 9: следующей ночью провинция уходит нейтралам (племя 7, ' +
      'Province_ChangeOwner 📖).',
    build(start, env) {
      const sc = script(start, env);
      for (const l of sc.p.men) { l.groups = []; l.singles = []; }
      for (const b of sc.p.buildings) { b.workers = []; b.menInside = 0; b.assignedMen.fill(0); }
      return sc.until(() => sc.p.emptyDays >= D.emptyDays).s;
    },
  },
  {
    id: 'econ-demolish',
    title: 'экономика: снесён склад Store1',
    description: 'Новая партия; команда demolish — склад Store1 (запас 1290 пропадает без возврата, стадия 3 «развалины» — ' +
      'Building_Demolish 📖 repair.md); 1 сутки Realm. Storage capacity — без него.',
    build(start, env) {
      const sc = script(start, env);
      return sc.do({ type: 'demolish', tribe: sc.tribe, province: sc.i, building: sc.first('Store1').index }).days(1).s;
    },
  },
];
