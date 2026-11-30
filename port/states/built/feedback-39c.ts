// Состояния каталога этапа 39, реализатор В (stages/39-province-enter/out/feedback-c.md): выход из провинции — остаток
// cMan::ChangeToEmuMode (п. 12) и приказ в том же такте, что Escape (п. 16). Собраны КОМАНДАМИ из новой партии прогоном ядра
// со всеми модулями игры (env.play), правкой полей — предмет на земле (у эталона — консоль `mitem 27`) (каталог собирается без карт
// провинций). Приказы и Escape — в адресе лаборатории (cmd=…), их исполняет
// лаборатория с картой. Модуль `states` — слой sim: знает только ядро.
import { addManToList, BUILDING_TYPES, createManObject, createRunner, manIndexAllocator, menOf, readSave, saveGame, startNewGame, type Command, type GameState, type Runner } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
const ITEMS = 9; // число: племя предметов на земле (cMitemObj)
const CASTE_MITEM = 5, SPEARMAN = 1; // число: касты cMitemObj, копейщик
export const FB39C_ITEM = 27; // число: Spears of Lightning — как консоль эталона `mitem 27` (c/mitem-setup)
export const FB39C_SCHOOL = { x: 39, y: 78 }; // число: клетка школы — как у эталона e37-school / b39-carrier
export const FB39C_SLAVES = 8; // число: «+» раба ×8 — как b39-carrier
const SLAVE = 25; // число: каста раба
export const FB39C_HUT = 462; // число: хижина (Hut, 8 мест) провинции 25 новой партии — как правый щелчок эталона c/hut
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';

class Run {
  readonly r: Runner;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 39 (В): нужен env.play (модули игры; каталог лаборатории даёт его сам)');
    this.s = startNewGame(start);
    this.r = createRunner(this.s, env.play, env.params, undefined, env.world);
    this.do({ type: 'enterProvince', province: HOME });
  }
  get p() { return this.s.save.game.realm.provinces.items[HOME]; }
  do(...cs: Command[]): this {
    for (const c of cs) this.r.send(c);
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled' || e.type === 'buildRefused');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}

/** Копейщик племени 0 на карте новой партии, видимый в окне карты при входе (камера (3549, 1978): клетки людей x 111…129,
 *  y 195…250) — первый по списку с x ∈ [115, 125], y ∈ [205, 240]. */
export const fb39cSpearman = (s: GameState) => menOf(s.save.game.realm.provinces.items[HOME].men[TRIBE])
  .find(m => m.caste === SPEARMAN && m.building === 0 && m.x >= SEEN.x0 && m.x <= SEEN.x1 && m.y >= SEEN.y0 && m.y <= SEEN.y1)!;
const SEEN = { x0: 115, x1: 125, y0: 205, y1: 240 }; // число: клетки людей в окне карты стартовой камеры (с запасом)

export const FB39C_STATES: readonly BuiltState[] = [
  {
    id: 'fb39c-mitem',
    title: 'Предмет Spears of Lightning на земле в 25, Realm: «подобрать» и сразу Escape — у предмета и с ним (п. 12, mode 3)',
    description: 'Новая партия → 25: предмет 27 на земле в шести клетках левее копейщика в окне стартовой камеры (правка полей: cMitemObj племени 9 — ' +
      'у эталона консоль `mitem 27`, c/mitem-setup), выход в Realm. Вход, правый щелчок копейщиком по предмету (manPickUp), через ' +
      'три кадра Escape: ChangeToEmuMode mode 3 — перенос в клетку предмета, FUN_080a8120 (взять, надеть), cProvince::vslot53 ' +
      '(предмет с карты) 📖 ✅ c/mitem. До этапа 39 копейщик стоял на месте без предмета. Смотреть: view=play&state=built/fb39c-mitem' +
      `&modules=${ALL}&cmd=enterProvince:province=25&cmd=1@manPickUp:…&cmd=4@leaveProvince (номера — tests/feedback-39c-states.test.ts).`,
    build(s, env) {
      const run = new Run(s, env);
      const sp = fb39cSpearman(run.s);
      const o = createManObject(CASTE_MITEM, ITEMS, manIndexAllocator(run.s.save)(), run.s.save.game.tribes[ITEMS]?.unkRect ?? [], env!.params, run.s.rng.main);
      o.mitem = { unk: 0, item: { type: FB39C_ITEM, flag: 0, handle: 0 } };
      o.x = sp.x - 6; o.y = sp.y; o.voidPosReason = 3; // число: шесть клеток людей левее копейщика; +0xfc 3 «стоит»
      addManToList(run.p.men[ITEMS], o);
      return run.do({ type: 'leaveProvince' }).done;
    },
  },
  {
    id: 'fb39c-hut',
    title: 'Новая партия, Realm: рамку march (41) — в хижину 462 (8 мест) и сразу Escape — войдут восемь (п. 12, вместимость)',
    description: 'Новая партия → 25 → выход в Realm (без правок; при входе FUN_081ca040 выселяет всех из построек — заранее посадить ' +
      'в хижину нельзя). Вход, 41 человек рамки march — правым щелчком в хижину 462 (manToBuilding), через два кадра Escape: ' +
      'ChangeToEmuMode → cProvince::EnterBuilding vslot35 вне реального режима → cBuilding::vslot7 AddMan (menInside < room) — ' +
      'входят первые восемь по порядку обхода, остальные стоят 📖 ✅ c/hut. До этапа 39 входили все 41. ' +
      `Смотреть: view=play&state=built/fb39c-hut&modules=${ALL}&cmd=enterProvince:province=25&cmd=1@manToBuilding:…,building=462&cmd=3@leaveProvince.`,
    build: (s, env) => new Run(s, env).do({ type: 'leaveProvince' }).done,
  },
  {
    id: 'fb39c-esc-site',
    title: 'Стройка школы, 8 рабов назначено, Realm: «идти» рабу и Escape в одном такте — остался на работе (п. 16)',
    description: 'Новая партия → 25: School1 в клетке (39, 78), assignWorkers ×8 (как «+» ×8 у эталона b39-carrier), выход в Realm. ' +
      'Вход, рабы идут к стройке; рамка вокруг одного, правый щелчок и Escape без кадра между ними: у оригинала приказ — ' +
      'сообщение «трубы» DAT_08645360, его исполняет только cProvince::Do (FUN_0817c030) в начале кадра, а Escape ' +
      '(FUN_081e72f0 → +0x40aad) прерывает цикл кадров до Do — FUN_081c0fb0 не зовётся: раб не снят с работы, не перенесён ' +
      '📖 ✅ c/esc (110 из 110 стоят). С кадром между щелчком и Escape — снят с работы и перенесён в клетку цели. Смотреть: ' +
      `/play.html (Load этого .tsg) или view=play&state=built/fb39c-esc-site&modules=${ALL}&cmd=enterProvince:province=25.`,
    build(s, env) {
      const run = new Run(s, env);
      run.do({ type: 'build', tribe: TRIBE, province: HOME, building: BUILDING_TYPES.indexOf('School1'), ...FB39C_SCHOOL });
      const b = run.p.buildings.find(x => x.type === BUILDING_TYPES.indexOf('School1'))!;
      return run.do({ type: 'assignWorkers', tribe: TRIBE, province: HOME, building: b.index, caste: SLAVE, count: FB39C_SLAVES }, { type: 'leaveProvince' }).done;
    },
  },
];
