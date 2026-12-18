// Состояния каталога этапа 73 (замечание 44 — рабы при нападении на провинцию, stages/73-slaves-attack/out/research.md).
// Собраны КОМАНДАМИ из новой партии прогоном ядра со всеми модулями игры (env.play): вход в 25, стройка School1 в клетке
// эталона (39, 78) и «+» раба ×8 (как запись a-newgame ✅ и b39-carrier этапа 39), «+» ×4 на ферму Farm1 474 и каменоломню
// 476, выход в Realm. Чужие — правкой полей (как консоль эталона `man <каста> <племя> <n>`: человек в клетке, на карте —
// +0xfc = 3), «внутри» и захват — правкой полей (cProvince::EnterBuilding vslot35: +0xe9 := постройка, в слоты; захват
// FUN_081b0680 меняет только племя постройки +0x3c 📖). Смотреть: view=play&cmd=enterProvince:province=25 (+ t=кадров).
// Модуль `states` — слой sim: знает только ядро.
import {
  addManToList, addToSlots, BUILDING_TYPES, CASTES, createManObject, createRunner, manIndexAllocator, menOf, readSave, saveGame,
  startNewGame, type Command, type GameState, type Man, type Runner,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';
import { FB37_SCHOOL } from './feedback-37.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
const ENEMY = 1; // число: племя консоли эталона `man swordsman 1 3` (a-newgame)
const SPAIN = 6; // число: испанцы (племя 6)
const SLAVE = 25; // число: каста раба (CASTES)
const SITE_SLAVES = 8; // число: «+» ×8 на стройку — как a-newgame / b39-carrier
const FARM = 474, QUARRY = 476; // число: Farm1 и Quarry провинции 25 новой партии (хэндлы init.dat)
const PLUS_FARM = 4; // число: «+» ×4 на ферму и на каменоломню (как сцена c-capture эталона)
const PLACED = 3; // число: +0xfc — 3 «стоит на карте»
/** Клетки людей мечников консоли эталона a-newgame (кадр 1389 ✅). */
export const SA73_SWORDS: readonly (readonly [number, number])[] = [[129, 204], [130, 205], [130, 203]]; // число: клетки из записи эталона
/** Дальний угол карты 25 — свои бойцы не видят, тревога держится. */
const FAR: readonly (readonly [number, number])[] = [[12, 12], [14, 12], [12, 14]]; // число: клетки людей у угла карты
const NEAR_STORE: readonly (readonly [number, number])[] = [[100, 250], [101, 251], [100, 252]]; // число: клетки людей у склада 468 (путь носильщиков)
const NEAR_FARM: readonly (readonly [number, number])[] = [[96, 276], [97, 277], [96, 278]]; // число: клетки людей у фермы 474
const SPAIN_AT: readonly (readonly [number, number])[] = [[129, 204], [130, 205], [130, 203], [128, 207], [131, 202]]; // число: клетки (как мечники a-newgame)

interface Opts {
  /** назначить рабов на стройку / ферму / каменоломню */
  work?: boolean; extraSite?: number;
  /** чужие: [каста, племя, клетки] */
  foes?: [string, number, readonly (readonly [number, number])[]][];
  dead?: boolean;
  /** рабы фермы — внутри; ферма — племени ENEMY (захвачена) */
  farmInside?: boolean; farmCaptured?: boolean;
}

class Run {
  readonly r: Runner;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv) {
    this.s = startNewGame(start);
    this.r = createRunner(this.s, env.play!, env.params, undefined, env.world);
  }
  get p() { return this.s.save.game.realm.provinces.items[HOME]; }
  do(...cs: Command[]): this {
    for (const c of cs) this.r.send(c);
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled' || e.type === 'buildRefused');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  assign(building: number, count: number): this {
    return this.do({ type: 'assignWorkers', tribe: TRIBE, province: HOME, building, caste: SLAVE, count });
  }
}

function build(start: GameState, env: BuildEnv | undefined, o: Opts): GameState {
  if (!env?.play) throw new Error('состояние этапа 73: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
  const run = new Run(start, env).do({ type: 'enterProvince', province: HOME });
  if (o.work) {
    run.do({ type: 'build', tribe: TRIBE, province: HOME, building: BUILDING_TYPES.indexOf('School1'), ...FB37_SCHOOL });
    const site = run.p.buildings.find(b => b.type === BUILDING_TYPES.indexOf('School1'))!;
    run.assign(site.index, SITE_SLAVES + (o.extraSite ?? 0)).assign(FARM, PLUS_FARM).assign(QUARRY, PLUS_FARM);
  }
  run.do({ type: 'leaveProvince' });
  const s = run.s, p = run.p, idx = manIndexAllocator(s.save);
  if (o.farmInside || o.farmCaptured) {
    const farm = p.buildings.find(b => b.index === FARM)!;
    for (const m of menOf(p.men[TRIBE]).filter(x => x.workBuilding === FARM && !x.building)) {
      m.building = FARM; addToSlots(farm, m.index); farm.menInside++;
    }
    if (o.farmCaptured) farm.tribe = ENEMY;
  }
  for (const [name, tribe, cells] of o.foes ?? []) {
    const caste = CASTES.indexOf(name);
    if (caste < 0) throw new Error(`состояние этапа 73: нет касты ${name}`);
    for (const [x, y] of cells) {
      const m: Man = createManObject(caste, tribe, idx(), s.save.game.tribes[tribe].unkRect, env.params, s.rng.main);
      m.x = x; m.y = y; m.voidPosReason = PLACED;
      if (o.dead) m.cur[0] = 0;
      addManToList(p.men[tribe], m);
    }
  }
  s.save = readSave(saveGame(s));
  return s;
}

const look = 'Смотреть: view=play&cmd=enterProvince:province=25 (t=кадров — сколько прошло после входа).';
const setup = `Новая партия → 25: School1 в клетке (${FB37_SCHOOL.x}, ${FB37_SCHOOL.y}), «+» раба ×${SITE_SLAVES} (794, 834, 835, 837…841 — ` +
  `как a-newgame ✅), «+» ×${PLUS_FARM} на ферму ${FARM} и каменоломню ${QUARRY}, выход в Realm.`;

export const SA73_STATES: readonly BuiltState[] = [
  {
    id: 'sa73-peace', title: 'Рабы работают: стройка, ферма, каменоломня — мир (замечание 44, фон)',
    description: `${setup} Врагов нет: при входе носильщики стройки выходят за камнем и деревом к складу 468 и носят ✅ a-newgame. ${look}`,
    build: (s, env) => build(s, env, { work: true }),
  },
  {
    id: 'sa73-swords-edge', title: 'Враг вошёл: 3 мечника племени 1 у края вида (как консоль эталона a-newgame)',
    description: `${setup} В 25 — 3 мечника племени 1 в клетках записи a-newgame (${SA73_SWORDS.map(c => c.join(',')).join('; ')}). При входе ` +
      'hostilesPresent = 1: носильщики не выходят (DispatchCarriers при флаге — ничего), выставленные входом на маршрут сбрасывают команду и ' +
      `идут к стройке (cMan_Slave::vslot52 → vslot61) ✅ a-newgame; свои бойцы бьют чужих, после — 50 кадров и конец боя. ${look}`,
    build: (s, env) => build(s, env, { work: true, foes: [['Swordsman', ENEMY, SA73_SWORDS]] }),
  },
  {
    id: 'sa73-swords-store', title: 'Враг у склада: 3 мечника племени 1 на пути носильщиков',
    description: `${setup} 3 мечника племени 1 у склада 468 (клетки ${NEAR_STORE.map(c => c.join(',')).join('; ')}): тревога, носильщики к складу не ` +
      `идут. (Один-два чужих против 46 своих бойцов сдаются сразу — капитуляция шага 16, этап 17; трое — нет.) ${look}`,
    build: (s, env) => build(s, env, { work: true, foes: [['Swordsman', ENEMY, NEAR_STORE]] }),
  },
  {
    id: 'sa73-spain-far', title: 'Тревога без боя рядом: 3 мушкетёра (испанцы) в дальнем углу карты',
    description: `${setup} Мушкетёры племени 6 в углу карты (${FAR.map(c => c.join(',')).join('; ')}) — свои бойцы их не видят, тревога держится: ` +
      `рабы сидят в постройках работы, вернувшиеся носильщики входят и остаются (DispatchCarriersFor при флаге — ничего). ${look}`,
    build: (s, env) => build(s, env, { work: true, foes: [['Musketas', SPAIN, FAR]] }),
  },
  {
    id: 'sa73-spain', title: 'Испанцы: 3 мушкетёра и 2 всадника племени 6',
    description: `${setup} В 25 — Musketas ×3 и Lovas ×2 племени 6 (как консоль эталона h-spain \`man musketeer 6 3\`, \`man knight 6 2\`): ` +
      `испанцы — любое племя ≠ игрока и ≠ 9, флаг тот же 📖. ${look}`,
    build: (s, env) => build(s, env, { work: true, foes: [['Musketas', SPAIN, SPAIN_AT.slice(0, 3)], ['Lovas', SPAIN, SPAIN_AT.slice(3)]] }), // число: 3 мушкетёра, затем всадники
  },
  {
    id: 'sa73-one-sword', title: 'Один мечник племени 1 — сдаётся сразу: тревога на кадр, отбой, работа идёт',
    description: `${setup} Один мечник племени 1 у края: при входе флаг 1 и начало боя (Man_GoToWork всем), в первом же кадре — капитуляция ` +
      '(шаг 16 cProvince::Do: перевес ≥ 10, этап 17) — мечник переходит к игроку, флаг 0; через 50 кадров конец боя. Носильщики после ' +
      `отбоя снова выходят (DispatchCarriers без флага). ${look}`,
    build: (s, env) => build(s, env, { work: true, foes: [['Swordsman', ENEMY, SA73_SWORDS.slice(0, 1)]] }),
  },
  {
    id: 'sa73-dead-foe', title: 'Мёртвый чужой — тревоги нет, рабы носят',
    description: `${setup} Мечник племени 1 с жизнью 0 (как убитый): живые — hp > 0 (FUN_08147e70) — флаг 0, носильщики ходят как в мире 📖. ${look}`,
    build: (s, env) => build(s, env, { work: true, foes: [['Swordsman', ENEMY, SA73_SWORDS.slice(0, 1)]], dead: true }),
  },
  {
    id: 'sa73-free-slaves', title: 'Рабы без работы при враге — стоят где были',
    description: 'Новая партия → 25 без назначений (63 раба без места работы), мушкетёры племени 6 (испанцы не сдаются) в дальнем углу. cWorker::vslot52 без ' +
      `места работы никуда не ведёт: рабы стоят, в здания не прячутся ✅ K1 этапа 17, a-newgame (55 без работы — ни один не вошёл). ${look}`,
    build: (s, env) => build(s, env, { foes: [['Musketas', SPAIN, FAR]] }),
  },
  {
    id: 'sa73-farm-inside', title: 'Рабы внутри фермы при тревоге — остаются внутри',
    description: `${setup} Рабы фермы ${FARM} — внутри (правка полей), мушкетёры племени 6 в углу. FUN_081b4140: своё здание, не боец, флаг, ` +
      `здание пускает своего раба → остаётся 📖. ${look}`,
    build: (s, env) => build(s, env, { work: true, farmInside: true, foes: [['Musketas', SPAIN, FAR]] }),
  },
  {
    id: 'sa73-farm-captured', title: 'Ферма с рабами внутри захвачена племенем 1 — рабы выходят и остаются своими',
    description: `${setup} Рабы фермы ${FARM} — внутри, ферма — племени 1 (захват FUN_081b0680 меняет только племя постройки), 3 мечника ` +
      `племени 1 у фермы. В ближайший кадр логики FUN_081b4140: здание чужое — держит только бойца → «выйти»; рабы племени 0 📖. ${look}`,
    build: (s, env) => build(s, env, { work: true, farmCaptured: true, foes: [['Swordsman', ENEMY, NEAR_FARM]] }),
  },
  {
    id: 'sa73-site-16', title: '16 рабов на стройке, тревога в дальнем углу — квота «остаются внутри»',
    description: `${setup.replace(`×${SITE_SLAVES}`, `×${SITE_SLAVES + SITE_SLAVES}`)} Мушкетёры племени 6 в углу: при флаге носильщиков нет — внутри ` +
      `стройки все, кто дошёл; после отбоя DispatchCarriers снова выпускает сверх квоты min(⌊база·BUILD_TRANSPORT_PERCENT/100⌋, рабы). ${look}`,
    build: (s, env) => build(s, env, { work: true, extraSite: SITE_SLAVES, foes: [['Musketas', SPAIN, FAR]] }),
  },
];
