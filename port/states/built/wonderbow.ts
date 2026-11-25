// Состояния каталога этапа 23 «оружейная в цикле» (Hall of Wonders → Wonderbow, cBld_Armourer::vslot12 0x827ec70), собранные
// кодом поверх новой партии: команды build и assignWorkers (исполняет модуль экономики из env) и сутки Realm через прогон
// ядра. Подмостки (правка полей — у игрока команды нет) сказаны в описании: «готовая» оружейная — как консоль эталона
// `building armoury` со Shift (cBuilding::vslot10 0x81b5be0 при чите — постройка сразу готова; этап 14, a4-s3);
// дерево провинции — поле stock; woodUsed — поле +0x188. Смотреть: вид `armoury` (таблица цикла и панель оружейной) или
// `panel-bld&bld=<хэндл>`; модули — economy=original (иначе время ничего не меняет).
// Модуль `states` — слой sim: знает только ядро; модуль экономики приходит через env.

import {
  BUILDING_TYPES, CASTES, createRunner, homeProvince, RESOURCE_NAMES, startNewGame, type Building, type Command, type GameState,
  type Province, type Runner,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const SLAVE = CASTES.indexOf('Slave'), DRAGONKILLER = CASTES.indexOf('Dragonkiller');
const ARMOURER = BUILDING_TYPES.indexOf('Armourer'), FARM = BUILDING_TYPES.indexOf('Farm1');
const WOOD = RESOURCE_NAMES.indexOf('wood');
const US_PER_MS = 1000; // число: мкс в мс (сутки Realm = msPerDay мс)
/** Клетка оружейной 4×3: та же, куда эталон поставил оружейную 921 консолью (a4-s3 этапа 14: x 41, y 109 — место прошло
 *  проверку оригинала) ✅. */
const AT = { x: 41, y: 109 }; // число: клетка карты провинции 25 (сохранение эталона a4-s3)
const STAGE_DONE = 2; // число: стадия картинки «готово» (+0xa8)
const WOOD_USED = 1; // число: индекс woodUsed (+0x188) в Building.armoury
/** Сколько людей и суток (своё, для показа — не баланс). */
const N = {
  slaves: 10,  // число: мест H_ARMOURER_ROOM_FOR_PEOPLE = 10 (selap) — полная бригада
  few: 3,      // число: рабов меньше рецепта (H_ARMOURER_SLAVE_IN_CATAPULT = 5)
  farm: 4,     // число: рабов на каждую ферму — чтобы не голодали (своё)
  start: 1,    // число: сутки (своё)
  middle: 50,  // число: сутки — половина дерева при 10 рабах (шаг 2 суток)
  short: 10,   // число: сутки (своё)
  max: 400,    // число: предел ожидания условия, суток (своё)
  woodLast: 48, // число: woodUsed «почти набрано» (подмостки)
};

class Script {
  readonly r: Runner;
  readonly p: Province;
  readonly i: number;
  readonly tribe: number;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env) throw new Error('состояние этапа 23 собирается командами: нужен BuildEnv (параметры и модули; каталог лаборатории даёт его сам)');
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
  until(done: () => boolean, max = N.max): this {
    this.do({ type: 'resume' });
    for (let k = 0; k < max && !done(); k++) this.r.stepBy(this.s.save.game.realm.msPerDay * US_PER_MS);
    return this.do({ type: 'pause' });
  }
  days(n: number): this { return this.until(() => false, n); }
  assign(b: Building, count: number): Command {
    return { type: 'assignWorkers', tribe: this.tribe, province: this.i, building: b.index, caste: SLAVE, count };
  }
  /** Готовая оружейная (build + подмостки «готова») и рабы на фермы. */
  armoury(slaves: number): Building {
    this.do({ type: 'build', tribe: this.tribe, province: this.i, building: ARMOURER, x: AT.x, y: AT.y });
    const b = this.p.buildings.at(-1)!;
    b.underConstruction = 0; b.stage = STAGE_DONE; b.needLeft.fill(0);
    this.do(...this.p.buildings.filter(x => x.type === FARM).map(f => this.assign(f, N.farm)), this.assign(b, slaves));
    return b;
  }
  wonderbows(): number {
    return this.p.men[this.tribe].singles.filter(m => m.caste === DRAGONKILLER && m.cur[0] > 0).length;
  }
}

const ORIGIN = 'Новая партия; команда build — Hall of Wonders (Armourer) в клетке (41, 109), где её ставил эталон (a4-s3), и ' +
  'сразу готова — подмостки, как консоль эталона `building armoury` со Shift; фермам по 4 раба, оружейной — рабы (assignWorkers). ';

export const WONDERBOW_STATES: readonly BuiltState[] = [
  {
    id: 'wb-armoury-start',
    title: 'Wonderbow: оружейная в начале цикла (10 рабов, 1 сутки)',
    description: ORIGIN + '10 рабов, 1 сутки Realm: дерево ещё не взято (шаг itemTime/рабы = 480 ч·3600/10 = 2 суток), ' +
      'workTime 86400 с; Days left 100 (cBld_Armourer::vslot64 0x827f830 📖, wb-cycle ✅).',
    build(start, env) {
      const sc = new Script(start, env);
      sc.armoury(N.slaves);
      return sc.days(N.start).s;
    },
  },
  {
    id: 'wb-armoury-middle',
    title: 'Wonderbow: оружейная в середине цикла (25 дерева из 50)',
    description: ORIGIN + '10 рабов, 50 суток: взято 25 дерева из 50 (H_ARMOURER_WoodToCatapult), Days left 50 ' +
      '(cBld_Armourer::vslot12 0x827ec70 📖 ✅ wb-cycle t2).',
    build(start, env) {
      const sc = new Script(start, env);
      sc.armoury(N.slaves);
      return sc.days(N.middle).s;
    },
  },
  {
    id: 'wb-armoury-done',
    title: 'Wonderbow: изделие готово — Wonderbow в провинции, 5 рабов погибли',
    description: ORIGIN + '10 рабов, сутки Realm до первого Wonderbow (~100 суток): 50-я единица дерева → 5 рабов гибнут ' +
      '(H_ARMOURER_SLAVE_IN_CATAPULT), Wonderbow (каста 40) — без места, +0xfc = 2, +0x100 = оружейная; второй цикл с 5 рабами — ' +
      'шаг 4 суток, Days left 200 (0x827ec70 📖 ✅ wb-cycle t3).',
    build(start, env) {
      const sc = new Script(start, env);
      sc.armoury(N.slaves);
      return sc.until(() => sc.wonderbows() > 0).s;
    },
  },
  {
    id: 'wb-armoury-nowood',
    title: 'Wonderbow: нет дерева — цикл стоит, Days left «----»',
    description: ORIGIN + '10 рабов; дерево всех построек и груз людей обнулены — подмостки (поле stock +0x1a); 10 суток: ' +
      'единицу взять неоткуда — шаг теряется, woodUsed 0; Days left «----» (vslot64: дерева в провинции 0) 📖 ✅ wb-nowood.',
    build(start, env) {
      const sc = new Script(start, env);
      sc.armoury(N.slaves);
      for (const b of sc.p.buildings) b.stock[WOOD] = 0;
      for (const l of sc.p.men) for (const m of [...l.singles, ...l.groups.flatMap(g => [g.leader, ...g.members])]) m.cargo[WOOD] = 0;
      return sc.days(N.short).s;
    },
  },
  {
    id: 'wb-armoury-short',
    title: 'Wonderbow: рабов меньше рецепта — 3 погибли, изделия нет',
    description: ORIGIN + '3 раба; woodUsed = 48 — подмостки (поле +0x188); сутки до набора 50 дерева: 3 раба гибнут, ' +
      'назначенных 0 — выход, slavesUsed 3, Wonderbow нет; цикл стоит, пока не назначат ещё 2+ рабов (0x827ec70 📖 ✅ wb-short).',
    build(start, env) {
      const sc = new Script(start, env);
      const b = sc.armoury(N.few);
      b.armoury![WOOD_USED] = N.woodLast;
      return sc.until(() => b.assignedMen[SLAVE] === 0).days(N.short).s;
    },
  },
];
