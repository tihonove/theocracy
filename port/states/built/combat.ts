// Состояния каталога этапа 8 (движение людей), собранные кодом поверх «новой партии» (startNewGame ядра): в провинцию 25
// (Halls of Freedom) добавлены «консольные» люди — как консоль эталона `man <каста> 0 1` в съёмке маршрутов
// (stages/8-combat/src/routes.py, setup) — на тех же клетках, где они стояли у эталона. Приказ в состоянии не хранится
// (в .tsg его нет — mechanics.md §7): в описании сказано, какой приказ дать (команда manMove / manToBuilding модуля боя)
// и что записано у эталона (tests/combat-routes-oracle.test.ts). Модуль `states` — слой sim: знает только ядро.

import { CASTE_PROPS, CASTES, homeProvince, manExtraOf, menOf, recalcStats, startNewGame, type GameState, type Man, type Params, type Province } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const caste = (n: string): number => CASTES.indexOf(n);
const REASON_PLACED = 3; // число: cMan +0xfc = 3 «стоит на карте» (structs.md)
const TROOP_CASTE_COMM1 = 0x1a; // число: cMan_Comm1 troopCaste по умолчанию — мечник (как createMan экономики)
const DIR_RIGHT = 2; // число: направление 2 — вправо (DAT_085c1060)

/** Наибольший номер человека в сохранении — новые «консольные» люди берут следующие ❓ (как states/built/economy.ts). */
function maxManIndex(s: GameState): number {
  const g = s.save.game;
  const all = [...g.realm.provinces.items.flatMap(p => p.men.flatMap(menOf)), ...g.realm.realmUnits.items.flatMap(u => menOf(u.men))];
  return all.reduce((a, m) => Math.max(a, m.index), 0);
}

/** «Консольный» человек касты `name` на клетке людей (x, y): копия раба провинции, каста и поля класса по cMan::cMan
 *  (сфера, обзор, сопротивление, лишние поля класса — manExtraOf), характеристики — Man_RecalcStats (новичок) ❓. */
function consoleMan(s: GameState, P: Params, p: Province, name: string, x: number, y: number): Man {
  const c = caste(name), props = CASTE_PROPS[c]!;
  const proto = p.men[0].singles.find(m => m.caste === caste('Slave'))!;
  const m: Man = { ...structuredClone(proto), caste: c, casteField: c, index: maxManIndex(s) + 1, x, y, dir: DIR_RIGHT, doing: 0, building: 0,
    voidPosReason: REASON_PLACED, unk100: 0, sphere: props.sphere, visionBase: props.vision, magicRes: proto.magicRes.map(() => props.resist),
    cur: [1, 1, 1, 1], max: [1, 1, 1, 1], xp: 0, unkB1: 0 };
  delete m.workBuilding; delete m.isHighPriest; delete m.formationLeading; delete m.heroId;
  switch (manExtraOf(c)) {
    case 'worker': m.workBuilding = 0; break;
    case 'priest': m.isHighPriest = 0; break;
    case 'leader': m.formationLeading = 1; break;
    case 'hero': m.formationLeading = 1; m.heroId = c === caste('Comm1') ? TROOP_CASTE_COMM1 : 0; break;
  }
  recalcStats(m, s.save.game.tribes[0]?.unkRect ?? [100, 100, 100, 100], P); // число: качество 100 %, если у племени нет записи ❓
  return m;
}

/** Новая партия (startNewGame) и параметры selap (нужны пересчёту характеристик). */
function begin(start: GameState, env: BuildEnv | undefined): { s: GameState; P: Params; p: Province } {
  if (!env) throw new Error('состояние этапа 8: нужен BuildEnv (параметры selap; каталог лаборатории даёт его сам)');
  const s = startNewGame(start);
  return { s, P: env.params, p: homeProvince(s.save) };
}
function single(start: GameState, env: BuildEnv | undefined, name: string, x: number, y: number): GameState {
  const { s, P, p } = begin(start, env);
  p.men[0].singles.push(consoleMan(s, P, p, name, x, y));
  return s;
}

export const COMBAT_STATES: readonly BuiltState[] = [
  {
    id: 'move-open',
    title: 'движение: мечник на открытом поле',
    description: 'Новая партия; в провинции 25 мечник (Swordsman) на клетке (123, 234) — как у эталона в съёмке маршрутов. ' +
      'Приказ manMove в (75, 201): длинный путь через карту в лес (маршрут R5) — эталон 799 кадров, 117 шагов ✅ порт так же.',
    build: (s, env) => single(s, env, 'Swordsman', 123, 234), // число: клетки людей из съёмки эталона (routes.py setup)
  },
  {
    id: 'move-around-building',
    title: 'движение: раб за храмом (обход постройки)',
    description: 'Новая партия; в провинции 25 свободный раб (workBuilding 0) на клетке (119, 240). Приказ manMove в (126, 184) — ' +
      'за храм: путь обходит постройку (маршрут R3) — эталон 383 кадра, 59 шагов ✅ порт так же.',
    build: (s, env) => single(s, env, 'Slave', 119, 240), // число: клетка из съёмки эталона
  },
  {
    id: 'move-forest',
    title: 'движение: копейщик через лес',
    description: 'Новая партия; в провинции 25 копейщик (Spearman, скорость 80) на клетке (127, 240). Приказ manMove в (121, 281) — ' +
      'через лес (SPEED_PERCENT_IN_FOREST) (маршрут R4) — эталон 262 кадра, 33 шага ✅ порт так же.',
    build: (s, env) => single(s, env, 'Spearman', 127, 240), // число: клетка из съёмки эталона
  },
  {
    id: 'move-squad',
    title: 'движение: отряд (командир и 4 мечника)',
    description: 'Новая партия; в провинции 25 отряд: командир Comm1 на (123, 234), подчинённые-мечники вокруг. Приказ manMove ' +
      'командиру — подчинённым тот же приказ в ту же клетку (нестроевой вариант, mechanics.md §5.4; места строя ❓ — кусок Д); ' +
      'стоящие подчинённые собираются у командира (Rest 0x10, ГСЧ). С эталоном не сверено ❓.',
    build(start, env) {
      const { s, P, p } = begin(start, env);
      const lead = consoleMan(s, P, p, 'Comm1', 123, 234); // число: клетка из съёмки эталона
      p.men[0].groups.push({ leader: lead, members: [] });
      for (const [x, y] of [[125, 234], [121, 234], [123, 236], [123, 232]]) { // число: клетки вокруг командира
        const m = consoleMan(s, P, p, 'Swordsman', x, y);
        p.men[0].groups[p.men[0].groups.length - 1].members.push(m);
      }
      return s;
    },
  },
  {
    id: 'move-enter-building',
    title: 'движение: раб в склад (вход в здание)',
    description: 'Новая партия; в провинции 25 свободный раб на клетке (116, 241). Приказ manToBuilding в Small Store (хэндл 468): ' +
      'путь к следу постройки, вход (mechanics.md §2.4) (маршрут R8) — эталон 677 кадров, 111 шагов, вошёл ✅ порт так же.',
    build: (s, env) => single(s, env, 'Slave', 116, 241), // число: клетка из съёмки эталона
  },
];
