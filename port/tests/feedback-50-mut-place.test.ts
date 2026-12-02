// Этап 50, реализатор М (stages/50-province-enter-2/out/mutations.md): порядок статической инициализации списков мест выхода
// по именам, а не только по длинам. Серии вызовов RandomServer до Load у эталона (work/39-province-enter/a/s3/rnd.jsonl, at[2] —
// конструктор cBldReg_<тип>, вызвавший FUN_081b0060) → имя по readable (функция пишет vtable_cBldReg_<тип> / файл
// cBldReg_<тип>.c): stages/50-province-enter-2/src/static_init_order.py. Ряд длин у feedback-39a не различает списки одной
// длины (Mhut4…Mhut1 по 16, Pyramb2/Pyramb1 по 64, …) — их порядок держит этот тест.
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, type GameState } from '../src/core/index.ts';
import { initialLeaveOrders, LEAVE_STATIC_INIT, leaveOrder, leavePositions } from '../src/economy/index.ts';

/** [конструктор, длина серии ГСЧ, тип] — вывод static_init_order.py ✅ a/s3/rnd.jsonl + readable. */
const SERIES: readonly [string, number, string][] = [ // число: адреса и длины — запись эталона
  ['FUN_08296270', 28, 'Ring'], ['FUN_08295bb0', 40, 'Oracle'], ['FUN_08295720', 88, 'Vampire'], ['FUN_082953f0', 16, 'Mhut4'],
  ['FUN_082950c0', 16, 'Mhut3'], ['FUN_08294d90', 16, 'Mhut2'], ['FUN_08294a60', 16, 'Mhut1'], ['FUN_08294720', 46, 'Scroll'],
  ['FUN_08294350', 52, 'Monsta'], ['FUN_08293c40', 100, 'Pyrame2'], ['FUN_08293480', 76, 'Pyrame1'], ['FUN_08292cb0', 64, 'Pyramd1'],
  ['FUN_08292480', 88, 'Pyramd2'], ['FUN_08291ca0', 76, 'Pyramc1'], ['FUN_08291450', 106, 'Pyramc2'], ['FUN_0828fd20', 76, 'Bossbld'],
  ['FUN_0828f470', 64, 'Pyramb2'], ['FUN_0828ecf0', 64, 'Pyramb1'], ['FUN_0828e4e0', 88, 'Pyrama2'], ['FUN_0828dd70', 76, 'Store3'],
  ['FUN_0828d700', 64, 'Store2'], ['FUN_0828cf70', 46, 'Barracka2'], ['FUN_0828c750', 52, 'Barracka1'], ['FUN_0828c020', 64, 'Barrackb3'],
  ['FUN_0828b920', 40, 'Barrackb1'], ['FUN_0828b270', 58, 'Schoolb3'], ['FUN_0828abc0', 40, 'Schoolb2'], ['FUN_0828a570', 34, 'Schoolb1'],
  ['FUN_08289e70', 52, 'School3'], ['FUN_08289780', 40, 'School2'], ['FUN_08289140', 46, 'Farm3'], ['FUN_08288aa0', 58, 'Farm2'],
  ['FUN_082883c0', 52, 'Barrackb2'], ['FUN_08287d30', 34, 'School1'], ['FUN_082876b0', 28, 'Mstore'], ['FUN_08286b60', 28, 'Hut'],
  ['FUN_08285eb0', 64, 'GoldMine'], ['FUN_08285150', 52, 'JadeMine'], ['FUN_08284760', 64, 'PyramidA1'], ['FUN_08283fb0', 34, 'Lamal'],
  ['FUN_082835d0', 46, 'Hosp3'], ['FUN_08282fb0', 34, 'Hosp2'], ['FUN_082829a0', 28, 'Hosp1'], ['FUN_082822c0', 34, 'Barrack1'],
  ['FUN_08281a40', 28, 'Jaguarlair'], ['FUN_08280ea0', 28, 'Ranch'], ['FUN_08280070', 34, 'Boathouse'], ['FUN_0827f5f0', 46, 'Armourer'],
  ['FUN_0827e5a0', 34, 'Blacksmith'], ['FUN_0827dfd0', 28, 'Goldsmith1'], ['FUN_0827d2e0', 64, 'Quarry'], ['FUN_0827c850', 16, 'RoadStone_E'],
  ['FUN_0827b8b0', 28, 'Tent'], ['FUN_0827ad50', 34, 'Store1'], ['FUN_0827a670', 46, 'Farm1'],
];

describe('этап 50 (М): LEAVE_STATIC_INIT — порядок конструкторов cBldReg_* по эталону и readable', () => {
  it('имена по порядку = серии ГСЧ эталона до Load (в т. ч. списки одной длины: Mhut4…Mhut1, Pyramb2/Pyramb1)', () => {
    expect([...LEAVE_STATIC_INIT]).toEqual(SERIES.map(s => s[2]));
  });
  it('длина серии = мест выхода типа', () => {
    for (const [, n, name] of SERIES) expect([name, leavePositions(BUILDING_TYPES.indexOf(name)).length]).toEqual([name, n]);
  });
});

describe('этап 50 (М): дорожные камни — один список cBld_RoadStone (cBldReg_RoadStone_E), начальный — после статической инициализации', () => {
  it('у RoadStone_N, S, W, E начальный порядок — перемешанный список RoadStone_E (не 0, 1, 2, …)', () => {
    const e = [...initialLeaveOrders().get(BUILDING_TYPES.indexOf('RoadStone_E'))!];
    expect(e).not.toEqual(e.map((_, i) => i));
    for (const n of ['RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E']) {
      const s = {} as GameState; // свежая партия: живых списков ещё нет
      expect([n, leaveOrder(s, BUILDING_TYPES.indexOf(n))]).toEqual([n, e]);
    }
  });
});
