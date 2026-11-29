// Состояния каталога этапа 36, кусок А (замечание человека 15: «не всегда кликается строящееся здание — оно не становится
// выбранным в боковом меню», stages/36-feedback-6/out/feedback-a.md): новая партия → провинция 25, стройки поставлены
// КОМАНДОЙ build (тот же путь, что щелчок с постройкой «в руке»: проверка места cBuilding::vslot5, FUN_0813bbf0), как
// у эталона oracle_bld (лесопилка в клетке (40, 80) — щелчок (320, 500) с камеры старта ✅). Стадия 1 — правка поля
// Building.stage (+0xa8: 0 — фундамент, 1 — больше половины, 2 — готово 📖 structs.md). Модуль `states` — слой sim: знает
// только ядро.
import { BUILDING_TYPES, createRunner, readSave, saveGame, startNewGame, type Building, type GameState, type Runner } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy (init.dat ✅)
const TRIBE = 0; // число: племя игрока
export const FB36_SITE = { x: 40, y: 80 }; // число: клетка лесопилки — как у эталона oracle_bld (щелчок (320, 500), камера старта)
const T = (n: string) => BUILDING_TYPES.indexOf(n);
const HALF = 1; // число: стадия «больше половины» (+0xa8 = 1)
/** Стройки других размеров: тип и клетки-кандидаты (первая годная — по проверке места экономики). */
const SIZES: readonly [string, readonly (readonly [number, number])[]][] = [
  ['Store1', [[33, 80], [34, 84], [32, 86], [35, 90], [30, 84]]], // число: клетки-кандидаты левее стройки лесопилки
  ['Barrack1', [[44, 84], [45, 88], [43, 90], [46, 92], [42, 94]]], // число: клетки-кандидаты правее и ниже
  ['Farm1', [[36, 94], [38, 98], [34, 100], [40, 100], [44, 98]]], // число: клетки-кандидаты ниже
];

class Run {
  readonly r: Runner;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 36: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
    this.s = startNewGame(start);
    this.r = createRunner(this.s, env.play, env.params, undefined, env.world);
    this.r.send({ type: 'enterProvince', province: HOME });
    this.r.stepBy(0);
  }
  /** Команда build; true — поставлена (нет buildRefused / unhandled). */
  build(type: number, x: number, y: number): Building | null {
    const n = this.p.buildings.length;
    this.r.send({ type: 'build', tribe: TRIBE, province: HOME, building: type, x, y });
    const ev = this.r.stepBy(0);
    if (ev.some(e => e.type === 'buildRefused' || e.type === 'unhandled')) return null;
    return this.p.buildings.length > n ? this.p.buildings.at(-1)! : null;
  }
  get p() { return this.s.save.game.realm.provinces.items[HOME]; }
  /** Выйти в Realm (как fb35: в провинции сутки Realm не идут) и снять сохранение. */
  get done(): GameState {
    this.r.send({ type: 'leaveProvince' });
    this.r.stepBy(0);
    this.s.save = readSave(saveGame(this.s));
    return this.s;
  }
}

function site(start: GameState, env: BuildEnv | undefined, stage = 0): GameState {
  const run = new Run(start, env);
  const b = run.build(T('Hut'), FB36_SITE.x, FB36_SITE.y);
  if (!b) throw new Error('fb36: лесопилка в (40, 80) не поставлена');
  b.stage = stage;
  return run.done;
}

export const FB36A_STATES: readonly BuiltState[] = [
  {
    id: 'fb36-site',
    title: 'Стройка лесопилки в 25 — фундамент (строка 15)',
    description: 'Новая партия → 25; команда build: Lumberyard (Hut) в клетке (40, 80) — как у эталона (Building Panel → ' +
      'Lumberyard → щелчок (320, 500) с камеры старта ✅ oracle_bld), стадия 0, underConstruction 1. Щелчок левой по клетке ' +
      'следа (маска +0x5c, FUN_081b4770) — выбрана, в боковой панели Lumberyard «Under Construction»; щелчок по своему ' +
      'рабу, снова по стройке — снова её панель ✅. Смотреть: view=play&cmd=enterProvince:province=25 (сохранено на Realm).',
    build: (s, env) => site(s, env),
  },
  {
    id: 'fb36-site-half',
    title: 'Стройка лесопилки в 25 — больше половины (строка 15)',
    description: 'Как fb36-site, но стадия 1 (+0xa8: больше половины — другая картинка набора +0x6c[2]; правка поля). Попадание ' +
      'щелчком — по клеткам следа, стадия ни при чём (FUN_081b4770 📖).',
    build: (s, env) => site(s, env, HALF),
  },
  {
    id: 'fb36-sites',
    title: 'Стройки разных размеров в 25 (строка 15)',
    description: 'Как fb36-site и ещё стройки Store1 (3 × 2), Barrack1 (2 × 3), Farm1 (4 × 3, маска без двух клеток) — команды ' +
      'build в первые годные клетки рядом. Щелчок по любой клетке следа выбирает стройку, по пустой клетке маски — нет 📖.',
    build(s, env) {
      const run = new Run(s, env);
      if (!run.build(T('Hut'), FB36_SITE.x, FB36_SITE.y)) throw new Error('fb36: лесопилка не поставлена');
      for (const [name, cells] of SIZES) {
        if (!cells.some(([x, y]) => run.build(T(name), x, y))) throw new Error(`fb36: ${name} не поставлен`);
      }
      return run.done;
    },
  },
];
