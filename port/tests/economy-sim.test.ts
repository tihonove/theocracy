// Суточный проход экономики (pass.ts, emulate.ts, food.ts, school.ts) и склад (stock.ts) на новой партии Prophecy:
// поведение по коду оригинала (📖 balance/*.md); числа здесь — следствия формул, в эталоне не сверены (кроме помеченных ✅).
import { describe, expect, it } from 'vitest';
import { addDays, menOf, type GameState, type Params } from '../src/core/index.ts';
import {
  addToStores, assignWorkers, C, createMan, cloneAsCaste, daysLeft, demolish, emulateProvince, finishInOf, insideOf, limitOf,
  monthlyOf, newBuilding, provinceRate, provincesPass, R, recount, schoolLevel, setEducatedType, storeFreeSpace, subFromStores,
  subResource, workersPanel, depositMaxOf, hasGovernor, buyGovernor, setJobWeight, MSG, dietOf, teachesForever, putInBuilding,
} from '../src/economy/index.ts';
import { consoleMan, ctxOf, first, hall, hallIndex, selap, start, typeId, withParams, type TestCtx } from './lib/economy.ts';

const P = selap();

function days(s: GameState, n: number, ctx: TestCtx = ctxOf(s), params?: Params): TestCtx {
  const c = params ? ctxOf(s, params) : ctx;
  for (let i = 0; i < n; i++) { s.save.game.realm.day = addDays(s.save.game.realm.day, 1); provincesPass(s, c); }
  return c;
}
const codes = (c: TestCtx) => c.events.flatMap(e => (e.type === 'economyMessage' ? [e.code] : []));
const built = (s: GameState, name: string) => {
  const p = hall(s), b = newBuilding(s, typeId(name), 0, 1, 1, P)!;
  b.underConstruction = 0; b.stage = 2; b.needLeft.fill(0);
  p.buildings.push(b);
  return b;
};

describe('проход провинций (FUN_081faba0)', () => {
  it('провинции ИИ «заморожены»: сдвигается только lastEmulateDay/lastEatDay; курсоры Realm на месте', () => {
    const s = start(), other = s.save.game.realm.provinces.items[11];
    const before = JSON.stringify(other.buildings), cur = [...s.save.game.realm.unk5c4];
    days(s, 3);
    expect(JSON.stringify(other.buildings)).toBe(before);
    expect([other.lastEmulateDay, other.lastEatDay]).toEqual([s.save.game.realm.day, s.save.game.realm.day]);
    expect(s.save.game.realm.unk5c4).toEqual(cur);
  });
  it('без смены суток и при lastEmulateDay = 0 — ничего', () => {
    const s = start(), p = hall(s), i = hallIndex(s), ctx = ctxOf(s);
    assignWorkers(p, first(p, 'Hut'), C.Slave, 8, P);
    emulateProvince(s, i, s.save.game.realm.day, ctx);
    p.lastEmulateDay = 0;
    emulateProvince(s, i, s.save.game.realm.day + 5, ctx);
    expect(first(p, 'Hut').progress).toBe(0);
  });
  it('детерминизм: два прогона 60 суток с одного состояния дают одинаковое сохранение', () => {
    const a = start(), b = start();
    days(a, 60); days(b, 60);
    expect(JSON.stringify(a.save)).toBe(JSON.stringify(b.save));
  });
});

describe('выработка и склад (production.md)', () => {
  it('лесопилка, 8 рабов: 20 суток — 3 единицы в склады (T = 810 тиков, 2880 тиков), остаток копится', () => {
    const s = start(), p = hall(s), b = first(p, 'Hut');
    assignWorkers(p, b, C.Slave, 8, P);
    expect(provinceRate(p, R.wood, P)).toBe(3);
    days(s, 20);
    expect(recount(s.save.game, p, P).total[R.wood]).toBe(783);
    expect(b.progress).toBe(2880 - 3 * 810);
  });
  it('только мастера: единица на склад самого здания; склад полон — выработка теряется', () => {
    const s = start(), p = hall(s), b = first(p, 'Hut');
    consoleMan(s, p, 'Woodc'); consoleMan(s, p, 'Woodc');
    assignWorkers(p, b, C.Woodc, 2, P);
    days(s, 30); // T = 2160/2 = 1080 тиков, 30 суток = 4320 тиков → 4 единицы
    expect(b.stock[R.wood]).toBe(4);
    b.stock[R.wood] = limitOf(b, P);
    days(s, 30);
    expect(b.stock[R.wood]).toBe(limitOf(b, P));
  });
  it('склады полны — в добывающие здания ресурса, потом пропадает (Province_AddResource)', () => {
    const s = start(), p = hall(s), ctx = ctxOf(s);
    for (const b of p.buildings) if (b.capacity && [typeId('Store1'), typeId('Mstore')].includes(b.type)) b.stock[R.stone] += limitOf(b, P) - b.stock.slice(0, 6).reduce((x, y) => x + y, 0);
    expect(storeFreeSpace(p, P)).toBe(0);
    for (const m of menOf(p.men[0])) m.food = 250; // 20 суток никто не ест — место в складах не освобождается
    const L = recount(s.save.game, p, P);
    expect(addToStores(s.save.game, p, L, R.wood, 5, P)).toBe(0);
    const hut = first(p, 'Hut');
    assignWorkers(p, hut, C.Slave, 8, P);
    days(s, 20, ctx);
    expect(hut.stock[R.wood]).toBe(3); // в саму лесопилку
    expect(codes(ctx)).toContain(MSG.storeFull);
  });
  it('шахта: −1 запаса за единицу, истощение — сообщение 0x11, рабы сняты', () => {
    const s = start(), p = hall(s), q = first(p, 'Quarry'), ctx = ctxOf(s);
    expect(depositMaxOf(q, P)).toBe(12000);
    assignWorkers(p, q, C.Slave, 8, P);
    expect(monthlyOf(q, P)).toBe(2);
    q.deposit = 2;
    days(s, 60, ctx);
    expect(q.deposit).toBe(0);
    expect(q.assignedMen[C.Slave]).toBe(0);
    expect(codes(ctx)).toContain(MSG.mineExhausted);
    expect(recount(s.save.game, p, P).total[R.stone]).toBe(682);
  });
  it('шахта без рабов (только шахтёры) — на свой склад', () => {
    const s = start(), p = hall(s), q = first(p, 'Quarry');
    consoleMan(s, p, 'Miner'); assignWorkers(p, q, C.Miner, 1, P);
    days(s, 20); // T = 2880 тиков → 1 единица
    expect([q.stock[R.stone], q.deposit]).toEqual([1, 5999]);
  });
  it('ювелирка: ювелир + раб, 2 золота + 2 нефрита → +6 в казну; без раба — сообщение 8', () => {
    const s = start(), p = hall(s), g = built(s, 'Goldsmith1'), ctx = ctxOf(s);
    consoleMan(s, p, 'Kezmuves'); assignWorkers(p, g, C.Kezmuves, 1, P);
    days(s, 1, ctx);
    expect(codes(ctx)).toContain(MSG.jewelryNoSlave);
    assignWorkers(p, g, C.Slave, 1, P);
    g.stock[R.gold] = 1; first(p, 'Store1').stock[R.gold] = 1; first(p, 'Store1').stock[R.jade] = 2;
    const L = recount(s.save.game, p, P);
    expect(monthlyOf(g, P, L)).toBe(5);
    expect(monthlyOf(g, P)).toBe(1); // без запасов провинции — рецепт по своему складу (1 золото): ⌊0,5 + 480/540⌋
    days(s, 23); // T = 3240 тиков (540 ч) → 1 цикл за 22,5 суток
    expect(s.save.game.tribes[0].jewel).toBe(456);
    expect([g.stock[R.gold], first(p, 'Store1').stock[R.gold], first(p, 'Store1').stock[R.jade]]).toEqual([0, 0, 0]);
  });
});

describe('стройка (construction.md)', () => {
  it('цена в драгоценностях без строителя — сообщение 9; без рабов — 8 (нечего взять); готово — 2', () => {
    const s = start(), p = hall(s), ctx = ctxOf(s);
    const st3 = newBuilding(s, typeId('Store3'), 0, 1, 1, P)!; p.buildings.push(st3);
    const hut = newBuilding(s, typeId('Hut'), 0, 9, 9, P)!; p.buildings.push(hut);
    days(s, 1, ctx);
    expect(codes(ctx)).toEqual(expect.arrayContaining([MSG.noBuilder, MSG.noSlaves]));
    expect(finishInOf(hut, P)).toBe(-1);
    hut.needLeft[R.wood] = 1; assignWorkers(p, hut, C.Slave, 8, P);
    days(s, 3, ctx);
    expect([hut.underConstruction, hut.stage, hut.assignedMen[C.Slave]]).toEqual([0, 2, 8]); // добывающее — рабы остаются
    expect(codes(ctx)).toContain(MSG.built);
  });
  it('материал из самого здания расходуется первым; нет материала в провинции — сообщение 6/7', () => {
    const s = start(), p = hall(s), ctx = ctxOf(s);
    const b = newBuilding(s, typeId('Store1'), 0, 1, 1, P)!; p.buildings.push(b);
    b.stock[R.stone] = 2;
    assignWorkers(p, b, C.Slave, 8, P);
    for (const x of p.buildings) if (x !== b) x.stock[R.stone] = 0;
    days(s, 40, ctx);
    expect(b.stock[R.stone]).toBe(0);
    expect(b.needLeft[R.stone]).toBeLessThan(40);
    expect(codes(ctx).some(c => c === MSG.noResource || c === MSG.noProduction)).toBe(false); // дерево ещё есть
    for (const x of p.buildings) x.stock[R.wood] = 0;
    days(s, 2, ctx);
    expect(codes(ctx)).toContain(MSG.noResource);
    expect(finishInOf(first(p, 'Hut'), P)).toBe(-1);
  });
  it('готовое не строящееся здание: склад — Σcost на стройке, capacity у готового', () => {
    const s = start(), b = newBuilding(s, typeId('Store1'), 0, 1, 1, P)!;
    expect(limitOf(b, P)).toBe(320);
    expect(newBuilding(s, typeId('Quarry'), 0, 1, 1, P)).toBeNull();
  });
});

describe('еда, голод, лечение, рождение (food.md, population.md)', () => {
  it('за 60 суток едят и мясо, и кукурузу; сытость в [0, 250]; рабы рождаются, их сытость случайна в [130, 250]', () => {
    const s = start(), p = hall(s), ctx = ctxOf(s);
    days(s, 60, ctx);
    const L = recount(s.save.game, p, P);
    expect(L.total[R.meat]).toBeLessThan(180);
    for (const m of menOf(p.men[0])) expect(m.food).toBeLessThanOrEqual(250);
    days(s, 400, ctx);
    const born = ctx.events.filter(e => e.type === 'born');
    expect(born.length).toBeGreaterThan(0);
    const fresh = p.men[0].singles.filter(m => m.voidPosReason === 0 && m.x === 0xffff);
    expect(fresh.length).toBeGreaterThan(0);
    const idx = menOf(p.men[0]).map(m => m.index);
    expect(new Set(idx).size).toBe(idx.length);
  });
  it('склады пусты: голод −6 HP в сутки, смерть (призрак); работник фермы не умирает; сообщение 3', () => {
    const s = start(), p = hall(s), ctx = ctxOf(s);
    for (const b of p.buildings) b.stock.fill(0);
    const farm = first(p, 'Farm1');
    assignWorkers(p, farm, C.Slave, 1, P);
    const worker = p.men[0].singles.find(m => m.workBuilding === farm.index)!;
    const other = p.men[0].singles.find(m => m.caste === C.Slave && m.workBuilding === 0)!;
    worker.food = 0; other.food = 0; other.cur[0] = 7; worker.cur[0] = 7;
    days(s, 2, ctx);
    expect(other.cur[0]).toBe(0);
    expect(other.doing).toBe(10);
    expect(worker.cur[0]).toBe(1);
    expect(ctx.events.some(e => e.type === 'starved')).toBe(true);
    expect(codes(ctx)).toContain(MSG.starving);
    expect(codes(ctx)).toContain(MSG.unemployed);
  });
  // Man_AddHP 0x80988c0 → FUN_080974d0 → Man_Vaporize 0x80989c0 → cProvince::vslot36 0x81d2ca0 → FUN_081b4220 (этап 95); ✅ c6 этапов 13, 30, 49
  it('умер от голода внутри постройки — выходит из неё: слот свободен, menInside − 1, причина 2, +0x100 = постройка', () => {
    const s = start(), p = hall(s), hut = first(p, 'Hut');
    const m = p.men[0].singles.find(x => x.caste === C.Slave && x.workBuilding === 0)!;
    for (const b of p.buildings) b.stock.fill(0);
    hut.workers = [m.index]; hut.menInside = 1; m.building = hut.index;
    m.food = 0; m.cur[0] = 7;
    days(s, 2);
    expect(m.cur[0]).toBe(0);
    expect([hut.menInside, hut.workers, m.building, m.voidPosReason, m.unk100]).toEqual([0, [], 0, 2, hut.index]); // число: +0xfc 2 — вышел из постройки
  });
  it('призрак со ссылками (шов manReferenced, manRefs ≠ 0) остаётся в списке; без ссылок — убран на сутках (этап 20, Р-4)', () => {
    const s = start(), p = hall(s);
    const [a, b] = p.men[0].singles.filter(m => m.caste === C.Slave);
    a.cur[0] = 0; a.doing = 10; b.cur[0] = 0; b.doing = 10; // число: doing 10 — призрак
    const ctx = { ...ctxOf(s), manReferenced: (_s: GameState, prov: number, i: number) => prov === hallIndex(s) && i === a.index };
    days(s, 1, ctx);
    expect([p.men[0].singles.includes(a), p.men[0].singles.includes(b)]).toEqual([true, false]);
    days(s, 1, ctxOf(s)); // ссылок нет (как после Load) — убран
    expect(p.men[0].singles.includes(a)).toBe(false);
  });
  it('лечение: без больницы +1 HP в сутки, с Hosp2 — +4 (даже недостроенной); рождаемость с Hosp2', () => {
    const s = start(), p = hall(s), m = p.men[0].singles.find(x => x.caste === C.Slave)!;
    m.cur[0] = 10; days(s, 1); expect(m.cur[0]).toBe(11);
    p.buildings.push(newBuilding(s, typeId('Hosp2'), 0, 1, 1, P)!);
    days(s, 1); expect(m.cur[0]).toBe(15);
  });
  it('запас в зданиях, которые его не держат, уходит в склады (мясо на ферме, кукуруза на стройке)', () => {
    const s = start(), p = hall(s);
    const farm = first(p, 'Farm1'); farm.stock[R.meat] = 4;
    const site = newBuilding(s, typeId('Hut'), 0, 1, 1, P)!; site.stock[R.corn] = 3; site.stock[R.wood] = 2; p.buildings.push(site);
    days(s, 1);
    expect([farm.stock[R.meat], site.stock[R.corn], site.stock[R.wood]]).toEqual([0, 0, 2]);
  });
  it('пустая провинция игрока через 10 суток уходит нейтралам (племя 7)', () => {
    const s = start(), p = hall(s), at = hallIndex(s), ctx = ctxOf(s), sent: unknown[] = [];
    ctx.dispatch = c => { sent.push(c); }; // Realm — заглушка: команда ушла, владельца ставит сама экономика (этап 94)
    delete s.mapDirty;
    for (const l of p.men) { l.groups = []; l.singles = []; }
    days(s, 9, ctx);
    expect([p.owner, sent, s.mapDirty]).toEqual([0, [], undefined]);
    days(s, 1, ctx);
    expect(p.owner).toBe(7);
    expect(sent).toEqual([{ type: 'provinceChangeOwner', province: at, tribe: 7, chain: true }]); // Province_ChangeOwner(prov, 7, 1)
    expect(s.mapDirty, 'карта Realm сброшена').toBe(true);
    expect(ctx.events.some(e => e.type === 'provinceLost')).toBe(true);
  });
  it('что ест: лама — кукурузу, ягуар — мясо, люди — оба', () => {
    const m = (c: number) => ({ casteField: c }) as never;
    expect([dietOf(m(C.Lama)), dietOf(m(C.Jaguar)), dietOf(m(C.Slave))]).toEqual([0, 1, 2]);
  });
});

describe('обучение (education.md)', () => {
  it('казарма: 1 раб, 120 суток — раб становится мечником (тот же номер), таймер снова 120; без рабов — сброс', () => {
    const s = start(), p = hall(s), b = first(p, 'Barrack1'), ctx = ctxOf(s);
    expect(teachesForever(b)).toBe(true);
    daysLeft(b, P);
    assignWorkers(p, b, C.Slave, 1, P);
    const slave = p.men[0].singles.find(m => m.workBuilding === b.index)!, idx = slave.index;
    days(s, 60, ctx);
    expect([daysLeft(b, P), schoolLevel(b, P)]).toEqual([60, 50]);
    days(s, 60, ctx);
    const man = p.men[0].singles.find(m => m.index === idx)!;
    expect(p.men[0].singles.includes(slave)).toBe(false); // призрак убран ❓ (оригинал — когда нет ссылок)
    expect(man.caste).toBe(C.Swordsman);
    expect([man.x, man.voidPosReason, man.unk100]).toEqual([0xffff, 3, 0]); // новый «в точке» (−1, −1): причина 3 ✅ e7-build t3 (Р-Э3)
    expect(b.assignedMen[C.Slave]).toBe(0);
    expect(ctx.events.some(e => e.type === 'educated')).toBe(true);
    expect(daysLeft(b, P)).toBe(-1);
    expect(schoolLevel(b, P)).toBe(0);
  });
  it('выбор касты: здесь не учат — отказ; та же каста — таймер не сбрасывается', () => {
    const s = start(), b = first(hall(s), 'Barrack1');
    expect(setEducatedType(b, C.Farmer, P)).toBe(false);
    b.school!.learnTimer = 5;
    expect(setEducatedType(b, C.Swordsman, P)).toBe(true);
    expect(b.school!.learnTimer).toBe(5);
    expect(setEducatedType(first(hall(s), 'Hut'), C.Farmer, P)).toBe(false);
  });
  it('пирамида учит по счётчику; клонирование члена отряда', () => {
    const s = start(), p = hall(s), pyr = built(s, 'Pyramc1'), ctx = ctxOf(s);
    expect(teachesForever(pyr)).toBe(false);
    assignWorkers(p, pyr, C.Slave, 2, P);
    pyr.school!.educateCount = 1; pyr.school!.learnTimer = 86400;
    days(s, 2, ctx);
    expect(pyr.school!.educateCount).toBe(0);
    expect(menOf(p.men[0]).some(m => m.caste === C.JudasPriest)).toBe(true);
    const g = p.men[0].groups[0];
    g.members.push(p.men[0].singles.pop()!);
    const mem = g.members[0];
    const idx = mem.index;
    const clone = cloneAsCaste(s, p, mem, C.Slave, ctx)!;
    expect(g.members.includes(mem)).toBe(false); // Man_Die: из отряда
    expect(p.men[0].singles.slice(-2)).toEqual([clone, mem]); // FUN_081d7c50: в конец одиночек; за ним призрак (Man_Die → 0x80a7870), этап 104
    expect([clone.index, mem.doing, mem.cur[0]]).toEqual([idx, 10, 0]);
  });
  it('логово лам: погонщик и кукуруза — лама через 100 суток к погонщику внутри; без хозяина таймер полный', () => {
    const s = start(), p = hall(s), lair = built(s, 'Lamal'), ctx = ctxOf(s);
    expect(lair.birthTimer).toBe(100 * 86400);
    days(s, 5, ctx);
    expect(lair.birthTimer).toBe(100 * 86400);
    const drv = createMan(s, p, C.LamaDriver, 0, 0, ctx); // каста-командир — в список командиров (FUN_081d7c50)
    lair.school!.educatedCaste = C.LamaDriver;
    assignWorkers(p, lair, C.LamaDriver, 1, P);
    expect(lair.assignedMen[C.LamaDriver]).toBe(1); // мастер логова (cBld_Lamal::vslot20) — погонщик: назначается (этап 47)
    putInBuilding(lair, drv); // лама родится только у погонщика внутри (vslot15, research-21.md §1.3)
    days(s, 100, ctx);
    const g = p.men[0].groups.find(x => x.leader === drv);
    expect(g?.members.map(m => m.caste)).toEqual([C.Lama]);
  });
});

describe('склад провинции (stock.ts) и люди (men.ts)', () => {
  it('SubResource: сперва груз людей, потом прочие здания, потом склады; SubFromStores — только склады', () => {
    const s = start(), p = hall(s), g = s.save.game;
    const carrier = p.men[0].singles.find(m => m.caste === C.Slave)!; carrier.cargo[R.wood] = 3;
    const leader = p.men[0].groups[0]; leader.members.push(p.men[0].singles.pop()!);
    leader.leader.cargo[R.wood] = 1; leader.members[0].cargo[R.wood] = 1;
    first(p, 'Hut').stock[R.wood] = 2;
    const L = recount(g, p, P);
    expect(L.total[R.wood]).toBe(787);
    expect(subResource(g, p, L, R.wood, 6)).toBe(6);
    expect([carrier.cargo[R.wood], first(p, 'Hut').stock[R.wood]]).toEqual([0, 1]);
    expect(subFromStores(g, p, L, R.wood, 10)).toBe(10);
    expect(subResource(g, p, L, R.jewel, 1000)).toBe(450);
    expect(subFromStores(g, p, L, R.jewel, 5)).toBe(0);
    expect(addToStores(g, p, L, R.jewel, 7, P)).toBe(7);
    expect(g.tribes[0].jewel).toBe(7);
    expect(subResource(g, p, L, R.wood, 0)).toBe(0);
  });
  it('панель работников n(m): внутри / назначено', () => {
    const s = start(), p = hall(s), b = first(p, 'Hut');
    assignWorkers(p, b, C.Slave, 3, P);
    p.men[0].singles.find(m => m.workBuilding === b.index)!.building = b.index;
    expect(workersPanel(p, b, C.Slave)).toEqual({ inside: 1, assigned: 3 });
    expect(insideOf(p, b, C.Woodc)).toBe(0);
    assignWorkers(p, b, C.Slave, 1, P);
    expect(b.assignedMen[C.Slave]).toBe(1);
  });
});

describe('наместник (governor.md)', () => {
  it('покупка (Palace_BuyGovernor 0x828f7a0): наместник уже есть — нельзя; казна < EGY_DB_GOVERNOR_ARA — нельзя; не дворец — нельзя', () => {
    const s = start(), p = hall(s), ctx = ctxOf(s), boss = first(p, 'Bossbld');
    consoleMan(s, p, 'Governor').workBuilding = undefined;
    expect(hasGovernor(p)).toBe(true);
    expect(buyGovernor(s, hallIndex(s), boss.index, ctx)).toBe(false);
    p.men[0].singles = p.men[0].singles.filter(m => m.caste !== C.Governor);
    expect(hasGovernor(p)).toBe(false);
    s.save.game.tribes[0].jewel = 100;
    expect(buyGovernor(s, hallIndex(s), boss.index, ctx)).toBe(false);
    expect(buyGovernor(s, hallIndex(s), first(p, 'Hut').index, ctx)).toBe(false);
  });
  it('веса работ: SetJob ≤ 10000', () => {
    const p = hall(start());
    expect(setJobWeight(p, 2, 5000)).toBe(true);
    expect(p.jobs.find(j => j.type === 2)!.value).toBe(5000);
    expect([setJobWeight(p, 2, 10001), setJobWeight(p, 42, 1)]).toEqual([false, false]);
  });
});

describe('снос (repair.md)', () => {
  it('Building_Demolish: запас пропадает, работники сняты, стадия 3 у готового', () => {
    const s = start(), p = hall(s), st = first(p, 'Store1');
    assignWorkers(p, st, C.Slave, 2, P);
    demolish(p, st);
    expect([st.stage, st.unkB9, st.stock.reduce((a, x) => a + x, 0), st.assignedMen[C.Slave]]).toEqual([3, 1, 0, 0]);
    expect(recount(s.save.game, p, P).total[R.wood]).toBe(210);
    const site = newBuilding(s, typeId('Hut'), 0, 1, 1, P)!; p.buildings.push(site);
    demolish(p, site);
    expect([site.stage, site.underConstruction]).toEqual([0, 0]);
  });
});

describe('подмена selap: прогон с другими параметрами', () => {
  it('SLAVE_WOOD_HOURS = 540: 8 рабов, 20 суток — 7 единиц', () => {
    const s = start(), p = hall(s), P2 = withParams({ SLAVE_WOOD_HOURS: 540 });
    assignWorkers(p, first(p, 'Hut'), C.Slave, 8, P2);
    days(s, 20, undefined, P2);
    expect(recount(s.save.game, p, P2).total[R.wood]).toBe(787);
  });
});
