// Этап 50, реализатор К, хвост прохода мутациями (out/mutations.md, S07): порядок чётных соседей волны FUN_081529f0
// (ReplaceToSmallMap при выходе, combat/enter.ts smallMapSearch) — 6, 4, 2, 0. Волна — стек по уровням: первая годная клетка
// зависит от порядка, в котором один родитель кладёт чётных соседей одного уровня. Различающее поле: родитель q в рамке, но
// негоден (все 9 клеток людей у центра заняты), нечётные соседи — скала, у q годятся два чётных соседа — 0 (вверх) и 4 (вниз);
// снимается последний положенный: 0 при порядке 6, 4, 2, 0 и 4 при 0, 2, 4, 6 📖.
import { describe, expect, it } from 'vitest';
import { gridFor, manToMapCell, replaceToSmallMap, step } from '../src/combat/index.ts';
import { field, put, ROCK, setCell } from './lib/move.ts';

describe('этап 50 (К), S07: волна ReplaceToSmallMap — чётные соседи в порядке 6, 4, 2, 0 (FUN_081529f0)', () => {
  it('у негодного родителя годны чётные соседи 0 и 4 — человек встаёт в соседа 0 (положен последним — снят первым)', () => {
    const f = field(60, 120); // число: клеток карты; рамка [20, 40) × [40, 80)
    const at = (X: number, Y: number) => ({ x: X * 3 + (~Y & 1), y: Y * 3 }); // число: центр клетки карты в клетках людей
    const st = { x: 19, y: 60 }, q = step(st.x, st.y, 2); // число: старт вне рамки (x = 19), q — сосед 2 (x = 20, в рамке)
    expect(q).toEqual({ x: 20, y: 60 }); // число: клетка карты
    const rock = (c: { x: number; y: number }) => setCell(f, c.x, c.y, ROCK);
    for (const d of [1, 3, 5, 7, 0, 4, 6]) rock(step(st.x, st.y, d)); // число: у старта открыт только сосед 2 (q)
    for (const d of [1, 3, 5, 7, 2]) rock(step(q.x, q.y, d)); // число: у q открыты чётные 0, 4 (и 6 — старт)
    const c = at(q.x, q.y);
    for (let d = -1; d < 8; d++) { const n = d < 0 ? c : step(c.x, c.y, d); put(f, 'Swordsman', n.x, n.y, 1); } // число: центр q и 8 соседей заняты
    const s0 = at(st.x, st.y), m = put(f, 'Swordsman', s0.x, s0.y);
    replaceToSmallMap(gridFor(f.s, f.province, f.world.terrain)!, m, null);
    expect(manToMapCell(m.x, m.y)).toEqual(step(q.x, q.y, 0)); // число: сосед 0 (при порядке 0, 2, 4, 6 — сосед 4)
    expect(step(q.x, q.y, 0)).not.toEqual(step(q.x, q.y, 4));
  });
});
