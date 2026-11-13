// Критерий 7 этапа 7: все 42 проверки stages/4-balance/out/verified.md (сверены этапом 4 в эталоне, прогон full2)
// воспроизводятся функциями порта на новой партии Prophecy с теми же числами; прогон B — подмена ключей selap.txt через
// модуль параметров. Строка таблицы = идентификатор verified.md. Не аспект экономики (I1, BI1 — предметы; K1 — бой) — todo.
import { describe, expect, it } from 'vitest';
import { addDays, provinceStock, SELAP_PATH, storage, type GameState, type Params } from '../src/core/index.ts';
import { gameFile } from './lib/data.ts';
import {
  assignWorkers, buyGovernor, countAdults, birthsPerYear, createMan, daysLeft, finishInOf, hospitalLevel, limitOf, monthlyOf,
  newBuilding, provincesPass, recount, refreshCapacity, setEducatedType, storageOf, C, R,
} from '../src/economy/index.ts';
import { consoleMan, ctxOf, first, fromPatchedSelap, hall, hallIndex, patchedSelap, selap, start, typeId } from './lib/economy.ts';

/** Сутки Realm для экономики: дата +1, проход провинций (как step.ts после суток). */
function days(s: GameState, n: number, params: Params, until?: () => boolean): number {
  const ctx = ctxOf(s, params);
  for (let i = 1; i <= n; i++) {
    s.save.game.realm.day = addDays(s.save.game.realm.day, 1);
    provincesPass(s, ctx);
    if (until?.()) return i;
  }
  return n;
}

/** Лесопилка из init.dat с n рабами (стрелки панели). */
function hut(s: GameState, slaves: number, params: Params) {
  const p = hall(s), b = first(p, 'Hut');
  assignWorkers(p, b, C.Slave, slaves, params);
  return { p, b };
}

/** Новый фундамент типа в провинции игрока. */
function found(s: GameState, name: string, params: Params) {
  const p = hall(s);
  const b = newBuilding(s, typeId(name), 0, 1, 1, params)!;
  p.buildings.push(b);
  return { p, b };
}

describe('verified.md: стартовое состояние (S1–S9)', () => {
  const s = start(), P = selap(), p = hall(s);
  refreshCapacity(p, P);
  const L = recount(s.save.game, p, P);
  it('S1–S5: запасы Province Info «Stored» (= запас готовых складов, inStores ✅ П2 этапа 7) — 310/180/780/680/0/0', () => {
    expect(L.inStores.slice(R.corn, R.jewel)).toEqual([310, 180, 780, 680, 0, 0]);
    // в начале весь запас — в складах (Mstore ×3, Store1): total (склады + здания + груз) тот же
    expect(L.total.slice(R.corn, R.jewel)).toEqual([310, 180, 780, 680, 0, 0]);
    expect(provinceStock(p).slice(0, R.jewel)).toEqual(L.total.slice(0, R.jewel)); // то же, что считает ядро
  });
  it('S6: занято / вместимость складов 1950/2300', () => {
    expect(storageOf(p, P)).toEqual({ used: 1950, total: 2300 });
    expect(storage(p)).toEqual({ used: 1950, total: 2300 });
  });
  it('S7: казна 450 (= total[6])', () => { expect(L.total[R.jewel]).toBe(450); });
  it('S8, S9: Small Store — 40/0/570/680, 1290/1400', () => {
    const st = first(p, 'Store1');
    expect(st.stock.slice(0, 4)).toEqual([40, 0, 570, 680]);
    expect([st.stock.reduce((a, x) => a + x, 0), limitOf(st, P)]).toEqual([1290, 1400]);
  });
});

describe('verified.md: выработка (L4–L12, F1, F2)', () => {
  const P = selap();
  it.each([[4, 1, 'L4'], [6, 2, 'L6'], [8, 3, 'L8']])('лесопилка, %i рабов → Monthly %i (%s)', (n, monthly) => {
    const s = start(); const { b } = hut(s, n, P);
    expect(b.assignedMen[C.Slave]).toBe(n);
    expect(monthlyOf(b, P)).toBe(monthly);
  });
  it('L9: 9-е нажатие — назначено 8 (HUT_ROOM_FOR_PEOPLE)', () => {
    const s = start(); const { b } = hut(s, 9, P);
    expect(b.assignedMen[C.Slave]).toBe(8);
  });
  it('L10, L12: +2 лесоруба к 8 рабам — рабов 6, Monthly 5', () => {
    const s = start(); const { p, b } = hut(s, 8, P);
    consoleMan(s, p, 'Woodc'); consoleMan(s, p, 'Woodc');
    assignWorkers(p, b, C.Woodc, 2, P);
    expect([b.assignedMen[C.Slave], b.assignedMen[C.Woodc]]).toEqual([6, 2]);
    expect(monthlyOf(b, P)).toBe(5);
  });
  it('L11: рабов 0, лесорубов 2 — панель 0', () => {
    const s = start(); const { p, b } = hut(s, 0, P);
    consoleMan(s, p, 'Woodc'); consoleMan(s, p, 'Woodc');
    assignWorkers(p, b, C.Woodc, 2, P);
    expect(b.assignedMen[C.Woodc]).toBe(2);
    expect(monthlyOf(b, P)).toBe(0);
  });
  it('F1: ферма, 4 раба → 4', () => {
    const s = start(), p = hall(s), b = first(p, 'Farm1');
    assignWorkers(p, b, C.Slave, 4, P);
    expect(monthlyOf(b, P)).toBe(4);
  });
  it('F2: 2 раба + 2 крестьянина → 6', () => {
    const s = start(), p = hall(s), b = first(p, 'Farm1');
    consoleMan(s, p, 'Farmer'); consoleMan(s, p, 'Farmer');
    assignWorkers(p, b, C.Slave, 2, P); assignWorkers(p, b, C.Farmer, 2, P);
    expect([b.assignedMen[C.Slave], b.assignedMen[C.Farmer], monthlyOf(b, P)]).toEqual([2, 2, 6]);
  });
});

describe('verified.md: обучение (E1–E3), наместник (G1)', () => {
  const P = selap();
  it('E1: малая казарма, 1 раб — Days left 120', () => {
    const s = start(), p = hall(s), b = first(p, 'Barrack1');
    expect(daysLeft(b, P)).toBe(-1); // панель без рабов
    assignWorkers(p, b, C.Slave, 1, P);
    expect(daysLeft(b, P)).toBe(120);
  });
  it('E2: дворец, 1 раб, торговец — 240; E3: значок разведчика — 200', () => {
    const s = start(), p = hall(s), b = first(p, 'Bossbld');
    daysLeft(b, P);
    assignWorkers(p, b, C.Slave, 1, P);
    expect(daysLeft(b, P)).toBe(240);
    expect(setEducatedType(b, C.Spy, P)).toBe(true);
    expect(daysLeft(b, P)).toBe(200);
  });
  it('G1: казна 450 → кнопка Governor → 300', () => {
    const s = start();
    expect(buyGovernor(s, hallIndex(s), first(hall(s), 'Bossbld').index, ctxOf(s, P))).toBe(true);
    expect(s.save.game.tribes[0].jewel).toBe(300);
  });
});

describe('verified.md: стройка (C1–C7)', () => {
  const P = selap();
  it('C1: новая лесопилка — Need 100', () => {
    const s = start(); const { b } = found(s, 'Hut', P);
    expect(b.needLeft[R.wood]).toBe(100);
  });
  it('C2: 4 раба — Finish in 281; C3: +1 строитель — 160', () => {
    const s = start(); const { p, b } = found(s, 'Hut', P);
    assignWorkers(p, b, C.Slave, 4, P);
    expect(finishInOf(b, P)).toBe(281);
    consoleMan(s, p, 'Builder');
    assignWorkers(p, b, C.Builder, 1, P);
    expect(finishInOf(b, P)).toBe(160);
  });
  it('C4: новый Small Store — Need 280/40; C5: 8 рабов — Finish in 504 (не 505)', () => {
    const s = start(); const { p, b } = found(s, 'Store1', P);
    expect([b.needLeft[R.wood], b.needLeft[R.stone]]).toEqual([280, 40]);
    assignWorkers(p, b, C.Slave, 8, P);
    expect(finishInOf(b, P)).toBe(504);
  });
  it('C6: лесопилка 4 раба + 1 строитель строится по календарю 161 сутки (Finish in 160)', () => {
    const s = start(); const { p, b } = found(s, 'Hut', P);
    assignWorkers(p, b, C.Slave, 4, P);
    consoleMan(s, p, 'Builder'); assignWorkers(p, b, C.Builder, 1, P);
    expect(finishInOf(b, P)).toBe(160);
    expect(days(s, 200, P, () => !b.underConstruction)).toBe(161);
  });
  it('C7: Small Store достроен — вместимость 2300 + 1400 = 3700', () => {
    const s = start(); const { p, b } = found(s, 'Store1', P);
    assignWorkers(p, b, C.Slave, 8, P);
    const n = days(s, 600, P, () => !b.underConstruction);
    expect(n).toBeGreaterThanOrEqual(504);
    expect(n).toBeLessThan(600);
    expect(storageOf(p, P).total).toBe(3700);
  });
});

describe('verified.md: рождаемость (P1)', () => {
  it('P1: 200 взрослых → Births per year 10', () => {
    const s = start(), p = hall(s), ctx = ctxOf(s);
    for (let i = 0; i < 90; i++) createMan(s, p, C.Slave, 0, 0, ctx);
    expect(countAdults(p).adults).toBe(200);
    expect(birthsPerYear(200, hospitalLevel(p), selap())).toBe(10);
    expect(birthsPerYear(countAdults(hall(start())).adults, 0, selap())).toBe(6); // старт: 110 → 6 ✅
  });
});

describe('verified.md: прогон B — изменённый selap.txt', () => {
  it('файл selap.txt действительно изменён (RSA4096 → строка КЛЮЧ= → RSA4096), разбор игры видит новое значение, прочие — те же', () => {
    const bytes = patchedSelap({ SLAVE_WOOD_HOURS: 540, FUCK_PER_BIRTH: 3560 });
    expect(Buffer.compare(Buffer.from(bytes), Buffer.from(gameFile(SELAP_PATH)))).not.toBe(0);
    const P = fromPatchedSelap({ SLAVE_WOOD_HOURS: 540, FUCK_PER_BIRTH: 3560 }), S = selap();
    expect([P.SLAVE_WOOD_HOURS, P.FUCK_PER_BIRTH, S.SLAVE_WOOD_HOURS, S.FUCK_PER_BIRTH]).toEqual([540, 3560, 1080, 7120]);
    expect(Object.keys(S).filter(k => (S as any)[k] !== (P as any)[k]).sort()).toEqual(['FUCK_PER_BIRTH', 'SLAVE_WOOD_HOURS']);
    expect(() => patchedSelap({ NO_SUCH_KEY: 1 } as never)).toThrow(/встречается 0 раз/);
  });
  it('B1: SUV_START_WOOD = 5000 никто не читает — дерево 780', () => {
    const s = start(), P = fromPatchedSelap({ SUV_START_WOOD: 5000 });
    expect(recount(s.save.game, hall(s), P).total[R.wood]).toBe(780);
  });
  it('B2: STORE1_STORING_CAPACITY = 2400 → 1950/3300', () => {
    const s = start(), P = fromPatchedSelap({ STORE1_STORING_CAPACITY: 2400 }), p = hall(s);
    refreshCapacity(p, P);
    expect(storageOf(p, P)).toEqual({ used: 1950, total: 3300 });
  });
  it('B3: FUCK_PER_BIRTH = 3560 → 11', () => {
    const s = start();
    expect(birthsPerYear(countAdults(hall(s)).adults, 0, fromPatchedSelap({ FUCK_PER_BIRTH: 3560 }))).toBe(11);
  });
  it.each([[4, 3, 'B4'], [8, 7, 'B5']])('SLAVE_WOOD_HOURS = 540: %i рабов → %i (%s)', (n, monthly) => {
    const s = start(), P = fromPatchedSelap({ SLAVE_WOOD_HOURS: 540 });
    expect(monthlyOf(hut(s, n, P).b, P)).toBe(monthly);
  });
  it('B6: KARDOS_LEARN_IN_DAYS_IN_SMALL = 60 → казарма 60', () => {
    const s = start(), P = fromPatchedSelap({ KARDOS_LEARN_IN_DAYS_IN_SMALL: 60 }), p = hall(s), b = first(p, 'Barrack1');
    daysLeft(b, P); // панель открыта без рабов — таймер = новый срок (School_DaysLeft)
    assignWorkers(p, b, C.Slave, 1, P);
    expect(daysLeft(b, P)).toBe(60);
  });
  it('B7: EGY_DB_GOVERNOR_ARA = 100 → 350', () => {
    const s = start(), P = fromPatchedSelap({ EGY_DB_GOVERNOR_ARA: 100 });
    buyGovernor(s, hallIndex(s), first(hall(s), 'Bossbld').index, ctxOf(s, P));
    expect(s.save.game.tribes[0].jewel).toBe(350);
  });
  it('B8: BUILDINTIME_SLAVE_WOOD = 135 → новая лесопилка, 8 рабов — 70', () => {
    const s = start(), P = fromPatchedSelap({ BUILDINTIME_SLAVE_WOOD: 135 }); const { p, b } = found(s, 'Hut', P);
    assignWorkers(p, b, C.Slave, 8, P);
    expect(finishInOf(b, P)).toBe(70);
  });
  it('B9: STORE1_WOOD = 300 → Need 300', () => {
    const s = start(), P = fromPatchedSelap({ STORE1_WOOD: 300 });
    expect(found(s, 'Store1', P).b.needLeft[R.wood]).toBe(300);
  });
});

describe('verified.md: не аспект экономики', () => {
  it.todo('I1, BI1: предметы (Desert Lion Mask, Axe of Nature — Man_AddBonus*) — модуль людей/боя (этап 8), не экономика');
  it.todo('K1: урон снаряда 25·(100−30)/100 = 17 (Man_TakeMissileHit) — модуль боя (этап 8)');
});
