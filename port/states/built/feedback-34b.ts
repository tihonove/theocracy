// Состояния каталога этапа 34 (замечания человека 3 и 7, stages/34-feedback-4/out/feedback.md), собранные КОМАНДАМИ из новой
// партии прогоном ядра со всеми модулями игры (env.play), как states/built/landing.ts. Сборка без карт провинций (env.world —
// без terrain): движение людей и путь не считаются, поэтому само доигрывание приказов при выходе (строка 7) смотрится
// адресом лаборатории с командами по тактам от fb34-camp (вход в провинцию в адресе — лаборатория готовит её карту; out/how-to-run.md).
// Модуль `states` — слой sim: знает только ядро.
import { BUILDING_TYPES, CASTES, createRunner, readSave, saveGame, startNewGame, type Command, type GameState, type Man, type Runner } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
const PALACE = BUILDING_TYPES.indexOf('Bossbld');
export const CAMP_CELL = { x: 39, y: 80 }; // число: клетка лагеря c0 эталона (TD (39, 80), tests/camp.test.ts)
const FIGHTERS = ['Swordsman', 'Spearman', 'Archer'].map(n => CASTES.indexOf(n));

class Run {
  readonly r: Runner;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 34: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
    this.s = startNewGame(start);
    this.r = createRunner(this.s, env.play, env.params, undefined, env.world);
  }
  do(...cs: Command[]): this {
    for (const c of cs) this.r.send(c);
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  get p() { return this.s.save.game.realm.provinces.items[HOME]; }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}

const ARMY = 24; // число: бойцов в лагерь — как отряд c0 эталона
/** 24 бойца-одиночки провинции 25 новой партии, ближайшие к лагерю (войско слева от дворца — как рамка c0 эталона). */
export function campFighters(s: GameState): number[] {
  const cx = CAMP_CELL.x * MEN_PER_CELL, cy = CAMP_CELL.y * MEN_PER_CELL;
  const d = (m: Man) => (m.x - cx) * (m.x - cx) + (m.y - cy) * (m.y - cy);
  return s.save.game.realm.provinces.items[HOME].men[TRIBE].singles.filter((m: Man) => FIGHTERS.includes(m.caste) && m.cur[0] > 0)
    .sort((a, b) => d(a) - d(b) || a.index - b.index).slice(0, ARMY).map(m => m.index);
}
const MEN_PER_CELL = 3; // число: клетка карты — 3 клетки людей по x и y (FUN_0814b3e0)

export const FB34B_STATES: readonly BuiltState[] = [
  {
    id: 'fb34-gov-bought',
    title: 'наместник куплен: вышел из дворца (строка 3)',
    description: 'Новая партия → 25 → дворец: Governor (buyGovernor, −150 драгоценностей) → Realm. Наместник (каста 7) — вне ' +
      'дворца, на месте выхода дворца (+0xfc = 3): Palace_BuyGovernor даёт ему приказ «выйти» (userCmd 5), в открытой провинции ' +
      'он исполняется сразу ✅ b34-gov эталона. До правки этапа 34 — оставался в дворце (не виден). Место — первое по порядку ' +
      'мест выхода (сборка без карты ❓). Смотреть: view=play&cmd=enterProvince:province=25 — у дворца; на странице игры — ' +
      'правый клик по 25.',
    build(s, env) {
      const run = new Run(s, env).do({ type: 'enterProvince', province: HOME });
      const palace = run.p.buildings.find(b => b.type === PALACE)!;
      return run.do({ type: 'buyGovernor', tribe: TRIBE, province: HOME, building: palace.index } as Command, { type: 'leaveProvince' }).done;
    },
  },
  {
    id: 'fb34-camp',
    title: 'войско у дворца, Realm (строка 7: вход, лагерь, в лагерь, выход)',
    description: 'Новая партия → 25 → Escape (Realm на паузе, войско 25 на месте; лагеря ещё нет — он живёт, только пока провинция ' +
      'открыта). Строка 7 — адресом от этого состояния (out/how-to-run.md, готовая ссылка; тест — tests/feedback-34b.test.ts): ' +
      'cmd=enterProvince → 1@build Tent в (39, 80) → 2@manToBuilding 24 бойцов в лагерь (хэндл 629) → 7@leaveProvince (через 5 ' +
      'тактов — никто не дошёл): в отряде Realm все 24 ✅ b34-camp эталона. До правки этапа 34 — только успевшие войти (0).',
    build(s, env) {
      return new Run(s, env).do({ type: 'enterProvince', province: HOME }, { type: 'leaveProvince' }).done;
    },
  },
];
