// Состояния каталога этапа 35 (замечание человека 13: после захвата «9 холмов» жители должны стать рабами,
// stages/35-feedback-5/out/feedback.md): поход 24 бойцов 25 → 19 (Mystery of Nine Hills, владелец 7 — Pueblo), собранный
// КОМАНДАМИ из новой партии прогоном ядра со всеми модулями игры (env.play), как states/built/landing.ts; во втором — правка
// поля: 5 зданий-целей М1 (Lamal, флаг карты 2) у игрока, как будто уже захвачены (так снято и у эталона, e35-capture).
// Сборка без карт провинций: бой и расстановка — в лаборатории и на странице игры. Модуль `states` — слой sim: знает только ядро.
import { CASTES, createRunner, menOf, readSave, saveGame, startNewGame, type Command, type GameState, type Man, type Runner } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy (init.dat ✅)
export const NINE_HILLS = 19; // число: провинция М1 (cMission_MountainVillage, formulas.md §1.1)
const TRIBE = 0; // число: племя игрока
const ARMY = 24; // число: бойцов отряда — как отряд С12 enter-19-win эталона (24)
const US_PER_MS = 1000; // число: мкс в мс (сутки Realm = msPerDay мс)
const MAX_DAYS = 120; // число: предел ожидания прихода, суток (у эталона С12 — 38 суток)
const TARGET_FLAG = 2; // число: bld+0xc & 2 — здание миссии (флаг карты)
const FIGHTERS = ['Swordsman', 'Spearman', 'Archer'].map(n => CASTES.indexOf(n));

class Run {
  readonly r: Runner;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 35: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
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
  /** Отряд 24 бойцов из 25, Attack на 19 (march: цель чужая — cUCMDEnter), время до прихода к воротам, пауза. */
  toGates(): this {
    const men = this.s.save.game.realm.provinces.items[HOME].men[TRIBE].singles.filter((m: Man) => FIGHTERS.includes(m.caste) && m.cur[0] > 0).slice(0, ARMY).map(m => m.index);
    this.do({ type: 'march', tribe: TRIBE, from: HOME, to: NINE_HILLS, count: men.length, men }, { type: 'resume' });
    const at = () => this.s.save.game.realm.provinces.items[NINE_HILLS].enterPositions.some(e => menOf(e.men).some(m => m.tribe === TRIBE));
    for (let k = 0; k < MAX_DAYS && !at(); k++) this.r.stepBy(this.s.save.game.realm.msPerDay * US_PER_MS);
    if (!at()) throw new Error('fb35: отряд не дошёл до 19');
    return this.do({ type: 'pause' });
  }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}

/** Здания-цели М1 (Lamal ×5, флаг 2 ✅ init.dat) — игроку (как захваченные бойцами, FUN_0809c890: только племя здания). */
export function lairsToPlayer(s: GameState): number {
  let n = 0;
  for (const b of s.save.game.realm.provinces.items[NINE_HILLS].buildings) if (b.unkC & TARGET_FLAG) { b.tribe = TRIBE; n++; }
  return n;
}

export const FB35A_STATES: readonly BuiltState[] = [
  {
    id: 'fb35-gates-19',
    title: '«9 холмов»: 24 бойца у ворот 19 (строка 13)',
    description: 'Новая партия → 25 → Realm; march 24 бойцов 25 → 19 (Attack: Mystery of Nine Hills, владелец 7 — Pueblo: 23 ' +
      'Spearman, 56 Archer, 4 LamaDriver, 16 Lama, 35 Slave ✅ init.dat), время до прихода к воротам, пауза. Вход — правый клик ' +
      'по 19 (М1 раньше срока: окно s1, 5 зданий-целей Lamal). Захватить 5 Lamal → «Mission complete» → окно итога → ' +
      'Province_ChangeOwner(19, игрок, 1): все жители Pueblo, кроме лам, — рабы игрока ✅ e35-capture. Смотреть: view=play ' +
      '(&cmd=enterProvince:province=19 — сразу внутрь).',
    build: (s, env) => new Run(s, env).toGates().done,
  },
  {
    id: 'fb35-m1-won',
    title: '«9 холмов»: у ворот 19, 5 Lamal уже у игрока (строка 13)',
    description: 'Как fb35-gates-19, но 5 зданий-целей М1 (Lamal, флаг карты bld+0xc & 2) — племени игрока (правка поля ' +
      'Building.tribe, как сохранение «до» эталона e35-capture). Вход (правый клик по 19, Ok окна миссии) → первый Check М1: ' +
      '5 × «You are captured a mission building» → «Mission complete» → окно итога (Ok) → Finish: Province_ChangeOwner(19, 0, 1) ' +
      '0x8218383 → 23 Spearman + 56 Archer + 4 LamaDriver Pueblo — Slave игрока (рабов 35 + 83 = 118), 16 лам — ламы; ' +
      'бой кончается — окно Victory (врагов после — 0), Ok → Realm ✅ e35-capture. До этапа 35 — оставались воинами игрока. ' +
      'Смотреть: view=play&cmd=enterProvince:province=19.',
    build(s, env) {
      const run = new Run(s, env).toGates();
      if (lairsToPlayer(run.s) !== 5) throw new Error('fb35-m1-won: зданий-целей не 5'); // число: Lamal ×5
      return run.done;
    },
  },
];
