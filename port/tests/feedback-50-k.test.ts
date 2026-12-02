// Этап 50, реализатор К (stages/50-province-enter-2/out/feedback-10.md, feedback-11.md, mutations-k.md): ветки правок, которые
// запись c/hut-wait (tests/feedback-50-hutwait.test.ts) не задевает.
//   FUN_081b4140 «может ли остаться» (combat/stay.ts mayStay) — все ветки; cMan::Process в постройке (frame.ts inBuilding) —
//   подчинённый и командир; TryStep — вход с шагом (move.ts tryStep → 1); FUN_081b4360 — только занятые
//   места: (−1, −1) и толчок (place.ts leavingPos), направление места (leaveDir); FUN_0809c070 «отойти» (orders.ts pushAside) и
//   FUN_080a85d0 (orderMove); шов экономики «места выхода» (SimContext.leavingPos) и толчок через шов боя (BattleOps.pushAside).
import { describe, expect, it } from 'vitest';
import { addToSlots, BUILDING_TYPES, type Building, type Man } from '../src/core/index.ts';
import {
  battleOps, CMD, dirTo, formPos, manToMapCell, gridFor, inBuilding, leaveBuilding, liveOf, mayStay, MODE, moveCtx, orderMove, provLive, pushAside, STATUS, step,
} from '../src/combat/index.ts';
import { footprintOf, leaveBuildingOpen, leaveCell, leaveDir, leaveOrder, leavePositions, leavingCell, leavingPos } from '../src/economy/index.ts';
import { ctxOf } from './lib/economy.ts';
import { field, frame, put, setCell, BLD, ROCK, withEconomy, type Field } from './lib/move.ts';

const T = (n: string) => BUILDING_TYPES.indexOf(n);
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];
function building(f: Field, index: number, type: number, x: number, y: number, tribe = 0): Building {
  const b = { type, index, tribe, x, y, w: 1, h: 1, stage: 2, unkC: 0, unk19: 0, stock: [0, 0, 0, 0, 0, 0, 0], needLeft: [0, 0, 0, 0, 0, 0, 0],
    assignedMen: new Array(42).fill(0), capacity: 0, constructTicksLeft: 0, constructResource: 7, menInside: 0, workers: [], underConstruction: 0, unkB9: 0 } as unknown as Building; // число: поля постройки
  prov(f).buildings.push(b);
  setCell(f, x, y, BLD);
  return b;
}
const ctxFor = (f: Field, extra: object = {}) => {
  const g = gridFor(f.s, f.province, f.world.terrain)!;
  return { g, c: moveCtx(f.s, f.province, g, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {}, ...extra } as never) };
};
const hostile = (f: Field, on: boolean) => { provLive(prov(f)).battle = { hostiles: on } as never; };
function group(f: Field, lead: Man, members: Man[]) {
  const l = prov(f).men[lead.tribe];
  for (const m of [lead, ...members]) { const i = l.singles.indexOf(m); if (i >= 0) l.singles.splice(i, 1); }
  l.groups = l.groups.filter(g => g.leader !== lead);
  l.groups.push({ leader: lead, members } as never);
}

describe('этап 50 (К), п. 10: FUN_081b4140 «может ли остаться» — ветки', () => {
  const f = field(40, 40); // число: клеток карты
  const hut = building(f, 900, T('Hut'), 10, 10); // число: хэндл, клетка
  const pal = building(f, 901, T('Tent'), 12, 10); // число: палатка — своего vslot11 нет (= 1)
  const slave = put(f, 'Slave', 50, 50), sw = put(f, 'Swordsman', 52, 50), wc = put(f, 'Woodc', 54, 50); // число: клетки людей
  it('чужое племя — только боец', () => {
    const foreign = { ...hut, tribe: 1 } as Building; // число: племя 1
    expect([mayStay(foreign, sw, true, false), mayStay(foreign, slave, false, false), mayStay(foreign, slave, false, true)]).toEqual([true, false, false]);
  });
  it('своё: не боец при врагах — vslot11; боец при врагах — нет; снесённая — нет', () => {
    expect(mayStay(pal, slave, false, true)).toBe(true); // vslot11 = 1
    expect(mayStay(hut, slave, false, true)).toBe(false); // раб без места работы — хижина не пускает
    expect(mayStay(pal, sw, true, true)).toBe(false); // боец при врагах
    expect(mayStay(pal, sw, true, false)).toBe(true); // боец без врагов — vslot11 = 1
    expect(mayStay({ ...pal, unkB9: 1 } as Building, sw, true, false)).toBe(false); // число: снесена (+0xb9)
    expect(mayStay({ ...pal, unkB9: 1 } as Building, slave, false, true)).toBe(true); // число: не боец при врагах — до проверки сноса
  });
  it('не стройка — vslot11 хижины: раб/лесоруб с местом работы — да, без места — нет', () => {
    wc.workBuilding = hut.index;
    expect([mayStay(hut, wc, false, false), mayStay(hut, sw, false, false)]).toEqual([true, false]);
    wc.workBuilding = 0;
    expect(mayStay(hut, wc, false, false)).toBe(false);
  });
  it('стройка — раб или строитель с местом работы = она; vslot11 не спрашивается', () => {
    const site = { ...pal, underConstruction: 1 } as Building; // число: стройка
    const b = put(f, 'Builder', 56, 50); // число: клетка людей
    b.workBuilding = site.index; slave.workBuilding = site.index; wc.workBuilding = site.index;
    expect([mayStay(site, b, false, false), mayStay(site, slave, false, false), mayStay(site, wc, false, false)]).toEqual([true, true, false]);
    slave.workBuilding = 0;
    expect(mayStay(site, slave, false, false)).toBe(false);
  });
});

describe('этап 50 (К), п. 10: cMan::Process в постройке — подчинённый и командир (0x80a1740…0x80a1863)', () => {
  function setup() {
    const f = field(40, 40); // число: клеток карты
    const tent = building(f, 900, T('Tent'), 10, 10); // число: палатка — vslot11 = 1 (пускает любого)
    const other = building(f, 901, T('Tent'), 14, 10); // число: другая
    const lead = put(f, 'Comm1', 50, 50), mem = put(f, 'Swordsman', 52, 50); // число: клетки людей
    group(f, lead, [mem]);
    mem.building = tent.index; tent.workers.push(mem.index); tent.menInside = 1;
    return { f, tent, other, lead, mem };
  }
  const left = (m: Man) => liveOf(m).mv.userCmd?.cmd === CMD.leave;
  it('командир снаружи и идёт не сюда — подчинённому «выйти», хоть постройка и пускает', () => {
    const { f, mem } = setup();
    inBuilding(ctxFor(f).c, mem);
    expect(left(mem)).toBe(true);
    expect(liveOf(mem).mv.userCmd?.flag).toBe(true); // +0xad := 1
  });
  it('командир в той же постройке — остаётся; в другой — «выйти»', () => {
    const { f, tent, other, lead, mem } = setup();
    lead.building = tent.index;
    inBuilding(ctxFor(f).c, mem);
    expect(left(mem)).toBe(false);
    lead.building = other.index;
    inBuilding(ctxFor(f).c, mem);
    expect(left(mem)).toBe(true);
  });
  it('командир идёт в эту постройку (mode 1, destBld) — остаётся; в mode 1 к другой или mode 0 к этой — «выйти»', () => {
    const { f, tent, other, lead, mem } = setup();
    const lv = liveOf(lead);
    lv.rt.mode = MODE.toBuilding; lv.mv.destBuilding = tent.index;
    inBuilding(ctxFor(f).c, mem);
    expect(left(mem)).toBe(false);
    lv.mv.destBuilding = other.index;
    inBuilding(ctxFor(f).c, mem);
    expect(left(mem)).toBe(true);
    liveOf(mem).mv.userCmd = null;
    lv.rt.mode = MODE.move; lv.mv.destBuilding = tent.index;
    inBuilding(ctxFor(f).c, mem);
    expect(left(mem)).toBe(true);
  });
  it('командир с командиром (командирская каста) — сам по FUN_081b4140: в палатке остаётся; в хижине — «выйти»', () => {
    const { f, tent, lead } = setup();
    lead.building = tent.index;
    inBuilding(ctxFor(f).c, lead);
    expect(left(lead)).toBe(false);
    const hut = building(f, 902, T('Hut'), 18, 10); // число: хижина
    lead.building = hut.index;
    inBuilding(ctxFor(f).c, lead);
    expect(left(lead)).toBe(true);
  });
  it('враги: боец в своей палатке — «выйти»; не боец — остаётся (Asylums); постройки нет в списке — ничего', () => {
    const f = field(40, 40); // число: клеток карты
    const tent = building(f, 900, T('Tent'), 10, 10); // число: палатка
    const sw = put(f, 'Swordsman', 50, 50), sl = put(f, 'Slave', 52, 50); // число: клетки людей
    for (const m of [sw, sl]) m.building = tent.index;
    hostile(f, true);
    const { c } = ctxFor(f);
    inBuilding(c, sw); inBuilding(c, sl);
    expect([left(sw), left(sl)]).toEqual([true, false]);
    const ghost = put(f, 'Swordsman', 54, 50); // число: клетка людей
    ghost.building = 999; // число: нет такой постройки
    inBuilding(c, ghost);
    expect(liveOf(ghost).mv.userCmd).toBeNull();
  });
  it('командирская каста в чужом отряде (+0x20 ≠ 0) — сама по FUN_081b4140: в палатке остаётся, хоть «командир» и снаружи', () => {
    const { f, tent, lead } = setup();
    const top = put(f, 'Comm1', 60, 50); // число: клетка людей
    group(f, top, [lead]); // командир в подчинённых (так оригинал проверяет IS_LEADER_CASTE до +0x20)
    lead.building = tent.index;
    inBuilding(ctxFor(f).c, lead);
    expect(left(lead)).toBe(false);
  });
  it('флаг +0xad: работник чужой постройки, выйдя по приказу FUN_080a8b60(this, 1), снят с работы (prov vslot 0xfc)', () => {
    const f = field(40, 40); // число: клеток карты
    const hut = building(f, 900, T('Hut'), 10, 10), own = building(f, 901, T('Hut'), 20, 10); // число: хижины
    const wc = put(f, 'Woodc', 50, 50); // число: клетка людей
    wc.workBuilding = own.index; own.assignedMen[wc.caste] = 1;
    wc.building = hut.index; hut.workers.push(wc.index); hut.menInside = 1;
    for (let i = 0; i < 5 && wc.building; i++) frame(f); // число: кадров
    expect([wc.building, wc.workBuilding ?? 0]).toEqual([0, 0]);
  });
  it('в кадре: солдат в чужой хижине — приказ «выйти» в кадре конца шага, выход — в следующем (Man_ProcessUserCommand)', () => {
    const f = field(40, 40); // число: клеток карты
    const hut = building(f, 900, T('Hut'), 10, 10); // число: хижина
    const sw = put(f, 'Swordsman', 50, 50); // число: клетка людей
    sw.building = hut.index; hut.workers.push(sw.index); hut.menInside = 1;
    frame(f);
    expect([sw.building, liveOf(sw).mv.userCmd?.cmd]).toEqual([hut.index, CMD.leave]);
    frame(f);
    expect(sw.building).toBe(0);
  });
  it('TryStep: вошёл — шаг идёт (SetDoing(1): doing 1, анимация ходьбы в постройке); отказ — Man_GoToWork, doing 0', () => {
    const f = field(40, 40); // число: клеток карты
    const hut = building(f, 900, T('Hut'), 15, 10); // число: хижина
    const wc = put(f, 'Woodc', 30, 36); // число: клетка людей
    wc.workBuilding = hut.index;
    frame(f, [{ type: 'manToBuilding', tribe: 0, province: f.province, men: [wc.index], building: hut.index }]);
    for (let i = 0; i < 300 && !wc.building; i++) frame(f); // число: предел кадров
    expect([wc.building, wc.doing]).toEqual([hut.index, 1]); // число: doing 1 — идёт
  });
});

describe('этап 50 (К), п. 10: FUN_081b4360 — только занятые места, толчок, направление места', () => {
  const type = T('Hut'), x = 10, y = 10; // число: клетка карты
  const W = 40, w3 = W * 3, h3 = W * 3; // число: клеток людей
  const idx = (c: { x: number; y: number }) => w3 * c.y + c.x + (c.y >> 1); // индекс клетки людей (place.ts cellIndex)
  it('направление места (+0x14) — FUN_0820dc00 от центра сетки мест (GW >> 1, GH >> 1): та же формула и таблица, что dirTo боя', () => {
    const pos = leavePositions(type);
    expect(new Set(pos.map((_, k) => leaveDir(type, k))).size).toBeGreaterThan(4); // число: разные стороны
    let uneven = 0;
    for (let t = 0; t < BUILDING_TYPES.length; t++) { // все типы: центр (3w + 2) >> 1, (3h + 2) >> 1 — w по x (внешний цикл FUN_081b0060)
      if (!BUILDING_TYPES[t]) continue;
      const fp = footprintOf(t), ctr = { x: (fp.w * 3 + 2) >> 1, y: (fp.h * 3 + 2) >> 1 }; // число: сетка мест
      if (fp.w !== fp.h) uneven++;
      expect(leavePositions(t).map((_, k) => leaveDir(t, k)), BUILDING_TYPES[t]).toEqual(leavePositions(t).map(p => dirTo(ctr, p)));
    }
    expect(uneven).toBeGreaterThan(0); // есть типы w ≠ h — перестановка w/h видна
  });
  it('все места заняты людьми — (−1, −1), порядок повёрнут по первому занятому; толчок — ему, направление места | 1', () => {
    const s = { leaveOrder: {} } as never;
    const order0 = [...leaveOrder(s, type)];
    const busy = new Set<number>(order0.map(k => idx(leaveCell(x, y, leavePositions(type)[k]))));
    const pushed: [number, number, number][] = [];
    const r = leavingPos(s, type, x, y, { x: -1, y: -1 }, w3, h3, () => true, busy, (c, d) => pushed.push([c.x, c.y, d]));
    expect(r).toBeNull(); // до этапа 50 — клетка занятого
    const c0 = leaveCell(x, y, leavePositions(type)[order0[0]]);
    expect(pushed).toEqual([[c0.x, c0.y, leaveDir(type, order0[0]) | 1]]);
    expect(leaveOrder(s, type)).toEqual([...order0.slice(1), order0[0]]);
  });
  it('первое свободное после занятого: толчок занятому всё равно (во время перебора), место — свободное', () => {
    const s = { leaveOrder: {} } as never;
    const order0 = [...leaveOrder(s, type)];
    const c0 = leaveCell(x, y, leavePositions(type)[order0[0]]), c1 = leaveCell(x, y, leavePositions(type)[order0[1]]);
    const pushed: number[] = [];
    const r = leavingPos(s, type, x, y, { x: -1, y: -1 }, w3, h3, () => true, new Set([idx(c0)]), (_c, d) => pushed.push(d));
    expect(r).toEqual(c1);
    expect(pushed.length).toBe(1);
  });
  it('клетка до входа раньше занятого — толчка нет (перебор кончился на ней)', () => {
    const s = { leaveOrder: {} } as never;
    const order0 = [...leaveOrder(s, type)];
    const c0 = leaveCell(x, y, leavePositions(type)[order0[0]]), c1 = leaveCell(x, y, leavePositions(type)[order0[1]]);
    const pushed: number[] = [];
    expect(leavingPos(s, type, x, y, c0, w3, h3, () => true, new Set([idx(c1)]), (_c, d) => pushed.push(d))).toEqual(c0);
    expect(pushed).toEqual([]);
  });
});

describe('этап 50 (К): FUN_0809c070 «отойти» и FUN_080a85d0 «идти»', () => {
  it('стоящий (Rest 0xd) — в первую свободную по dir, dir+2…; занятые/скала — пропуск; приказ «идти» без флага', () => {
    const f = field(40, 40); // число: клеток карты
    const m = put(f, 'Swordsman', 60, 60); // число: клетка людей
    put(f, 'Swordsman', step(60, 60, 3).x, step(60, 60, 3).y); // число: dir 3 занят
    const { c } = ctxFor(f);
    pushAside(c, m, 3); // число: направление
    const to = step(60, 60, 5); // число: dir 3 + 2
    expect(liveOf(m).mv.userCmd).toEqual({ cmd: CMD.move, x: to.x, y: to.y, flag: false });
  });
  it('толчок — FUN_080a85d0 без рекурсии: нестроевому командиру — себе, подчинённым ничего', () => {
    const f = field(40, 40); // число: клеток карты
    const lead = put(f, 'Comm1', 60, 60), mem = put(f, 'Swordsman', 70, 60); // число: клетки людей
    group(f, lead, [mem]);
    lead.formationLeading = 0;
    pushAside(ctxFor(f).c, lead, 1); // число: направление
    expect([liveOf(lead).mv.userCmd?.cmd, liveOf(mem).mv.userCmd]).toEqual([CMD.move, null]);
  });
  it('идущего (mode 0) и стоящего не в 0xd — не трогает', () => {
    const f = field(40, 40); // число: клеток карты
    const a = put(f, 'Swordsman', 60, 60), b = put(f, 'Swordsman', 70, 60); // число: клетки людей
    liveOf(a).rt.mode = MODE.move; liveOf(b).rt.status = STATUS.gather;
    const { c } = ctxFor(f);
    pushAside(c, a, 1); pushAside(c, b, 1); // число: направление
    expect([liveOf(a).mv.userCmd, liveOf(b).mv.userCmd]).toEqual([null, null]);
  });
  it('Guard: клетку своей цели охраны (dest) не берёт — следующую', () => {
    const f = field(40, 40); // число: клеток карты
    const m = put(f, 'Swordsman', 60, 60); // число: клетка людей
    const lv = liveOf(m), d1 = step(60, 60, 1); // число: направление
    lv.rt.mode = MODE.guard; lv.mv.destX = d1.x; lv.mv.destY = d1.y;
    pushAside(ctxFor(f).c, m, 1); // число: направление
    const d3 = step(60, 60, 3); // число: dir 1 + 2
    expect(liveOf(m).mv.userCmd).toMatchObject({ cmd: CMD.move, x: d3.x, y: d3.y });
    const r = put(f, 'Swordsman', 80, 60); // число: в Rest та же клетка годится
    const e1 = step(80, 60, 1); // число: направление
    liveOf(r).mv.destX = e1.x; liveOf(r).mv.destY = e1.y;
    pushAside(ctxFor(f).c, r, 1); // число: направление
    expect(liveOf(r).mv.userCmd).toMatchObject({ x: e1.x, y: e1.y });
  });
  it('все четыре заняты — отходит первый сосед (mode ≠ 0), тем же направлением; идущий сосед (mode 0) — пропуск', () => {
    const f = field(40, 40); // число: клеток карты
    const m = put(f, 'Swordsman', 60, 60); // число: клетка людей
    const ns = [1, 3, 5, 7].map(d => { const p = step(60, 60, d); return put(f, 'Swordsman', p.x, p.y); }); // число: направления
    liveOf(ns[0]).rt.mode = MODE.move; // число: dir 1 — идёт, не трогать
    const { c } = ctxFor(f);
    pushAside(c, m, 1); // число: направление
    expect(liveOf(m).mv.userCmd).toBeNull();
    expect(liveOf(ns[0]).mv.userCmd).toBeNull();
    expect(liveOf(ns[1]).mv.userCmd).toMatchObject({ cmd: CMD.move }); // dir 3 — отошёл (рекурсия)
    expect(liveOf(ns[2]).mv.userCmd).toBeNull(); // только первый
  });
  it('рекурсия по кругу: помеченного (+0x28 бит 4) не толкают второй раз — отметка снимается после', () => {
    const f = field(40, 40); // число: клеток карты
    for (let X = 0; X < 40; X++) for (let Y = 0; Y < 40; Y++) setCell(f, X, Y, ROCK); // скала — шаг некуда
    const a = put(f, 'Swordsman', 60, 60); // число: клетка людей
    const b = put(f, 'Swordsman', step(60, 60, 1).x, step(60, 60, 1).y); // число: сосед dir 1
    const { c } = ctxFor(f);
    expect(() => pushAside(c, a, 1)).not.toThrow(); // число: направление; b толкает a назад — тот помечен, пропуск
    expect([liveOf(a).mv.userCmd, liveOf(b).mv.userCmd]).toEqual([null, null]);
    expect(() => pushAside(c, a, 1)).not.toThrow(); // отметки сняты
  });
  it('FUN_080a85d0: нестроевой командир без рекурсии — подчинённым ничего; с рекурсией — то же; строевой — клетки строя / Team', () => {
    const f = field(40, 40); // число: клеток карты
    const lead = put(f, 'Comm1', 60, 60), mem = put(f, 'Swordsman', 62, 60); // число: клетки людей
    group(f, lead, [mem]);
    lead.formationLeading = 0;
    const { c } = ctxFor(f);
    orderMove(c, lead, { x: 70, y: 70 }, false, false); // число: клетка
    expect([liveOf(lead).mv.userCmd, liveOf(mem).mv.userCmd]).toEqual([{ cmd: CMD.move, x: 70, y: 70, flag: false }, null]);
    orderMove(c, lead, { x: 72, y: 70 }, true, true); // число: клетка
    expect(liveOf(mem).mv.userCmd).toEqual({ cmd: CMD.move, x: 72, y: 70, flag: true });
    lead.formationLeading = 1; liveOf(mem).mv.userCmd = null;
    orderMove(c, lead, { x: 74, y: 70 }, false, true); // число: строевой с рекурсией, подчинённый не в атаке — Team
    expect(liveOf(mem).mv.userCmd).toEqual({ cmd: CMD.team, flag: true });
    orderMove(c, lead, { x: 74, y: 70 }, false, false); // число: строевой без рекурсии — клетка строя
    expect(liveOf(mem).mv.userCmd?.cmd).toBe(CMD.move);
    // настоящий строй (menGroup — сетка строя): подчинённому — его клетка строя у цели (FUN_080a79b0), не клетка цели
    const g = field(40, 40); // число: клеток карты
    const L = put(g, 'Comm1', 60, 60), a = put(g, 'Swordsman', 62, 60); // число: клетки людей
    frame(g, [{ type: 'menGroup', tribe: 0, province: g.province, men: [L.index, a.index], group: true }]);
    const cg = ctxFor(g).c;
    const fp = formPos(cg, a, { x: 74, y: 70 }); // число: цель
    expect([fp.x, fp.y]).not.toEqual([74, 70]); // число: клетка строя ≠ клетке цели
    orderMove(cg, L, { x: 74, y: 70 }, false, false); // число: цель
    expect(liveOf(a).mv.userCmd).toEqual({ cmd: CMD.move, x: fp.x, y: fp.y, flag: false });
    liveOf(mem).rt.mode = MODE.attack; liveOf(mem).mv.userCmd = null;
    orderMove(c, lead, { x: 74, y: 70 }, false, true); // число: с рекурсией, подчинённый в AttackPerson — клетка строя
    expect(liveOf(mem).mv.userCmd?.cmd).toBe(CMD.move);
    const one = put(f, 'Swordsman', 80, 60); // число: не командир — только себе
    orderMove(c, one, { x: 81, y: 60 }, false, true); // число: клетка
    expect(liveOf(one).mv.userCmd).toEqual({ cmd: CMD.move, x: 81, y: 60, flag: false });
  });
});

describe('этап 50 (К), п. 10: выход по приказу в реальном режиме — места выхода типа через шов экономики', () => {
  it('со швом: место — FUN_081b4360 (клетка до входа, если свободна); занятое на первом месте — толчок стоящему', () => {
    const f = withEconomy(field(60, 60)); // число: клеток карты
    const hut = building(f, 900, T('Hut'), 20, 20); // число: хижина
    const s = f.s, w3 = 60 * 3; // число: клеток людей
    const order = leaveOrder(s, hut.type), pos = leavePositions(hut.type);
    const first = leaveCell(hut.x, hut.y, pos[order[0]]), second = leaveCell(hut.x, hut.y, pos[order[1]]);
    const blocker = put(f, 'Swordsman', first.x, first.y); // число: стоит на первом месте
    const m = put(f, 'Swordsman', second.x, second.y); // число: «до входа» — второе место
    m.building = hut.index; hut.workers.push(m.index); hut.menInside = 1;
    const leavingPosSeam = (st: never, p: number, b: Building, x: Man, push?: (a: { x: number; y: number }, d: number) => void) => leavingCell(st, p, b, x, { ...ctxOf(s, f.params), terrain: f.world.terrain } as never, push);
    const { c } = ctxFor(f, { leavingPos: leavingPosSeam });
    expect(leaveBuilding(c, m)).toBe(true);
    expect([m.x, m.y, m.building, hut.menInside]).toEqual([second.x, second.y, 0, 0]);
    expect(liveOf(blocker).mv.userCmd?.cmd).toBe(CMD.move); // FUN_0809c070
    expect(w3).toBeGreaterThan(second.x);
  });
  it('со швом: все места заняты — остаётся внутри (vslot36 вернул 0)', () => {
    const f = withEconomy(field(60, 60)); // число: клеток карты
    const hut = building(f, 900, T('Hut'), 20, 20); // число: хижина
    for (const p of leavePositions(hut.type)) { const q = leaveCell(hut.x, hut.y, p); const b = put(f, 'Swordsman', q.x, q.y); liveOf(b).rt.mode = MODE.move; } // идут — не толкаются
    const m = put(f, 'Swordsman', 0xffff, 0xffff); // число: без места
    m.building = hut.index; hut.workers.push(m.index); hut.menInside = 1;
    const seam = (st: never, p: number, b: Building, x: Man, push?: (a: { x: number; y: number }, d: number) => void) => leavingCell(st, p, b, x, { ...ctxOf(f.s, f.params), terrain: f.world.terrain } as never, push);
    const { c } = ctxFor(f, { leavingPos: seam });
    expect(leaveBuilding(c, m)).toBe(false);
    expect([m.building, hut.menInside]).toEqual([hut.index, 1]);
  });
  // заход №2 (W38, W44 валидатора): выход через economy/work.ts leaveBuildingOpen работника СВОЕЙ постройки — «выйти» экономики
  // (w.leave: Building_DispatchCarriers / наместник, userCmd 5) → cProvince::vslot36 → FUN_081b4360 (та же функция, что у боя) 📖
  function ownSlave(f: Field, hut: Building, at: { x: number; y: number }): Man {
    const sl = put(f, 'Slave', at.x, at.y); // x, y в постройке не обнуляются — клетка до входа (+0xef/+0xf3)
    sl.workBuilding = hut.index; hut.assignedMen[sl.caste] = 1;
    sl.building = hut.index; addToSlots(hut, sl.index); hut.menInside = 1;
    sl.work = { cmd: null, goal: null, stepAcc: 0, frame: 0, speed: 0, leave: true }; // «выйти» (userCmd 5) экономики
    return sl;
  }
  it('W38: свой носильщик выходит (w.leave) — на первом месте выхода стоит человек в Rest/0xd: ему «отойти» (FUN_0809c070), выходящий — на свою клетку до входа', () => {
    const f = withEconomy(field(60, 60)); // число: клеток карты
    const hut = building(f, 900, T('Hut'), 20, 20); // число: хижина
    const order = leaveOrder(f.s, hut.type), pos = leavePositions(hut.type), order0 = [...order];
    const first = leaveCell(hut.x, hut.y, pos[order[0]]), second = leaveCell(hut.x, hut.y, pos[order[1]]);
    const blocker = put(f, 'Swordsman', first.x, first.y); // число: стоит на первом по порядку месте
    const sl = ownSlave(f, hut, second); // вошёл со второго места
    // прямой вызов (как Building_DispatchCarriers → think): толчок идёт через шов боя ctx.battleOps → BattleOps.pushAside
    const ctx = { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {},
      battleOps: (st: never, pr: number) => battleOps(st, pr, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never) };
    expect(leaveBuildingOpen(f.s, f.province, prov(f), sl, ctx as never)).toBe(true);
    expect([sl.building, sl.x, sl.y, sl.work!.leave]).toEqual([0, second.x, second.y, false]);
    // FUN_0809c070(стоящий, +0x14 места | 1): соседи вокруг свободны — первая проба, направление места | 1; FUN_080a85d0 без флага
    const to = step(first.x, first.y, leaveDir(hut.type, order0[0]) | 1);
    expect(liveOf(blocker).mv.userCmd).toEqual({ cmd: CMD.move, x: to.x, y: to.y, flag: false }); // у мутанта W38 — так и стоит
    // и в кадре (экономика ведёт своего раба: «выйти» открывает ворота cMan::Process)
    const g = withEconomy(field(60, 60)); // число: клеток карты
    const hut2 = building(g, 900, T('Hut'), 20, 20); // число: хижина
    const o2 = leaveOrder(g.s, hut2.type), p2 = leavePositions(hut2.type);
    const b2 = put(g, 'Swordsman', leaveCell(hut2.x, hut2.y, p2[o2[0]]).x, leaveCell(hut2.x, hut2.y, p2[o2[0]]).y); // число: первое место
    const s2 = ownSlave(g, hut2, leaveCell(hut2.x, hut2.y, p2[o2[1]]));
    for (let k = 0; k < 4 && s2.building; k++) frame(g); // число: кадров
    expect(s2.building).toBe(0);
    if (liveOf(b2).rt.mode !== MODE.move) frame(g);
    expect(liveOf(b2).rt.mode).toBe(MODE.move); // отошёл
  });
  it('заход №2 (V29): место выхода у края карты — клетка карты под ним вне карты (X = W или Y = H) — встать нельзя', () => {
    const W = 30, H = 30; // число: клеток карты
    const f = withEconomy(field(W, H));
    const hut = building(f, 900, T('Hut'), W - 2, H - 2); // число: у правого нижнего края
    for (let X = 0; X < W; X++) for (let Y = 0; Y < H; Y++) setCell(f, X, Y, ROCK); // на карте встать негде
    const sl = ownSlave(f, hut, { x: 0xffff, y: 0xffff }); // число: без места
    const out = leavePositions(hut.type).map(p => leaveCell(hut.x, hut.y, p)).filter(c => c.x < 3 * W && c.y < 3 * H) // число: в матрице людей
      .map(c => manToMapCell(c.x, c.y)).filter(q => q.x >= W || q.y >= H);
    expect(out.length).toBeGreaterThan(0); // есть места выхода, чья клетка карты — за краем
    expect(leavingCell(f.s, f.province, hut, sl, { ...ctxOf(f.s, f.params), terrain: f.world.terrain } as never)).toBeNull();
  });
  it('W44: мест выхода нет — «выйти» не снимается (vslot36 вернул 0 — повтор в следующий раз), человек внутри', () => {
    const f = withEconomy(field(60, 60)); // число: клеток карты
    const hut = building(f, 900, T('Hut'), 20, 20); // число: хижина
    for (let X = 10; X < 31; X++) for (let Y = 10; Y < 31; Y++) setCell(f, X, Y, ROCK); // число: вокруг — скала, встать негде
    const sl = ownSlave(f, hut, { x: 0xffff, y: 0xffff }); // число: без места
    const ctx = { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} };
    expect(leaveBuildingOpen(f.s, f.province, prov(f), sl, ctx as never)).toBe(false);
    expect([sl.building, sl.work!.leave, hut.menInside]).toEqual([hut.index, true, 1]);
  });
  it('экономика (leaveBuildingOpen наместника/работника): толчок — через шов боя BattleOps.pushAside', () => {
    const f = withEconomy(field(60, 60)); // число: клеток карты
    const hut = building(f, 900, T('Hut'), 20, 20); // число: хижина
    const order = leaveOrder(f.s, hut.type), pos = leavePositions(hut.type);
    const first = leaveCell(hut.x, hut.y, pos[order[0]]);
    const blocker = put(f, 'Swordsman', first.x, first.y); // число: стоит на первом месте
    const wc = put(f, 'Woodc', 0xffff, 0xffff); // число: без места; работник чужой постройки — выйдет сам (cWorker::vslot52)
    wc.workBuilding = 999; wc.building = hut.index; hut.workers.push(wc.index); hut.menInside = 1; // число: место работы — другая
    // этап 50, п. 13: cWorker::vslot52 — за воротами cMan::Process ((номер + кадр) & 3 = 0, cMan.c 8765) — выходит в кадр ворот
    for (let k = 0; k < 4 && wc.building; k++) frame(f); // число: ворота — раз в 4 кадра
    expect(wc.building).toBe(0);
    // приказ толчка (userCmd «идти» без флага) исполняет кадр стоящего: в том же кадре, если выход — раньше него в обходе людей,
    // иначе в следующем (этап 50: выход теперь в кадр ворот — его может провести и модуль боя, inBuilding → «выйти»)
    if (liveOf(blocker).rt.mode !== MODE.move) frame(f);
    expect([liveOf(blocker).rt.mode, Math.abs(liveOf(blocker).mv.destX - first.x) <= 1, Math.abs(liveOf(blocker).mv.destY - first.y) <= 2]).toEqual([MODE.move, true, true]); // число: соседняя клетка
  });
});
