// Состояния каталога этапа 34, замечание человека 6 («значок отряда на Realm — по составу»): новая партия → 25 → Realm, отряды
// разного состава из 25 командой march (как поход этапа 29, states/built/landing.ts), время на паузе — отряды стоят у 25.
// Значки (view/realm UNIT_MARKS, FUN_0812bf60): воины — корона (nepesegh), рабочие и рабы — синий (nepesegs), жрецы, ламы,
// торговцы — свои; шпионы значка не дают. Правкой полей — ничего. Модуль `states` — слой sim: знает только ядро.
// Смотреть: view=realm&state=built/<id> (лаборатория) или view=play&state=built/<id>&modules=… (страница игры в лаборатории).
import { CASTES, createRunner, readSave, saveGame, startNewGame, type Command, type GameState, type Man, type Runner } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy (init.dat ✅)
const TARGET = 32; // число: Mirror of Kauni (Axocopan), сосед 25 по дороге (как этап 29)
const caste = (n: string): number => CASTES.indexOf(n);

class Run {
  readonly r: Runner;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 34: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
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
  /** Отряд из одиночек 25 заданных каст (по `n` каждой) — march на 32 (время стоит: отряд у 25). */
  march(take: readonly [string, number][]): this {
    const singles = this.s.save.game.realm.provinces.items[HOME].men[0].singles; // число: племя игрока 0
    const men = take.flatMap(([name, n]) => singles.filter((m: Man) => m.caste === caste(name) && m.cur[0] > 0).slice(0, n).map(m => m.index));
    return this.do({ type: 'march', tribe: 0, from: HOME, to: TARGET, count: men.length, men }); // число: племя игрока 0
  }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}

/** Отряды состояний: [id, состав, значки (номера UNIT_MARKS), подпись]. */
export const MARK_UNITS: readonly { id: string; take: readonly [string, number][]; marks: number[]; title: string }[] = [
  { id: 'realm-marks-warriors', take: [['Swordsman', 12], ['Spearman', 6], ['Archer', 6]], marks: [1], title: '24 воина — корона (nepesegh)' }, // число: как лагерь c0
  { id: 'realm-marks-slaves', take: [['Slave', 10]], marks: [3], title: '10 рабов — синий значок (nepesegs)' }, // число: своё
  { id: 'realm-marks-mixed', take: [['Swordsman', 5], ['Slave', 5], ['Spy', 1]], marks: [1, 3], title: 'мечники, рабы и шпион — корона и синий (шпион значка не даёт)' }, // число: своё
  { id: 'realm-marks-spies', take: [['Spy', 2]], marks: [], title: 'два шпиона — без значка (только фигурка)' }, // число: все шпионы 25
];

export const REALM_MARK_STATES: readonly BuiltState[] = MARK_UNITS.map(u => ({
  id: u.id,
  title: `Realm: значок отряда по составу — ${u.title} (замечание 6)`,
  description: `Новая партия → 25 → Realm; march из 25 на 32: ${u.take.map(([n, k]) => `${k} ${n}`).join(', ')}; время на паузе — ` +
    'отряд стоит у 25. Значок поверх фигурки — по составу (FUN_0812bf60, у своих; FUN_0812cc80; ✅ кадры эталона m2-sl-31, ' +
    'm3-l-22 этапа 10). Смотреть: view=realm.',
  build(s: GameState, env?: BuildEnv) { return new Run(s, env).march(u.take).done; },
}));
