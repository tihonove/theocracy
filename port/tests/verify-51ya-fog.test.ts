// Этап 51, кусок Я (довесок находки куска Т): у оригинала Man_IsVisibleToPlayer 0x8099a30 один источник — счётчики cMap
// (cProvince::vslot46 0x81d3f20), которые ведут события шага. Кусок Т перевёл на них вид и читателей кадра (живой туман,
// core/fog.ts fogSync, шов CombatModule.fogFrame), а ягуар FollowMaster (combat/jaguar.ts jaguarUnseen) и Finish М3
// (missions/descr/m03.ts m3Unseen) считали туман с нуля (countFog). Теперь оба читают живой туман — core/fog.ts fogNow: сверен в
// этом кадре — он; сверен в прошлом — догнан до текущих мест на копии (ягуар зовётся посреди кадра, cMan::Process); нет / не о
// том — счёт с нуля. Разница со счётом с нуля — в кольцах засветки чужих построек вплотную (✅ t-fogwalk куска Т).
// Разбор — stages/51-verify-tails-2/out/part-ya-jaguars.md.
import { describe, expect, it } from 'vitest';
import {
  countFog, createManObject, fogCell, fogNow, liveFogNew, manToCell, maskFromFlags, menOf, newGame, rngInit, FOG_BUILDING_VISION,
  type FogCount, type GameState, type LiveFog, type Man, type Province, type SpellBody,
} from '../src/core/index.ts';
import { C_JAGUAR, jaguarFollow, jaguarUnseen } from '../src/combat/jaguar.ts';
import { fogInput, frameOrder } from '../src/combat/fog.ts';
import { liveOf, MODE, STATUS } from '../src/combat/live.ts';
import type { MoveCtx } from '../src/combat/move.ts';
import { M, mctx as slot } from '../src/missions/index.ts';
import { m3Unseen } from '../src/missions/descr/m03.ts';
import { FOOTPRINTS } from '../src/economy/index.ts';
import { selapParams } from './lib/economy-oracle.ts';
import { ctxOf } from './lib/economy.ts';
import { moveCtx } from '../src/combat/frame.ts';
import { mctx } from './lib/missions.ts';
import { gameFile } from './lib/data.ts';
import { fitMoves, hasT51, loadT51, provOf, runT51 } from './lib/t51.ts';

const P = selapParams();
const TRIBES = 11, WILD = 8; // число: племён; племя диких
const QUALITY = [100, 100, 100, 100]; // число: качество племени (createManObject)
const cellOf = (inp: { grid: { w: number } }, m: Man) => { const c = manToCell(m.x, m.y); return fogCell(inp.grid as never, c.x, c.y); };

// ---------------------------------------------------------------- ягуар: дикий, стоит, игрок его не видит → Man_Die
function jaguarWorld(frame: number) {
  const j = createManObject(C_JAGUAR, WILD, 281, QUALITY, P, rngInit());
  j.x = 100; j.y = 100; j.cur[0] = Math.max(1, j.cur[0]);
  const lists = Array.from({ length: TRIBES }, () => ({ groups: [] as { leader: Man; members: Man[] }[], singles: [] as Man[] }));
  lists[WILD].singles.push(j);
  const p = { men: lists, buildings: [] } as unknown as Province;
  const W = 120, H = 200; // число: карта 120×200 клеток карты
  const tribes = Array.from({ length: TRIBES }, (_, t) => ({ relation: Array.from({ length: TRIBES }, (_, k) => (k === t ? 0 : 3)) })); // число: 3 — война
  const died: Man[] = [];
  const s = { save: { game: { tribes, playerTribe: 0 } }, screen: { kind: 'province', province: 25, frames: frame, accUs: 0 } } as unknown as GameState;
  const c = { s, p, province: 25, params: P, g: { W, H, map: new Uint8Array(W * H + H), byIndex: new Map([[j.index, j]]) },
    env: { playerTribe: 0, die: (f: { man: Man }) => { died.push(f.man); } }, leaderOf: () => null } as unknown as MoveCtx;
  const rt = liveOf(j).rt;
  rt.mode = MODE.guard; rt.status = STATUS.stand;
  const inp = fogInput(s, p, { w: W, h: H, flags: c.g.map }, P, 0);
  return { j, p, c, died, inp };
}
/** Живой туман, где клетка ягуара видна (глаз, которого счёт с нуля не знает, — как кольцо засветки соседней постройки). */
const liveSeeing = (inp: FogCount, j: Man, frame: number): LiveFog => { const lf = liveFogNew(inp, frame); lf.count[cellOf(inp, j)] = 1; return lf; };

describe('ягуар FollowMaster: Man_IsVisibleToPlayer — живой туман провинции (fogNow)', () => {
  it('живой туман прошлого кадра видит клетку ягуара — жив (счёт с нуля сказал бы «не видит» — Man_Die)', () => {
    const w = jaguarWorld(10);
    expect(countFog(w.inp).count[cellOf(w.inp, w.j)]).toBe(0);
    w.p.fogLive = liveSeeing(w.inp, w.j, 9);
    expect(jaguarUnseen(w.c, w.j)).toBe(false);
    jaguarFollow(w.c, w.j);
    expect(w.died).toEqual([]);
  });
  it('сверен в этом же кадре — он; старше прошлого кадра / о другой провинции (base) / экран не эта провинция — счёт с нуля', () => {
    const a = jaguarWorld(10);
    a.p.fogLive = liveSeeing(a.inp, a.j, 10);
    expect(jaguarUnseen(a.c, a.j)).toBe(false);
    const b = jaguarWorld(10);
    b.p.fogLive = liveSeeing(b.inp, b.j, 8);
    expect(jaguarUnseen(b.c, b.j)).toBe(true);
    const d = jaguarWorld(10);
    d.p.fogLive = { ...liveSeeing(d.inp, d.j, 9), base: 'другая' };
    expect(jaguarUnseen(d.c, d.j)).toBe(true);
    const d2 = jaguarWorld(10);
    d2.p.fogLive = { ...liveSeeing(d2.inp, d2.j, 10), base: 'другая' }; // сверен в этом кадре, но о другом — тоже счёт с нуля
    expect(jaguarUnseen(d2.c, d2.j)).toBe(true);
    const e = jaguarWorld(10);
    e.p.fogLive = liveSeeing(e.inp, e.j, 9);
    (e.c.s.screen as { province: number }).province = 26; // число: открыта другая провинция
    expect(jaguarUnseen(e.c, e.j)).toBe(true);
    jaguarFollow(b.c, b.j);
    expect(b.died).toEqual([b.j]);
  });
  it('маска следа — шов экономики (MoveCtx.buildingMask из SimContext.buildingMask, как у fogFrame): иначе живой туман «не о том»', () => {
    const w = jaguarWorld(10);
    const mask = () => [1]; // число: след 1×1
    w.p.buildings.push({ index: 1, type: 1, tribe: 3, x: 40, y: 40, w: 1, h: 1 } as never); // число: чужая постройка 1×1
    const c = { ...w.c, buildingMask: mask } as MoveCtx;
    w.p.fogLive = liveSeeing(fogInput(c.s, w.p, { w: c.g.W, h: c.g.H, flags: c.g.map }, P, 0, mask), w.j, 9);
    expect(jaguarUnseen(c, w.j)).toBe(false);
    expect(jaguarUnseen(w.c, w.j)).toBe(true); // маска по флагам карты (пусто) — base другой: счёт с нуля
    const s = newGame(gameFile('data/campaign/init.dat'));
    const mc = moveCtx(s, 25, w.c.g as never, { ...ctxOf(s, P), buildingMask: mask }); // число: провинция игрока новой партии
    expect(mc.buildingMask).toBe(mask);
  });
  it('догонка на копии: живой туман провинции не меняется', () => {
    const w = jaguarWorld(10);
    w.p.fogLive = liveSeeing(w.inp, w.j, 9);
    const before = JSON.stringify(w.p.fogLive);
    jaguarUnseen(w.c, w.j);
    expect(JSON.stringify(w.p.fogLive)).toBe(before);
  });
});

// ---------------------------------------------------------------- М3: Finish — кто «невидим»
describe('Finish М3 (m3Unseen): живой туман провинции 28', () => {
  const PROV = 28; // число: провинция М3
  function setup(frame: number) {
    const s = newGame(gameFile('data/campaign/init.dat'));
    const p = s.save.game.realm.provinces.items[PROV];
    const W = 128, H = 256; // число: карта-заглушка 128×256 клеток карты (людям хватает)
    const t = { w: W, h: H, flags: new Uint8Array(W * H + H) }, grid = { w: W, h: H };
    s.screen = { kind: 'province', province: PROV, accUs: 0, frames: frame };
    const body = { vision: () => 1, hide: () => ({ hideTime: 0, revealTime: 0 }) } as unknown as SpellBody;
    const c = { ...mctx(s, P), spellBody: () => body, terrain: () => t };
    const inp: FogCount = { province: p, grid, tribes: s.save.game.tribes, playerTribe: s.save.game.playerTribe, mask: b => maskFromFlags(t.flags, grid, b),
      buildingVision: FOG_BUILDING_VISION, radius: () => 1, eyes: p.magic?.fog };
    const foe = p.men.flatMap(l => (l ? [...menOf(l)] : [])).find(m => m.tribe !== s.save.game.playerTribe && m.cur[0] > 0 && m.building === 0 && countFog(inp).count[cellOf(inp, m)] === 0)!;
    return { s, p, c, inp, foe };
  }
  it('живой туман этого кадра видит чужого — жив; без живого тумана (счёт с нуля) — «невидим»', () => {
    const a = setup(10);
    expect(a.foe).toBeTruthy();
    expect(m3Unseen(slot(a.s, a.c as never, M.scroll))(a.foe)).toBe(true);
    const lf = liveFogNew(a.inp, 10);
    lf.count[cellOf(a.inp, a.foe)] = 1;
    a.p.fogLive = lf;
    expect(m3Unseen(slot(a.s, a.c as never, M.scroll))(a.foe)).toBe(false);
  });
  it('сверен в этом кадре (fogFrame до миссий) — берётся как есть, без догонки: глаз своего, ушедшего после сверки, ещё стоит', () => {
    const a = setup(10);
    const own = createManObject(26, a.s.save.game.playerTribe, 1999, QUALITY, P, rngInit()); // число: мечник игрока, свободный номер
    own.x = a.foe.x; own.y = a.foe.y; own.cur[0] = Math.max(1, own.cur[0]);
    (a.p.men[a.s.save.game.playerTribe] ??= { groups: [], singles: [] }).singles.push(own);
    a.p.fogLive = liveFogNew(a.inp, 10); // туман кадра 10: свой стоит у чужого
    own.x += 60; // число: ушёл далеко после сверки (в кадре 10 тумана это нет)
    expect(m3Unseen(slot(a.s, a.c as never, M.scroll))(a.foe)).toBe(false);
  });
  it('маска следа — шов экономики (buildingMask), как у fogFrame: иначе живой туман «не о том»', () => {
    const a = setup(10);
    const c = { ...a.c, buildingMask: (b: { type: number }) => FOOTPRINTS[b.type].mask };
    const inp = { ...a.inp, mask: (b: { type: number }) => FOOTPRINTS[b.type].mask };
    const lf = liveFogNew(inp as FogCount, 10);
    lf.count[cellOf(a.inp, a.foe)] = 1;
    a.p.fogLive = lf;
    expect(m3Unseen(slot(a.s, c as never, M.scroll))(a.foe)).toBe(false);
  });
});

// ---------------------------------------------------------------- t-fogwalk (кусок Т): догонка = живой туман, счёт с нуля — нет
describe.skipIf(!hasT51('t-fogwalk'))('t-fogwalk: fogNow посреди кадра догоняет живой туман; счёт с нуля расходится', () => {
  it('каждый кадр: fogNow(живой туман прошлого кадра) после шагов кадра = живой туман кадра; countFog ≠ в части кадров', async () => {
    const sc = loadT51('t-fogwalk');
    await fitMoves(sc);
    let prev: LiveFog | undefined, frames = 0, same = 0, fresh = 0;
    await runT51(sc, (p, f) => {
      const pr = provOf(p.s, sc.prov), lf = pr.fogLive;
      const t = p.world.terrain(sc.prov, p.s.edgeFramed ?? true)!;
      if (lf && prev && prev.frame === f - 1) {
        const inp = fogInput(p.s, pr, t, P, p.s.save.game.playerTribe, b => FOOTPRINTS[b.type].mask);
        const v = fogNow(prev, inp, f, frameOrder(pr));
        frames++;
        if (Array.from(v.count).every((x, i) => x === lf.count[i])) same++;
        if (Array.from(countFog(inp).count).some((x, i) => x !== lf.count[i])) fresh++;
      }
      prev = lf ? structuredClone(lf) : undefined;
    });
    console.log(`t-fogwalk: кадров ${frames}, fogNow = живому ${same}, счёт с нуля ≠ живому ${fresh}`);
    expect(frames).toBeGreaterThan(100);
    expect(same).toBe(frames);
    expect(fresh).toBeGreaterThan(0);
  }, 300_000);
});
