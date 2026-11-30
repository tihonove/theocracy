// Состояния каталога этапа 39, реализатор В (stages/39-province-enter/out/feedback-c.md): выход из провинции — остаток
// cMan::ChangeToEmuMode (п. 12) и приказ в том же такте, что Escape (п. 16). Собраны КОМАНДАМИ из новой партии прогоном ядра
// со всеми модулями игры (env.play), правкой полей — предмет на земле (у эталона — консоль `mitem 27`) и «вошли» в хижину
// (каталог собирается без карт провинций, дойти люди не могут). Приказы и Escape — в адресе лаборатории (cmd=…), их исполняет
// лаборатория с картой. Модуль `states` — слой sim: знает только ядро.
import { addManToList, createManObject, createRunner, manIndexAllocator, menOf, readSave, saveGame, startNewGame, type Command, type GameState, type Runner } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
const ITEMS = 9; // число: племя предметов на земле (cMitemObj)
const CASTE_MITEM = 5, SPEARMAN = 1, SWORDSMAN = 26; // число: касты cMitemObj, копейщик, мечник
export const FB39C_ITEM = 27; // число: Spears of Lightning — как консоль эталона `mitem 27` (c/mitem-setup)
export const FB39C_HUT = 462; // число: хижина (Hut, 8 мест) провинции 25 новой партии — как правый щелчок эталона c/hut
export const FB39C_HUT_INSIDE = 6; // число: мечников, уже сидящих в хижине (свободно 2 места из 8)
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
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}

/** Первый копейщик племени 0 на карте (не в постройке) новой партии. */
export const fb39cSpearman = (s: GameState) => menOf(s.save.game.realm.provinces.items[HOME].men[TRIBE]).find(m => m.caste === SPEARMAN && m.building === 0)!;
/** Мечники племени 0 на карте новой партии. */
const swordsmen = (s: GameState) => menOf(s.save.game.realm.provinces.items[HOME].men[TRIBE]).filter(m => m.caste === SWORDSMAN && m.building === 0);

export const FB39C_STATES: readonly BuiltState[] = [
  {
    id: 'fb39c-mitem',
    title: 'Предмет Spears of Lightning на земле в 25, Realm: «подобрать» и сразу Escape — у предмета и с ним (п. 12, mode 3)',
    description: 'Новая партия → 25: предмет 27 на земле в шести клетках левее первого копейщика (правка полей: cMitemObj племени 9 — ' +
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
    id: 'fb39c-hut-six',
    title: 'В хижине 462 (8 мест) шестеро мечников, Realm: послать туда ещё и сразу Escape — войдут двое (п. 12, вместимость)',
    description: 'Новая партия → 25: шесть мечников племени 0 вошли в хижину 462 (правка полей: +0xe9, список людей постройки), ' +
      'выход в Realm. Вход, рамкой — остальные, правый щелчок по хижине (manToBuilding), Escape до того, как дошли: ' +
      'ChangeToEmuMode → cProvince::EnterBuilding vslot35 вне реального режима → cBuilding::vslot7 AddMan (menInside < room) — ' +
      'входят первые двое по порядку обхода, остальные стоят 📖 ✅ c/hut (41 → 8 в пустой хижине). До этапа 39 входили все. ' +
      `Смотреть: view=play&state=built/fb39c-hut-six&modules=${ALL}&cmd=enterProvince:province=25&cmd=1@manToBuilding:…&cmd=3@leaveProvince.`,
    build(s, env) {
      const run = new Run(s, env);
      const hut = run.p.buildings.find(b => b.index === FB39C_HUT)!;
      for (const m of swordsmen(run.s).slice(0, FB39C_HUT_INSIDE)) { m.building = hut.index; hut.workers.push(m.index); hut.menInside++; }
      return run.do({ type: 'leaveProvince' }).done;
    },
  },
  {
    id: 'fb39c-esc-same',
    title: 'Новая партия, Realm: приказ «идти» и Escape в одном такте — приказ не исполнен, люди стоят (п. 16)',
    description: 'Новая партия → 25 → выход в Realm (без правок). Вход, затем в одном такте manMove рамки march (450, 470) и ' +
      'leaveProvince: у оригинала приказ — сообщение «трубы» DAT_08645360, его исполняет только cProvince::Do (FUN_0817c030) в ' +
      'начале кадра, а Escape (FUN_081e72f0 → +0x40aad) прерывает цикл кадров до Do — ChangeToEmuMode видит прежний mode, люди ' +
      `стоят 📖 ✅ c/esc. Смотреть: view=play&state=built/fb39c-esc-same&modules=${ALL}&cmd=enterProvince:province=25` +
      '&cmd=2@manMove:…&cmd=2@leaveProvince.',
    build: (s, env) => new Run(s, env).do({ type: 'leaveProvince' }).done,
  },
];
