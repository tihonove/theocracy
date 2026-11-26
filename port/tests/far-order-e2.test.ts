// Этап 24, кусок Е2 (лесопилка — тип Hut, 17): стройка после приказа «в здание» в дальнем виде (build-1 этапа 21, epites2 pf 1005).
//   FUN_081c0d60 (труба 0x1a): каждому выделенному — cProvince::vslot60 0x81d4140 (AssignMan), затем Man_CmdToBuilding;
//   FUN_081534f0: из очереди путей уходят только обслуженные запросы (unlink), остальные ждут квоты;
//   cBuilding::vslot55 0x81b4980 зовётся из прохода построек FUN_0813c1b0 — в cProvince::Do раньше людей (FUN_08147c40).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, type Building, type Command } from '../src/core/index.ts';
import { economyCommand, newBuilding } from '../src/economy/index.ts';
import { buildGrid, liveOf, postRequest, refreshOccupancy, RS, serviceQueue } from '../src/combat/index.ts';
import { buildingOps, buildingClass } from '../src/sound/buildings.ts';
import { ctxOf } from './lib/economy.ts';
import { field, put, setCell, BLD, type Field } from './lib/move.ts';

const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];

describe('приказ «в здание» назначает выделенных (FUN_081c0d60 → cProvince::vslot60 0x81d4140)', () => {
  function site(f: Field): Building {
    const b = newBuilding(f.s, BUILDING_TYPES.indexOf('Hut'), 0, 10, 10, f.params)!;
    prov(f).buildings.push(b);
    return b;
  }
  const cmd = (f: Field, b: Building, men: number[]): Command => ({ type: 'manToBuilding', tribe: 0, province: f.province, men, building: b.index });
  it('рабы назначаются по порядку набора, пока есть места; команда не съедается (ведёт модуль боя)', () => {
    const f = field(40, 40), b = site(f);
    const slaves = Array.from({ length: 12 }, (_, i) => put(f, 'Slave', 20 + 2 * (i % 6), 20 + 2 * Math.trunc(i / 6)));
    for (const m of slaves) m.workBuilding = 0;
    const order = [...slaves].reverse().map(m => m.index);
    const ctx = ctxOf(f.s, f.params);
    expect(economyCommand(f.s, cmd(f, b, order), { ...ctx, terrain: () => null } as never)).toBe(false);
    const got = order.filter(i => slaves.find(m => m.index === i)!.workBuilding === b.index);
    expect(got.length).toBe(b.assignedMen[25]);
    expect(got.length).toBeGreaterThan(0);
    expect(got.length).toBeLessThan(12);
    expect(got).toEqual(order.slice(0, got.length)); // первые по набору
  });
  it('вне открытой провинции — ничего (команду отвергнет модуль боя)', () => {
    const f = field(40, 40), b = site(f), m = put(f, 'Slave', 20, 20);
    m.workBuilding = 0;
    f.s.screen = { kind: 'realm' };
    economyCommand(f.s, cmd(f, b, [m.index]), ctxOf(f.s, f.params) as never);
    expect([m.workBuilding, b.assignedMen[25]]).toEqual([0, 0]);
  });
});

describe('очередь путей FUN_081534f0: обслуженные — из очереди, прочие ждут', () => {
  it('квота кончилась на волне — необслуженные остаются в очереди и обслуживаются следующим вызовом', () => {
    const f = field(40, 40), p = prov(f);
    const b = { index: 9, x: 5, y: 5, w: 2, h: 2, tribe: 0 } as Building;
    setCell(f, 5, 5, BLD);
    const men = Array.from({ length: 6 }, (_, i) => put(f, 'Slave', 60 + 2 * i, 60));
    const g = buildGrid(f.t); refreshOccupancy(g, p);
    for (const m of men) postRequest(g, p, m, { building: b });
    expect(p.combat!.queue).toHaveLength(6);
    serviceQueue(g, p, i => (i === 9 ? b : null), 1); // квота 1 — одна волна
    const done = men.filter(m => liveOf(m).mv.rsState !== RS.wave);
    expect(done).toHaveLength(1);
    expect(p.combat!.queue).toEqual(men.filter(m => !done.includes(m)).map(m => m.index));
    serviceQueue(g, p, i => (i === 9 ? b : null));
    expect(p.combat!.queue).toEqual([]);
    expect(men.every(m => liveOf(m).mv.rsState === RS.done)).toBe(true);
  });
});

describe('звук стройки видит людей внутри на начало кадра (vslot55 из FUN_0813c1b0 — раньше людей)', () => {
  it('вошёл в этом кадре — петли epites2 ещё нет; в следующем — есть', () => {
    const b = { type: BUILDING_TYPES.indexOf('Hut'), underConstruction: 1, workers: [7], assignedMen: [], stage: 0, unkB9: 0 } as unknown as Building;
    const c = buildingClass(b.type);
    expect(buildingOps(b, c, true, true, false, false, 0)).toEqual(['volBuild']);
    expect(buildingOps(b, c, true, true, false, false, 1)).toEqual(['volBuild', 'loopBuild']);
    expect(buildingOps(b, c, true, true, false, false)).toEqual(['volBuild', 'loopBuild']); // по умолчанию — как сейчас
  });
});
