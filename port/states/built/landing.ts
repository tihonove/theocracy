// Состояния каталога этапа 29 (баг человека №1 «не высадиться в соседней провинции»): поход из 25 в 32 (Axocopan, как
// сценарий c1 эталона), собранный КОМАНДАМИ из новой партии прогоном ядра со всеми модулями игры (env.play), как состояния
// этапа 13 (states/built/playthrough.ts). Правкой полей — ничего. Сборка без карт провинций (бой и расстановка — в лаборатории
// и на странице игры). Модуль `states` — слой sim: знает только ядро.
import {
  CASTES, createRunner, menOf, readSave, saveGame, startNewGame,
  type Command, type GameState, type Man, type Runner,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy (init.dat ✅)
const TARGET = 32; // число: Mirror of Kauni (Axocopan), сосед 25 по дороге — цель сценария c1 эталона (play_oracle.py TARGET)
const ARMY = 24; // число: бойцов отряда — как отряд лагеря c0 эталона (24)
const US_PER_MS = 1000; // число: мкс в мс (сутки Realm = msPerDay мс)
const MAX_DAYS = 120; // число: предел ожидания прихода, суток (у эталона c1 — 49 суток)
const ROAD_DAYS = 20; // число: суток в пути (своё; приход — на 49-е)
const PAUSED_FRAMES = 300; // число: тактов Realm на паузе (≈ 25 с при кадре 83 мс) — время не идёт
const FIGHTERS = ['Swordsman', 'Spearman', 'Archer'].map(n => CASTES.indexOf(n));

class Run {
  readonly r: Runner;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 29: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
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
  /** Отряд 24 бойцов из 25 с приказом Attack на 32 (march: цель чужая — cUCMDEnter, как кнопка Attack окна команды). */
  march(): this {
    const men = this.s.save.game.realm.provinces.items[HOME].men[0].singles.filter((m: Man) => FIGHTERS.includes(m.caste) && m.cur[0] > 0).slice(0, ARMY).map(m => m.index); // число: племя игрока 0
    return this.do({ type: 'march', tribe: 0, from: HOME, to: TARGET, count: men.length, men }); // число: племя игрока 0
  }
  arrived(): boolean {
    return this.s.save.game.realm.provinces.items[TARGET].enterPositions.some(e => menOf(e.men).some(m => m.tribe === 0)); // число: племя игрока
  }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}

export const LANDING_STATES: readonly BuiltState[] = [
  {
    id: 'land-paused',
    title: 'высадка: приказ отдан, время на паузе (баг №1)',
    description: 'Новая партия → 25 → Realm; march 24 бойцов 25 → 32 (Axocopan, приказ Enter/Attack) и 300 тактов Realm БЕЗ ' +
      'кнопки Pause: после выхода из провинции время Realm стоит (✅ эталон, этап 10 В2) — дата и отряд не двигаются. Так видел ' +
      'человек: «караван не приходит». Пустить — кнопка Pause (277, 13) или BackSpace. Смотреть: view=play.',
    build(s, env) {
      const run = new Run(s, env).march();
      for (let k = 0; k < PAUSED_FRAMES; k++) run.r.stepBy(run.s.save.game.realm.msPerDay * US_PER_MS);
      return run.done;
    },
  },
  {
    id: 'land-moving',
    title: 'высадка: отряд в пути к 32',
    description: 'То же, но время пущено (resume, как кнопка Pause), 20 суток: отряд на дороге 25 → 32, значок отряда ' +
      'ползёт по карте Realm, дата идёт. Смотреть: view=play.',
    build(s, env) {
      const run = new Run(s, env).march().do({ type: 'resume' });
      for (let k = 0; k < ROAD_DAYS; k++) run.r.stepBy(run.s.save.game.realm.msPerDay * US_PER_MS);
      return run.do({ type: 'pause' }).done;
    },
  },
  {
    id: 'land-gates-32',
    title: 'высадка: отряд пришёл к входу 32',
    description: 'То же, но время пущено (resume), сутки до прихода: cUCMDEnter::vslot2 — война с Axocopan, 24 бойца в точке ' +
      'входа 32 (западная, клетка людей (9, 129)); у эталона c1 приход 1419/09/13 (49 суток). Вход: view=play&modules=…игры' +
      '&cmd=enterProvince:province=32; на странице игры — правый клик по 32 (камера — к своим, ближний вид).',
    build(s, env) {
      const run = new Run(s, env).march().do({ type: 'resume' });
      for (let k = 0; k < MAX_DAYS && !run.arrived(); k++) run.r.stepBy(run.s.save.game.realm.msPerDay * US_PER_MS);
      if (!run.arrived()) throw new Error('land-gates-32: отряд не дошёл');
      return run.do({ type: 'pause' }).done;
    },
  },
];
