// Этап 10: команды Realm (cUnitCMDReq::Notify 0x82d8d00, cPricesPanel 0x82d86a0, Province_ChangeOwner), выход из провинции
// (FUN_081fa220 — люди постройки-выхода уходят отрядом), вход в свою провинцию (cUCMDTenting, Realm_EnterOwnProvince),
// время Realm (time.md §3: сутки = прошло_мс / мс_на_сутки ≤ 10 за кадр; в провинции таймер заперт — отряды стоят).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, stepInPlace, type GameEvent, type GameState } from '../src/core/index.ts';
import { C, CMD, F, provinceLeave, storeGet, unitCross } from '../src/realm/index.ts';
import { ctxOf, man, realmMods, runDays, selap, start, world } from './lib/realm.ts';

const HOME = 25, NB = 31;
const own = (s: GameState) => { s.save.game.realm.provinces.items[NB].owner = 0; return s; };

describe('приказы отряду и Storage Limit', () => {
  it('unitGo / unitTent / unitEnter: команды отряда как в cUnitCMDReq (Go: GoTown + Wait; 2: Tenting; 4: Enter режима 1)', () => {
    const s = own(start()), r = s.save.game.realm;
    runDays(s, 1, [{ type: 'march', tribe: 0, from: HOME, to: HOME, count: 1 }]);
    runDays(s, 1, [{ type: 'unitGo', tribe: 0, unit: 0, province: NB }]);
    expect(r.realmUnits.items[0].cmds.items.map(c => c.cls)).toEqual([CMD.goTown, CMD.wait]);
    runDays(s, 1, [{ type: 'unitEnter', tribe: 0, unit: 0, province: 32 }]);
    expect(r.realmUnits.items[0].cmds.items[0]).toMatchObject({ cls: CMD.enter, unk4: 1 });
    runDays(s, 1, [{ type: 'unitTent', tribe: 0, unit: 0, province: HOME }]);
    expect(r.realmUnits.items[0].cmds.items[0].cls).toBe(CMD.tenting);
    const ev = runDays(s, 1, [{ type: 'unitGo', tribe: 3, unit: 0, province: NB }]); // чужой отряд
    expect(ev.some(e => e.type === 'unhandled')).toBe(true);
  });

  it('Tenting: отряд у своего города входит — люди в списках провинции и в новой палатке (Tent, Realm_EnterOwnProvince; ✅ эталон М4), отряд исчезает', () => {
    const s = own(start()), r = s.save.game.realm, ev: GameEvent[] = [];
    const cnt = () => { const l = r.provinces.items[HOME].men[0]; return l.singles.length + l.groups.reduce((a, g) => a + 1 + g.members.length, 0); };
    const n0 = cnt();
    runDays(s, 1, [{ type: 'march', tribe: 0, from: HOME, to: HOME, count: 1 }]);
    const moved = r.realmUnits.items[0].men.singles.length + r.realmUnits.items[0].men.groups.reduce((a, g) => a + 1 + g.members.length, 0);
    ev.push(...runDays(s, 1, [{ type: 'unitTent', tribe: 0, unit: 0, province: HOME }]));
    expect(r.realmUnits.items).toHaveLength(0);
    expect(ev.some(e => e.type === 'unitEntered')).toBe(true);
    const back = r.provinces.items[HOME].men[0];
    const all = [...back.singles, ...back.groups.flatMap(x => [x.leader, ...x.members])];
    expect(cnt()).toBe(n0); // все вернулись
    const tent = r.provinces.items[HOME].buildings.at(-1)!; // палатка — в конце списка построек (FUN_0813bbf0)
    expect(BUILDING_TYPES[tent.type]).toBe('Tent');
    expect(tent.workers).toHaveLength(moved);
    expect(tent.menInside).toBe(moved);
    expect(all.filter(m => m.voidPosReason === 2 && m.x === 0xffff && m.building === tent.index)).toHaveLength(moved); // число: +0xfc = 2 (М4)
  });

  it('setStoreLimit: Storage Limit провинции (+0x40f4c) — только своей', () => {
    const s = start(), p = s.save.game.realm.provinces.items[HOME];
    runDays(s, 1, [{ type: 'setStoreLimit', tribe: 0, province: HOME, limits: [1, 2, 3, 4, 5, 6] }]);
    expect(p.storageLimit.slice(0, 6)).toEqual([1, 2, 3, 4, 5, 6]);
    const ev = runDays(s, 1, [{ type: 'setStoreLimit', tribe: 0, province: NB, limits: [9, 9, 9, 9, 9, 9] }]);
    expect(ev.some(e => e.type === 'unhandled')).toBe(true);
  });

  it('provinceChangeOwner (шов ИИ/миссий); к испанцам — событие для миссий; нейтралам у игрока — сообщение 10', () => {
    const s = start(), g = s.save.game;
    let ev = runDays(s, 1, [{ type: 'provinceChangeOwner', province: NB, tribe: 6 }]);
    expect(g.realm.provinces.items[NB].owner).toBe(6);
    expect(ev.some(e => e.type === 'provinceToSpain')).toBe(true);
    ev = runDays(s, 1, [{ type: 'provinceChangeOwner', province: HOME, tribe: 7 }]);
    expect(ev.some(e => e.type === 'realmMessage' && e.code === 10)).toBe(true);
    ev = runDays(s, 1, [{ type: 'provinceChangeOwner', province: 99, tribe: 7 }]);
    expect(ev.some(e => e.type === 'unhandled')).toBe(true);
  });
});

describe('выход из провинции — FUN_081fa220', () => {
  it('люди в RoadStone_S → отряд к городу соседа на юге (GoTown + Wait), стоит в городе; палатка — Wait и убирается', () => {
    const s = own(start()), g = s.save.game, r = g.realm, p = r.provinces.items[HOME];
    const stone = { ...p.buildings[0], type: BUILDING_TYPES.indexOf('RoadStone_S'), index: 4000, workers: [] as number[] };
    const tent = { ...p.buildings[0], type: BUILDING_TYPES.indexOf('Tent'), index: 4001, workers: [] as number[] };
    p.buildings.push(stone, tent);
    const a = man(C.swordsman, 0, 40000, { building: 4000 }), b = man(C.archer, 0, 40001, { building: 4000 }), c = man(C.spy, 0, 40002, { building: 4001 });
    p.men[0].singles.push(a, b, c);
    const ev: GameEvent[] = [];
    provinceLeave(s, HOME, ctxOf(s, selap(), ev));
    expect(r.realmUnits.items).toHaveLength(2);
    const [u1, u2] = r.realmUnits.items;
    expect(u1.cmds.items.map(x => x.cls)).toEqual([CMD.goTown, CMD.wait]);
    expect(u1.cmds.items[0].unk10 - 1).toBe(31); // направление 1 (S) у города 25 — дорога 43 к 31
    expect(u1.men.singles).toEqual([a, b]);
    expect(u2.cmds.items.map(x => x.cls)).toEqual([CMD.wait]);
    expect(unitCross(u1)).toBe(p.town);
    expect(p.buildings.some(x => x.index === 4001)).toBe(false); // палатка убрана
    expect(ev.filter(e => e.type === 'unitCreated')).toHaveLength(2);
  });

  it('груз лам при выходе из лагеря: остаётся груз только первой ламы в списке группы (✅ эталон _probe-cargo: члены [280 дерево, 276 мясо, 275 кукуруза] → склад [0,0,20,…], вместимость 60)', () => {
    // cBld_Tent::vslot57: FUN_0812d900 (человек → отряд) зовётся ДО того, как лидер с группой встаёт в список отряда
    // (FUN_08147b60 после членов), а FUN_0812bfd0 в конце FUN_0812d900 пересчитывает вместимость по списку отряда — пустому:
    // предел склада снова 0, и у каждой следующей ламы место = 20 − занято первой = 0, её груз снимается и пропадает 📖.
    const s = start(), p = s.save.game.realm.provinces.items[HOME], r = s.save.game.realm;
    p.buildings.push({ ...p.buildings[0], type: BUILDING_TYPES.indexOf('Tent'), index: 4200, workers: [] });
    const lama = (i: number, res: number) => man(C.lama, 0, i, { building: 4200, cargo: [0, 0, 0, 0, 0, 0, 0].map((_, k) => (k === res ? 20 : 0)) }); // число: груз ламы 20
    const members = [lama(42080, 2), lama(42076, 1), lama(42075, 0)]; // число: ресурсы 2 дерево, 1 мясо, 0 кукуруза
    p.men[0].groups.push({ leader: man(C.lamaDriver, 0, 42081, { building: 4200 }), members });
    provinceLeave(s, HOME, ctxOf(s));
    const u = r.realmUnits.items.at(-1)!;
    expect([0, 1, 2, 3, 4, 5].map(k => storeGet(u, k))).toEqual([0, 0, 20, 0, 0, 0]); // число: ✅ _probe-cargo/unit.tsg
    expect(u.fields[F.capacity]).toBe(60); // число: 3 × LAMA_LOAD (пересчёт FUN_081fa220 после всех)
    expect(members.every(m => m.cargo.every(x => x === 0))).toBe(true); // Man_SubResource — снят весь груз
  });

  it('через ядро: leaveProvince зовёт realm.provinceLeave', () => {
    const s = start(), mods = realmMods(), p = s.save.game.realm.provinces.items[HOME];
    p.buildings.push({ ...p.buildings[0], type: BUILDING_TYPES.indexOf('RoadStone_E'), index: 4100, workers: [] });
    p.men[0].singles.push(man(C.swordsman, 0, 41000, { building: 4100 }));
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, selap(), world());
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'leaveProvince' }] }, mods, selap(), world());
    expect(s.save.game.realm.realmUnits.items).toHaveLength(1);
  });
});

describe('время Realm (time.md §3, критерий 9)', () => {
  it('в провинции таймер заперт — сутки не идут, отряд на дороге стоит; в Realm — сутки = прошло_мс / мс_на_сутки, не больше 10', () => {
    const s = own(start()), r = s.save.game.realm, mods = realmMods();
    runDays(s, 1, [{ type: 'march', tribe: 0, from: HOME, to: NB, count: 1 }]);
    const pos = () => r.roads.items[43].units.items[0].point[0];
    const p0 = pos(), d0 = r.day;
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, selap(), world());
    for (let i = 0; i < 20; i++) stepInPlace(s, { dtUs: 1_000_000 }, mods, selap(), world());
    expect([pos(), r.day]).toEqual([p0, d0]);
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'leaveProvince' }, { type: 'resume' }, { type: 'timeScale', value: 10 }] }, mods, selap(), world());
    stepInPlace(s, { dtUs: 250_000 }, mods, selap(), world()); // 250 мс при 100 мс/сутки → 2 суток
    expect([pos() - p0, r.day - d0]).toEqual([2, 2]);
    stepInPlace(s, { dtUs: 5_000_000 }, mods, selap(), world()); // 50 суток → не больше 10 за кадр
    expect(r.day - d0).toBe(12);
    expect(r.realmUnits.items[0].fields[F.speed]).toBe(1);
  });
});
