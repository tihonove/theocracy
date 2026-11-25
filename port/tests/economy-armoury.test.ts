// Цикл оружейной Hall of Wonders → Wonderbow (src/economy/armoury.ts) — этап 23. У каждой формулы — адрес функции
// оригинала (разбор — stages/23-mechanics/out/wonderbow.md); числа рецепта — selap.txt (params.tsv: H_ARMOURER_*).
// Сверка с эталоном — tests/wonderbow-oracle.test.ts (сценарии wb-cycle, wb-nowood, wb-short).
import { describe, expect, it } from 'vitest';
import { menOf, provinceStock, type Building, type GameEvent, type GameState, type Man } from '../src/core/index.ts';
import {
  applyCache, ARM, ARM_UNK18C, armouryDaysLeft, armouryDaysLeftOf, armouryEmulate, armouryOf, armouryRecipe, armourySlavesShort,
  armouryStep, armouryWorking, assign, C, emulateBuilding, newBuilding, newCache, putInBuilding, R, recount, afterLoad, transportPercent,
  type EmuCtx,
} from '../src/economy/index.ts';
import { ctxOf, hall, hallIndex, selap, start, typeId, withParams } from './lib/economy.ts';

const P = selap();
const DAY = 86400; // число: секунд в сутках (DAY_SECONDS)

describe('рецепт — ArmouryBuilding_SetRecipe 0x81bcdf0 (конструкторы cBld_Armourer 0x827e790 / 0x827e8c0)', () => {
  it('itemTime = H_ARMOURER_SLAVE_CATAPULT_IN_HOURS · 3600, дерева 50, рабов 5 (params.tsv 439–441)', () => {
    expect(armouryRecipe(P)).toEqual({ itemTime: 480 * 3600, woodPerItem: 50, slavesPerItem: 5 });
    expect(armouryRecipe(withParams({ H_ARMOURER_SLAVE_CATAPULT_IN_HOURS: 24, H_ARMOURER_WoodToCatapult: 3, H_ARMOURER_SLAVE_IN_CATAPULT: 2 })))
      .toEqual({ itemTime: 86400, woodPerItem: 3, slavesPerItem: 2 });
  });
});

describe('шаг и числа панели — cBld_Armourer::vslot12 0x827ec70, vslot64 0x827f830, cArmouryBuilding::vslot62 0x81bccf0', () => {
  it('шаг = itemTime / рабы (uint): 10 рабов — 2 суток на единицу дерева, 3 — 6⅔, 0 — цикла нет', () => {
    expect([armouryStep(1728000, 10), armouryStep(1728000, 3), armouryStep(1728000, 5), armouryStep(1728000, 0)]).toEqual([172800, 576000, 345600, 0]);
  });
  it.each([
    [5, 0, 10, 0], [5, 0, 3, 2], [5, 3, 0, 2], [5, 5, 0, 0], [5, 2, 2, 1], [5, 6, 0, 0xffffffff], // need uint: −1 → 0xffffffff
  ])('не хватает рабов: рецепт %i, ушло %i, назначено %i → %i', (per, used, asg, want) => {
    expect(armourySlavesShort(per, used, asg)).toBe(want);
  });
  it.each([
    [50, 1728000, 10, 681, 100], [25, 1728000, 10, 681, 50], [1, 1728000, 10, 1, 2], [2, 1728000, 3, 10, 13], [0, 1728000, 5, 10, 0],
    [50, 1728000, 0, 681, -1], [50, 1728000, 10, 0, -1],
  ])('Days left: дерева осталось %i, itemTime %i, рабов %i, дерева в провинции %i → %i', (left, t, n, wood, want) => {
    expect(armouryDaysLeft(left, t, n, wood)).toBe(want);
  });
  it('«работает»: дерево нужно, в провинции есть, рабы есть', () => {
    expect([armouryWorking(1, 1, 1), armouryWorking(0, 1, 1), armouryWorking(1, 0, 1), armouryWorking(1, 1, 0)]).toEqual([true, false, false, false]);
  });
});

// ------------------------------------------------------------------ ход цикла на новой партии

interface Rig { s: GameState; b: Building; e: EmuCtx; events: GameEvent[] }
/** Новая партия, готовая оружейная (как консоль эталона `building armoury` с Shift), рабов назначено n. */
function rig(n: number, params = P): Rig {
  const s = start(), p = hall(s);
  const b = newBuilding(s, typeId('Armourer'), s.save.game.playerTribe, 1, 1, params)!; // число: клетка (без карты — не важна)
  b.underConstruction = 0; b.stage = 2; b.needLeft.fill(0); // число: стадия «готово»
  p.buildings.push(b);
  const free = p.men[b.tribe].singles.filter(m => m.caste === C.Slave && !m.workBuilding);
  for (const m of free.slice(0, n)) assign(p, m, b, params);
  const ctx = ctxOf(s, params);
  const L = recount(s.save.game, p, params);
  return { s, b, e: { st: s, p, index: hallIndex(s), L, c: newCache(L), params, ctx }, events: ctx.events };
}
const days = (r: Rig, d: number) => { for (let k = 0; k < d; k++) armouryEmulate(r.e, r.b, DAY); };
const men = (r: Rig, caste: number): Man[] => r.e.p.men.flatMap(l => menOf(l)).filter(m => m.caste === caste);

describe('cBld_Armourer::vslot12 0x827ec70 — ход цикла', () => {
  it('новое здание: armoury [0, 0, 1, 0] (+0x18c = 1 — конструктор 0x827e790); после загрузки +0x18c = 1 (0x827e8c0)', () => {
    const r = rig(0);
    expect(r.b.armoury).toEqual([0, 0, ARM_UNK18C, 0]);
    r.b.armoury![ARM.unk18c] = 7; // число: что угодно в потоке
    afterLoad(r.s, P);
    expect(r.b.armoury![ARM.unk18c]).toBe(ARM_UNK18C);
    const x = { ...r.b, armoury: undefined } as Building;
    expect(armouryOf(x)).toEqual([0, 0, 1, 0]);
  });
  it('без рабов — ничего (workTime не копится)', () => {
    const r = rig(0); days(r, 5);
    expect(r.b.armoury).toEqual([0, 0, 1, 0]);
  });
  it('10 рабов: единица дерева за 2 суток — из запасов провинции (кэш have), workTime копится и вычитается', () => {
    const r = rig(10);
    const wood = r.e.c.have[R.wood];
    days(r, 1);
    expect(r.b.armoury).toEqual([0, 0, 1, DAY]);
    days(r, 1);
    expect(r.b.armoury).toEqual([0, 1, 1, 0]);
    expect(r.e.c.have[R.wood]).toBe(wood - 1);
    expect(r.e.c.added[R.wood]).toBe(0);
  });
  it('дерево на складе самого здания берётся первым: have−1, added−1, stock−1 (Building_TakeStock)', () => {
    const r = rig(10);
    r.b.stock[R.wood] = 3;
    days(r, 2);
    expect([r.b.stock[R.wood], r.e.c.added[R.wood], r.b.armoury![ARM.woodUsed]]).toEqual([2, -1, 1]);
  });
  it('дерева нет ни в здании, ни в провинции — выход: шаг потерян, woodUsed стоит', () => {
    const r = rig(10);
    r.e.c.have[R.wood] = 0;
    days(r, 4);
    expect(r.b.armoury).toEqual([0, 0, 1, 0]);
  });
  it('изделие: 50-я единица → 5 рабов гибнут (сначала внутри здания, потом снаружи), Wonderbow каста 40 без места, +0xfc 2, +0x100 здание', () => {
    const r = rig(10);
    const asg = r.e.p.men[r.b.tribe].singles.filter(m => m.workBuilding === r.b.index);
    putInBuilding(r.b, asg[9]); putInBuilding(r.b, asg[8]); // число: двое внутри (дошли)
    r.b.armoury![ARM.woodUsed] = 49; // число: последняя единица
    days(r, 2);
    const died = r.events.filter(e => e.type === 'armourySlaveDied').map(e => (e as { man: number }).man);
    expect(died).toEqual([asg[9].index, asg[8].index, asg[0].index, asg[1].index, asg[2].index]);
    expect(r.events.filter(e => e.type === 'armourySlaveDied').map(e => (e as { needed: number }).needed)).toEqual([4, 3, 2, 1, 0]);
    for (const m of [asg[9], asg[0]]) expect([m.cur[0], m.doing, m.workBuilding]).toEqual([0, 10, 0]); // число: призрак 10
    expect([asg[9].building, asg[9].voidPosReason, asg[9].unk100, r.b.workers]).toEqual([0, 2, r.b.index, []]); // число: LeaveBuilding +0xfc 2
    expect(r.b.assignedMen[C.Slave]).toBe(5);
    const wb = men(r, C.Dragonkiller);
    expect(wb.length).toBe(1);
    expect([wb[0].tribe, wb[0].voidPosReason, wb[0].unk100, wb[0].x, wb[0].y, wb[0].cur[0] > 0]).toEqual([r.b.tribe, 2, r.b.index, 0xffff, 0xffff, true]); // число: +0xfc 2, нет места 0xffff
    expect(r.b.armoury).toEqual([0, 0, 1, 0]);
    expect(r.events.some(e => e.type === 'wonderbowMade')).toBe(true);
  });
  it('рабов меньше рецепта: 3 гибнут, назначенных 0 — выход, slavesUsed 3, woodUsed 50; дальше цикла нет', () => {
    const r = rig(3);
    r.b.armoury![ARM.woodUsed] = 49;
    days(r, 7); // шаг 1728000/3 = 576000 с: за 7 суток (604800 с) — один шаг, остаток 28800
    expect(r.b.armoury).toEqual([3, 50, 1, 28800]);
    expect([r.b.assignedMen[C.Slave], men(r, C.Dragonkiller).length]).toEqual([0, 0]);
    days(r, 30);
    expect(r.b.armoury).toEqual([3, 50, 1, 28800]);
  });
  it('добрали рабов позже: набрано дерево, ушло 3 — новые 2 рабы гибнут на следующем шаге, Wonderbow', () => {
    const r = rig(0);
    r.b.armoury = [3, 50, 1, 0]; // число: состояние после «рабов меньше рецепта»
    const p = r.e.p;
    for (const m of p.men[r.b.tribe].singles.filter(x => x.caste === C.Slave && !x.workBuilding && x.cur[0] > 0).slice(0, 4)) assign(p, m, r.b, P); // число: 4 новых
    days(r, 3); // шаг 1728000/4 = 5 суток
    expect(r.b.armoury).toEqual([3, 50, 1, 3 * DAY]);
    days(r, 2);
    expect(r.b.armoury).toEqual([0, 0, 1, 0]);
    expect([r.b.assignedMen[C.Slave], men(r, C.Dragonkiller).length]).toEqual([2, 1]);
  });
  it('шаг считается раз на вызов (по рабам на входе): за 100 суток одним вызовом — 50 единиц и изделие, затем второй цикл', () => {
    const r = rig(10);
    armouryEmulate(r.e, r.b, 100 * DAY + 4 * DAY); // число: сутки
    // шаг 2 суток при 10 рабах: 52 шага → изделие на 50-м, ещё 2 единицы во втором цикле (рабов уже 5, но шаг тот же)
    expect(r.b.armoury).toEqual([0, 2, 1, 0]);
    expect(men(r, C.Dragonkiller).length).toBe(1);
  });
  it('шаг 0 (itemTime < рабов) — защита от вечного цикла', () => {
    const r = rig(10, withParams({ H_ARMOURER_SLAVE_CATAPULT_IN_HOURS: 0 }));
    days(r, 1);
    expect(r.b.armoury).toEqual([0, 0, 1, DAY]);
  });
  it('носильщики: процент остающихся внутри — WOOD_TRANSPORT_PERCENT (Armourer_InitCommon 0x827e9c0: transportPercent)', () => {
    const r = rig(10);
    expect(transportPercent(r.b, r.e.ctx)).toBe(P.WOOD_TRANSPORT_PERCENT);
    expect(transportPercent(r.b, { ...r.e.ctx, params: withParams({ WOOD_TRANSPORT_PERCENT: 30 }) })).toBe(30); // число: подмена selap
  });
  it('Building_Emulate: готовая оружейная — цикл; стройка — нет; Days left по провинции (vslot64)', () => {
    const r = rig(10);
    emulateBuilding(r.e, r.b, 2 * DAY);
    expect(r.b.armoury![ARM.woodUsed]).toBe(1);
    r.b.underConstruction = 1;
    emulateBuilding(r.e, r.b, 2 * DAY);
    expect(r.b.armoury![ARM.woodUsed]).toBe(1);
    r.b.underConstruction = 0;
    applyCache(r.s.save.game, r.e.p, r.e.L, r.e.c, P);
    const wood = provinceStock(r.e.p)[R.wood];
    expect(armouryDaysLeftOf(r.b, P, wood)).toBe(98); // число: 49 единиц × 2 суток
    expect(armouryDaysLeftOf(r.b, P, 0)).toBe(-1);
    expect(armouryDaysLeftOf({ ...r.b, armoury: undefined }, P, wood)).toBe(100); // число: 50 × 2
  });
});
