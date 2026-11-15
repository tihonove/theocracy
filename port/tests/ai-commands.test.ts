// Команды шва Realm → ИИ (src/realm/events.ts; ai.md §6) и крючки входа/выхода провинции (cProvince::vslot1/vslot2):
// AttackedProvince 0x8052300, AddForce 0x8052390, UCMDEnter_Enter 0x81fa910 (остаток), AISpawnArmy/AIPlaceWorkers/
// AIMenToArmy 0x815afd0…0x815b060; маршрут и отряд — как в Realm (Realm_RouteDays 0x81f9d30, FUN_0812aaa0 + FUN_081287c0).
import { describe, expect, it } from 'vitest';
import { resolveModules, stepInPlace, type GameState } from '../src/core/index.ts';
import { aiCommand, armyCap, fighter, neighbours, originalAi, ownIndices, route, ROUTE, spawnUnit } from '../src/ai/index.ts';
import { routeDays, newUnit, newCmd, CMD, park, realmCtx } from '../src/realm/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { afterInit, aiCtx, mem, selap, start, tribeDescr } from './lib/ai.ts';

const AXO = 22;

describe('бой числом (aiUnitEnters → AttackedProvince + AddForce)', () => {
  it('70 испанцев (качество 200) против 100 Axocopan (100): провинция испанцам, выжило 70 − 10000/200 = 20 (ai.md §6)', () => {
    const s = afterInit(), ctx = aiCtx(s), realm = s.save.game.realm;
    const p = ownIndices(mem(s, 1), realm).find(i => i !== AXO)!;
    mem(s, 1).provinces[p].army = 100;
    aiCommand(s, { type: 'aiUnitEnters', tribe: 1, province: p, attacker: 6, armies: 70 }, ctx);
    expect(ctx.dispatched).toEqual([{ type: 'provinceChangeOwner', province: p, tribe: 6 }]);
    expect(ctx.events.find(e => e.type === 'aiBattle')).toMatchObject({ lost: 50, captured: true });
    expect(mem(s, 6).provinces[p].army).toBe(20);
  });
  it('защита устояла: армия −= n·q_нап/q_защ, нападающему ничего', () => {
    const s = afterInit(), ctx = aiCtx(s), realm = s.save.game.realm;
    const p = ownIndices(mem(s, 1), realm)[0];
    mem(s, 1).provinces[p].army = 200;
    const before = mem(s, 5).provinces[p].army;
    aiCommand(s, { type: 'aiUnitEnters', tribe: 1, province: p, attacker: 5, armies: 100 }, ctx); // 115·100 = 11500 < 20000
    expect(mem(s, 1).provinces[p].army).toBe(200 - Math.floor(11500 / 100));
    expect(mem(s, 5).provinces[p].army).toBe(before);
    expect(ctx.dispatched).toEqual([]);
  });
  it('свой в свою — AddForce; у владельца без ИИ — потерь нет, захвата нет; у нападающего без ИИ — некому добавлять', () => {
    const s = afterInit(), ctx = aiCtx(s);
    const before = mem(s, 1).provinces[AXO].army;
    aiCommand(s, { type: 'aiUnitEnters', tribe: 1, province: AXO, attacker: 1, armies: 30 }, ctx);
    expect(mem(s, 1).provinces[AXO].army).toBe(before + 30);
    aiCommand(s, { type: 'aiUnitEnters', tribe: 0, province: 25, attacker: 1, armies: 30 }, ctx);
    expect(ctx.events.at(-1)).toMatchObject({ type: 'aiBattle', lost: 30, captured: false });
    aiCommand(s, { type: 'aiUnitEnters', tribe: 1, province: AXO, attacker: 0, armies: 1 }, ctx); // игрок 1 → 1·100 < 100·армия
    expect(mem(s, 1).provinces[AXO].army).toBe(before + 30 - 1);
  });
  it('aiAddForce: −1 — случайная своя; провинция — в неё; без ИИ — ничего', () => {
    const s = afterInit(), ctx = aiCtx(s), ai = mem(s, 1);
    const sum = () => ai.provinces.reduce((a, x) => a + x.army, 0);
    const b = sum();
    aiCommand(s, { type: 'aiAddForce', tribe: 1, province: -1, armies: 7 }, ctx);
    expect(sum()).toBe(b + 7);
    aiCommand(s, { type: 'aiAddForce', tribe: 1, province: AXO, armies: 3 }, ctx);
    expect(sum()).toBe(b + 10);
    expect(aiCommand(s, { type: 'aiAddForce', tribe: 0, province: AXO, armies: 3 }, ctx)).toBe(true);
    const sp = mem(s, 6), spSum = sp.provinces.reduce((a, x) => a + x.army, 0);
    aiCommand(s, { type: 'aiAddForce', tribe: 6, province: -1, armies: 3 }, ctx); // своих нет — ничего
    expect(sp.provinces.reduce((a, x) => a + x.army, 0)).toBe(spSum);
  });
  it('чужие команды — не мои; племя без памяти — команды ничего не делают', () => {
    const s = afterInit(), ctx = aiCtx(s);
    expect(aiCommand(s, { type: 'pause' }, ctx)).toBe(false);
    for (const c of [{ type: 'aiEmpireStep', tribe: 0 }, { type: 'aiArmyToUnit', tribe: 0, unit: 0, armies: 5 }, { type: 'aiSpawnArmy', tribe: 0, province: 25 },
      { type: 'aiPlaceWorkers', tribe: 0, province: 25 }, { type: 'aiSendUnit', tribe: 1, from: 99, to: 1, armies: 5 }] as const)
      expect(aiCommand(s, c, ctx)).toBe(true);
    expect(s.save.game.realm.realmUnits.items).toHaveLength(0);
  });
});

describe('маршрут и отряд ИИ — как в Realm', () => {
  it('Realm_RouteDays: все пары городов столицы Axocopan, режимы 0 и 2 — как routeDays Realm', () => {
    const s = afterInit(), realm = s.save.game.realm, t = s.save.game.tribes;
    for (const mode of [ROUTE.normal, ROUTE.any, ROUTE.enter]) for (let to = 0; to < realm.crosses.items.length; to++) {
      const a = route(realm, t, realm.provinces.items[AXO].town, to, 1, mode), b = routeDays(realm, t, realm.provinces.items[AXO].town, to, 1, mode);
      expect(a.found).toBe(b.next >= 0);
      if (a.found) expect(a.days).toBe(b.days);
    }
  });
  it('отряд: те же поля, что newUnit + park Realm', () => {
    const s = afterInit(), s2 = afterInit(), realm = s.save.game.realm;
    const from = realm.provinces.items[AXO].town, to = realm.provinces.items[25].town;
    const i = spawnUnit(s, 1, from, to, 42);
    const u = newUnit(1, newCmd(CMD.enter, to, 1));
    s2.save.game.realm.realmUnits.items.push(u);
    park(realmCtx(s2, aiCtx(s2)), from, u);
    u.fields[12] = 42;
    expect(realm.realmUnits.items[i]).toEqual(u);
    expect(realm.crosses.items[from].units).toEqual(s2.save.game.realm.crosses.items[from].units);
  });
  it('соседи провинций — по дорогам, без повторов, симметрично', () => {
    const nb = neighbours(start().save.game.realm);
    nb.forEach((l, a) => { expect(new Set(l).size).toBe(l.length); for (const b of l) expect(nb[b]).toContain(a); });
  });
});

describe('крючки входа и выхода игрока (cProvince::vslot1 / vslot2) через такт ядра', () => {
  const mods = () => resolveModules('realm=original,ai=original', REGISTRY);
  const world = { terrain: () => null, tribeDescr };
  function enter(s: GameState, p: number) { return stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: p }] }, mods(), selap(), world); }
  function leave(s: GameState) { return stepInPlace(s, { dtUs: 0, commands: [{ type: 'leaveProvince' }] }, mods(), selap(), world); }
  it('вход в провинцию ИИ: армия → люди; выход: люди → армия (без героев и потерь — та же армия)', () => {
    const s = afterInit();
    const army = mem(s, 1).provinces[AXO].army;
    const ev = enter(s, AXO);
    expect(ev.find(e => e.type === 'aiSpawn')).toMatchObject({ tribe: 1, province: AXO });
    expect(mem(s, 1).provinces[AXO].army).toBe(0);
    const l = s.save.game.realm.provinces.items[AXO].men[1];
    const soldiers = l.singles.filter(m => fighter(m)).length;
    expect(soldiers).toBe(army);
    expect(l.singles.length).toBeGreaterThan(army); // + рабочие и рабы PlaceWorkers
    const ev2 = leave(s);
    expect(ev2.find(e => e.type === 'aiMenToArmy')).toMatchObject({ tribe: 1, province: AXO, armies: army });
    expect(mem(s, 1).provinces[AXO].army).toBe(army);
    expect(l.singles.filter(m => fighter(m))).toEqual([]);
  });
  it('провинция игрока — ИИ не участвует; провинция сменила хозяина — люди к прежнему владельцу', () => {
    const s = afterInit();
    expect(enter(s, 25).some(e => e.type === 'aiSpawn')).toBe(false);
    expect(leave(s).some(e => e.type === 'aiMenToArmy')).toBe(false);
    enter(s, AXO);
    s.save.game.realm.provinces.items[AXO].owner = 0;
    expect(leave(s).find(e => e.type === 'aiMenToArmy')).toMatchObject({ tribe: 1 });
    const m = originalAi();
    m.provinceEnter!(s, 999, aiCtx(s));
    m.provinceLeave!(s, 25, 0, aiCtx(s));
    s.save.game.empireAI[1] = null;
    m.provinceEnter!(s, AXO, aiCtx(s));
    s.save.game.realm.provinces.items[AXO].owner = 1;
    m.provinceLeave!(s, AXO, 1, aiCtx(s));
  });
  it('поход доходит до провинции: Realm шлёт aiUnitEnters/aiArmyToUnit — ИИ исполняет (без unhandled)', () => {
    const s = afterInit(), realm = s.save.game.realm, ai = mem(s, 1);
    for (const i of ownIndices(ai, realm)) ai.provinces[i].army = armyCap(ai.provinces[i]);
    const target = neighbours(realm)[AXO].find(n => realm.provinces.items[n].owner !== 1)!;
    const owner = realm.provinces.items[target].owner;
    s.save.game.tribes[owner].relation[1] = 1; s.save.game.tribes[1].relation[owner] = 1;
    spawnUnit(s, 1, realm.provinces.items[AXO].town, realm.provinces.items[target].town, 300);
    s.timer.locks = 0;
    const ev = [];
    for (let d = 0; d < 60; d++) ev.push(...stepInPlace(s, { dtUs: realm.msPerDay * 1000 }, mods(), selap(), world));
    expect(ev.filter(e => e.type === 'unhandled' && /^ai/.test((e as { command: { type: string } }).command.type))).toEqual([]);
    expect(ev.some(e => e.type === 'aiBattle' || e.type === 'aiSpawn')).toBe(true);
  });
});
