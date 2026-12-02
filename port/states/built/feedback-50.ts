// Состояния каталога этапа 50, реализатор К (stages/50-province-enter-2/out/feedback-10.md, feedback-11.md): человек в постройке
// (FUN_081b4140 «может ли остаться», п. 10) и вход в постройку в кадре по местам у экономики (vslot35 → vslot7, п. 11). Собраны
// КОМАНДАМИ из новой партии прогоном ядра со всеми модулями игры (env.play) и правкой полей (клетка солдата; лесорубы). Приказы —
// в адресе лаборатории (cmd=…). Модуль `states` — слой sim: знает только ядро.
import { CASTES, createRunner, menOf, readSave, saveGame, startNewGame, type Command, type GameState, type Man, type Runner } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';
import { FB37_STATES } from './feedback-37.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
export const FB50_HUT = 462; // число: хижина (Hut, 8 мест) провинции 25 новой партии — запись эталона c/hut-wait
export const FB50_SOLDIER = 759; // число: копейщик из рамки march (c/hut-wait)
export const FB50_DOOR = { x: 195, y: 205 }; // число: клетка людей у следа хижины — отсюда входили 1622, 785, 768 (✅ c/hut-wait)
export const FB50_WOODC = 10; // число: лесорубов хижины (мест 8)
const SLAVE = CASTES.indexOf('Slave'), WOODC = CASTES.indexOf('Woodc');
export const FB50_CARRIERS = 4; // число: рабов хижины 462 в состоянии п. 13 (Н)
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
  {
    id: 'fb50-carriers',
    title: `Хижина 462 и ${FB50_CARRIERS} её раба, Realm: после входа носильщики трогаются по воротам cMan::Process, не в первом кадре (п. 13)`,
    description: `Новая партия → 25 → «+» раба ×${FB50_CARRIERS} хижине ${FB50_HUT} (assignWorkers), выход в Realm. Вход: расстановка ` +
      'FUN_081ca040 часть рабов сажает внутрь, часть ставит носильщиками «на пути» (FUN_081b7c40); дальше каждый стоит в простое ' +
      '(mode 6 status 0xd), пока не откроются ворота cMan::Process — кадр, где (номер + кадр анимации) & 3 = 0 (или конец анимации ' +
      'стояния); тогда vslot52 → Man_CmdToBuilding (mode 1 status 3, запрос пути), через кадр status 2, затем поворот по 45° за кадр ' +
      'и шаг 📖 ✅ трассы a/s3, a/s6 этапа 39 (все люди по кадрам). До этапа 50 все носильщики получали приказ в кадре 1. ' +
      `Смотреть: view=play&state=built/fb50-carriers&modules=${ALL}&cmd=enterProvince:province=25&t=1…12 (tests/feedback-50-states.test.ts).`,
    build(s, env) {
      const run = new Run(s, env);
      run.do({ type: 'assignWorkers', tribe: TRIBE, province: HOME, building: FB50_HUT, caste: SLAVE, count: FB50_CARRIERS });
      return run.do({ type: 'leaveProvince' }).done;
    },
  },
  {
    id: 'fb50-school-slots',
    title: 'Школа и 3 ученика внутри, Realm: «−» выводит первого по слоту, его слот — дыра; новый «+» входит в дыру (п. 16)',
    description: 'Как fb37-school-students (школа School1, 3 раба внутри — в порядке входа). Слоты людей постройки у оригинала — с ' +
      '«дырами»: «−» (cVOBldMIB::Notify, труба 0x1c) выводит первого в занятом слоте, выход FUN_081b4250 оставляет слот пустым, ' +
      'вошедший потом AddMan 0x81b40d0 занимает первую дыру 📖 ✅ plus3t (школа 629: [834, 835, 794] → «−» → [0, 835, 794]), ' +
      'ranchfull2. До этапа 50 у порта список был плотный (выход — splice, вход — в конец). Смотреть: ' +
      `view=play&state=built/fb50-school-slots&modules=${ALL}&cmd=enterProvince:province=25&cmd=2@manDismiss:tribe=0,province=25,man=<первый>` +
      '&t=40 (номер первого и такты — tests/feedback-50-states.test.ts).',
    build(s, env) {
      const base = FB37_STATES.find(x => x.id === 'fb37-school-students')!;
      return base.build(s, env);
    },
  },
  {
    id: 'fb50-pipe-school',
    title: 'Школа и свободные рабы, Realm: «+» и Escape в одном кадре — назначен только при повторном входе (п. 12, труба)',
    description: 'Как fb37-school-built (школа School1 в 25, никто не назначен, рабы рядом). У оригинала кнопки панелей пишут в трубу ' +
      'DAT_08645360, её исполняет cProvince::Do в начале следующего кадра; Escape (FUN_081e72f0) обрывает цикл кадров до Do и трубу ' +
      'не чистит — «+», поданный в одном кадре с Escape, исполняет первый кадр следующего входа 📖 ✅ pipe12 (834 назначен в кадре ' +
      '180 — первом после входа). До этапа 50 у порта кнопка шла ядру сразу — назначен до выхода. Смотреть — страница игры ' +
      '(/play.html): Load этого .tsg, вход в 25, щелчок по школе, «+» раба и Escape без кадра между (tests/feedback-50-states.test.ts, ' +
      'tests/e2e/feedback-50-t-game.spec.ts).',
    build(s, env) {
      const base = FB37_STATES.find(x => x.id === 'fb37-school-built')!;
      return base.build(s, env);
    },
  },
];
