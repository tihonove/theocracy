// Этап 51, кусок Я (критерий 15): FollowMaster «в отряде» — ягуары логова в отряде хозяина ягуаров (cMan_Jaguar::vslot52 0x823f5c0,
// ветка leader ≠ 0; combat/jaguar.ts). Сцена эталона ya-m2 (stages/51-verify-tails-2/src/ya_oracle.py): after.tsg сцены b-m2 этапа 41
// (М2 выполнена, деревня 26 у игрока: 30 хозяев ягуаров, 114 ягуаров в их отрядах) → вход в 26 → ягуар отряда послан один далеко →
// дальше JAGUARMAXDISTANCE FollowMaster отзывает его к хозяину → хозяин уходит (приказ отряду). Порт против записи кадр в кадр
// (стенд этапа 27: ГСЧ, все люди провинции, сервер осмотра). Найдено и исправлено: cProvince::vslot34 Step ставит hideTime := 1
// человеку, шагнувшему в лес (move.ts tryStep → fighter.ts setInForest), — порт ставил «засаду» кадром позже (hideTick).
// Разбор — stages/51-verify-tails-2/out/part-ya-jaguars.md.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createManObject, rngInit, type GameState, type Man, type Province } from '../src/core/index.ts';
import { buildGrid, menIndex, moveInGrid } from '../src/combat/grid.ts';
import { tryStep, type MoveCtx } from '../src/combat/move.ts';
import { liveOf } from '../src/combat/live.ts';
import { C_JAGUAR, jaguarFollow } from '../src/combat/jaguar.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { END, fitCasts, magicRun } from './lib/magic-exact.ts';
import { hasYa51, loadYa51, YA51 } from './lib/ya51.ts';
import { selapParams } from './lib/economy-oracle.ts';

const P = selapParams();
const MOJAGUAR = 29, MITEM = 5, FOREST = 3, GRASS = 1, CMD_MOVE = 1; // число: касты хозяина ягуаров и предмета, клетки «лес» и «трава», userCmd «идти»
const QUALITY = [100, 100, 100, 100]; // число: качество племени (createManObject)

/** FUN_080add00: dy = |Δy|/2, |dx − dy| + min(dx, dy). */
const cdist = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y) >> 1;
  return Math.abs(dx - dy) + Math.min(dx, dy);
};

describe.skipIf(!YA51.some(hasYa51))('кусок Я: сцена эталона ya-m2 кадр в кадр (work/51-verify-tails-2/ya)', () => {
  it.each(YA51.filter(hasYa51))('%s', async n => {
    const sc = loadYa51(n);
    const fit = await fitCasts(sc);
    const r = await magicRun(sc);
    console.log(`${n}: ГСЧ входа ${r.enterPort}/${r.enterOracle}; до кадра ${r.last}: ГСЧ ${r.rng}, люди ${r.men}, сервер ${r.srv}; снимков ${r.frames}; ${fit.join('; ')}; ${r.why.join('; ')}`);
    expect(r.enterPort).toBe(r.enterOracle);
    for (const k of ['rng', 'men', 'spells', 'mana', 'srv'] as const) expect(r[k], k).toBe(END);
    expect(r.frames).toBeGreaterThan(300); // число: снимков сверено
  }, 900_000);
});

// Срез записи в git (ya_oracle.py slice): [кадр, номер, x, y, mode, status, doing, destX, destY, в отряде, hideTime] — смены.
type Row = [number, number, number, number, number, number, number, number, number, number, number];
interface Rec { master: number; steps: { kind: string; f: number; man?: number; tries?: { accepted?: boolean; cell?: number[] }[] }[]; people: Row[] }
const R = JSON.parse(readFileSync(join(repoRoot, 'stages/51-verify-tails-2/out/records-ya/ya51.json'), 'utf8')) as Record<string, Rec>;

describe('срез ya-m2 (что показал эталон)', () => {
  const r = R['ya-m2'];
  const at = (id: number, f: number) => r.people.filter(p => p[1] === id && p[0] <= f).at(-1)!;
  it('ягуар отряда послан один дальше JAGUARMAXDISTANCE — на границе FollowMaster (ветка отряда) отзывает его в клетку хозяина', () => {
    const jagMove = r.steps.find(s => s.kind === 'move' && s.man !== r.master && s.tries?.some(t => t.accepted))!;
    const j = jagMove.man!;
    const goal = jagMove.tries!.find(t => t.accepted)!.cell!;
    const mine = r.people.filter(p => p[1] === j);
    expect(mine.every(p => p[9] === 1), 'в отряде всю сцену').toBe(true);
    const sent = mine.find(p => p[7] === goal[0] && p[8] === goal[1])!;
    expect(sent, 'приказ игрока').toBeTruthy();
    const back = mine.find(p => p[0] > sent[0] && !(p[7] === goal[0] && p[8] === goal[1]))!;
    const m = at(r.master, back[0]);
    expect([back[7], back[8]], 'цель — клетка хозяина').toEqual([m[2], m[3]]);
    // отзыв — только дальше предела (FollowMaster зовётся в конце цикла анимации — на клетку-другую позже границы)
    expect(cdist({ x: back[2], y: back[3] }, { x: m[2], y: m[3] })).toBeGreaterThan(P.JAGUARMAXDISTANCE);
    expect(cdist({ x: sent[2], y: sent[3] }, { x: at(r.master, sent[0])[2], y: at(r.master, sent[0])[3] })).toBeLessThanOrEqual(P.JAGUARMAXDISTANCE);
    expect(mine.filter(p => p[0] > sent[0] && p[0] < back[0]).every(p => p[7] === goal[0] && p[8] === goal[1]), 'до отзыва — к цели игрока').toBe(true);
  });
  it('hideTime: в лесу у хозяина и ягуаров 1 (засада) — эталон ставит его в кадре шага (Step), порт — тоже (сцена кадр в кадр)', () => {
    expect(r.people.some(p => p[10] === 1)).toBe(true);
  });
});

// ---------------------------------------------------------------- юнит: Step в лес (cProvince::vslot34 0x81d20c0)
const man = (caste: number, index: number, x: number, y: number): Man => {
  const m = createManObject(caste, 0, index, QUALITY, P, rngInit());
  m.x = x; m.y = y; m.cur[0] = Math.max(1, m.cur[0]);
  return m;
};
function stepWorld(cell: number, m: Man): MoveCtx {
  const W = 30, H = 40; // число: карта 30×40 клеток карты
  const flags = new Uint8Array(W * H + H).fill(cell);
  const g = buildGrid({ w: W, h: H, flags } as never);
  g.byIndex.set(m.index, m);
  const x = m.x, y = m.y; m.x = 0xffff; m.y = 0xffff; // число: «не на карте» — moveInGrid ставит
  moveInGrid(g, m, { x, y });
  return { g, leaderOf: () => null, hooks: {}, params: P } as unknown as MoveCtx;
}

describe('Step в соседнюю клетку (move.ts tryStep = cProvince::vslot34 0x81d20c0)', () => {
  it('в лес: +0xe8 := 1 и hideTime 0 → 1 в том же шаге (✅ ya-m2: хозяин и ягуары на кадре шага)', () => {
    const m = man(C_JAGUAR, 900, 45, 60), c = stepWorld(FOREST, m);
    m.dir = 0;
    expect(tryStep(c, m)).toBe(true);
    expect(c.g.type[menIndex(c.g, m.x, m.y)]).toBe(FOREST);
    expect(liveOf(m).rt.inForest).toBe(1);
    expect(liveOf(m).rt.hideTime).toBe(1);
  });
  it('уже прячется (hideTime ≠ 0) — не трогается; каста 5 (предмет) — не прячется; не лес — +0xe8 := 0, hideTime не меняется', () => {
    const a = man(C_JAGUAR, 900, 45, 60), ca = stepWorld(FOREST, a);
    liveOf(a).rt.hideTime = 7;
    tryStep(ca, a);
    expect(liveOf(a).rt.hideTime).toBe(7);
    const b = man(MITEM, 901, 45, 60), cb = stepWorld(FOREST, b);
    tryStep(cb, b);
    expect(liveOf(b).rt.inForest).toBe(1);
    expect(liveOf(b).rt.hideTime).toBe(0);
    const d = man(MOJAGUAR, 902, 45, 60), cd = stepWorld(GRASS, d);
    liveOf(d).rt.inForest = 1;
    tryStep(cd, d);
    expect(liveOf(d).rt.inForest).toBe(0);
    expect(liveOf(d).rt.hideTime).toBe(0);
  });
});

// ---------------------------------------------------------------- юнит: ветка отряда (как разбор, без work/)
describe('FollowMaster в отряде (leader ≠ 0, не командир)', () => {
  const ctxWith = (leader: Man) => ({ params: P, leaderOf: () => leader, s: {} as GameState, p: {} as Province } as unknown as MoveCtx);
  it('дальше JAGUARMAXDISTANCE от командира и цель не его клетка — «идти» в клетку командира (FUN_080a85d0); +0x20c не читается', () => {
    const lead = man(MOJAGUAR, 800, 100, 100), j = man(C_JAGUAR, 801, 100, 100 + 2 * (P.JAGUARMAXDISTANCE + 1));
    jaguarFollow(ctxWith(lead), j);
    expect(liveOf(j).mv.userCmd).toEqual({ cmd: CMD_MOVE, x: 100, y: 100, flag: false });
    expect(liveOf(j).master ?? 0).toBe(0); // хозяина нет, но отряд — не дичает
    expect(j.tribe).toBe(0);
  });
  it('ровно JAGUARMAXDISTANCE — ничего; уже идёт к командиру — ничего', () => {
    const lead = man(MOJAGUAR, 800, 100, 100), j = man(C_JAGUAR, 801, 100, 100 + 2 * P.JAGUARMAXDISTANCE);
    jaguarFollow(ctxWith(lead), j);
    expect(liveOf(j).mv.userCmd).toBeNull();
    const k = man(C_JAGUAR, 802, 100, 100 + 2 * (P.JAGUARMAXDISTANCE + 3));
    liveOf(k).mv.destX = 100; liveOf(k).mv.destY = 100;
    jaguarFollow(ctxWith(lead), k);
    expect(liveOf(k).mv.userCmd).toBeNull();
  });
});
