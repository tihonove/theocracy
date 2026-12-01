// Этап 50, реализатор М (stages/50-province-enter-2/out/mutations.md): швы мест этапа 39 передают модулю экономики ту
// провинцию, где стоит постройка. У настоящей экономики AddMan (economy/index.ts enterAddMan) провинцию не смотрит, поэтому
// подмена провинции в связке (combat/enter.ts, combat/frame.ts, core/step.ts) у неё не видна — шов проверяется шпионом:
// EconomyModule.addMan / takeWorker — из настоящей экономики, но с записью аргумента `province`.
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, type Building, type EconomyModule } from '../src/core/index.ts';
import { enterBuilding, gridFor, liveOf, manAt, manDie, MODE, moveCtx } from '../src/combat/index.ts';
import { ctxOf } from './lib/economy.ts';
import { field, frame, put, setCell, BLD, withEconomy, type Field } from './lib/move.ts';

const T = (n: string) => BUILDING_TYPES.indexOf(n);
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];
const BIG_W = 120, BIG_H = 160; // число: клеток карты — больше рамки «малой карты»
const MX = 150, MY = 200; // число: клетка людей мечников (внутри рамки)
function building(f: Field, index: number, type: number, x: number, y: number): Building {
  const b = { type, index, tribe: 0, x, y, w: 1, h: 1, stage: 2, unkC: 0, unk19: 0, stock: [0, 0, 0, 0, 0, 0, 0], needLeft: [0, 0, 0, 0, 0, 0, 0],
    assignedMen: new Array(42).fill(0), capacity: 0, constructTicksLeft: 0, constructResource: 7, menInside: 0, workers: [], underConstruction: 0, unkB9: 0 } as unknown as Building; // число: поля постройки
  prov(f).buildings.push(b);
  setCell(f, x, y, BLD);
  return b;
}
/** Экономика с шпионом на addMan: провинции вызовов. */
function spy(f: Field): number[] {
  const seen: number[] = [];
  const eco = f.mods.economy as EconomyModule;
  f.mods = { ...f.mods, economy: { ...eco, addMan: (s, p, b, m, ctx) => { seen.push(p); return eco.addMan!(s, p, b, m, ctx); } } };
  return seen;
}

describe('этап 50 (М): шов AddMan получает провинцию постройки', () => {
  it('вход в кадре (TryStep → vslot35 → vslot7: combat/frame.ts → core/step.ts)', () => {
    const f = withEconomy(field(BIG_W, BIG_H));
    expect(f.province).not.toBe(0); // иначе подмена на 0 не видна
    const seen = spy(f);
    const hut = building(f, 900, T('Hut'), 48, 64); // число: клетка карты хижины рядом с мечниками
    const men = Array.from({ length: 3 }, (_, k) => put(f, 'Woodc', MX + 2 * k, MY)); // число: трое
    for (const m of men) m.workBuilding = hut.index; // этап 50 (К): свои для хижины остаются (мечники — выходят, FUN_081b4140)
    frame(f, [{ type: 'manToBuilding', tribe: 0, province: f.province, men: men.map(m => m.index), building: hut.index }]);
    for (let i = 0; i < 600 && men.some(m => m.building === 0 && liveOf(m).rt.mode === MODE.toBuilding); i++) frame(f); // число: предел кадров
    expect(men.every(m => m.building === hut.index)).toBe(true);
    expect(seen.length).toBe(3); // число: трое вошли
    expect(new Set(seen)).toEqual(new Set([f.province]));
  });
  it('вход при выходе из провинции (ChangeToEmuMode → vslot35: combat/enter.ts → core/step.ts)', () => {
    const f = withEconomy(field(BIG_W, BIG_H));
    const seen = spy(f);
    const hut = building(f, 900, T('Hut'), 40, 60);
    const men = Array.from({ length: 3 }, (_, k) => put(f, 'Swordsman', MX + 2 * k, MY)); // число: трое
    frame(f, [{ type: 'manToBuilding', tribe: 0, province: f.province, men: men.map(m => m.index), building: hut.index }]);
    frame(f);
    expect(seen).toEqual([]); // ещё идут
    frame(f, [{ type: 'leaveProvince' }]);
    expect(men.every(m => m.building === hut.index)).toBe(true);
    expect(seen).toEqual([f.province, f.province, f.province]);
  });
});

describe('этап 50 (М): cProvince::vslot35 в кадре — отказ AddMan до снятия с матрицы (0x81d2b70: vslot 0x24, затем 0xc4)', () => {
  it('мест нет — человек остаётся на матрице людей и вне постройки; есть — снят и внутри', () => {
    for (const ok of [false, true]) {
      const f = withEconomy(field(BIG_W, BIG_H));
      const hut = building(f, 900, T('Hut'), 40, 60);
      const m = put(f, 'Swordsman', MX, MY);
      const c = moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never);
      c.addMan = () => ok;
      expect(manAt(c.g, MX, MY)).toBe(m);
      expect(enterBuilding(c, m, hut)).toBe(ok);
      expect([manAt(c.g, MX, MY) === m, m.building]).toEqual([!ok, ok ? hut.index : 0]);
    }
  });
});

describe('этап 50 (М): ChangeToEmuMode mode 3 — событие подбора', () => {
  it('itemPicked: man — подобравший, obj — cMitemObj, item — тип предмета', () => {
    const f = field(BIG_W, BIG_H);
    const owner = put(f, 'Slave', 130, 190, 0); // число: клетка предмета (в рамке)
    owner.items = [{ type: 15, flag: 0, handle: 1 }]; // число: Axe of Nature
    owner.cur[0] = 0;
    const g = gridFor(f.s, f.province, f.world.terrain)!;
    manDie(moveCtx(f.s, f.province, g, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never), owner);
    const o = prov(f).men[9].singles.find(x => x.caste === 5 && x.mitem?.item?.type === 15)!; // число: cMitemObj, тип
    const sw = put(f, 'Swordsman', MX, MY);
    frame(f, [{ type: 'manPickUp', tribe: 0, province: f.province, men: [sw.index], item: o.index }]);
    frame(f);
    frame(f, [{ type: 'leaveProvince' }]);
    const ev = f.events.filter(e => e.type === 'itemPicked');
    expect(ev).toEqual([{ type: 'itemPicked', province: f.province, man: sw.index, item: 15, obj: o.index }]); // число: тип предмета
  });
});
