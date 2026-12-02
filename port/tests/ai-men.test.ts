// Армия-число ↔ люди (ai.md §7; stages/11-ai/out/formulas.md): ArmyToMen 0x80519f0, SpawnArmy 0x8051e70, ArmyToUnit
// 0x8051fb0, MenToArmy 0x80520c0, StoreHeroes 0x8052200, PlaceWorkers 0x8051000; новый человек — как createMan экономики.
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, CASTES, IS_LEADER_CASTE, menOf, type GameState, type Man, type ManList } from '../src/core/index.ts';
import {
  aiDescr, armyCap, armyToMen, armyToUnit, menToArmy, newMan, placeWorkers, spawnArmy, spawnUnit, storeHeroes, indexAllocator,
} from '../src/ai/index.ts';
import { createMan } from '../src/economy/index.ts';
import { afterInit, aiCtx, mem, start } from './lib/ai.ts';
import { man } from './lib/realm.ts';

const c = (n: string) => CASTES.indexOf(n);
const AXO_CAPITAL = 22;

describe('новый человек ИИ = createMan экономики (cMan::cMan + конструктор + Man_RecalcStats)', () => {
  it('те же поля и тот же расход ГСЧ', () => {
    for (const k of [c('Swordsman'), c('MoJaguar'), c('JudasPriest2'), c('Farmer'), c('Cortes'), c('Shadow'), c('MitemObj'), c('Comm1')]) {
      const a = start(), b = start();
      const p = b.save.game.realm.provinces.items[0];
      const ea = createMan(a, a.save.game.realm.provinces.items[0], k, 1, 0, aiCtx(a));
      const eb = newMan(b, k, 1, ea.index, aiCtx(b));
      expect(eb, CASTES[k] ?? '').toEqual(ea);
      expect(b.rng.main).toEqual(a.rng.main);
      void p;
    }
  });
  it('номера — первый свободный с 1', () => {
    const s = start(), next = indexAllocator(s);
    const a = next(), b = next();
    expect(b).toBeGreaterThan(a);
    expect(menOf(s.save.game.realm.provinces.items[25].men[0]).some(m => m.index === a)).toBe(false);
  });
});

describe('SpawnArmy / ArmyToMen: игрок входит в провинцию ИИ', () => {
  it('n = min(армия, 1500); состав по весам; опыт 0…333; порядок: отряды (лидеры, герои), потом одиночки по созданию', () => {
    const s = afterInit(), ctx = aiCtx(s), ai = mem(s, 1), d = aiDescr(ctx, 1)!;
    const before = ai.provinces[AXO_CAPITAL].army;
    const p = s.save.game.realm.provinces.items[AXO_CAPITAL];
    const n = spawnArmy(s, ai, d, AXO_CAPITAL, ctx);
    expect(ai.provinces[AXO_CAPITAL].army).toBe(0);
    const l = p.men[1];
    const fighters = [...l.groups.map(g => g.leader), ...l.singles];
    expect(fighters).toHaveLength(n);
    const soldiers = l.singles.filter(m => m.caste === c('Swordsman') || m.caste === c('Spearman') || m.caste === c('Archer')).length;
    const heroes = l.groups.length;
    expect(l.singles.length + heroes).toBe(n);
    expect(l.singles.length).toBe(before); // все созданные — бойцы (жрецы, шпионы — тоже), n уменьшается на каждого
    expect(soldiers).toBeGreaterThan(before * 0.9);
    expect(l.singles.every(m => m.xp >= 0 && m.xp <= 333 && m.x === 0xffff && m.voidPosReason === 0)).toBe(true);
    expect(l.groups.every(g => IS_LEADER_CASTE[g.leader.caste])).toBe(true);
    expect(ctx.events.filter(e => e.type === 'aiHero')).toHaveLength(2);
  });
  it('доля p = 100 при n ≥ Σармий: все герои приходят; верховный жрец — у сферы с пирамидой 2-го уровня', () => {
    const s = afterInit(), ctx = aiCtx(s), ai = mem(s, 1), d = aiDescr(ctx, 1)!;
    for (const x of ai.provinces) x.army = 0;
    s.save.game.realm.provinces.items[31].buildings.push({ ...s.save.game.realm.provinces.items[25].buildings[0], type: BUILDING_TYPES.indexOf('Pyramd2'), index: 7999 });
    const list: ManList = { groups: [], singles: [] };
    const men = armyToMen(s, ai, d, list, 200, ctx);
    expect(ai.men.groups).toHaveLength(0);
    expect(list.groups.map(g => g.leader.caste)).toEqual([34, 34]);
    const moon = men.filter(m => m.caste === c('JudasPriest2'));
    expect(moon.length).toBeGreaterThan(0);
    expect(moon.map(m => m.isHighPriest)).toEqual([1, ...moon.slice(1).map(() => 0)]);
    expect(moon[0].poisonImmune).toBe(1);
    expect(men.filter(m => m.caste === c('JudasPriest')).every(m => m.isHighPriest === 0)).toBe(true);
  });
  it('провинция миссии — армия 0, людей нет', () => {
    const s = afterInit(), ctx = aiCtx(s), ai = mem(s, 5), d = aiDescr(ctx, 5)!;
    ai.provinces[2].army = 100;
    expect(spawnArmy(s, ai, d, 2, ctx)).toBe(0);
    expect(ai.provinces[2].army).toBe(0);
    expect(spawnArmy(s, ai, d, 99, ctx)).toBe(0);
  });
});

describe('MenToArmy / StoreHeroes: игрок выходит', () => {
  it('живые бойцы → армия, люди исчезают; герои — в запас; члены отряда героя — в одиночки и тоже в армию', () => {
    const s = afterInit(), ctx = aiCtx(s), ai = mem(s, 1), d = aiDescr(ctx, 1)!;
    spawnArmy(s, ai, d, AXO_CAPITAL, ctx);
    const l = s.save.game.realm.provinces.items[AXO_CAPITAL].men[1];
    const total = l.singles.length;
    const hero = l.groups[0];
    hero.members.push(l.singles.pop()!);
    l.groups.push({ leader: man(c('MoJaguar'), 1, 9001), members: [man(c('Jaguar'), 1, 9002)] });
    l.singles.push(man(c('Slave'), 1, 9003), man(c('Archer'), 1, 9004, { cur: [0, 0, 0, 0] }));
    const heroesBefore = ai.men.groups.length + l.groups.filter(g => g.leader.caste === c('Spearman_Hero')).length;
    const n = menToArmy(s, ai, AXO_CAPITAL, ctx.params);
    expect(n).toBe(total + 2); // + MoJaguar и его Jaguar (член → одиночка); раб — не боец; мёртвый лучник — нет
    expect(ai.provinces[AXO_CAPITAL].army).toBe(n);
    expect(ai.men.groups.length).toBe(heroesBefore);
    expect(ai.men.groups.every(g => g.members.length === 0)).toBe(true);
    expect(l.groups).toEqual([]);
    expect(l.singles.map(m => m.index)).toEqual([9004]);
  });
  it('провинция миссии или без людей племени — ничего', () => {
    const s = afterInit(), ai = mem(s, 7);
    expect(menToArmy(s, ai, 2, aiCtx(s).params)).toBe(0);
    expect(storeHeroes(s, mem(s, 8 as never) ?? ai, 2, aiCtx(s).params)).toBe(0);
    s.save.game.realm.provinces.items[22].men[1] = undefined as never;
    expect(menToArmy(s, mem(s, 1), 22, aiCtx(s).params)).toBe(0);
    expect(storeHeroes(s, mem(s, 1), 22, aiCtx(s).params)).toBe(0);
  });
});

describe('PlaceWorkers 0x8051000: рабочие и рабы по заполненности', () => {
  function withFarm(s: GameState, prov: number): number {
    const p = s.save.game.realm.provinces.items[prov];
    p.buildings = [];
    const base = s.save.game.realm.provinces.items[25].buildings.find(b => b.type === BUILDING_TYPES.indexOf('Farm1'))!;
    p.buildings.push({ ...structuredClone(base), workers: [], menInside: 0, underConstruction: 0, unkB9: 0, tribe: p.owner, index: 7777 });
    return p.buildings.length - 1;
  }
  it('f = min(100, бойцы·100/(cap+1)); рабочих workerPercent·k/100 (не больше мест), рабов slavePercent·k/100', () => {
    const s = afterInit(), ctx = aiCtx(s), ai = mem(s, 1), d = aiDescr(ctx, 1)!;
    const bi = withFarm(s, AXO_CAPITAL);
    spawnArmy(s, ai, d, AXO_CAPITAL, ctx);
    const p = s.save.game.realm.provinces.items[AXO_CAPITAL];
    const fighters = p.men[1].singles.length + p.men[1].groups.length;
    const f = Math.min(100, Math.floor((fighters * 100) / (armyCap(ai.provinces[AXO_CAPITAL]) + 1)));
    const room = ctx.params.FARM1_ROOM_FOR_PEOPLE, k = Math.floor((room * f) / 100);
    const before = p.men[1].singles.length;
    const made = placeWorkers(s, ai, d, AXO_CAPITAL, ctx);
    const w = Math.floor((25 * k) / 100), sl = Math.floor((25 * k) / 100);
    expect(made).toBe(w + sl);
    const added = p.men[1].singles.slice(before);
    expect(added.map(m => m.caste)).toEqual([...new Array(w).fill(c('Farmer')), ...new Array(sl).fill(c('Slave'))]);
    expect(p.buildings[bi].workers).toEqual(added.map(m => m.index));
  });
  it('этап 50, п. 16: созданный в постройке — в первую дыру слотов (AddMan 0x81b40d0)', () => {
    const s = afterInit(), ctx = aiCtx(s), ai = mem(s, 1), d = aiDescr(ctx, 1)!;
    const bi = withFarm(s, AXO_CAPITAL);
    const p = s.save.game.realm.provinces.items[AXO_CAPITAL];
    p.buildings[bi].workers = [0, 9999]; p.buildings[bi].menInside = 1; // число: дыра в слоте 0, в слоте 1 — кто-то
    spawnArmy(s, ai, d, AXO_CAPITAL, ctx);
    const before = p.men[1].singles.length;
    if (placeWorkers(s, ai, d, AXO_CAPITAL, ctx) === 0) return;
    expect(p.buildings[bi].workers.slice(0, 2)).toEqual([p.men[1].singles[before].index, 9999]); // число: 9999 — на месте
  });
  it('полная постройка: рабочих нет, рабы — «в точке»; испанцы и миссии — ничего', () => {
    const s = afterInit(), ctx = aiCtx(s), ai = mem(s, 1), d = aiDescr(ctx, 1)!;
    const bi = withFarm(s, AXO_CAPITAL);
    const p = s.save.game.realm.provinces.items[AXO_CAPITAL];
    p.buildings[bi].workers = new Array(ctx.params.FARM1_ROOM_FOR_PEOPLE).fill(0).map((_, i) => 8000 + i);
    spawnArmy(s, ai, d, AXO_CAPITAL, ctx);
    const before = p.men[1].singles.length;
    placeWorkers(s, ai, d, AXO_CAPITAL, ctx);
    const added = p.men[1].singles.slice(before);
    expect(added.every(m => m.caste === c('Slave') && m.building === 0)).toBe(true);
    expect(placeWorkers(s, mem(s, 6), d, AXO_CAPITAL, ctx)).toBe(0);
    expect(placeWorkers(s, mem(s, 5), d, 2, ctx)).toBe(0);
  });
});

describe('ArmyToUnit 0x8051fb0: отряд ИИ входит в провинцию игрока с людьми', () => {
  it('армия-число → люди отряда (отряды, потом одиночки), учёт едоков', () => {
    const s = afterInit(), ctx = aiCtx(s), ai = mem(s, 1), d = aiDescr(ctx, 1)!;
    const realm = s.save.game.realm;
    const u = spawnUnit(s, 1, realm.provinces.items[AXO_CAPITAL].town, realm.provinces.items[25].town, 50);
    const n = armyToUnit(s, ai, d, u, 50, ctx);
    const unit = realm.realmUnits.items[u];
    expect(unit.men.singles.length + unit.men.groups.length).toBe(n);
    expect(unit.fields[3]).toBe(n - unit.men.singles.filter(m => m.caste === c('Jaguar')).length);
    expect(armyToUnit(s, ai, d, 999, 5, ctx)).toBe(0);
  });
});
