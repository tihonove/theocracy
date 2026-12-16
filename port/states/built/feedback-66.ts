// Состояния каталога этапа 66, замечание 33 (stages/66-feedback-14/out/research-33.md): «когда караван приходит в провинцию,
// рабы остаются в палатке». Собраны КОМАНДАМИ из новой партии прогоном ядра со всеми модулями игры (env.play), как запись
// эталона f66-33-slaves-tent (stages/66-feedback-14/src/oracle33/slaves-tent.txt): в 25 лагерь (клавиша L) в клетке (42, 79),
// те же 39 рабов — в палатку (итог приказа «в здание» правкой полей: место работы — палатка, cProvince::vslot60; внутри),
// Escape — люди палатки выходят отрядом (FUN_081fa220). Дальше — то, что игрок делает в Realm: «Go There And Enter» (unitTent)
// в свою 25 и сутки — отряд входит палаткой в (0, 0). Модуль `states` — слой sim: знает только ядро.
import {
  addManToList, addToSlots, BUILDING_TYPES, createManObject, createRunner, manIndexAllocator, menOf, readSave, saveGame, startNewGame,
  type Command, type GameState, type Man, type Runner,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
const TENT = BUILDING_TYPES.indexOf('Tent');
const SLAVE = 25; // число: каста раба (CASTES)
/** Клетка лагеря: щелчок эталона (470, 480) ближнего вида на старте → клетка (вид лаборатории tent-hand, этап 24). */
export const FB66_CAMP_AT = { x: 42, y: 79 }; // число: клетка призрака под точкой (470, 480) — tentLabRun
/** Рабы рамки эталона (порядок слотов палатки в before.tsg записи f66-33-slaves-tent ✅). */
export const FB66_SLAVES: readonly number[] = [
  834, 1304, 794, 835, 795, 1288, 1279, 1305, 1292, 1306, 837, 1291, 1294, // число: номера людей — из записи эталона (tests/data/feedback-66-33.json)
  1307, 838, 1282, 1309, 1293, 1303, 840, 1310, 1299, 1295, 1311, 1152, 1308, // число: номера людей — из записи эталона (tests/data/feedback-66-33.json)
  844, 1614, 1273, 1312, 1313, 1298, 1301, 1300, 1316, 842, 1302, 841, 839, // число: номера людей — из записи эталона (tests/data/feedback-66-33.json)
];
const US_PER_MS = 1000; // число: мкс в мс

class Run {
  readonly r: Runner;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 66: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
    this.s = startNewGame(start);
    this.r = createRunner(this.s, env.play, env.params, undefined, env.world);
  }
  get p() { return this.s.save.game.realm.provinces.items[HOME]; }
  get unit(): number { return this.s.save.game.realm.realmUnits.items.findIndex(u => u.fields[UNIT_TRIBE] === TRIBE); }
  do(...cs: Command[]): this {
    for (const c of cs) this.r.send(c);
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled' || e.type === 'buildRefused');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  /** 25 → лагерь → рабы в палатку → Escape: отряд рабов ждёт в городе 25 (Wait). Сборка без карт провинций (люди не ходят) —
   *  итог приказа «в здание» правкой полей, как его делает оригинал: cProvince::vslot60 (место работы := палатка, AssignedMen
   *  рабов +1 — cBuilding::AssignMan, мест 500) и, когда дошёл, cProvince::vslot35 (в постройке, слот палатки по порядку
   *  входа — как в before.tsg эталона). Путь с ходьбой — tests/feedback-66-33.test.ts (страница игры). */
  camp(): this {
    this.do({ type: 'enterProvince', province: HOME }, { type: 'build', tribe: TRIBE, province: HOME, building: TENT, ...FB66_CAMP_AT });
    const tent = this.p.buildings.at(-1)!, men = menOf(this.p.men[TRIBE]);
    for (const i of FB66_SLAVES) {
      const m = men.find(x => x.index === i);
      if (!m || m.caste !== SLAVE || m.workBuilding !== 0 || m.building !== 0) throw new Error(`fb66: раб ${i} не свободен`);
      m.workBuilding = tent.index; tent.assignedMen[SLAVE]++;
      m.building = tent.index; addToSlots(tent, m.index); tent.menInside++;
    }
    return this.do({ type: 'leaveProvince' });
  }
  /** «Go There And Enter» отряду в свой город 25 (Caravan Command Panel → unitTent) и сутки. */
  enter(): this {
    this.do({ type: 'unitTent', tribe: TRIBE, unit: this.unit, province: HOME } as Command, { type: 'resume' });
    this.r.stepBy(this.s.save.game.realm.msPerDay * US_PER_MS);
    return this.do({ type: 'pause' });
  }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}
const UNIT_TRIBE = 4; // число: поле записи cRealmUnit — племя

const look = 'Смотреть: view=play (Realm), cmd=enterProvince:province=25 — вид провинции; палатка у центра 25 (Tent-Placer).';

const FB66_33: readonly BuiltState[] = [
  {
    id: 'fb66-slaves-unit',
    title: 'Караван из 39 рабов (вышли лагерем) ждёт в городе 25, Realm (замечание 33)',
    description: `Новая партия → 25: лагерь в клетке (${FB66_CAMP_AT.x}, ${FB66_CAMP_AT.y}), ${FB66_SLAVES.length} рабов — правым щелчком ` +
      'в палатку (место работы — палатка; вошли — правкой полей, сборка без карт), Escape — отряд рабов ждёт в городе 25 (как запись эталона ' +
      'f66-33-slaves-tent ✅ до приказа). Щелчок по отряду → правый по 25 → Go There And Enter, Pause — отряд входит палаткой. ' + look,
    build: (s, env) => new Run(s, env).camp().done,
  },
  {
    id: 'fb66-caravan-slaves',
    title: 'Караван с рабами пришёл: 39 рабов в палатке (0, 0) провинции 25, до входа (замечание 33)',
    description: 'Как fb66-slaves-unit, затем «Go There And Enter» в 25 и сутки: Realm_EnterOwnProvince — палатка в (0, 0), ' +
      `${FB66_SLAVES.length} рабов внутри, место работы у них 0 (✅ before.tsg эталона: палатка выхода «мертва» — хэндл обнулён). ` +
      'Вход в 25 — рабы выходят из палатки и стоят у неё (✅ after.tsg). До правки этапа 66 рабы оставались в палатке: место ' +
      'работы указывало на старую палатку, а новая получала тот же номер. ' + look,
    build: (s, env) => new Run(s, env).camp().enter().done,
  },
];

// Замечание 34 (stages/66-feedback-14/out/research-34.md): «ламами без своего погонщика можно управлять». Новая партия → в 25
// «консольные» ламы (как `man lama 0 1` ×5 записи эталона x34-lamas, stages/66-feedback-14/src/oracle34.py) — одиночки без
// командира; во втором состоянии ещё погонщик (`man lamadriver 0 1`) и группа (клавиша G: у лам leader = погонщик).
export const FB66_LAMAS = 5; // число: лам — как `man lama 0 1` ×5 записи эталона x34-lamas
const LAMA = 28, DRIVER = 30; // число: касты лама, погонщик (CASTES)

function lamas(start: GameState, env: BuildEnv | undefined, driver: boolean): GameState {
  if (!env?.play) throw new Error('состояние этапа 66: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
  const s = startNewGame(start);
  const p = s.save.game.realm.provinces.items[HOME], idx = manIndexAllocator(s.save);
  const mk = (c: number): Man => createManObject(c, TRIBE, idx(), s.save.game.tribes[TRIBE].unkRect, env.params, s.rng.main);
  const ls = Array.from({ length: FB66_LAMAS }, () => mk(LAMA));
  if (driver) {
    const d = mk(DRIVER);
    addManToList(p.men[TRIBE], d);
    p.men[TRIBE].groups.find(g => g.leader === d)!.members.push(...ls);
  } else for (const m of ls) addManToList(p.men[TRIBE], m);
  s.save = readSave(saveGame(s));
  return s;
}

const lookLamas = 'Смотреть: view=play, cmd=enterProvince:province=25 — ламы у центра 25; рамкой выделить лам, правый щелчок по земле.';

const FB66_34: readonly BuiltState[] = [
  {
    id: 'fb66-lamas-alone',
    title: `${FB66_LAMAS} лам без погонщика в 25 — на приказ «идти» стоят (замечание 34)`,
    description: `Новая партия, в 25 ${FB66_LAMAS} «консольных» лам (\`man lama 0 1\` эталона) — одиночки, командира нет. ` +
      'Выделить и отправить: у оригинала стоят — cMan_Lama::vslot52 0x8240240 каждый кадр гасит приказ Man_GoToWork ' +
      '(без командира и не в простое) ✅ запись x34-lamas. До правки этапа 66 шли. ' + lookLamas,
    build: (s, env) => lamas(s, env, false),
  },
  {
    id: 'fb66-lamas-driver',
    title: `${FB66_LAMAS} лам с погонщиком в 25 — на приказ идут (замечание 34)`,
    description: `Как fb66-lamas-alone, и погонщик (\`man lamadriver 0 1\`), ламы — его отряд (клавиша G эталона: leader = ` +
      'погонщик). Выделить ламу (или всех) и отправить — идут ✅ запись x34-lamas. ' + lookLamas,
    build: (s, env) => lamas(s, env, true),
  },
];

export const FB66_STATES: readonly BuiltState[] = [...FB66_33, ...FB66_34];
