// Этап 48, замечание 25: юнит-тесты правки — свободное место ламы (cMan_Lama::vslot5), картинка груза (cMan_Lama::vslot3),
// сдача груза ламой в постройке (cMan_Lama::vslot52 0x8240240, Man_DropResource 0x80aaee0). Разбор —
// stages/48-feedback-10/out/research-25.md; сценарии против эталона — tests/feedback-48-oracle.test.ts.
import { describe, expect, it } from 'vitest';
import { cargoShape, type Building, type Man } from '../src/core/index.ts';
import { costOf } from '../src/economy/buildings.ts';
import { dropResource, lamaUnload } from '../src/economy/cargo.ts';
import { R } from '../src/economy/ids.ts';
import { freeLoadOf } from '../src/realm/castes.ts';
import { consoleMan, first, hall, selap, start } from './lib/economy.ts';

const LAMA = 'Lama';
function setup(bld: string): { m: Man; b: Building } {
  const s = start(), p = hall(s);
  const m = consoleMan(s, p, LAMA);
  m.cargo = [0, 0, 0, 0, 0, 0, 0];
  const b = first(p, bld);
  m.building = b.index;
  return { m, b };
}

describe('этап 48: груз ламы', () => {
  it('свободное место ламы = LAMA_LOAD − Σ груза; у прочих 0 (cMan_Lama::vslot5 0x8240d00, cMan::vslot5) 📖 ✅', () => {
    const { m } = setup('Store1');
    const p = selap();
    expect(freeLoadOf(m, p)).toBe(p.LAMA_LOAD);
    m.cargo[2] = 5; m.cargo[3] = 7;
    expect(freeLoadOf(m, p)).toBe(p.LAMA_LOAD - 12);
    expect(freeLoadOf({ ...m, casteField: 25 }, p)).toBe(0); // число: раб
  });

  it('картинка груза: 1 — есть груз, 0 — пусто; не лама — не трогаем (cMan_Lama::vslot3) 📖 ✅', () => {
    const { m } = setup('Store1');
    m.cargo[0] = 1; cargoShape(m); expect(m.unkB1).toBe(1);
    m.cargo[0] = 0; cargoShape(m); expect(m.unkB1).toBe(0);
    const o = { ...m, caste: 25, unkB1: 9, cargo: [1, 0, 0, 0, 0, 0, 0] }; // число: раб
    cargoShape(o); expect(o.unkB1).toBe(9);
  });

  it('лама в складе сдаёт весь груз (vslot40 — склад) 📖 ✅ запись store', () => {
    const { m, b } = setup('Store1');
    m.cargo = [3, 4, 5, 6, 0, 0, 0]; m.unkB1 = 1;
    const before = b.stock.slice();
    lamaUnload(m, b, selap());
    expect(m.cargo).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(m.unkB1).toBe(0);
    expect(b.stock.slice(0, 4)).toEqual([before[0] + 3, before[1] + 4, before[2] + 5, before[3] + 6]);
  });

  it('Man_DropResource: не больше места постройки (предел − Σ stock[0…5]) 📖', () => {
    const { m, b } = setup('Store1');
    const used = b.stock.slice(0, 6).reduce((a, x) => a + x, 0);
    b.stock[0] += b.capacity - used - 2; // осталось 2 места
    m.cargo[0] = 5;
    expect(dropResource(m, b, 0, 5, selap())).toBe(2);
    expect(m.cargo[0]).toBe(3);
    expect(dropResource(m, b, 0, 5, selap())).toBe(0);
  });

  it('снесённая постройка и постройка без нужды в ресурсе — груз остаётся 📖', () => {
    const { m, b } = setup('Store1');
    m.cargo[2] = 10; b.unkB9 = 1;
    lamaUnload(m, b, selap());
    expect(m.cargo[2]).toBe(10);
    const { m: m2, b: b2 } = setup('Barrack1');
    m2.cargo[2] = 10;
    lamaUnload(m2, b2, selap());
    expect(m2.cargo[2]).toBe(10);
  });

  it('стройка: needLeft = min(cost, needLeft); дерево и камень — сколько недостаёт (needLeft − stock), прочее не сдаётся 📖', () => {
    const { m, b } = setup('Hut');
    const p = selap(), cost = costOf(b.type, p);
    b.underConstruction = 1;
    b.stock = [0, 0, 0, 0, 0, 0, 0];
    b.needLeft = cost.map(x => x + 100); // больше стоимости — урезается до cost
    b.stock[R.wood] = Math.max(0, cost[R.wood] - 3);
    m.cargo = [5, 0, 20, 20, 0, 0, 0];
    lamaUnload(m, b, p);
    expect(b.needLeft).toEqual(cost);
    expect(m.cargo[0]).toBe(5);
    expect(m.cargo[R.wood]).toBe(20 - Math.min(3, cost[R.wood]));
    expect(m.cargo[R.stone]).toBe(20 - Math.min(20, cost[R.stone]));
    expect(b.stock[R.wood]).toBe(cost[R.wood]);
  });
});
