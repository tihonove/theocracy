// Состояния каталога этапа 35, строка 14 (stages/35-feedback-5/out/feedback-b.md): «после миссии 1 караван не входит в
// провинцию». Собраны КОМАНДАМИ из новой партии прогоном ядра со всеми модулями игры (env.play), как states/built/landing.ts;
// правкой полей — только итог М1 (как после победы в «9 холмах»: 19, её жители и постройки — игроку, флаги миссии — запись
// эталона С12 enter-19-win ✅ mhAfterExit). Сборка без карт провинций (палатка и люди встают на карту при входе — в
// лаборатории и на странице игры). Модуль `states` — слой sim: знает только ядро.
import {
  CASTES, createRunner, menOf, readSave, saveGame, startNewGame,
  type Command, type GameState, type Man, type Runner,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy (init.dat ✅)
export const FB35_M1 = 19; // число: «9 холмов» (Mystery of Nine Hills, провинция М1, formulas.md §1.1)
const TRIBE = 0; // число: племя игрока
const PUEBLO = 7; // число: племя 19 на старте (нейтралы)
export const FB35_ARMY = 24; // число: бойцов отряда — как отряд С12 enter-19-win эталона
const US_PER_MS = 1000; // число: мкс в мс (сутки Realm = msPerDay мс)
const MAX_DAYS = 120; // число: предел ожидания прихода, суток (у эталона С12 — 38 суток)
/** М1 после выхода из 19: дата 1424/07/04, флаги [complete, active, initialized, timeIsActive, firstTime] ✅ С12 mhAfterExit. */
const M1_AFTER = { day: 519883, flags: [1, 0, 0, 1, 0] }; // число: запись эталона С12 enter-19-win (mhAfterExit)
const FIGHTERS = ['Swordsman', 'Spearman', 'Archer'].map(n => CASTES.indexOf(n));

class Run {
  readonly r: Runner;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 35 (строка 14): нужен env.play (модули игры; каталог лаборатории даёт его сам)');
    this.s = startNewGame(start);
    this.r = createRunner(this.s, env.play, env.params, undefined, env.world);
    this.do({ type: 'enterProvince', province: HOME }).do({ type: 'leaveProvince' }); // заставка Ok → 25 → Escape
  }
  do(...cs: Command[]): this {
    for (const c of cs) this.r.send(c);
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  day(): void { this.r.stepBy(this.s.save.game.realm.msPerDay * US_PER_MS); }
  /** «Миссия 1 выиграна» правкой полей: 19 — игроку, его жители и постройки — тоже (как подмостки `win` эталона С12 —
   *  Province_TransferTribe ✅ after2.tsg: в 19 у игрока 158 = 24 + 134 человека). Провинция не пустеет — через 10 суток
   *  её не отберут нейтралы (С3). Рабы ли бывшие жители (строка 13) — здесь не важно. */
  m1Won(): this {
    const p = this.s.save.game.realm.provinces.items[FB35_M1], from = p.men[PUEBLO], to = p.men[TRIBE];
    for (const m of menOf(from)) m.tribe = TRIBE;
    to.groups.push(...from.groups); to.singles.push(...from.singles);
    p.men[PUEBLO] = { groups: [], singles: [] };
    p.owner = TRIBE;
    for (const b of p.buildings) b.tribe = TRIBE;
    return this;
  }
  m1Flags(): this {
    const h = this.s.save.game.missions, m = h.missions[0];
    m.day = M1_AFTER.day; M1_AFTER.flags.forEach((v, i) => { m.flags[i] = v; });
    this.s.save.game.realm.missions2 = structuredClone(h);
    return this;
  }
  /** Отряд 24 бойцов 25 → 19 (своя: GoTown + Wait), время до прихода в город 19, пауза. */
  caravanAt19(): this {
    const men = this.s.save.game.realm.provinces.items[HOME].men[TRIBE].singles.filter((m: Man) => FIGHTERS.includes(m.caste) && m.cur[0] > 0).slice(0, FB35_ARMY).map(m => m.index);
    this.do({ type: 'march', tribe: TRIBE, from: HOME, to: FB35_M1, count: men.length, men }, { type: 'resume' });
    for (let k = 0; k < MAX_DAYS && !this.waiting(); k++) this.day();
    if (!this.waiting()) throw new Error('fb35b: отряд не дошёл до 19');
    return this.do({ type: 'pause' });
  }
  get unit(): number { return this.s.save.game.realm.realmUnits.items.findIndex(u => u.fields[UNIT_TRIBE] === TRIBE); }
  /** Свой отряд стоит в городе 19 и ждёт (осталась одна команда cUCMDWait). */
  waiting(): boolean {
    const r = this.s.save.game.realm, u = r.realmUnits.items[this.unit], town = r.crosses.items.find(c => c.province === FB35_M1)!.fields;
    return !!u && u.fields[UNIT_X] === town[0] && u.fields[UNIT_Y] === town[1] && u.cmds.items.at(-1)?.cls === 'cUCMDWait' && u.currentCmd === u.cmds.items.length - 1;
  }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}
const UNIT_TRIBE = 4, UNIT_X = 10, UNIT_Y = 11; // число: поля записи cRealmUnit — племя, точка на карте (view/realm/realm.ts)

export const FB35B_STATES: readonly BuiltState[] = [
  {
    id: 'fb35-m1-caravan',
    title: 'миссия 1 выиграна, караван 24 бойцов стоит в городе 19 (строка 14)',
    description: 'Новая партия → 25 → Realm; 19 («9 холмов») — игроку как после победы в М1 (жители и постройки — игроку, как `win` эталона, ' +
      'флаги М1 — запись эталона С12 ✅); march 24 бойцов 25 → 19 (своя: GoTown + Wait), время до прихода, пауза. Так у человека ' +
      'после миссии: свой отряд на карте Realm. Дальше — щелчок по отряду, правый клик по 19 (или 25) → Tent, Pause — отряд ' +
      'входит в провинцию палаткой; вход правым кликом — палатка у центра провинции, люди рядом (FUN_0813c010, ✅ b35-tent-own2).',
    build(s, env) { return new Run(s, env).m1Won().caravanAt19().m1Flags().done; },
  },
  {
    id: 'fb35-m1-tent',
    title: 'миссия 1: караван вошёл в 19 палаткой — палатка в (0, 0), люди внутри (строка 14)',
    description: 'То же, затем приказ Tent в 19 (unitTent, cUCMDTenting) и сутки: Realm_EnterOwnProvince — палатка №629 в (0, 0), ' +
      '24 человека внутри (+0xfc 2), отряд исчез с карты ✅ эталон (b35-tent-own2 before.tsg, М4 after-enter.tsg). До правки ' +
      'этапа 35 вход в 19 оставлял палатку в углу за рамкой — «в провинции не появляется», а выход снова делал из неё отряд. ' +
      'Смотреть: view=play&modules=…игры&cmd=enterProvince:province=19; на странице игры — правый клик по 19.',
    build(s, env) {
      const run = new Run(s, env).m1Won().caravanAt19().m1Flags();
      run.do({ type: 'unitTent', tribe: TRIBE, unit: run.unit, province: FB35_M1 } as Command, { type: 'resume' });
      run.day();
      return run.do({ type: 'pause' }).done;
    },
  },
];
