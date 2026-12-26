// Этап 104: причины расхождения партии save09 с эталоном — по тесту на каждую (stages/104-save09-divergence/out/research.md).
// Числа людей и номера — подмостки; правила — код оригинала (адреса в названиях), в эталоне сверены сценарием save09-104.test.ts.
import { describe, expect, it } from 'vitest';
import { CASTES, addDays, dieOffMap, menOf, resolveModules, stepInPlace, type GameState, type ManList, type Province } from '../src/core/index.ts';
import { C, animalPeriod, cloneAsCaste, createMan, newBuilding, provincesPass, putInBuilding, VOID_REASON } from '../src/economy/index.ts';
import { aiDescr, armyToMen } from '../src/ai/index.ts';
import { transferTribe } from '../src/realm/province.ts';
import { REGISTRY } from '../src/registry.ts';
import { ctxOf, hall, selap, start, typeId } from './lib/economy.ts';
import { afterInit, aiCtx, mem } from './lib/ai.ts';

const P = selap();
const DAY = 86400; // число: секунд в сутках
const GHOST = 10; // число: cMan.doing — призрак

/** Проход экономики спустя `days` суток. */
function pass(s: GameState, days = 1) { const c = ctxOf(s); s.save.game.realm.day = addDays(s.save.game.realm.day, days); provincesPass(s, c); return c; }

/** Провинция игрока с логовом лам: погонщик внутри, у него `had` лам, кукурузы вдоволь. */
function lair(had: number) {
  const s = start(), p = hall(s), ctx = ctxOf(s);
  const b = newBuilding(s, typeId('Lamal'), 0, 1, 1, P)!;
  b.underConstruction = 0; b.stage = 2; b.needLeft.fill(0);
  p.buildings.push(b);
  const driver = createMan(s, p, C.LamaDriver, 0, VOID_REASON.none, ctx);
  putInBuilding(b, driver); driver.workBuilding = b.index; b.assignedMen[C.LamaDriver] = 1;
  const g = p.men[0].groups.find(x => x.leader === driver)!;
  for (let i = 0; i < had; i++) { const m = createMan(s, p, C.Lama, 0, VOID_REASON.none, ctx); p.men[0].singles.pop(); g.members.push(m); }
  b.birthTimer = animalPeriod(b, P);
  p.lastEmulateDay = p.lastEatDay = s.save.game.realm.day;
  const lamas = () => menOf(p.men[0]).filter(m => m.caste === C.Lama).length;
  return { s, p, b, g, lamas, periodDays: animalPeriod(b, P) / DAY };
}

describe('1. AnimalBuilding_AssignToMaster 0x81b9470: хозяин заполнился посреди вызова', () => {
  const FULL = P.LAMADRIVER_INFERIORS;
  it('не хватало двух — за пять периодов рождаются пять: двое в отряд, трое одиночками (Man_AddInferior сверх предела не берёт)', () => {
    const { s, p, g, lamas, periodDays } = lair(FULL - 2);
    pass(s, periodDays * 5);
    expect(lamas()).toBe(FULL + 3);
    expect(g.members).toHaveLength(FULL);
    expect(p.men[0].singles.filter(m => m.caste === C.Lama)).toHaveLength(3);
  });
  it('полон с начала вызова — хозяина нет, никто не рождается', () => {
    const { s, lamas, periodDays } = lair(FULL);
    pass(s, periodDays * 5);
    expect(lamas()).toBe(FULL);
  });
  it('новорождённый в отряде пересчитан с процентами командира (Man_AddInferior +0x34e)', () => {
    const { s, g, periodDays } = lair(0);
    pass(s, periodDays);
    const m = g.members[0], alone = createMan(start(), hall(start()), C.Lama, 0, VOID_REASON.none, ctxOf(start()));
    expect(m.max[1]).toBe(Math.min(25000, Math.trunc((alone.max[1] * g.leader.leadPct[1]) / 100))); // число: потолок ST, проценты
  });
});

describe('2. Man_AddHP 0x80988c0: пересчёт каждые сутки по нынешнему племени', () => {
  it('люди племени 4 в провинции игрока: за сутки характеристики — как у своих', () => {
    const s = start(), p = hall(s), ctx = ctxOf(s), sword = CASTES.indexOf('Swordsman');
    const ours = createMan(s, p, sword, 0, VOID_REASON.none, ctx);
    const theirs = createMan(s, p, sword, 4, VOID_REASON.none, ctx); // число: Iztahuacan — качество 110/100/110/90
    expect(theirs.max).not.toEqual(ours.max);
    transferTribe(p, 4, 0);
    p.lastEatDay = s.save.game.realm.day;
    pass(s);
    expect(theirs.max).toEqual(ours.max);
    expect(theirs.cur).toEqual(theirs.max);
  });
});

describe('3. cProvince::vslot45 0x81d3be0: смена племени в закрытой провинции', () => {
  it('маска племён +0x1a0 — новое племя, старшая половина прежняя; подчинённый в постройке выходит (FUN_081d7c50)', () => {
    const { s, p, b, g } = lair(1);
    putInBuilding(b, g.members[0]);
    p.men[4] = { groups: [], singles: [] };
    transferTribe(p, 0, 4);
    for (const m of [g.leader, g.members[0]]) {
      expect([m.tribe, m.unk1a0]).toEqual([4, 0x10000 | (1 << 4)]); // число: бит «жив» и бит племени
      expect([m.building, m.voidPosReason, m.unk100]).toEqual([0, VOID_REASON.fromBuilding, b.index]);
    }
    expect([b.menInside, b.tribe]).toEqual([0, 4]);
    void s;
  });
});

describe('4. cEmpireAI::ArmyToMen 0x80519f0: герой из запаса без места', () => {
  it('Man_SetPos(−1, −1) стирает подклетку posFlags, старшие биты остаются', () => {
    const s = afterInit(), ctx = aiCtx(s), ai = mem(s, 1), heroes = ai.men.groups.map(g => g.leader);
    expect(heroes.length).toBeGreaterThan(0);
    for (const h of heroes) h.unkF8 = 0x84; // число: бит выделения и подклетка
    for (const x of ai.provinces) x.army = 0;
    const list: ManList = { groups: [], singles: [] };
    armyToMen(s, ai, aiDescr(ctx, 1)!, list, 200, ctx); // число: доля 100 % — приходят все
    expect(heroes.map(h => h.unkF8)).toEqual(heroes.map(() => 0x80));
  });
});

describe('5. Man_CloneAsCaste 0x81bed40: призрак держит номер до Province_EatHealBirth', () => {
  it('двое обучены подряд — номера призраков разные; после еды призраков нет', () => {
    const s = start(), p = hall(s), ctx = ctxOf(s);
    const [a, b] = p.men[0].singles.filter(m => m.caste === C.Slave), was = [a.index, b.index];
    const na = cloneAsCaste(s, p, a, C.Farmer, ctx)!, nb = cloneAsCaste(s, p, b, C.Farmer, ctx)!;
    expect([na.index, nb.index]).toEqual(was);
    expect([a.doing, b.doing]).toEqual([GHOST, GHOST]);
    expect(p.men[0].singles).toEqual(expect.arrayContaining([a, b]));
    expect(b.index).not.toBe(a.index);
    p.lastEatDay = s.save.game.realm.day;
    pass(s);
    expect(menOf(p.men[0]).some(m => m.doing === GHOST)).toBe(false);
  });
});

describe('6. Man_Die в закрытой провинции (Dragon1 0x82134e0, испанцы)', () => {
  const ghosts = (p: Province) => p.men.flatMap(l => (l ? menOf(l) : [])).filter(m => m.doing === GHOST);
  it('погибший в постройке — «вышел из неё», без места (Man_Vaporize → vslot36)', () => {
    const { p, b, g } = lair(0);
    Object.assign(g.leader, { x: 155, y: 106, unkF8: 0x89, voidPosReason: 3 }); // число: место на карте с подклеткой
    dieOffMap(p, g.leader);
    expect([g.leader.voidPosReason, g.leader.unk100, g.leader.x, g.leader.y, g.leader.unkF8, g.leader.cur[0], g.leader.doing])
      .toEqual([VOID_REASON.fromBuilding, b.index, 0xffff, 0xffff, 0x80, 0, GHOST]); // число: (−1, −1) как u16
  });
  it('провинция ушла испанцам: погибшие остаются в списках и держат номера', () => {
    const { s, p, g } = lair(0);
    const i = s.save.game.realm.provinces.items.indexOf(p);
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'provinceChangeOwner', province: i, tribe: 6, chain: false }] }, resolveModules('realm=original', REGISTRY), P);
    expect(ghosts(p)).toContain(g.leader);
  });
});
