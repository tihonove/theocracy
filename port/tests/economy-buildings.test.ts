// Таблица зданий экономики (buildings.ts) против таблицы «Цена и вместимость всех 58 типов» construction.md
// (stages/4-balance/out/balance/construction.md — числа этапа 4 из params.tsv, столбцы сроков — формула «Finish in»).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BUILDING_TYPES } from '../src/core/index.ts';
import {
  buildUnitTicks, buildHours, canDemolish, capacityOf, consumes, costOf, finishInDays, learnTimeOf, masterCasteOf, producedOf,
  produces, roomOf, sizeOf, specOf, typeOf, TICKS_PER_DAY, C, R,
} from '../src/economy/index.ts';
import { first, hall, selap, start } from './lib/economy.ts';

const P = selap();
const doc = readFileSync(resolve(import.meta.dirname, '../../stages/4-balance/out/balance/construction.md'), 'utf8');
const num = (c: string): number | null => { const m = /^\(?(\d+)/.exec(c.trim()); return m ? Number(m[1]) : null; };
const rows = doc.split('\n').filter(l => /^\| \d+ \| /.test(l)).map(l => l.split('|').slice(1, -1).map(x => x.trim()));

const CTOR_ROOM: Record<string, number> = { Tent: 500, RoadStone_N: 50000, RoadStone_S: 50000, RoadStone_W: 50000, RoadStone_E: 50000 }; // число: литералы конструкторов (0x827af40, cBld_RoadStone)
describe('construction.md: цена, места, вместимость, сроки всех типов', () => {
  it('в таблице все строки типов', () => { expect(rows.length).toBeGreaterThan(50); });
  for (const r of rows) {
    const type = Number(r[0]);
    if (!/^\d+$/.test(r[0])) continue; // «47–50» — хижины, ниже отдельно
    it(`${type} ${BUILDING_TYPES[type]}`, () => {
      const cost = costOf(type, P);
      expect(cost[R.wood], 'дерево').toBe(num(r[2]) ?? 0);
      expect(cost[R.stone], 'камень').toBe(num(r[3]) ?? 0);
      expect(cost[R.jewel], 'драгоценности').toBe(num(r[4]) ?? 0);
      // этап 39 (В): у Tent и RoadStone_* мест нет в selap («—» в таблице) — литералы конструкторов cBld_Tent 500, cBld_RoadStone 50000
      expect(roomOf(type, P), 'мест').toBe(CTOR_ROOM[BUILDING_TYPES[type]] ?? num(r[5]) ?? 0);
      const cap = /не читается/.test(r[6]) ? 0 : num(r[6]) ?? 0;
      expect(capacityOf(type, P), 'склад').toBe(cap);
      if (!/^\(/.test(r[7]) && num(r[7]) !== null) expect(finishInDays(cost, cost, 8, 0, P), '8 рабов').toBe(num(r[7])); // число: 8 рабов — столбец таблицы
      if (num(r[8]) !== null) {
        let d = 0;
        for (let k = 0; k < R.count; k++) { const h = buildHours(k, P); if (h) d += Math.trunc(buildUnitTicks(h.slave, h.builder, 0, 1) * cost[k] / TICKS_PER_DAY); }
        expect(d, '1 строитель').toBe(num(r[8]));
      }
    });
  }
  it('хижины Mhut1–4: мест 10/5/10/5, не строятся', () => {
    expect(['Mhut1', 'Mhut2', 'Mhut3', 'Mhut4'].map(n => roomOf(typeOf(n), P))).toEqual([10, 5, 10, 5]);
    expect(sizeOf(typeOf('Mhut1'))).toBeNull();
  });
});

describe('классы и свойства (production.md, education.md, repair.md)', () => {
  it('добывающие: ресурс и мастер (ProdBuilding_SetProduction)', () => {
    const s = start(), p = hall(s);
    expect([producedOf(first(p, 'Hut')), masterCasteOf(first(p, 'Hut'))]).toEqual([R.wood, C.Woodc]);
    expect([producedOf(first(p, 'Farm1')), masterCasteOf(first(p, 'Farm1'))]).toEqual([R.corn, C.Farmer]);
    expect([producedOf(first(p, 'Quarry')), masterCasteOf(first(p, 'Quarry'))]).toEqual([R.stone, C.Miner]);
    expect([producedOf(first(p, 'Store1')), masterCasteOf(first(p, 'Store1'))]).toEqual([R.none, C.none]);
    expect(produces(first(p, 'Boathouse'), R.meat)).toBe(true);
  });
  it('потребляют: ювелирка — золото и нефрит, Hall of Wonders — дерево (vslot18)', () => {
    const b = (t: string) => ({ type: typeOf(t) }) as never;
    expect([consumes(b('Goldsmith1'), R.gold), consumes(b('Goldsmith1'), R.jade), consumes(b('Goldsmith1'), R.wood)]).toEqual([true, true, false]);
    expect(consumes(b('Armourer'), R.wood)).toBe(true);
    expect(consumes(b('Hut'), R.wood)).toBe(false);
  });
  it('сроки обучения (education.md): ювелир 145/160/110, мечник 120, торговец 240, жрец Звёзд малой пирамиды — PAP5', () => {
    const d = (t: string, c: number) => learnTimeOf(typeOf(t), c, P, 1);
    expect([d('School1', C.Kezmuves), d('School2', C.Kezmuves), d('School3', C.Kezmuves)]).toEqual([145, 160, 110]);
    expect([d('Barrack1', C.Swordsman), d('Barracka1', C.Spearman), d('Bossbld', C.Trader), d('Bossbld', C.Spy)]).toEqual([120, 45, 240, 200]);
    expect([d('Pyrame1', C.JudasPriest3), d('Pyrama2', C.JudasPriest5), d('Lamal', C.LamaDriver), d('School1', C.Swordsman)]).toEqual([450, 320, 120, 0]);
  });
  it('снос: у шахт, Tent, RoadStone, Monsta, Oracle, Ring, Mhut, Vampire кнопки нет (repair.md)', () => {
    const can = (t: string) => canDemolish({ type: typeOf(t) } as never);
    expect(['Quarry', 'GoldMine', 'Tent', 'RoadStone_N', 'Oracle', 'Mhut3', 'Vampire'].map(can)).toEqual(Array(7).fill(false)); // число: 7 типов
    expect(['Hut', 'Store1', 'Bossbld', 'Scroll', 'Blacksmith'].map(can)).toEqual(Array(5).fill(true)); // число: 5 типов
  });
  it('specOf: неизвестный тип — ошибка', () => { expect(() => specOf(BUILDING_TYPES.length)).toThrow(); });
});
