// Этап 105, замечание 71: ушедший из отряда не остаётся в сетках строя командира (окно строя, клавиша t). Причина — Man_CloneAsCaste
// 0x81bed40 порта не делал из смерти старого человека (Man_Die → FUN_080974d0) выход из отряда FUN_080a7870 📖: клетки сеток с его
// номером не обнулялись, а номер — уже нового командира. Запись эталона — tests/commander-105-71-oracle.test.ts.
import { describe, expect, it } from 'vitest';
import { CASTES, clearPlaces, dieOffMap, freePromotedCells, loadGame, readSave, saveGame, type Man } from '../src/core/index.ts';
import { gridFor, groupOf, moveCtx } from '../src/combat/index.ts';
import { cloneAsCaste as teach } from '../src/economy/men.ts';
import { teamOpen, teamViewOf } from '../src/app/teamhandler.ts';
import { ctxOf } from './lib/economy.ts';
import { field, frame, put, type Field } from './lib/move.ts';

const C = (n: string) => CASTES.indexOf(n);
const GHOST = 10; // число: doing — призрак
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province]!;
const list = (f: Field) => prov(f).men[0]!;
/** Клетки 4 сеток командира с номером человека. */
const cells = (L: Man, i: number) => L.grids!.cells.flatMap(c => c.filter(v => v === i));
const order = (f: Field, m: Man, o: 'promote' | 'demote') =>
  frame(f, [{ type: 'menOrder', tribe: 0, province: f.province, men: [m.index], order: o, code: o === 'promote' ? 0x23 : 0x24 }]); // число: труба
function squad() {
  const f = field();
  const L = put(f, 'Comm1', 60, 60), a = put(f, 'Archer', 62, 60), b = put(f, 'Archer', 60, 62), c = put(f, 'Swordsman', 64, 60);
  frame(f, [{ type: 'menGroup', tribe: 0, province: f.province, men: [L.index, a.index, b.index, c.index], group: true }]);
  for (const m of [a, b, c]) expect(cells(L, m.index).length).toBe(4); // число: по клетке в каждой сетке
  return { f, L, a, b, c };
}

describe('замечание 71: повышенный боец уходит из отряда целиком', () => {
  it('«повысить» лучника отряда: его нет в составе, в 4 сетках и в окне строя командира; остальные на местах; призрак — в конце одиночек', () => {
    const { f, L, a, b, c } = squad();
    order(f, a, 'promote');
    expect(a.caste).toBe(C('Comm1'));
    const g = list(f).groups.find(x => x.leader === L)!;
    expect(new Set(g.members)).toEqual(new Set([b, c]));
    expect(cells(L, a.index)).toEqual([]);
    for (const m of [b, c]) expect(cells(L, m.index).length).toBe(4); // число: сетки
    const ghost = list(f).singles.at(-1)!;
    expect({ caste: ghost.caste, doing: ghost.doing }).toEqual({ caste: C('Archer'), doing: GHOST });
    expect(cells(L, ghost.index)).toEqual([]);
    const v = teamViewOf(f.s, f.province, 0, teamOpen(prov(f), [L.index]));
    expect(new Set(v.grid.filter(m => m))).toEqual(new Set([L, b, c]));
    const own = teamViewOf(f.s, f.province, 0, teamOpen(prov(f), [a.index])); // окно нового командира: он один, в середине
    expect(own.grid.map((m, k) => (m ? [k, m.index] : null)).filter(x => x)).toEqual([[5 + 5 * 11, a.index]]); // число: (5, 5) из 11
    expect(own.inferiors).toBe(0);
  });
  it('«понизить» командира с отрядом: подчинённые — одиночки без процентов командира (FUN_080974d0)', () => {
    const { f, L, a, b, c } = squad();
    order(f, a, 'promote'); // у Comm1 из лучника понижение — лучник
    frame(f, [{ type: 'menGroup', tribe: 0, province: f.province, men: [a.index, b.index, c.index], group: true }]);
    expect(cells(L, b.index)).toEqual([]);
    const st = b.max[1]!;
    order(f, a, 'demote');
    expect(a.caste).toBe(C('Archer'));
    for (const m of [a, b, c]) expect(list(f).singles).toContain(m);
    expect(list(f).groups.every(g => g.members.length === 0)).toBe(true);
    expect(b.max[1]!).toBeLessThan(st);
  });
});

describe('замечание 71: прочие пути выхода из отряда', () => {
  it('смерть вне карты (dieOffMap) и обучение (cloneAsCaste экономики) освобождают клетки', () => {
    const { f, L, a, b } = squad();
    dieOffMap(prov(f), a);
    expect(cells(L, a.index)).toEqual([]);
    const i = b.index;
    expect(teach(f.s, prov(f), b, C('Swordsman'), ctxOf(f.s, f.params))).not.toBeNull();
    expect(cells(L, i)).toEqual([]);
  });
  it('clearPlaces: у не ведущего строй и без сеток — ничего', () => {
    const { f, L, a } = squad();
    L.formationLeading = 0;
    clearPlaces(L, a);
    expect(cells(L, a.index).length).toBe(4); // число: сетки
    L.grids = null;
    expect(() => clearPlaces(L, a)).not.toThrow();
    expect(groupOf(moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} }), L)).not.toBeNull();
  });
  it('сохранение порта до этапа 105: клетки с чужим командиром освобождаются при загрузке, прочие и сетки призраков — как были', () => {
    const { f, L, a, b } = squad();
    order(f, a, 'promote');
    const at = L.grids!.cells[0]!.indexOf(0);
    L.grids!.cells[0]![at] = a.index; // испорчено
    const bytes = saveGame(f.s);
    const load = (s: ReturnType<typeof readSave>) => s.game.realm.provinces.items[f.province]!.men[0]!.groups.find(g => g.leader.index === L.index)!.leader;
    expect(cells(load(readSave(bytes)), a.index).length).toBe(1);
    const got = load(loadGame(bytes).save);
    expect(cells(got, a.index)).toEqual([]);
    expect(cells(got, b.index).length).toBe(4); // число: сетки
    expect(cells(got, L.index)).toEqual(cells(L, L.index));
    const raw = readSave(bytes);
    load(raw).doing = GHOST;
    expect(cells(load(freePromotedCells(raw)), a.index).length).toBe(1);
  });
});
