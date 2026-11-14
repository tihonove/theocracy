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
const ALIVE = 0x10000; // число: tribeMask бит 16 «жив» (Man_RecalcStats)
const AXE_OF_NATURE = 15, AXE_BONUS = [50, 0, 20, 0]; // число: mitem 15 и его прибавки HP +50, ATT +20 (✅ B5 setup: maninfo)
/** «Консольный» человек племени `tribe` (консоль эталона `man <каста> <племя> <n>`): качество — этого племени. */
function tribeMan(s: GameState, P: Params, p: Province, name: string, tribe: number, x: number, y: number, dir: number): Man {
  const m = consoleMan(s, P, p, name, x, y);
  m.tribe = tribe; m.dir = dir; m.unk1a0 = ((1 << tribe) | ALIVE) >>> 0;
  recalcStats(m, s.save.game.tribes[tribe]?.unkRect ?? [100, 100, 100, 100], P); // число: качество 100 %, если записи нет ❓
  (p.men[tribe] ??= { groups: [], singles: [] }).singles.push(m);
  return m;
}
type Side = readonly (readonly [string, number, number, number])[]; // каста, x, y, dir
/** Бой как у эталона (stages/8-combat/src/battles.py): провинция 25 без своих людей (консоль `killtribe 0`), своя сторона
 *  и враги (племя 1) на клетках и направлениях из трассы на кадр появления врагов. */
function battle(start: GameState, env: BuildEnv | undefined, own: Side, foe: Side): GameState {
  const { s, P, p } = begin(start, env);
  const made = new Set<Man>();
  for (const [n, x, y, d] of own) made.add(tribeMan(s, P, p, n, 0, x, y, d));
  for (const [n, x, y, d] of foe) made.add(tribeMan(s, P, p, n, 1, x, y, d));
  const l = p.men[0]; // killtribe 0: прочие свои — прочь (образец раба нужен consoleMan — убираем после)
  l.groups = []; l.singles = l.singles.filter(m => made.has(m) || m.caste === caste('MitemObj'));
  return s;
}
const SW = 'Swordsman', AR = 'Archer', SP = 'Spearman';
// число: клетки и направления из трасс эталона (work/8-combat/battles/B*/rep1/trace.jsonl, кадр появления врагов)
const OWN5: Side = [[SW, 118, 240, 4], [SW, 118, 242, 2], [SW, 119, 242, 3], [SW, 119, 240, 2], [SW, 118, 241, 4]]; // число: B2
const FOE5: Side = [[SW, 126, 241, 3], [SW, 126, 243, 1], [SW, 127, 243, 5], [SW, 127, 241, 1], [SW, 125, 242, 1]]; // число: B2
const ARCH5: Side = [[AR, 118, 240, 0], [AR, 118, 242, 3], [AR, 119, 242, 4], [AR, 119, 240, 7], [AR, 118, 241, 7]]; // число: B3
const MIX_OWN: Side = [...OWN5, [AR, 119, 238, 0], [AR, 120, 240, 0], [AR, 120, 238, 7], [SP, 121, 235, 6], [SP, 121, 237, 4]]; // число: B4
const MIX_FOE: Side = [...FOE5, [AR, 124, 238, 4], [AR, 124, 240, 1], [AR, 125, 240, 0], [SP, 123, 236, 5], [SP, 124, 238, 2]]; // число: B4 ❓ (у эталона лучники и копейщики врага появились позже)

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
  {
    id: 'fight-1v1',
    title: 'бой: 1 на 1 мечники',
    description: 'Провинция 25 без своих (killtribe 0), свой мечник (118, 240) и мечник племени 1 (126, 241) — бой B1 эталона. ' +
      'Начало боя — сразу (враг виден): оба в Guard, осмотр, сближение, удары 28 раз в 18–19 кадров. Эталон B1: кадр в кадр ✅ ' +
      '(tests/combat-battles-oracle.test.ts).',
    build: (s, env) => battle(s, env, [[SW, 118, 240, 2]], [[SW, 126, 241, 4]]), // число: клетки B1
  },
  {
    id: 'fight-5v5',
    title: 'бой: 5 на 5 мечники',
    description: 'Как B2 эталона: пять мечников против пяти. Эталон B2 rep1/rep2: весь бой кадр в кадр до капитуляции ✅.',
    build: (s, env) => battle(s, env, OWN5, FOE5),
  },
  {
    id: 'fight-archers',
    title: 'бой: 5 лучников против 5 мечников',
    description: 'Как B3: лучники стреляют (cArrow, ARROW_SPEED), мечники сближаются; лучник от удара отскакивает (2 Rnd) — ' +
      'после первого отскока бой у порта и эталона расходится (ГСЧ).',
    build: (s, env) => battle(s, env, ARCH5, FOE5),
  },
  {
    id: 'fight-10v10',
    title: 'бой: 10 на 10 смешанный',
    description: 'Как B4: 5 мечников, 3 лучника, 2 копейщика с каждой стороны (у эталона вражеские лучники и копейщики ' +
      'поставлены консолью позже — здесь сразу ❓).',
    build: (s, env) => battle(s, env, MIX_OWN, MIX_FOE),
  },
  {
    id: 'fight-cannon',
    title: 'бой: пушка по толпе',
    description: 'Своя пушка (Agyus) на (110, 240), семь мечников племени 1 кучей у (126, 241): ядро бьёт клетку цели на 100 % ' +
      'и кольца 1, 2 — на 50 и 25 % (cBullet::vslot2). С эталоном не сверено ❓.',
    build: (s, env) => battle(s, env, [['Agyus', 110, 240, 2]], [...FOE5, [SW, 125, 240, 3], [SW, 127, 239, 3]]), // число: клетки
  },
  {
    id: 'fight-hero-item',
    title: 'бой: герой с предметом против отряда',
    description: 'Герой-мечник (Swordsman_Hero) с Axe of Nature (mitem 15: HP +50, ATT +20 ✅ B5) против трёх мечников племени 1. ' +
      'С эталоном (B5 — обычный мечник с топором) — по формулам; сам бой героя не сверен ❓.',
    build(start, env) {
      const s = battle(start, env, [['Swordsman_Hero', 118, 240, 2]], [[SW, 126, 241, 4], [SW, 126, 243, 4], [SW, 125, 242, 4]]); // число: клетки
      const p = homeProvince(s.save), h = p.men[0].singles.at(-1)!;
      h.items = [{ type: AXE_OF_NATURE, flag: 1, handle: 0 }];
      h.bonus = [...AXE_BONUS];
      recalcStats(h, s.save.game.tribes[0]?.unkRect ?? [100, 100, 100, 100], env!.params); // число: качество 100 % ❓
      return s;
    },
  },
];
