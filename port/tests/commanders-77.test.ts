// Этап 77, замечание 47 (командир с отрядом не идёт): запрос пути FUN_08153360 с флагом «проверять соседей» — у командира с
// подчинёнными 0. FUN_0809c660 / FUN_0809c7b0 (cMan.c 5228…) 📖: флаг = 0, если vtable +0x98 (cFormationLeader::vslot36
// 0x80b3b50 — байт +0x20c, строевой) ≠ 0, FUN_080acb10 (DAT_084c7740[каста] — командирская) ≠ 0 и список подчинённых
// (+0x10) не пуст. До правки порт проверял всех: командир в кольце своего отряда получал отказ (rsState 4) навсегда.
import { describe, expect, it } from 'vitest';
import { CASTES, IS_LEADER_CASTE, type Man } from '../src/core/index.ts';
import { CMD, gridFor, liveOf, manProcess, MODE, moveCtx, requestRoute, RS, STATUS, step } from '../src/combat/index.ts';
import { loadGame, menOf, PROVINCE_FRAME_US, readSave, saveGame, stepInPlace, writeSave } from '../src/core/index.ts';
import { C77_LEADER, c77Entry } from '../states/built/commanders-77.ts';
import { gameFile } from './lib/data.ts';
import { selap } from './lib/economy.ts';
import { playMods, playWorld } from './playthrough/lib/play.ts';
import { field, put, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';

const cOf = (f: Field) => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });

/** Командир Comm1 в (30, 30), вокруг — 8 мечников; `team` — они его отряд. */
function ring(team: boolean, leading = 1): { f: Field; leader: Man } {
  const f = field(30, 30);
  const leader = put(f, 'Comm1', 30, 30);
  leader.formationLeading = leading;
  const ring: Man[] = [];
  for (let d = 0; d < 8; d++) { const n = step(30, 30, d); ring.push(put(f, 'Swordsman', n.x, n.y)); }
  const l = f.s.save.game.realm.provinces.items[f.province].men[0];
  if (team) {
    l.singles = l.singles.filter(m => !ring.includes(m));
    const g = l.groups.find(x => x.leader === leader); // createMan у командирской касты уже завёл отряд (пустой)
    if (g) g.members = ring; else l.groups.push({ leader, members: ring });
  }
  return { f, leader };
}

describe('замечание 47: командир в кольце своего отряда получает путь', () => {
  it('строевой командир с подчинёнными — запрос в очередь (state 1), а не отказ', () => {
    expect(CASTES.indexOf('Comm1')).toBeGreaterThan(0);
    const { f, leader } = ring(true);
    expect(IS_LEADER_CASTE[leader.caste]).toBeTruthy();
    requestRoute(cOf(f), leader, { x: 40, y: 30 });
    expect(liveOf(leader).mv.rsState).toBe(RS.greedy);
  });
  it('без подчинённых или нестроевой — проверка соседей как у всех: окружён — отказ (state 4)', () => {
    const a = ring(false);
    requestRoute(cOf(a.f), a.leader, { x: 40, y: 30 });
    expect(liveOf(a.leader).mv.rsState).toBe(RS.fail);
    const b = ring(true, 0);
    requestRoute(cOf(b.f), b.leader, { x: 40, y: 30 });
    expect(liveOf(b.leader).mv.rsState).toBe(RS.fail);
  });
});

// Звено 2 (эталон ✅ oracle/one, кадры 165 и 186): строевой командир, упёршийся в своего, при +0x17f = 0 и «надо охранять»
// (FUN_080a0400) не уходит в охрану, а получает приказ заново — FUN_080a85d0(this, цель, флаг, 0) (cMan::Process 0x80a19ef 📖).
describe('замечание 47: застрявший строевой командир — приказ заново, не охрана', () => {
  const stuck = (team: boolean, name?: string) => {
    const { f, leader } = ring(team);
    const m = name ? put(f, name, 30, 30) : leader;
    if (name) { leader.x = 20; leader.y = 20; } // число: клетка вне кольца — место для бойца
    const c = moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} },
      { needGuard: () => true });
    for (const x of f.s.save.game.realm.provinces.items[f.province].men[0].groups.flatMap(g => g.members)) liveOf(x).mv.blockWait = 0; // свои стоят (+0x164 = 0): ждать
    const L = liveOf(m);
    L.rt.mode = MODE.move; L.rt.status = STATUS.walk; L.mv.unk17f = 0; L.mv.cmdFlag = true; L.mv.destX = 30; L.mv.destY = 50; // число: цель ниже кольца
    L.mv.route = [0, 0]; L.mv.routeLen = 2; L.mv.routePos = 1; L.mv.rsCoarse = 0; m.dir = 4; // число: шаг пути 0 ^ 4 = направление 4 — вниз, клетка занята своим
    manProcess(c, m, 1);
    return { m, L };
  };
  it('командир с отрядом: mode Move, userCmd «идти» в ту же цель', () => {
    const { L } = stuck(true);
    expect(L.rt.mode).toBe(MODE.move);
    expect(L.mv.userCmd).toMatchObject({ cmd: CMD.move, x: 30, y: 50, flag: true });
  });
  it('нестроевой боец в том же положении — охрана (Guard), цель сохранена', () => {
    const { L } = stuck(true, 'Swordsman');
    expect(L.rt.mode).toBe(MODE.guard);
    expect([L.mv.destX, L.mv.destY]).toEqual([30, 50]);
  });
});

// Состояние каталога built/c77-entry: отряд 1612 в точке входа 25, сохранён шедшим (doing 1). Звено 0 (эталон ✅ oracle/one,
// кадр 5: у всех людей точки входа doing 0): при входе люди точки входа стоят; командир с краю, зажат своими; приказ — идёт.
describe('замечание 47: built/c77-entry — отряд из точки входа стоит, командир идёт', () => {
  it('вход: doing 0 у всех, подчинённые не в Rest 0xd; приказ 1612 — шагнул, без охраны', async () => {
    const s = c77Entry(loadGame(gameFile('data/campaign/init.dat')));
    const world = await playWorld(s, [25]);
    const mods = playMods();
    const step1 = (commands: object[] = [], dt = PROVINCE_FRAME_US) => stepInPlace(s, { dtUs: dt, commands: commands as never }, mods, selap(), world);
    step1([{ type: 'enterProvince', province: 25 }], 0); // число: своя провинция 25
    const l = s.save.game.realm.provinces.items[25].men[0];
    const c = menOf(l).find(m => m.index === C77_LEADER)!;
    const team = l.groups.find(g => g.leader === c)!.members;
    expect([c, ...team].map(m => m.doing)).toEqual(new Array(team.length + 1).fill(0));
    const near = [0, 1, 2, 3, 4, 5, 6, 7].filter(d => { const n = step(c.x, c.y, d); return team.some(m => m.x === n.x && m.y === n.y); }).length;
    expect(near).toBeGreaterThanOrEqual(5); // число: соседних клеток заняты своими (research.md)
    for (let k = 0; k < 5; k++) step1(); // число: кадров
    expect(team.filter(m => liveOf(m).rt.status === STATUS.stand).length).toBe(0); // все в Rest 0x10/0xf
    const x0 = c.x, y0 = c.y, to = { x: c.x + 6, y: c.y + 30 }; // число: цель ниже точки входа (проходимо)
    step1([{ type: 'manSelect', tribe: 0, province: 25, men: [C77_LEADER] }, { type: 'manMove', tribe: 0, province: 25, men: [C77_LEADER], ...to }], 0);
    let moved = -1;
    for (let k = 1; k <= 300 && moved < 0; k++) { step1(); expect(liveOf(c).rt.mode).not.toBe(MODE.guard); if (c.x !== x0 || c.y !== y0) moved = k; } // число: кадров
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(60); // число: кадров — в Node ~30 (ждёт, пока свои разойдутся)
  }, 60_000);
});

// Критерий 5: тот же ввод — то же состояние; формат сохранений не сломан (состояние после правок этапа 77 — вход точки входа,
// приказ строевому командиру в кольце своих, ожидание и шаг — пишется и читается без потерь).
describe('замечание 47: built/c77-entry — воспроизводимость и сохранение', () => {
  const run = async () => {
    const s = c77Entry(loadGame(gameFile('data/campaign/init.dat')));
    const world = await playWorld(s, [25]);
    const mods = playMods();
    const st = (commands: object[] = [], dt = PROVINCE_FRAME_US) => stepInPlace(s, { dtUs: dt, commands: commands as never }, mods, selap(), world);
    st([{ type: 'enterProvince', province: 25 }], 0); // число: своя провинция 25
    for (let k = 0; k < 5; k++) st(); // число: кадров до приказа
    const c = menOf(s.save.game.realm.provinces.items[25].men[0]).find(m => m.index === C77_LEADER)!;
    st([{ type: 'manSelect', tribe: 0, province: 25, men: [C77_LEADER] }, { type: 'manMove', tribe: 0, province: 25, men: [C77_LEADER], x: c.x + 6, y: c.y + 30 }], 0);
    const trace: string[] = [];
    for (let k = 0; k < 60; k++) { st(); trace.push(`${c.x},${c.y},${liveOf(c).rt.mode},${liveOf(c).rt.status}`); } // число: кадров — шаг ~30
    return { s, trace };
  };
  it('два прогона — одни и те же клетки и байты сохранения; saveGame → loadGame → saveGame без потерь', async () => {
    const a = await run(), b = await run();
    expect(a.trace).toEqual(b.trace);
    const bytes = saveGame(a.s);
    expect(bytes).toEqual(saveGame(b.s));
    expect(writeSave(readSave(bytes))).toEqual(bytes);
    // loadGame повторяет шаг загрузки оригинала (порядок членов отрядов, период 2 — lab-catalog.test.ts): два цикла — исходное
    expect(saveGame(loadGame(saveGame(loadGame(bytes))))).toEqual(bytes);
    expect(a.trace.some(t => t !== a.trace[0])).toBe(true); // командир сдвинулся
  }, 60_000);
});
