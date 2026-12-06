// Этап 47, замечание 21 (stages/47-feedback-9/out/research-21.md §1): логово лам по звеньям цепочки оригинала.
// Звенья 📖 (код: cBld_Lamal, cSchoolBuilding::vslot13 0x81b8c60, cAnimalBuilding::vslot15 0x81b9470, cBuilding::vslot9
// AssignMan 0x81b5ca0, cProvince::vslot64 0x81d43d0, cVOBldMIB::Notify 0x80e1f70); ✅ — запись эталона x21a (раб 1279 →
// погонщик, назначен логову, снаружи в закрытой провинции).
import { describe, expect, it } from 'vitest';
import { addDays, type Building, type GameState, type Man, type Province } from '../src/core/index.ts';
import { assignWorkers, C, createMan, masterCasteOf, newBuilding, provincesPass, putInBuilding } from '../src/economy/index.ts';
import { ctxOf, hall, selap, start, typeId, type TestCtx } from './lib/economy.ts';

const P = selap();
const DAY = 86400; // число: секунд в сутках (DAY_SECONDS)

const CORN = 0, CORN_KEEP = 300; // число: ресурс 0 — кукуруза; подмостки: склад кукурузы держим полным (ламы едят — иначе голод)
function days(s: GameState, n: number, ctx: TestCtx, feed = true): void {
  const store = hall(s).buildings.find(b => b.type === typeId('Store1'))!;
  for (let i = 0; i < n; i++) {
    if (feed) store.stock[CORN] = CORN_KEEP;
    s.save.game.realm.day = addDays(s.save.game.realm.day, 1); provincesPass(s, ctx);
  }
}
function lair(s: GameState): Building {
  const b = newBuilding(s, typeId('Lamal'), 0, 1, 1, P)!;
  b.underConstruction = 0; b.stage = 2; b.needLeft.fill(0);
  hall(s).buildings.push(b);
  return b;
}
/** Готовый погонщик (консоль `man lamadriver 0 1`): createMan кладёт касту-командира в список командиров. */
const driver = (s: GameState, ctx: TestCtx): Man => createMan(s, hall(s), C.LamaDriver, 0, 0, ctx);
const squad = (p: Province, m: Man): Man[] => p.men[0].groups.find(g => g.leader === m)?.members ?? [];
const lamas = (p: Province): Man[] => p.men[0].groups.flatMap(g => g.members).filter(m => m.caste === C.Lama);

describe('замечание 21: логово лам (cBld_Lamal)', () => {
  it('мастер логова (vslot20) — погонщик / хозяин ягуаров: AssignMan назначает их', () => {
    const s = start();
    const b = lair(s), j = newBuilding(s, typeId('Jaguarlair'), 0, 1, 1, P)!;
    expect([masterCasteOf(b), masterCasteOf(j)]).toEqual([C.LamaDriver, C.MoJaguar]);
    const ctx = ctxOf(s), d = driver(s, ctx);
    expect(assignWorkers(hall(s), b, C.LamaDriver, 1, P)).toBe(1); // «+» погонщика: сперва список командиров (Notify)
    expect(d.workBuilding).toBe(b.index);
  });

  it('обучение: раб внутри → через LAMADRIVER_LEARN_IN_DAYS погонщик, назначен логову, в закрытой провинции — снаружи ✅ x21a', () => {
    const s = start(), p = hall(s), b = lair(s), ctx = ctxOf(s);
    expect(assignWorkers(p, b, C.Slave, 1, P)).toBe(1);
    const slave = p.men[0].singles.find(m => m.workBuilding === b.index)!;
    putInBuilding(b, slave);
    const idx = slave.index;
    days(s, P.LAMADRIVER_LEARN_IN_DAYS - 1, ctx);
    expect(slave.caste).toBe(C.Slave);
    days(s, 1, ctx);
    const drv = p.men[0].groups.map(g => g.leader).find(m => m.index === idx)!;
    expect(drv.caste).toBe(C.LamaDriver);
    expect([b.assignedMen[C.Slave], b.assignedMen[C.LamaDriver], drv.workBuilding, drv.building, b.menInside]).toEqual([0, 1, b.index, 0, 0]);
  });

  it('ученик — последний раб по местам логова (+0x94), не по списку провинции ✅ b10', () => {
    // School_EducationEmulation 0x81b8c60: обход всех занятых мест, кандидат — каждый раб (последний остаётся). Эталон b10:
    // места [1273, 1279, 795, 1288, 1282] — учится 1282; порт до правки брал последнего по списку одиночек (1288).
    const s = start(), p = hall(s), b = lair(s), ctx = ctxOf(s);
    expect(assignWorkers(p, b, C.Slave, 3, P)).toBe(3);
    const [a, c, e] = p.men[0].singles.filter(m => m.workBuilding === b.index);
    for (const m of [c, e, a]) putInBuilding(b, m); // места: c, e, a — последний по местам a, по списку — e
    const ia = a.index;
    days(s, P.LAMADRIVER_LEARN_IN_DAYS, ctx);
    expect(p.men[0].groups.map(g => g.leader).filter(m => m.caste === C.LamaDriver).map(m => m.index)).toEqual([ia]);
    expect([c.caste, e.caste]).toEqual([C.Slave, C.Slave]);
  });

  it('погонщик снаружи (назначен, не в логове) лам не получает: vslot64 ищет только не-командиров; таймер — период − остаток', () => {
    const s = start(), p = hall(s), b = lair(s), ctx = ctxOf(s), d = driver(s, ctx);
    assignWorkers(p, b, C.LamaDriver, 1, P);
    days(s, P.LLAIR_LAMA_BIRTH * 3, ctx);
    expect(squad(p, d)).toEqual([]);
    expect(b.birthTimer).toBe(P.LLAIR_LAMA_BIRTH * DAY);
  });

  it('погонщик внутри: лама раз в LLAIR_LAMA_BIRTH суток, внутри — пока мест (room) хватает, дальше — снаружи; все — его отряд', () => {
    const s = start(), p = hall(s), b = lair(s), ctx = ctxOf(s), d = driver(s, ctx);
    assignWorkers(p, b, C.LamaDriver, 1, P); putInBuilding(b, d);
    days(s, P.LLAIR_LAMA_BIRTH - 1, ctx);
    expect(squad(p, d)).toEqual([]);
    days(s, 1, ctx);
    expect(squad(p, d).map(m => [m.caste, m.building, m.voidPosReason])).toEqual([[C.Lama, b.index, 3]]); // число: +0xfc = 3 ✅ a1
    days(s, P.LLAIR_LAMA_BIRTH * (P.LAMADRIVER_INFERIORS - 1), ctx);
    const sq = squad(p, d);
    expect(sq.length).toBe(P.LAMADRIVER_INFERIORS);
    // погонщик + 9 лам внутри = LLAIR_ROOM_FOR_PEOPLE; десятая — снаружи: +0xfc = 2, +0x100 = логово
    expect(b.menInside).toBe(P.LLAIR_ROOM_FOR_PEOPLE);
    expect(sq.filter(m => m.building === b.index).length).toBe(P.LLAIR_ROOM_FOR_PEOPLE - 1);
    const out = sq.find(m => m.building === 0)!;
    expect([out.voidPosReason, out.unk100]).toEqual([2, b.index]);
  });

  it('полный погонщик внутри — приказ «выйти» (FUN_080a8b60) и пропуск; ламу получает следующий погонщик по порядку мест', () => {
    const s = start(), p = hall(s), b = lair(s);
    const left: number[] = [];
    const ctx: TestCtx = { ...ctxOf(s), leaveOrder: (m: Man) => { left.push(m.index); } };
    const d1 = driver(s, ctx), d2 = driver(s, ctx);
    assignWorkers(p, b, C.LamaDriver, 2, P); putInBuilding(b, d1); putInBuilding(b, d2);
    for (let i = 0; i < P.LAMADRIVER_INFERIORS; i++) { // d1 уже полный (лам ему дали заранее, снаружи)
      const l = createMan(s, p, C.Lama, 0, 2, ctx);
      p.men[0].singles = p.men[0].singles.filter(x => x !== l);
      p.men[0].groups.find(g => g.leader === d1)!.members.push(l);
    }
    days(s, P.LLAIR_LAMA_BIRTH, ctx);
    expect(left).toEqual([d1.index]);
    expect([squad(p, d1).length, squad(p, d2).length]).toEqual([P.LAMADRIVER_INFERIORS, 1]);
  });

  it('один полный погонщик внутри и других нет — ламы нет, таймер на новый срок', () => {
    const s = start(), p = hall(s), b = lair(s), ctx = ctxOf(s), d = driver(s, ctx);
    assignWorkers(p, b, C.LamaDriver, 1, P); putInBuilding(b, d);
    days(s, P.LLAIR_LAMA_BIRTH * (P.LAMADRIVER_INFERIORS + 2), ctx);
    expect(squad(p, d).length).toBe(P.LAMADRIVER_INFERIORS);
    expect(lamas(p).length).toBe(P.LAMADRIVER_INFERIORS);
  });

  it('нет кукурузы в провинции — таймер стоит (vslot68)', () => {
    const s = start(), p = hall(s), b = lair(s), ctx = ctxOf(s), d = driver(s, ctx);
    assignWorkers(p, b, C.LamaDriver, 1, P); putInBuilding(b, d);
    for (const x of p.buildings) x.stock[0] = 0; // число: ресурс 0 — кукуруза
    for (const m of p.men.flatMap(l => [...l.singles, ...l.groups.flatMap(g => [g.leader, ...g.members])])) m.cargo[0] = 0;
    const t = b.birthTimer;
    days(s, 3, ctx, false);
    expect(b.birthTimer).toBe(t);
  });
});
