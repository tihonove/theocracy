// Этап 15 (кусок Б): «Monthly» провинции — сумма дробных RatePerPeriod зданий (Province_RatePerPeriod 0x81d6a10, cProdBuilding /
// cMineBuilding / cJewelryBuilding::vslot23), целая часть — на панели; «Storage capacity» — только готовые склады.
// Источник: stages/4-balance/out/balance/production.md §1 («Что показывает панель здания»), декомпиляция FUN_081d6a10 (сумма
// double), FUN_08085480 / FUN_080e7e20 (fistp с RC=11 — отсечение). Числа ✅ — кадры Province Info этапа 7 и склада этапа 14
// (tests/economy-panels-frames.test.ts).
import { describe, expect, it } from 'vitest';
import { storage } from '../src/core/index.ts';
import {
  assignWorkers, buildingRate, C, hoursToTicks, jewelryMonthlyProduction, jewelryMonthlyRate, mineMonthlyProduction, mineMonthlyRate,
  monthlyOf, monthlyProduction, monthlyRate, newBuilding, provinceRate, provinceRateExact, R, recount,
} from '../src/economy/index.ts';
import { first, hall, selap, start, typeId } from './lib/economy.ts';

const P = selap();
const h = hoursToTicks;

describe('дробная выработка зданий (vslot23) — целая часть = Monthly Production панели', () => {
  it('добывающее: 8 рабов лесопилки — 480·8/1080 = 3,56 (целая часть 3) ✅ e7-work', () => {
    expect(monthlyRate(h(P.SLAVE_WOOD_HOURS), h(P.SLAVE_WOOD_HOURS), 8, 0)).toBeCloseTo(3.5556, 3);
    expect(Math.trunc(monthlyRate(h(1080), h(360), 8, 0))).toBe(monthlyProduction(h(1080), h(360), 8, 0));
    expect(monthlyRate(h(1080), h(360), 0, 2)).toBe(0); // без рабов — 0 (0x81ba5f8)
  });
  it('шахта: не больше остатка месторождения', () => {
    expect(mineMonthlyRate(h(1080), h(360), 8, 0, 2)).toBe(2);
    expect(mineMonthlyRate(h(1080), h(360), 8, 0, 0)).toBe(0);
    expect(Math.trunc(mineMonthlyRate(h(1080), h(360), 8, 0, 9000))).toBe(mineMonthlyProduction(h(1080), h(360), 8, 0, 9000));
  });
  it('ювелирка: 0,5 + выход·период/T — целая часть = jewelryMonthlyProduction (production.md «Что проверить» 4: 5)', () => {
    expect(Math.trunc(jewelryMonthlyRate(h(2160), h(720), 1, 1, 6))).toBe(5);
    expect(Math.trunc(jewelryMonthlyRate(h(2160), h(720), 1, 1, 6))).toBe(jewelryMonthlyProduction(h(2160), h(720), 1, 1, 6));
    expect(jewelryMonthlyRate(h(2160), h(720), 0, 1, 6)).toBe(0);
  });
});

describe('Province_RatePerPeriod: сумма дробных, затем целая часть', () => {
  it('две лесопилки по 8 рабов: 3 + 3 по зданиям, но «7» в провинции (3,56 + 3,56) ✅ кадр e7-build t3', () => {
    const s = start(), p = hall(s);
    const huts = p.buildings.filter(b => b.type === typeId('Hut') && b.tribe === 0).slice(0, 2);
    expect(huts.length).toBe(2);
    for (const b of p.buildings) if (b.tribe === 0) for (let c = 0; c < b.assignedMen.length; c++) if (b.assignedMen[c]) assignWorkers(p, b, c, 0, P);
    for (const b of huts) assignWorkers(p, b, C.Slave, 8, P);
    for (const b of huts) expect(monthlyOf(b, P)).toBe(3);
    expect(provinceRateExact(p, R.wood, P)).toBeCloseTo(2 * 480 * 8 / P.SLAVE_WOOD_HOURS, 6);
    expect(provinceRate(p, R.wood, P)).toBe(7);
  });
  it('ювелирка в сумме — её собственный RatePerPeriod (рецепт по запасам провинции), не формула добывающего', () => {
    const s = start(), p = hall(s);
    const j = newBuilding(s, typeId('Goldsmith1'), 0, 1, 1, P)!;
    j.underConstruction = 0; j.stage = 2; j.needLeft.fill(0);
    p.buildings.push(j);
    j.assignedMen[C.Slave] = 5; j.assignedMen[C.Kezmuves] = 1;
    const L = recount(s.save.game, p, P);
    L.total[R.gold] = 50; L.total[R.jade] = 50;
    expect(provinceRateExact(p, R.jewel, P, L)).toBe(buildingRate(j, P, L));
    expect(provinceRate(p, R.jewel, P, L)).toBe(Math.trunc(buildingRate(j, P, L)));
    expect(provinceRate(p, R.jewel, P, L)).toBe(11); // ✅ кадр e7-jewel info-t1: 1 ювелир + 5 рабов, золото и нефрит по 50
  });
  it('стройка и снесённое не в счёт', () => {
    const s = start(), p = hall(s), hut = first(p, 'Hut');
    assignWorkers(p, hut, C.Slave, 8, P);
    const before = provinceRateExact(p, R.wood, P);
    hut.underConstruction = 1;
    expect(provinceRateExact(p, R.wood, P)).toBeCloseTo(before - buildingRate(hut, P), 9);
  });
});

describe('«Storage capacity» (core storage): только готовые склады ✅ кадры e7-build, e7-demolish', () => {
  it('склад в стройке не добавляет вместимость', () => {
    const s = start(), p = hall(s), before = storage(p);
    const b = newBuilding(s, typeId('Store1'), 0, 1, 1, P)!;
    p.buildings.push(b);
    expect(b.underConstruction).toBeTruthy();
    expect(storage(p)).toEqual(before);
    b.underConstruction = 0; b.stage = 2; b.needLeft.fill(0);
    expect(storage(p).total).toBe(before.total + b.capacity);
  });
});
