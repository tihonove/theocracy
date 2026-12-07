// Состояния каталога этапа 48, замечание 25 (stages/48-feedback-10/out/research-25.md): груз отряда лам при входе в провинцию.
// Новая партия → в 25 «консольные» погонщик и 10 лам (как `man lamadriver/lama 0 1` эталона, набор R0 этапа 10) → march 25 → 25
// (люди лагеря выходят отрядом, ждут в городе) → caravanCargo (окно груза Tharm1) — склад отряда [40, 30, 60, 50] (кукуруза,
// мясо, дерево, камень), как подмостки записей эталона oracle25.py. Дальше — то, что игрок делает в Realm: unitTent («Go There
// And Enter» в свой город) и сутки. «Без складов» — склады 25 снесены правкой поля +0xb9 = 1 (как консоль `delbld` у эталона).
// Модуль `states` — слой sim: знает только ядро.
import {
  addManToList, BUILDING_TYPES, createManObject, createRunner, manIndexAllocator, readSave, saveGame, startNewGame,
  type Command, type GameState, type Man, type Runner,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
const LAMA = 28, DRIVER = 30, SLAVE = 25; // число: касты лама, погонщик, раб (CASTES)
export const FB48_LAMAS = 10; // число: лам в отряде — как отряд L набора R0 этапа 10 (эталон oracle25)
export const FB48_CARGO = [40, 30, 60, 50]; // число: склад отряда записей эталона (oracle25.py CARGO)
export const FB48_STORE = 468; // число: Small Store провинции 25 (хэндл новой партии)
export const FB48_HUT_AT = { x: 33, y: 103 }; // число: клетка стройки (свободная клетка вида 2, этап 47 — логово x21a)
export const FB48_LAMA = 280; // число: первая гружёная лама отряда состояния (номер — из сборки, проверяет тест)
export const FB48_LAMA_FRAMES = 700; // число: кадров — дойти от палатки до склада (у эталона 508 кадров, store 357→865)
export const FB48_BUILDERS = 8; // число: «+» раба ×8 — как стройка лесопилки 629 записей эталона
const US_PER_MS = 1000; // число: мкс в мс

class Run {
  readonly r: Runner;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 48: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
    this.s = startNewGame(start);
    this.r = createRunner(this.s, env.play, env.params, undefined, env.world);
    const p = this.p, idx = manIndexAllocator(this.s.save);
    const mk = (c: number): Man => createManObject(c, TRIBE, idx(), this.s.save.game.tribes[TRIBE].unkRect, env.params, this.s.rng.main);
    const leader = mk(DRIVER);
    addManToList(p.men[TRIBE], leader);
    const g = p.men[TRIBE].groups.find(x => x.leader === leader)!;
    for (let k = 0; k < FB48_LAMAS; k++) g.members.push(mk(LAMA));
    this.do({ type: 'pause' }, { type: 'march', tribe: TRIBE, from: HOME, to: HOME, count: 1, men: [leader.index] });
    this.days(1); // сутки в городе: RealmUnit_FeedDays пересчитывает вместимость до суммы (trade.ts camp)
    this.do(...FB48_CARGO.map((n, r): Command => ({ type: 'caravanCargo', tribe: TRIBE, unit: this.unit, resource: r, delta: n })));
  }
  get p() { return this.s.save.game.realm.provinces.items[HOME]; }
  get unit(): number { return this.s.save.game.realm.realmUnits.items.length - 1; }
  do(...cs: Command[]): this {
    for (const c of cs) this.r.send(c);
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled' || e.type === 'buildRefused');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  days(n: number): this {
    this.do({ type: 'resume' });
    for (let i = 0; i < n; i++) this.r.stepBy(this.s.save.game.realm.msPerDay * US_PER_MS);
    return this.do({ type: 'pause' });
  }
  /** Склады 25 снесены (+0xb9 = 1 — консоль `delbld` эталона; запасы остаются в постройках, носильщики их не берут). */
  noStores(): this {
    for (const b of this.p.buildings) if (/store/i.test(BUILDING_TYPES[b.type] ?? '')) b.unkB9 = 1;
    return this;
  }
  /** Стройка хижины лесоруба (Hut — нужно дерево) и «+» раба ×FB48_BUILDERS — как лесопилка 629 записей эталона. */
  hut(): this {
    this.do({ type: 'enterProvince', province: HOME });
    this.do({ type: 'build', tribe: TRIBE, province: HOME, building: BUILDING_TYPES.indexOf('Hut'), ...FB48_HUT_AT });
    const b = this.p.buildings.at(-1)!;
    const free = this.p.men[TRIBE].singles.filter(m => m.caste === SLAVE && !m.workBuilding).length;
    if (free < FB48_BUILDERS) throw new Error(`fb48: свободных рабов ${free}`);
    this.do({ type: 'assignWorkers', tribe: TRIBE, province: HOME, building: b.index, caste: SLAVE, count: FB48_BUILDERS });
    return this.do({ type: 'leaveProvince' });
  }
  /** «Go There And Enter» отряду в свой город 25 (Caravan Command Panel → unitTent) и сутки. */
  enter(days = 1): this { return this.do({ type: 'unitTent', tribe: TRIBE, unit: this.unit, province: HOME }).days(days); }
  /** Выход лагерем (march 25 → 25 погонщика с ламами — люди лагеря выходят отрядом, FUN_0812d900). */
  leave(): this {
    const d = this.p.men[TRIBE].groups.find(g => g.leader.caste === DRIVER)!.leader;
    return this.do({ type: 'march', tribe: TRIBE, from: HOME, to: HOME, count: 1, men: [d.index] }).days(1);
  }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}

const look = 'Смотреть: view=play (Realm), cmd=enterProvince:province=25 — вид провинции; ламы — щелчок, груз в панели.';

export const FB48_STATES: readonly BuiltState[] = [
  {
    id: 'fb48-unit-cargo',
    title: 'Отряд лам с грузом в городе 25, Realm (замечание 25)',
    description: `Погонщик и ${FB48_LAMAS} лам — отряд в городе 25, склад отряда ${FB48_CARGO.join('/')} (кукуруза, мясо, дерево, ` +
      'камень; caravanCargo — из складов 25). Щелчок по 25 → отряд → правый по 25 → Go There And Enter: груз ляжет на лам. ' + look,
    build: (s, env) => new Run(s, env).done,
  },
  {
    id: 'fb48-enter-store',
    title: 'Отряд вошёл в 25 (склады есть): груз на ламах вперемешку, Realm (замечание 25)',
    description: 'Как fb48-unit-cargo, unitTent в 25 и сутки: склад отряда разложен по ламам (FUN_0812d9e0 — свободное место ' +
      'ламы; первая лама пустая, остальные по LAMA_LOAD) ✅ запись store; груз считается запасом провинции. ' + look,
    build: (s, env) => new Run(s, env).enter().done,
  },
  {
    id: 'fb48-enter-nostore',
    title: 'Отряд вошёл в 25 без складов: груз на ламах, Realm (замечание 25)',
    description: 'Как fb48-enter-store, но склады 25 снесены (+0xb9 = 1, как delbld эталона): раскладывание то же ✅ запись ' +
      'nostore; еда в Realm берётся с лам первой (Province_SubResource). ' + look,
    build: (s, env) => new Run(s, env).noStores().enter().done,
  },
  {
    id: 'fb48-build-cargo',
    title: 'Без складов: стройка хижины лесоруба строится деревом с лам, Realm (замечание 25)',
    description: `Склады снесены; стройка Hut в клетке (${FB48_HUT_AT.x}, ${FB48_HUT_AT.y}), «+» раба ×${FB48_BUILDERS}; отряд вошёл, ` +
      'сутки: в закрытой провинции стройка берёт дерево с лам (Province_SubResource — сначала люди) ✅ запись nostore. ' +
      'Время в Realm — дерево на ламах убывает. ' + look,
    build: (s, env) => new Run(s, env).noStores().hut().enter().done,
  },
  {
    id: 'fb48-lama-store',
    title: 'Отряд вошёл в 25 (склады есть) — лама к складу 468: войдёт и сдаст груз (замечание 25)',
    description: 'Как fb48-enter-store; адрес лаборатории сам отдаёт приказ: вход в провинцию и гружёная лама ' +
      `${FB48_LAMA} — в Small Store 468 (manToBuilding — правый щелчок ламой по складу). Дошла — на следующем кадре груз в складе, ` +
      'лама пустая (cMan_Lama::vslot52 → Man_DropResource) ✅ запись store (кадры 865–934). Расстановка при входе ' +
      'кладёт всех из палатки на карту, поэтому «у склада» — приказом, не правкой полей. Адрес: ' +
      `view=play&cmd=enterProvince:province=25&cmd=1@manToBuilding:tribe=0,province=25,men=${FB48_LAMA}.,building=${FB48_STORE}&t=${FB48_LAMA_FRAMES}`,
    build: (s, env) => new Run(s, env).enter().done,
  },
  {
    id: 'fb48-leave-rest',
    title: 'Выход лагерем с гружёными ламами: в складе отряда — груз одной ламы, Realm (замечание 25)',
    description: 'Как fb48-enter-nostore, затем выход лагерем (march 25 → 25): склад нового отряда получает груз первой ' +
      'ламы, остальное пропадает (FUN_0812d900, этап 10) ✅ запись nostore. ' + look,
    build: (s, env) => new Run(s, env).noStores().enter().leave().done,
  },
];
