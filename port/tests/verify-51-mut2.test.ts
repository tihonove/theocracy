// Этап 51, аудит мутаций 2 (stages/51-verify-tails-2/out/mutations.md, «Аудит 2: кусок Я и доводка»): тесты-убийцы мутантов,
// переживших тесты этапа. Ожидания — из кода оригинала (адреса у каждого), не из текущего поведения порта.
import { describe, expect, it } from 'vitest';
import {
  countFog, fogCell, fogNow, liveFogNew, manToCell, maskFromFlags, menOf, newGame, FOG_BUILDING_VISION,
  type FogCount, type GameEvent, type GameState, type Man, type SimContext, type SpellBody,
} from '../src/core/index.ts';
import { createManObject, rngInit } from '../src/core/index.ts';
import { buildGrid, menIndex, moveInGrid } from '../src/combat/grid.ts';
import { tryStep, type MoveCtx } from '../src/combat/move.ts';
import { liveOf, MODE, STATUS } from '../src/combat/live.ts';
import { C_JAGUAR, jaguarFollow, jaguarUnseen } from '../src/combat/jaguar.ts';
import { fogInput } from '../src/combat/fog.ts';
import { originalCombat } from '../src/combat/index.ts';
import { FOOTPRINTS } from '../src/economy/index.ts';
import { M, mctx as slot } from '../src/missions/index.ts';
import { m3Unseen } from '../src/missions/descr/m03.ts';
import { selapParams } from './lib/economy-oracle.ts';
import { mctx } from './lib/missions.ts';
import { gameFile } from './lib/data.ts';
import { battleEndFlag, battleFrame, battleLeaveEarly, battleOf, gridFor, moveCtx } from '../src/combat/index.ts';
import { fogSync, type Building } from '../src/core/index.ts';
import { frame } from './lib/move.ts';
import { emulatedBattle, emulatedEscape, realmCtx } from '../src/realm/index.ts';
import { field, put, type Field } from './lib/move.ts';
import { ctxOf as econCtx } from './lib/economy.ts';
import { ctxOf, man, start } from './lib/realm.ts';

// ---------------------------------------------------------------- battleLeaveEarly (FUN_081ecab0 → FUN_081d85d0)
type EndEv = { type: 'battleEnd'; playerAlive: boolean; enemyAlive: boolean; victory: boolean };
function evCtx(f: Field) {
  const ev: GameEvent[] = [];
  const c = moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...econCtx(f.s, f.params), terrain: f.world.terrain, dispatch: () => {}, emit: e => ev.push(e) });
  const end = () => ev.filter(e => e.type === 'battleEnd') as unknown as EndEv[];
  return { c, end };
}
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];
const kill = (m: Man) => { m.cur[0] = 0; m.doing = 10; }; // число: призрак (doing 10)

describe('battleLeaveEarly: окно итогов FUN_081d81d0 — живые стороны и победа по состоянию после FUN_081c94c0', () => {
  it('враг погиб, счётчик боя не дошёл: игрок жив, врагов нет (мёртвые в списке не считаются — FUN_08147e70)', () => {
    const f = field();
    put(f, 'Slave', 60, 60, 0);
    const foe = put(f, 'Swordsman', 80, 60, 1);
    const { c, end } = evCtx(f);
    battleFrame(c);
    expect(battleOf(c).situation).toBe(true);
    kill(foe);
    battleLeaveEarly(c);
    expect(end().map(e => [e.playerAlive, e.enemyAlive, e.victory])).toEqual([[true, false, true]]);
  });
  it('племя 9 (предметы на карте) — не враг; племя 10 — враг', () => {
    for (const [tribe, enemy] of [[9, false], [10, true]] as const) { // число: племена
      const f = field();
      put(f, 'Swordsman', 60, 60, 0); put(f, 'Swordsman', 80, 60, tribe); // боец игрока — владелец по FUN_081c94c0 не меняется
      const { c, end } = evCtx(f);
      battleOf(c).situation = true; // бой идёт (провинция чужая / враги были)
      battleLeaveEarly(c);
      expect(end().map(e => [e.playerAlive, e.enemyAlive])).toEqual([[true, enemy]]);
    }
  });
  it('людей игрока нет: победа считается по владельцу ПОСЛЕ пересчёта FUN_081c94c0 (сначала пересчёт, затем окно)', () => {
    const f = field();
    put(f, 'Swordsman', 80, 60, 1);
    expect(prov(f).owner).toBe(0);
    const { c, end } = evCtx(f);
    battleOf(c).situation = true;
    battleLeaveEarly(c);
    expect(prov(f).owner).toBe(1);
    expect(end().map(e => [e.playerAlive, e.enemyAlive, e.victory])).toEqual([[false, true, false]]);
  });
});

// ---------------------------------------------------------------- конец Province_EmulatedBattle / Province_EmulatedEscape: +0x40aad := 1
const PROV = 31; // число: провинция племени 1 (дорога к 25 игрока)
let idx = 32000; // число: номера людей теста
const SWORDSMAN = 26, SLAVE = 25; // число: касты
function openProv(): { s: GameState; ctx: SimContext; flags: () => number } {
  const s = start(), p = s.save.game.realm.provinces.items[PROV];
  for (const l of p.men) { l.groups = []; l.singles = []; }
  s.screen = { kind: 'province', province: PROV, accUs: 0, frames: 5 } as never; // число: открыта, кадр 5
  let n = 0;
  // шов боя открытой провинции: endFlag считается, остальное — ничего не делает
  const ops = new Proxy({}, { get: (_, k) => (k === 'endFlag' ? () => { n++; } : () => {}) });
  const ctx = { ...ctxOf(s), battleOps: () => ops } as unknown as SimContext;
  return { s, ctx, flags: () => n };
}
const add = (s: GameState, tribe: number, k: number, caste = SWORDSMAN, o: Partial<Man> = {}) => {
  for (let i = 0; i < k; i++) s.save.game.realm.provinces.items[PROV].men[tribe].singles.push(man(caste, tribe, idx++, o));
};

describe('+0x40aad := 1 в конце автобоя — при любом исходе (Province_EmulatedBattle 0x81eb450 / Province_EmulatedEscape 0x81eb0f0)', () => {
  it('Emulate: особая клетка / нет карты (люди игрока «без места», не отрядом) — флаг всё равно', () => {
    const { s, ctx, flags } = openProv();
    add(s, 0, 10); add(s, 1, 1); // число: 10 против 1 — победа
    emulatedBattle(realmCtx(s, ctx), PROV); // ctx без terrain — ветка «особая клетка»
    expect(flags()).toBe(1);
  });
  it('Emulate: бойцов нет ни у кого (обе стороны пусты после хода) — флаг всё равно', () => {
    const { s, ctx, flags } = openProv();
    add(s, 0, 2, SLAVE); add(s, 1, 2, SLAVE); // число: не-бойцы
    emulatedBattle(realmCtx(s, ctx), PROV);
    expect(flags()).toBe(1);
  });
  it('Escape: живых людей игрока нет (отряда нет) — флаг всё равно', () => {
    const { s, ctx, flags } = openProv();
    add(s, 0, 2, SWORDSMAN, { cur: [0, 0, 0, 0] }); add(s, 1, 3); // число: мёртвые игрока, 3 врага
    emulatedEscape(realmCtx(s, ctx), PROV);
    expect(flags()).toBe(1);
  });
  it('Escape: врагов-бойцов нет (сильнейшего врага нет, провинция не меняет владельца) — флаг всё равно', () => {
    const { s, ctx, flags } = openProv();
    add(s, 0, 3); add(s, 1, 2, SLAVE); // число: 3 мечника игрока, 2 раба врага
    emulatedEscape(realmCtx(s, ctx), PROV);
    expect(flags()).toBe(1);
  });
  it('закрытая провинция — шов не зовётся', () => {
    const { s, ctx, flags } = openProv();
    s.screen = { kind: 'realm' } as never;
    add(s, 0, 3); add(s, 1, 3);
    emulatedEscape(realmCtx(s, ctx), PROV);
    expect(flags()).toBe(0);
  });
});

// ---------------------------------------------------------------- fogNow / m3Unseen: живой туман другого посещения не годится
// Счётчики cMap оригинала строятся заново при загрузке провинции (cProvince::vslot1 → Appear всех); кадры провинции считаются с
// входа. Живой туман порта (Province.fogLive) после выхода остаётся с последним кадром прошлого посещения — читать его можно,
// только если он сверен в этом кадре или в прошлом (core/fog.ts fogNow), иначе — счёт с нуля.
const P = selapParams();
const cellOf = (inp: { grid: { w: number } }, m: Man) => { const c = manToCell(m.x, m.y); return fogCell(inp.grid as never, c.x, c.y); };
function m3World(screen: GameState['screen']) {
  const PROV28 = 28; // число: провинция М3
  const s = newGame(gameFile('data/campaign/init.dat'));
  const p = s.save.game.realm.provinces.items[PROV28];
  const W = 128, H = 256; // число: карта-заглушка 128×256 клеток карты
  const t = { w: W, h: H, flags: new Uint8Array(W * H + H) }, grid = { w: W, h: H };
  s.screen = screen;
  const body = { vision: () => 1, hide: () => ({ hideTime: 0, revealTime: 0 }) } as unknown as SpellBody;
  const c = { ...mctx(s, P), spellBody: () => body, terrain: () => t };
  const inp: FogCount = { province: p, grid, tribes: s.save.game.tribes, playerTribe: s.save.game.playerTribe, mask: b => maskFromFlags(t.flags, grid, b),
    buildingVision: FOG_BUILDING_VISION, radius: () => 1, eyes: p.magic?.fog };
  const foe = p.men.flatMap(l => (l ? [...menOf(l)] : [])).find(m => m.tribe !== s.save.game.playerTribe && m.cur[0] > 0 && m.building === 0 && countFog(inp).count[cellOf(inp, m)] === 0)!;
  /** Живой туман кадра `frame`, где клетка чужого видна (чего счёт с нуля не знает). */
  const stale = (frame: number) => { const lf = liveFogNew(inp, frame); lf.count[cellOf(inp, foe)] = 1; p.fogLive = lf; };
  const unseen = () => m3Unseen(slot(s, c as never, M.scroll))(foe);
  return { s, p, inp, foe, stale, unseen };
}

describe('живой туман прошлого посещения провинции — не источник (счёт с нуля; m3Unseen вне открытой провинции до тумана не доходит — bodyOf null)', () => {
  it('fogNow: туман «из будущего» (кадр больше текущего — после повторного входа) — счёт с нуля', () => {
    const w = m3World({ kind: 'province', province: 28, accUs: 0, frames: 10 } as never); // число: кадр 10 нового посещения
    w.stale(50); // число: последний кадр прошлого посещения
    expect(fogNow(w.p.fogLive, w.inp, 10).count[cellOf(w.inp, w.foe)]).toBe(0);
    expect(fogNow(w.p.fogLive, w.inp, 50).count[cellOf(w.inp, w.foe)]).toBe(1); // тот же кадр — он
  });
});

// ---------------------------------------------------------------- tryStep: проба без шага (TryStep 0) — Step (vslot34) не зовётся
describe('tryStep(…, move = false): проба шага не трогает +0xe8 и hideTime (их ставит только cProvince::vslot34 Step 0x81d20c0)', () => {
  it('Step: «в лесу» — только клетка == 3 (болото 6, пустыня 7 — нет, hideTime не трогается)', () => {
    for (const cell of [6, 7]) { // число: CELL_SWAMP, CELL_DESERT
      const m = createManObject(29, 0, 951, [100, 100, 100, 100], P, rngInit()); // число: хозяин ягуаров, номер, качество
      m.cur[0] = Math.max(1, m.cur[0]); m.dir = 0;
      const W = 30, H = 40; // число: карта 30×40
      const g = buildGrid({ w: W, h: H, flags: new Uint8Array(W * H + H).fill(cell) } as never);
      g.byIndex.set(m.index, m);
      m.x = 0xffff; m.y = 0xffff; // число: «не на карте»
      moveInGrid(g, m, { x: 45, y: 60 }); // число: клетка людей
      const c = { g, leaderOf: () => null, hooks: {}, params: P } as unknown as MoveCtx;
      const rt = liveOf(m).rt;
      rt.inForest = 1; rt.hideTime = 0;
      expect(tryStep(c, m)).toBe(true);
      expect(c.g.type[menIndex(c.g, m.x, m.y)]).toBe(cell);
      expect([rt.inForest, rt.hideTime]).toEqual([0, 0]);
    }
  });
  it('лес впереди, проба: шаг возможен, человек на месте, в лесу 0, hideTime 0; настоящий шаг — 1 и 1', () => {
    const MOJAGUAR = 29, FOREST3 = 3; // число: каста хозяина ягуаров; клетка «лес»
    const m = createManObject(MOJAGUAR, 0, 950, [100, 100, 100, 100], P, rngInit()); // число: номер, качество племени
    m.cur[0] = Math.max(1, m.cur[0]); m.dir = 0;
    const W = 30, H = 40; // число: карта 30×40 клеток карты
    const g = buildGrid({ w: W, h: H, flags: new Uint8Array(W * H + H).fill(FOREST3) } as never);
    g.byIndex.set(m.index, m);
    m.x = 0xffff; m.y = 0xffff; // число: «не на карте» — moveInGrid ставит
    moveInGrid(g, m, { x: 45, y: 60 }); // число: клетка людей
    const c = { g, leaderOf: () => null, hooks: {}, params: P } as unknown as MoveCtx;
    const rt = liveOf(m).rt;
    rt.inForest = 0; rt.hideTime = 0;
    expect(tryStep(c, m, false)).toBe(true);
    expect([m.x, m.y, rt.inForest, rt.hideTime]).toEqual([45, 60, 0, 0]);
    expect(tryStep(c, m)).toBe(true);
    expect(c.g.type[menIndex(c.g, m.x, m.y)]).toBe(FOREST3);
    expect([rt.inForest, rt.hideTime]).toEqual([1, 1]);
  });
});

// ---------------------------------------------------------------- ягуар: «в засаде» (1) — не «не видит» (2)
describe('FollowMaster дикого ягуара: Man_Die только при Man_IsVisibleToPlayer == 2', () => {
  it('клетка видна, ягуар в засаде (hideTime ≠ 0, revealTime ≠ 0) — код 1: жив', () => {
    const TRIBES = 11, WILD = 8; // число: племён; племя диких
    const j = createManObject(C_JAGUAR, WILD, 281, [100, 100, 100, 100], P, rngInit()); // число: номер, качество
    j.x = 100; j.y = 100; j.cur[0] = Math.max(1, j.cur[0]); // число: клетка людей
    const lists = Array.from({ length: TRIBES }, () => ({ groups: [] as { leader: Man; members: Man[] }[], singles: [] as Man[] }));
    lists[WILD].singles.push(j);
    const p = { men: lists, buildings: [] } as unknown as import('../src/core/index.ts').Province;
    const W = 120, H = 200; // число: карта 120×200
    const tribes = Array.from({ length: TRIBES }, (_, t) => ({ relation: Array.from({ length: TRIBES }, (_, k) => (k === t ? 0 : 3)) })); // число: 3 — война
    const died: Man[] = [];
    const s = { save: { game: { tribes, playerTribe: 0 } }, screen: { kind: 'province', province: 25, frames: 10, accUs: 0 } } as unknown as GameState; // число: провинция, кадр
    const c = { s, p, province: 25, params: P, g: { W, H, map: new Uint8Array(W * H + H), byIndex: new Map([[j.index, j]]) },
      env: { playerTribe: 0, die: (f: { man: Man }) => { died.push(f.man); } }, leaderOf: () => null } as unknown as MoveCtx;
    const rt = liveOf(j).rt;
    rt.mode = MODE.guard; rt.status = STATUS.stand; rt.hideTime = 1; rt.revealTime = 1;
    const inp = fogInput(s, p, { w: W, h: H, flags: c.g.map }, P, 0);
    const lf = liveFogNew(inp, 9); lf.count[cellOf(inp, j)] = 1; p.fogLive = lf; // число: живой туман прошлого кадра видит клетку
    expect(jaguarUnseen(c, j)).toBe(false);
    jaguarFollow(c, j);
    expect(died).toEqual([]);
    rt.revealTime = 0; // засада без «раскрытия» у чужого — код 2: гибнет
    expect(jaguarUnseen(c, j)).toBe(true);
  });
});

// ---------------------------------------------------------------- fogInput: обзор своей постройки — FOG_BUILDING_VISION
describe('живой туман: своя постройка светит радиусом FUN_081b0880 (FOG_BUILDING_VISION + max(w, h)/2)', () => {
  it('fogFrame без людей = countFog с FOG_BUILDING_VISION', () => {
    const f = field(40, 40); // число: поле 40×40
    const p = prov(f), g = f.s.save.game;
    p.buildings = [{ index: 100, type: 1, tribe: g.playerTribe, x: 15, y: 30, w: 3, h: 2 } as never]; // число: своя Store1 (тип 1)
    const mask = (b: { type: number }) => FOOTPRINTS[b.type].mask;
    originalCombat().fogFrame!(f.s, f.province, { ...econCtx(f.s, f.params), terrain: f.world.terrain, buildingMask: mask } as never);
    const want = countFog({ province: p, grid: { w: 40, h: 40 }, tribes: g.tribes, playerTribe: g.playerTribe, buildingVision: FOG_BUILDING_VISION, mask: mask as never, radius: () => 1 });
    expect(p.fogLive!.count.some(x => x > 0)).toBe(true);
    expect(p.fogLive!.count).toEqual(Array.from(want.count));
  });
});

// ---------------------------------------------------------------- FUN_081d85d0: состояние после и порядок в FUN_080bb590
describe('FUN_081d85d0 из выхода по флагу: ending := 1, счётчик := 50 (DAT_084c80c4), +0x40aad := 1; окно — до cProvince vslot2', () => {
  it('счётчик боя уже шёл (20) — снова 50', () => {
    const f = field();
    put(f, 'Swordsman', 60, 60, 0); put(f, 'Swordsman', 80, 60, 1);
    const { c } = evCtx(f);
    battleFrame(c);
    const b = battleOf(c);
    b.statFrames = 20; // число: счётчик посреди отсчёта
    battleLeaveEarly(c);
    expect([b.ending, b.statFrames, b.endFlag]).toEqual([true, 50, true]); // число: DAT_084c80c4
  });
  it('battleEndFlag до первого кадра (состояния боя ещё нет) — флаг +0x40aad всё равно стоит (поле cProvince есть всегда)', () => {
    const f = field();
    const { c } = evCtx(f);
    battleEndFlag(c);
    expect(battleOf(c).endFlag).toBe(true);
  });
  it('окно итогов считается ДО ухода из провинции (FUN_080bb590: FUN_081d85d0 @0x80bbf4e, затем vslot +0x10 — AIMenToArmy и пр.)', () => {
    const f = field();
    put(f, 'Swordsman', 60, 60, 0); put(f, 'Swordsman', 100, 100, 1);
    frame(f);
    expect(f.events.some(e => e.type === 'battleBegin')).toBe(true);
    // уход ИИ (AIMenToArmy в cProvince::vslot2) забирает людей племени 1 из провинции
    f.mods = { ...f.mods, ai: { ...f.mods.ai, provinceLeave: (s: GameState, i: number) => { const l = s.save.game.realm.provinces.items[i].men[1]; l.groups = []; l.singles = []; } } } as never;
    battleEndFlag(evCtx(f).c);
    frame(f);
    expect(f.s.screen.kind).toBe('realm');
    const e = f.events.filter(x => x.type === 'battleEnd') as unknown as EndEv[];
    expect(e.map(x => [x.playerAlive, x.enemyAlive])).toEqual([[true, true]]);
  });
});

// ---------------------------------------------------------------- fogNow посреди кадра: догонка в порядке кадра (cManList::Do)
// Сцена verify-51-mut.test.ts (три чужие Store1 столбиком, свои: командир L, подчинённый M, одиночка S; найдена перебором): в
// кадре 4 догонка в порядке кадра [L, S, M] и в порядке списков [L, M, S] даёт разные счётчики кольца засветки.
describe('fogNow / jaguarUnseen: догонка живого тумана — в порядке кадра (menOfFrame), не в порядке списков', () => {
  function scene() {
    const f = field(30, 30); // число: поле 30×30 клеток карты
    const p = prov(f), g = f.s.save.game;
    const [L, Mm, S] = [0, 1, 2].map(() => put(f, 'Swordsman', 0, 0, 0));
    for (const m of [L, Mm, S]) m.visionBase = 1;
    p.men[0] = { groups: [{ leader: L, members: [Mm] } as never], singles: [S] };
    p.buildings = [16, 12, 10].map((y, k) => ({ index: 100 + k, type: 1, tribe: 3, x: 10, y, w: 3, h: 2 }) as unknown as Building); // число: три чужие Store1
    const traj = [[42, 62, 30, 42, 38, 42], [42, 68, 30, 48, 35, 48], [45, 74, 33, 42, 32, 48], [48, 80, 33, 48, 35, 42]]; // число: [L, M, S] по кадрам
    const mask = (b: { type: number }) => FOOTPRINTS[b.type].mask;
    const inp = fogInput(f.s, p, f.t, f.params, g.playerTribe, mask as never);
    let lf: ReturnType<typeof liveFogNew> | undefined;
    for (let k = 0; k < 3; k++) { [L.x, L.y, Mm.x, Mm.y, S.x, S.y] = traj[k]; lf = fogSync(lf, inp, k + 1, [L, S, Mm]); }
    [L.x, L.y, Mm.x, Mm.y, S.x, S.y] = traj[3]; // кадр 4: все уже шагнули
    p.fogLive = lf;
    const at = { x: 9 * 3 + 1, y: 16 * 3 }; // число: клетка карты (9, 16) — индекс 497, в кольце засветки
    return { f, p, g, inp, L, Mm, S, lf: lf!, mask, at };
  }
  it('fogNow(прошлый кадр, порядок кадра) = fogSync в порядке кадра; в порядке списков — иначе', () => {
    const w = scene();
    const want = fogSync(structuredClone(w.lf), w.inp, 4, [w.L, w.S, w.Mm]).count; // число: кадр 4
    const lists = fogSync(structuredClone(w.lf), w.inp, 4, [w.L, w.Mm, w.S]).count;
    expect(Array.from(fogNow(w.lf, w.inp, 4, [w.L, w.S, w.Mm]).count)).toEqual(want);
    expect(want).not.toEqual(lists);
    expect(want[497]).toBe(0); // число: индекс клетки (9, 16)
  });
  it('jaguarUnseen: дикий ягуар в клетке, которую порядок списков засветил бы, — не видит (Man_Die)', () => {
    const w = scene();
    const j = createManObject(C_JAGUAR, 8, 960, [100, 100, 100, 100], P, rngInit()); // число: племя диких, номер, качество
    j.x = w.at.x; j.y = w.at.y; j.cur[0] = Math.max(1, j.cur[0]);
    w.p.men[8].singles.push(j);
    w.f.s.screen = { kind: 'province', province: w.f.province, accUs: 0, frames: 4 }; // число: кадр 4
    const c = { s: w.f.s, p: w.p, province: w.f.province, params: w.f.params, g: { W: 30, H: 30, map: w.f.t.flags }, buildingMask: w.mask,
      env: { playerTribe: w.g.playerTribe }, leaderOf: () => null } as unknown as MoveCtx;
    expect(cellOf(w.inp, j)).toBe(497); // число: индекс клетки (9, 16)
    expect(jaguarUnseen(c, j)).toBe(true);
  });
});
