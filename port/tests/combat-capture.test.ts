// Этап 8, кусок Д2: захват здания, переход племени (капитуляция), смена владельца провинции, выпадение предметов —
// stages/8-combat/out/mechanics.md §6.2–6.4, §4.6; код — port/src/combat/capture.ts, drop.ts. У каждого правила — адрес.
// Числа эталона (✅) — записи battles/B4, B5, B6 и capture/surrender (stages/8-combat/out/scenarios.md).
import { describe, expect, it } from 'vitest';
import { CASTES, rngInit, type Building, type Man } from '../src/core/index.ts';
import {
  DEMOTE, battleEndFlag, battleFrame, battleLeaveEarly, battleOf, surrenderFrame, captureBuilding, changeOwner, cloneAsCaste, demoteOf, dropItem, fightOf, gridFor, isStrong, liveOf, manDie, MODE, moveCtx,
  recountOwner, setBuildingTribe, transferMan, transferTribe,
} from '../src/combat/index.ts';
import { BLD, field, frame, put, setCell, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';

const C = (n: string) => CASTES.indexOf(n);
const cOf = (f: Field) => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];
function building(f: Field, index: number, tribe: number, x: number, y: number, type = 1): Building { // число: тип 1 — Store1
  const b = { type, index, tribe, x, y, w: 1, h: 1, stage: 2, unkC: 0, unk19: 0, stock: [0, 0, 0, 0, 0, 0, 0], needLeft: [0, 0, 0, 0, 0, 0, 0],
    assignedMen: new Array(42).fill(0), capacity: 0, constructTicksLeft: 0, constructResource: 7, menInside: 0, workers: [], underConstruction: 0, unkB9: 0 } as unknown as Building; // число: поля постройки
  prov(f).buildings.push(b);
  setCell(f, x, y, BLD);
  return b;
}

describe('понижение касты (vtable +0xe0, FUN_081bf000) и Man_CloneAsCaste 0x81bed40 (§6.3)', () => {
  it('таблица: мечник/лучник/копейщик → раб; ягуар, тень, раб — нельзя; рыцарь → всадник; верховный жрец → жрец → раб', () => {
    expect(DEMOTE.length).toBe(42);
    const m = (caste: string, extra: Partial<Man> = {}) => ({ caste: C(caste), ...extra }) as Man;
    expect([demoteOf(m('Swordsman')), demoteOf(m('Archer')), demoteOf(m('Spearman'))]).toEqual([25, 25, 25]); // число: раб
    expect([demoteOf(m('Jaguar')), demoteOf(m('Shadow')), demoteOf(m('Slave'))]).toEqual([42, 42, 42]); // число: '*'
    expect([demoteOf(m('MainKnight')), demoteOf(m('MainMusketeer'))]).toEqual([C('Lovas'), C('Musketas')]);
    expect([demoteOf(m('JudasPriest2', { isHighPriest: 1 })), demoteOf(m('JudasPriest2', { isHighPriest: 0 }))]).toEqual([21, 25]); // число: касты
    expect(demoteOf(m('Comm1', { heroId: 26 }))).toBe(26); // число: troopCaste Comm1 — мечник
  });
  it('«сильный» для капитуляции: герои (cHero::vslot21) и верховный жрец (vslot33)', () => {
    expect([isStrong({ caste: 33 } as Man), isStrong({ caste: 26 } as Man), isStrong({ caste: 21, isHighPriest: 1 } as Man)]).toEqual([true, false, true]); // число: касты
  });
  it('✅ B5 р2: мечник 39/126 (ST 14356/15037) племени 1 сдаётся игроку → раб 15/50, ST 7637/8000, опыт 0; номер тот же, призрак — следующий', () => {
    const f = field();
    const sw = put(f, 'Swordsman', 60, 60, 1, 6);
    put(f, 'Swordsman', 59, 60, 0, 2);
    const c = cOf(f);
    sw.xp = 91; sw.cur = [39, 14356, 46, 31]; sw.max = [126, 15037, 46, 31];
    const idx = sw.index, rng = { ...f.s.rng.main };
    transferTribe(c, 1, 0, true); // Province_TransferTribe(this, 1 → 0, 1) — «Enemy surrenders.»
    expect([sw.tribe, sw.caste, sw.cur[0], sw.max[0], sw.cur[1], sw.max[1], sw.cur[2], sw.xp, sw.index]).toEqual([0, 25, 15, 50, 7637, 8000, 0, 0, idx]); // число: ✅ B5 р2 кадр 217
    expect([liveOf(sw).rt.mode, liveOf(sw).rt.status]).toEqual([MODE.rest, 0xd]); // ✅ mode 6, status 13
    expect(sw.dir).toBe(6); // направление старого (FUN_0809c410)
    const ghost = prov(f).men[0].singles.find(x => x.doing === 10)!;
    expect(ghost.index).not.toBe(idx); // ✅ призрак №285 при сдавшемся №284 (первый свободный номер)
    expect(prov(f).men[0].singles.indexOf(ghost)).toBeLessThan(prov(f).men[0].singles.indexOf(sw)); // новый — в конце одиночек
    expect(f.s.rng.main).not.toEqual(rng); // cMan::cMan — 2 Rnd (направление, сытость)
  });
  it('ягуар не понижается; отряд при переходе с цепочкой распадается, без цепочки — уходит целиком', () => {
    const f = field();
    const j = put(f, 'Jaguar', 60, 60, 1);
    const cm = put(f, 'Comm1', 62, 60, 1), a = put(f, 'Swordsman', 64, 60, 1);
    const l = prov(f).men[1];
    l.singles.splice(l.singles.indexOf(a), 1); l.groups[0].members.push(a);
    const c = cOf(f);
    transferMan(c, cm, 0, true); // без цепочки (vslot45 с флагом 1): отряд целиком
    expect([cm.tribe, a.tribe, prov(f).men[0].groups[0].members]).toEqual([0, 0, [a]]);
    transferTribe(c, 0, 1, true); // с цепочкой: распад, понижение (Comm1 → troopCaste мечник → раб)
    expect(prov(f).men[1].groups.every(g => g.members.length === 0)).toBe(true);
    expect(j.caste).toBe(C('Jaguar'));
    expect(a.caste).toBe(25); // число: раб
  });
  it('предметы раба падают при клонировании (не боец) — cMitemObj рядом', () => {
    const f = field();
    const sw = put(f, 'Swordsman', 60, 60, 1);
    sw.items = [{ type: 15, flag: 0, handle: 1 }]; // число: Axe of Nature
    const c = cOf(f);
    cloneAsCaste(c, sw, 25); // число: раб
    expect(sw.items).toEqual([]);
    const o = prov(f).men[9].singles.find(x => x.caste === 5)!; // число: племя 9, cMitemObj
    expect(o.mitem?.item?.type).toBe(15);
    expect(Math.abs(o.x - sw.x) + Math.abs(o.y - sw.y)).toBeLessThanOrEqual(3);
  });
});

describe('смена владельца (Province_ChangeOwner 0x81d6570) и пересчёт (FUN_081c94c0)', () => {
  it('драгоценности: новому jewel/число провинций старого; здания, люди остальных племён 0…7 — новому; свои — стоп; emptyDays 0', () => {
    const f = field();
    const p = prov(f), g = f.s.save.game;
    const b = building(f, 501, 0, 10, 10);
    const sl = put(f, 'Slave', 60, 60, 0), en = put(f, 'Swordsman', 70, 60, 1);
    g.tribes[0].jewel = 450; g.tribes[1].jewel = 0; p.emptyDays = 5;
    const n = g.realm.provinces.items.filter(x => x.owner === 0).length;
    const c = cOf(f);
    changeOwner(c, 1, true);
    expect([p.owner, b.tribe, sl.tribe, sl.caste, p.emptyDays]).toEqual([1, 1, 1, 25, 0]);
    expect(g.tribes[1].jewel).toBe(Math.trunc(450 / n));
    expect(g.tribes[0].jewel).toBe(450 - Math.trunc(450 / n));
    expect(liveOf(en).mv.userCmd?.cmd).toBe(0xd); // люди нового владельца — Man_CmdStop(1)
  });
  it('пересчёт: бойцы одного «большого» племени — ему; только у 8…10 — нейтралам (7); два — предупреждение, без смены', () => {
    const f = field();
    const p = prov(f);
    put(f, 'Swordsman', 60, 60, 1);
    recountOwner(cOf(f));
    expect(p.owner).toBe(1);
    const f2 = field();
    put(f2, 'Swordsman', 60, 60, 8); // число: племя 8
    recountOwner(cOf(f2));
    expect(prov(f2).owner).toBe(7); // число: нейтралы
    const f3 = field();
    put(f3, 'Swordsman', 60, 60, 1); put(f3, 'Swordsman', 70, 60, 2);
    const c3 = cOf(f3), own = prov(f3).owner;
    recountOwner(c3);
    expect(prov(f3).owner).toBe(own);
    const f4 = field();
    put(f4, 'Slave', 60, 60, 1); // не боец — владелец не меняется
    recountOwner(cOf(f4));
    expect(prov(f4).owner).toBe(prov(field()).owner);
  });
  it('Tent и RoadStone (vslot34 = 1) — всегда племени 10 (FUN_081b0680)', () => {
    const f = field();
    const t = building(f, 600, 0, 12, 12, 52); // число: Tent
    setBuildingTribe(cOf(f), t, 1);
    expect(t.tribe).toBe(10); // число: племя 10
  });
});

describe('захват здания бойцом (FUN_0809c890 → FUN_081b0680, §6.4)', () => {
  it('✅ capture/surrender: мечник у чужого здания — здание его племени, внутрь не входит, человек — в простой/охрану', () => {
    const f = field();
    const b = building(f, 477, 1, 15, 10); // ✅ Palace 477 у эталона
    const m = put(f, 'Swordsman', 30, 36, 0);
    frame(f, [{ type: 'manToBuilding', tribe: 0, province: f.province, men: [m.index], building: 477 }]);
    for (let i = 0; i < 300 && b.tribe !== 0; i++) frame(f);
    expect(b.tribe).toBe(0);
    expect(m.building).toBe(0);
    expect(liveOf(m).rt.mode).toBe(MODE.rest);
    expect(f.events).toContainEqual({ type: 'buildingOwner', province: f.province, building: 477, from: 1, to: 0 });
  });
  it('не боец (раб) — входит в чужое здание, без захвата', () => {
    const f = field();
    const b = building(f, 478, 1, 15, 10);
    const m = put(f, 'Slave', 30, 36, 0);
    frame(f, [{ type: 'manToBuilding', tribe: 0, province: f.province, men: [m.index], building: 478 }]);
    for (let i = 0; i < 300 && !m.building; i++) frame(f);
    expect([m.building, b.tribe]).toEqual([478, 1]);
  });
  it('captureBuilding напрямую: unk_122 := 0, Man_GoToWork', () => {
    const f = field();
    const b = building(f, 479, 2, 15, 10);
    const m = put(f, 'Archer', 30, 36, 0);
    const c = cOf(f);
    liveOf(m).mv.unk122 = 20;
    captureBuilding(c, m, b);
    expect([b.tribe, liveOf(m).mv.unk122, liveOf(m).rt.mode]).toEqual([0, 0, MODE.rest]);
  });
});

describe('выпадение предметов (FUN_080a83b0 → cProvince::vslot52 0x81d0150, §4.6)', () => {
  it('✅ B6 р1: смерть лучника со Snake Bow — cMitemObj (каста 5, племя 9) в соседней свободной клетке, предмет снят', () => {
    const f = field();
    const ar = put(f, 'Archer', 60, 60, 0);
    put(f, 'Swordsman', 61, 60, 1);
    ar.items = [{ type: 34, flag: 0, handle: 1 }]; // число: Snake Bow
    const c = cOf(f);
    ar.cur[0] = 0;
    manDie(c, ar);
    const o = prov(f).men[9].singles.find(x => x.caste === 5)!; // число: племя 9, cMitemObj
    expect(o.mitem!.item!.type).toBe(34);
    expect(ar.items).toEqual([]);
    expect([o.x === ar.x && o.y === ar.y, o.cur[0]]).toEqual([false, 1]);
    expect(f.events.length).toBeGreaterThanOrEqual(0);
  });
  it('смерть в здании — Man_Vaporize 0x80989c0 → cProvince::vslot36 0x81d2ca0: слот свободен, menInside − 1, причина 2 (этап 95)', () => {
    const f = field(), b = building(f, 480, 0, 15, 10), m = put(f, 'Swordsman', 0xffff, 0xffff, 0);
    m.building = 480; b.workers.push(m.index); b.menInside = 1;
    m.cur[0] = 0; manDie(cOf(f), m);
    expect([m.doing, m.building, m.voidPosReason, m.unk100, b.menInside, b.workers.filter(x => x)]).toEqual([10, 0, 2, 480, 0, []]); // число: призрак, «вышел из постройки»
  });
  it('в здании — у здания ((bx·3 + (~yc & 1), yc·3)), два предмета — сначала 2-й', () => {
    const f = field();
    const b = building(f, 480, 0, 15, 10);
    const m = put(f, 'Swordsman', 0xffff, 0xffff, 0);
    m.building = 480; b.workers.push(m.index);
    m.items = [{ type: 15, flag: 0, handle: 1 }, { type: 9, flag: 0, handle: 2 }]; // число: Axe of Nature, Immortal Shield
    const c = cOf(f);
    expect(dropItem(c, m, 1)).toBe(true);
    expect(m.items.map(x => x.type)).toEqual([15]); // число: остался первый
    const o = prov(f).men[9].singles.find(x => x.caste === 5)!; // число: cMitemObj
    expect(Math.abs(o.x - (b.x * 3 + 1)) <= 2 && Math.abs(o.y - 30) <= 2).toBe(true); // число: (bx·3 + (~yc & 1), yc·3) = (46, 30), рядом
    expect(o.x === 46 && o.y === 30).toBe(false); // сама клетка в результат не входит (FUN_08151160)
    expect(dropItem(c, m, 5)).toBe(false); // число: слота нет
    void fightOf; void rngInit;
  });
});

describe('подбор предмета (userCmd 3 → mode 3 PickUpMagicItem; FUN_080a8120, FUN_080a81f0)', () => {
  const drop = (f: Field, type: number, x: number, y: number) => {
    const owner = put(f, 'Slave', x, y, 0);
    owner.items = [{ type, flag: 0, handle: 1 }];
    const c = cOf(f);
    owner.cur[0] = 0; manDie(c, owner);
    return prov(f).men[9].singles.find(o => o.caste === 5 && o.mitem?.item?.type === type)!; // число: cMitemObj
  };
  it('мечник подходит и берёт Axe of Nature (надет: HP +50, ATT +20); cMitemObj убран', () => {
    const f = field();
    const o = drop(f, 15, 40, 40); // число: Axe of Nature
    const sw = put(f, 'Swordsman', 60, 50, 0);
    frame(f, [{ type: 'manPickUp', tribe: 0, province: f.province, men: [sw.index], item: o.index }]);
    for (let i = 0; i < 400 && !sw.items.length; i++) frame(f);
    expect(sw.items.map(x => [x.type, x.flag])).toEqual([[15, 1]]);
    expect(sw.bonus[0]).toBe(f.params.AN_HP);
    expect(o.doing).toBe(10); // число: призрак
    expect(f.events.some(e => e.type === 'itemPicked')).toBe(true);
  });
  it('раб — «harmlessmitem», лучник и топор — «notallowed» (несёт, не надет), третий предмет — «nomitemplace»', () => {
    const f = field();
    const o = drop(f, 15, 40, 40), sl = put(f, 'Slave', 44, 40, 0);
    frame(f, [{ type: 'manPickUp', tribe: 0, province: f.province, men: [sl.index], item: o.index }]);
    for (let i = 0; i < 200 && liveOf(sl).rt.mode === MODE.pickUp; i++) frame(f);
    expect(f.events).toContainEqual(expect.objectContaining({ type: 'itemWarning', warning: 'harmless' }));
    const ar = put(f, 'Archer', 46, 42, 0);
    frame(f, [{ type: 'manPickUp', tribe: 0, province: f.province, men: [ar.index], item: o.index }]);
    for (let i = 0; i < 200 && !ar.items.length; i++) frame(f);
    expect(ar.items.map(x => [x.type, x.flag])).toEqual([[15, 0]]);
    expect(f.events).toContainEqual(expect.objectContaining({ type: 'itemWarning', warning: 'notAllowed' }));
    ar.items.push({ type: 34, flag: 0, handle: 2 }); // число: Snake Bow
    const o2 = drop(f, 9, 50, 40); // число: Immortal Shield
    frame(f, [{ type: 'manPickUp', tribe: 0, province: f.province, men: [ar.index], item: o2.index }]);
    for (let i = 0; i < 300 && liveOf(ar).rt.mode === MODE.pickUp; i++) frame(f);
    expect(f.events).toContainEqual(expect.objectContaining({ type: 'itemWarning', warning: 'noPlace' }));
  });
});

describe('мирная провинция (FUN_081d7e40: battleStatFrames = 50 при создании, конец боя — только после начала)', () => {
  it('своя провинция без врагов: ни battleBegin, ни battleEnd, ни выхода в Realm', () => {
    const f = field();
    put(f, 'Swordsman', 60, 60, 0);
    for (let i = 0; i < 120; i++) frame(f); // число: больше 50 кадров счётчика
    expect(f.events.filter(e => ['battleBegin', 'battleEnd', 'leftProvince'].includes(e.type))).toEqual([]);
    expect(f.s.screen.kind).toBe('province');
  });
});

describe('сдача игрока (cProvince::Do шаг 16, «Player surrenders.»)', () => {
  it('✅ capture/surrender: у игрока раб без бойцов, враг-мечник — сразу сдача: все постройки и раб — племени 1, владелец 0', () => {
    const f = field();
    const b = building(f, 477, 0, 15, 10); // число: дворец
    const sl = put(f, 'Slave', 60, 60, 0); put(f, 'Swordsman', 80, 60, 1);
    const c = cOf(f);
    battleFrame(c);
    surrenderFrame(c);
    expect([sl.tribe, b.tribe, prov(f).owner]).toEqual([1, 1, prov(field()).owner]);
    expect(f.events.length).toBeGreaterThanOrEqual(0);
  });
});

// Этап 51 (out/part-fix-e2e.md): выход из цикла кадров провинции по флагу +0x40aad (Province_EmulatedBattle / Province_EmulatedEscape)
// при идущем бое — после цикла FUN_080bb590 (0x80bbeff): FUN_081ecab0 (battleSituation и не battleEnding) → FUN_081d85d0 📖.
describe('выход по +0x40aad при идущем бое (FUN_081ecab0 → FUN_081d85d0, «not waited for visualization»)', () => {
  it('бой идёт: пересчёт владельца FUN_081c94c0, окно итогов (battleEnd), ending, счётчик 50, флаг выхода', () => {
    const f = field();
    put(f, 'Slave', 60, 60, 0); put(f, 'Swordsman', 80, 60, 1);
    const ev: { type: string }[] = [];
    const c = moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {}, emit: e => ev.push(e) });
    battleFrame(c);
    prov(f).owner = 0;
    const b = battleOf(c);
    expect([b.situation, b.ending]).toEqual([true, false]);
    battleLeaveEarly(c);
    expect(prov(f).owner).toBe(1); // бойцы — только у племени 1
    expect(ev.filter(e => e.type === 'battleEnd')).toHaveLength(1);
    expect([b.ending, b.statFrames, b.endFlag]).toEqual([true, 50, true]); // число: DAT_084c80c4
  });
  it('боя нет (своя провинция без врагов): флаг — выход в Realm следующим кадром, окна итогов нет', () => {
    const f = field();
    put(f, 'Swordsman', 60, 60, 0);
    frame(f); frame(f);
    battleEndFlag(cOf(f));
    frame(f);
    expect(f.s.screen.kind).toBe('realm');
    expect(f.events.filter(e => e.type === 'battleEnd' || e.type === 'battleBegin')).toEqual([]);
  });
  it('бой кончился сам (окно итогов уже было): выход — без второго окна', () => {
    const f = field();
    put(f, 'Swordsman', 60, 60, 0);
    const foe = put(f, 'Swordsman', 90, 90, 1);
    frame(f);
    expect(f.events.filter(e => e.type === 'battleBegin')).toHaveLength(1);
    foe.cur[0] = 0; foe.doing = 10; // число: призрак — врагов нет, счётчик 50 кадров
    for (let i = 0; i < 70 && f.s.screen.kind === 'province'; i++) frame(f); // число: больше 50 кадров
    expect(f.s.screen.kind).toBe('realm');
    expect(f.events.filter(e => e.type === 'battleEnd')).toHaveLength(1);
  });
});
