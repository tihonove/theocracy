// Состояния каталога этапа 50, реализатор К (stages/50-province-enter-2/out/feedback-10.md, feedback-11.md): человек в постройке
// (FUN_081b4140 «может ли остаться», п. 10) и вход в постройку в кадре по местам у экономики (vslot35 → vslot7, п. 11). Собраны
// КОМАНДАМИ из новой партии прогоном ядра со всеми модулями игры (env.play) и правкой полей (клетка солдата; лесорубы). Приказы —
// в адресе лаборатории (cmd=…). Модуль `states` — слой sim: знает только ядро.
import { CASTES, createRunner, menOf, readSave, saveGame, startNewGame, type Command, type GameState, type Man, type Runner } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
export const FB50_HUT = 462; // число: хижина (Hut, 8 мест) провинции 25 новой партии — запись эталона c/hut-wait
export const FB50_SOLDIER = 759; // число: копейщик из рамки march (c/hut-wait)
export const FB50_DOOR = { x: 195, y: 205 }; // число: клетка людей у следа хижины — отсюда входили 1622, 785, 768 (✅ c/hut-wait)
export const FB50_WOODC = 10; // число: лесорубов хижины (мест 8)
const SLAVE = CASTES.indexOf('Slave'), WOODC = CASTES.indexOf('Woodc');
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';

class Run {
  readonly r: Runner;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 50 (К): нужен env.play (модули игры; каталог лаборатории даёт его сам)');
    this.s = startNewGame(start);
    this.r = createRunner(this.s, env.play, env.params, undefined, env.world);
    this.do({ type: 'enterProvince', province: HOME });
  }
  get p() { return this.s.save.game.realm.provinces.items[HOME]; }
  get men(): Man[] { return this.p.men.flatMap(l => (l ? menOf(l) : [])); }
  do(...cs: Command[]): this {
    for (const c of cs) this.r.send(c);
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}

export const FB50_STATES: readonly BuiltState[] = [
  {
    id: 'fb50-hut-soldier',
    title: 'Копейщик у двери чужой хижины 462, Realm: «в хижину» — войдёт и через кадр после шага выйдет сам (п. 10)',
    description: `Новая партия → 25: копейщик ${FB50_SOLDIER} (из рамки march эталона c/hut-wait) переставлен в клетку (${FB50_DOOR.x}, ` +
      `${FB50_DOOR.y}) у следа хижины ${FB50_HUT} (правка полей; оттуда у эталона входили 1622, 785, 768), выход в Realm. Вход, правый ` +
      'щелчок копейщиком по хижине (manToBuilding): шаг в след — вход (TryStep → vslot35 = 1, анимация шага доигрывает внутри), ' +
      'затем cMan::Process → FUN_081b4140: хижина держит только раба/лесоруба с местом работы — приказ «выйти» (userCmd 5), ' +
      'в следующем кадре — на место выхода типа FUN_081b4360 (клетка до входа) 📖 ✅ c/hut-wait (27 входов и 27 выходов по кадрам). ' +
      `До этапа 50 сидел внутри. Смотреть: view=play&state=built/fb50-hut-soldier&modules=${ALL}&cmd=enterProvince:province=25` +
      `&cmd=1@manToBuilding:tribe=0,province=25,men=${FB50_SOLDIER}.,building=${FB50_HUT}&t=40 (номера тактов — tests/feedback-50-states.test.ts).`,
    build(s, env) {
      const run = new Run(s, env);
      const m = run.men.find(x => x.index === FB50_SOLDIER)!;
      m.x = FB50_DOOR.x; m.y = FB50_DOOR.y; m.dir = 2; // число: направление 2 — к хижине (вправо)
      return run.do({ type: 'leaveProvince' }).done;
    },
  },
  {
    id: 'fb50-hut-woodc',
    title: `Хижина 462 (8 мест) и ${FB50_WOODC} её лесорубов, Realm: внутри не больше 8 — двое у следа, снова и снова к хижине (п. 11)`,
    description: `Новая партия → 25: ${FB50_WOODC} рабов провинции стали лесорубами хижины ${FB50_HUT} (правка полей: каста Woodc, место ` +
      `работы ${FB50_HUT}, назначено ${FB50_WOODC} при 8 местах — через «+» так нельзя, AssignMan 0x81b5ca0 не даст больше мест 📖; ` +
      'нужно, чтобы к полной постройке шёл ещё её работник), выход в Realm. Вход: расстановка FUN_081ca040 сажает внутрь, пока ' +
      'menInside + 1 < room (семь), остальные идут сами (простой работника → к месту работы, экономика); вход в кадре — TryStep → ' +
      'cProvince::vslot35 → cBuilding::vslot7 AddMan (menInside < room): восьмой входит, двое — отказ, Man_GoToWork, и простой ' +
      'снова ведёт их к хижине 📖 (запись эталона этого случая снять не удалось — feedback-11.md, «Попытки съёмки»). До этапа 50 ' +
      `экономика входила без мест — внутри ${FB50_WOODC}. Смотреть: view=play&state=built/fb50-hut-woodc&modules=${ALL}` +
      '&cmd=enterProvince:province=25&t=300.',
    build(s, env) {
      const run = new Run(s, env);
      const hut = run.p.buildings.find(b => b.index === FB50_HUT)!;
      const slaves = run.men.filter(m => m.tribe === TRIBE && m.caste === SLAVE && !m.workBuilding && m.building === 0).slice(0, FB50_WOODC);
      if (slaves.length < FB50_WOODC) throw new Error('fb50-hut-woodc: мало свободных рабов');
      for (const m of slaves) { m.caste = WOODC; m.casteField = WOODC; m.workBuilding = FB50_HUT; }
      hut.assignedMen[WOODC] += FB50_WOODC;
      return run.do({ type: 'leaveProvince' }).done;
    },
  },
];
