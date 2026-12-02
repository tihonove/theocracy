// Этап 41, кусок В (критерий 12а): ягуар cMan_Jaguar — хозяин +0x20c (cManREF) и FollowMaster cMan_Jaguar::vslot52 0x823f5c0
// (combat/jaguar.ts) на малом кадре боя; обход списков людей как cManList::Do FUN_08147c40 (combat/grid.ts menOfFrame);
// держатель ссылки (combat/refs.ts holders); вход в провинцию хозяина не стирает (combat/frame.ts combatEnter).
// Сцены эталона (кадр в кадр) — verify-41v-magic.test.ts; разбор — stages/41-verify-tails/out/part-v-refs-magic.md.
import { describe, expect, it } from 'vitest';
import { createManObject, rngInit, type GameState, type Man, type Province } from '../src/core/index.ts';
import { C_JAGUAR, jaguarFollow, setMaster } from '../src/combat/jaguar.ts';
import { menOfFrame } from '../src/combat/grid.ts';
import { holders } from '../src/combat/refs.ts';
import { combatEnter } from '../src/combat/frame.ts';
import { liveOf, MODE, STATUS, DOING } from '../src/combat/live.ts';
import type { MoveCtx } from '../src/combat/move.ts';
import { selapParams } from './lib/economy-oracle.ts';

const P = selapParams();
const TRIBES = 11, WILD = 8, CMD_MOVE = 1, CMD_GUARD_HERE = 0xe; // число: племён, дикие, userCmd «идти», «охранять здесь»
const QUALITY = [100, 100, 100, 100]; // число: качество племени (createManObject)
const man = (caste: number, tribe: number, index: number, x: number, y: number): Man => {
  const m = createManObject(caste, tribe, index, QUALITY, P, rngInit());
  m.x = x; m.y = y; m.cur[0] = Math.max(1, m.cur[0]);
  return m;
};
const PRIEST_CASTE = 23, SWORDSMAN = 26; // число: касты жреца Природы и мечника (castes.gen)

function world(men: Man[]): { c: MoveCtx; p: Province; died: Man[] } {
  const lists = Array.from({ length: TRIBES }, () => ({ groups: [] as { leader: Man; members: Man[] }[], singles: [] as Man[] }));
  for (const m of men) lists[m.tribe].singles.push(m);
  const p = { men: lists, buildings: [] } as unknown as Province;
  const W = 120, H = 200; // число: карта 120×200 клеток карты (клетки людей — до 360×600)
  const tribes = Array.from({ length: TRIBES }, (_, t) => ({ relation: Array.from({ length: TRIBES }, (_, k) => (k === t ? 0 : 3)) })); // число: 3 — война
  const died: Man[] = [];
  const byIndex = new Map(men.map(m => [m.index, m]));
  const c = {
    s: { save: { game: { tribes } } } as unknown as GameState, p, province: 25, params: P,
    g: { W, H, map: new Uint8Array(W * H + H), byIndex },
    env: { playerTribe: 0, die: (f: { man: Man }) => { died.push(f.man); } },
    leaderOf: () => null,
  } as unknown as MoveCtx;
  return { c, p, died };
}

describe('FollowMaster (cMan_Jaguar::vslot52 0x823f5c0)', () => {
  it('хозяин жив и дальше JAGUARMAXDISTANCE — приказ «идти» в клетку хозяина (FUN_080a85d0, флаг 0); ближе — ничего', () => {
    const pr = man(PRIEST_CASTE, 0, 280, 100, 100), j = man(C_JAGUAR, 0, 281, 100, 100 + 2 * (P.JAGUARMAXDISTANCE + 1));
    const { c } = world([pr, j]);
    setMaster(j, pr);
    jaguarFollow(c, j);
    expect(liveOf(j).mv.userCmd).toEqual({ cmd: CMD_MOVE, x: 100, y: 100, flag: false });
    const k = man(C_JAGUAR, 0, 282, 100, 100 + 2 * P.JAGUARMAXDISTANCE);
    const w2 = world([pr, k]);
    setMaster(k, pr);
    jaguarFollow(w2.c, k);
    expect(liveOf(k).mv.userCmd).toBeNull();
    liveOf(j).mv.userCmd = null; liveOf(j).mv.destX = 100; liveOf(j).mv.destY = 100; // уже идёт к хозяину
    jaguarFollow(c, j);
    expect(liveOf(j).mv.userCmd).toBeNull();
  });
  it('хозяин мёртв / умирает / призрак — ссылка 0; дикий: «охранять здесь» (FUN_080a8e50, userCmd 0xe)', () => {
    for (const set of [(m: Man) => { m.cur[0] = 0; }, (m: Man) => { m.doing = DOING.dying; }, (m: Man) => { m.doing = DOING.ghost; }]) {
      const pr = man(PRIEST_CASTE, 0, 280, 100, 100), own = man(SWORDSMAN, 0, 290, 100, 104), j = man(C_JAGUAR, WILD, 281, 101, 100);
      const { c, died } = world([pr, own, j]);
      setMaster(j, pr);
      liveOf(own).rt.vision = P.JAGUARMAXDISTANCE; // свой рядом видит ягуара
      set(pr);
      jaguarFollow(c, j);
      expect(liveOf(j).master).toBe(0);
      expect(liveOf(j).mv.userCmd).toEqual({ cmd: CMD_GUARD_HERE, flag: false });
      expect(died).toEqual([]);
    }
  });
  it('дикий, стоит (status 0xd), игрок его не видит (Man_IsVisibleToPlayer == 2) — Man_Die; видит — жив', () => {
    const j = man(C_JAGUAR, WILD, 281, 100, 100);
    const { c, died } = world([j]);
    const rt = liveOf(j).rt;
    rt.mode = MODE.guard; rt.status = STATUS.stand;
    jaguarFollow(c, j);
    expect(died).toEqual([j]);
    expect(j.cur[0]).toBe(0);
    const k = man(C_JAGUAR, WILD, 282, 100, 100), own = man(SWORDSMAN, 0, 290, 100, 104);
    const w2 = world([own, k]);
    liveOf(own).rt.vision = P.JAGUARMAXDISTANCE;
    Object.assign(liveOf(k).rt, { mode: MODE.guard, status: STATUS.stand });
    jaguarFollow(w2.c, k);
    expect(w2.died).toEqual([]);
  });
});

describe('обход людей кадра как cManList::Do (следующий — до обработки текущего)', () => {
  it('ушедший из списка во время обработки не сдвигает обход; пришедший в список дальше — обрабатывается', () => {
    const a = man(C_JAGUAR, 0, 1, 1, 1), b = man(C_JAGUAR, 0, 2, 2, 1), d = man(C_JAGUAR, 0, 3, 3, 1);
    const { p } = world([a, b, d]);
    const seen: number[] = [];
    for (const { man: m } of menOfFrame(p)) {
      seen.push(m.index);
      if (m === a && m.tribe === 0) { p.men[0].singles.splice(0, 1); m.tribe = WILD; p.men[WILD].singles.push(m); } // Man_SetTribe(8)
    }
    expect(seen).toEqual([1, 2, 3, 1]);
  });
});

describe('держатель ссылки и вход', () => {
  it('хозяин ягуара +0x20c держит номер (cManREF) и в открытой, и в закрытой провинции', () => {
    const pr = man(PRIEST_CASTE, 0, 280, 100, 100), j = man(C_JAGUAR, 0, 281, 101, 100);
    const { p } = world([pr, j]);
    setMaster(j, pr);
    expect(holders(p, 280, true)).toBe(1);
    expect(holders(p, 280, false)).toBe(1);
    setMaster(j, null);
    expect(holders(p, 280, true)).toBe(0);
  });
  it('вход в провинцию (Man_ResetRuntime) хозяина не стирает', () => {
    const pr = man(PRIEST_CASTE, 0, 280, 100, 100), j = man(C_JAGUAR, 0, 281, 101, 100);
    const { p } = world([pr, j]);
    setMaster(j, pr);
    const s = { save: { game: { realm: { provinces: { items: { 25: p } } } } } } as unknown as GameState;
    combatEnter(s, 25);
    expect(liveOf(j).master).toBe(280);
  });
});
