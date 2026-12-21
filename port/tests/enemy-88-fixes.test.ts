// Этап 88 (замечание 57): правки боя и входа, найденные сверкой вторжений с эталоном (tests/enemy-88-oracle.test.ts держит их же
// кадр в кадр по записям p0 и hero; здесь — малые сцены без файлов игры).
import { describe, expect, it } from 'vitest';
import { addInferior, fightOf, formPos, gridFor, liveOf, MODE, moveCtx, step } from '../src/combat/index.ts';
import { chase, takeMeleeHit } from '../src/combat/fight.ts';
import { foundOf, postEnemyLook, postPrioLook, serviceLooks } from '../src/combat/look.ts';
import { provLive, RS } from '../src/combat/live.ts';
import { requestRoute, tryStep } from '../src/combat/move.ts';
import { DOING } from '../src/combat/live.ts';
import { ordered } from '../src/combat/frame.ts';
import { enterHooks } from '../src/combat/enter.ts';
import { patrolStamina } from '../src/combat/patrol.ts';
import { mapCellCenter } from '../src/combat/grid.ts';
import { field, put, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';

const cOf = (f: Field) => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
const CMD_MOVE = 1, TIMER = 7; // число: userCmd 1 — идти; таймер перезапроса, ещё не вышел

describe('«запрос пути в очереди» — связь в списке сервера, а не состояние (0x80a0ae0, 0x8153f70) ✅ p0 @1524', () => {
  it('погоня: путь кончился, запрос ещё в списке (rsState уже 3) — новый не ставится, таймер цел', () => {
    const f = field(60, 60), m = put(f, 'Swordsman', 60, 60), c = cOf(f), mv = liveOf(m).mv;
    requestRoute(c, m, { x: 90, y: 90 });
    mv.rsState = RS.done; mv.findRouteCounter = TIMER; // жадный путь пройден, волна ждёт квоты
    expect(chase(c, m, 80, 80)).toBe(true);
    expect([mv.findRouteCounter, mv.rsToX, mv.rsToY, provLive(c.p).queue]).toEqual([TIMER, 90, 90, [m.index]]);
  });
  it('запрос не в списке — новый, к новой точке', () => {
    const f = field(60, 60), m = put(f, 'Swordsman', 60, 60), c = cOf(f), mv = liveOf(m).mv;
    mv.rsState = RS.done; mv.findRouteCounter = TIMER;
    expect(chase(c, m, 80, 80)).toBe(true);
    expect([mv.findRouteCounter, mv.rsToX, mv.rsToY, mv.rsState]).toEqual([-1, 80, 80, RS.greedy]);
  });
});

describe('командир-стрелок под ударом отскакивает и отзывает отряд (0x8097860 → FUN_080a85d0(…, 1, 0)) ✅ hero @1735', () => {
  it('подчинённый, дерущийся поодаль, получает «идти» на своё место строя у новой клетки командира', () => {
    const f = field(60, 60), L = put(f, 'Archer_Hero', 60, 60);
    L.formationLeading = 1;
    const x = put(f, 'Swordsman', 70, 66), at = step(60, 60, 2), e = put(f, 'Swordsman', at.x, at.y, 1);
    const c = cOf(f);
    expect(addInferior(c, L, x)).toBe(true);
    liveOf(x).mv.userCmd = null; liveOf(L).mv.userCmd = null;
    liveOf(x).rt.mode = MODE.attack; liveOf(L).rt.mode = MODE.guard;
    e.dir = 6; // число: лицом к командиру (dir 2 + 4)
    takeMeleeHit(c, L, e);
    const u = liveOf(L).mv.userCmd!;
    expect(u.cmd).toBe(CMD_MOVE);
    expect(liveOf(x).mv.userCmd).toMatchObject({ cmd: CMD_MOVE, ...formPos(c, x, { x: u.x!, y: u.y! }) });
  });
});

describe('охрана касты 40 ищет самого важного врага в круге (FUN_08065d00, FUN_0814a450) ✅ p0 @2992', () => {
  const look = (post: typeof postEnemyLook) => {
    const f = field(60, 60), w = put(f, 'Dragonkiller', 60, 60);
    const near = put(f, 'Archer', 62, 60, 1), mid = put(f, 'Comm1', 66, 60, 1), far = put(f, 'Comm1', 70, 60, 1);
    for (const m of [near, mid, far]) { fightOf(m).visible = true; fightOf(m).clean = true; }
    const c = cOf(f), pc = provLive(c.p);
    post(pc, w, 20, c.env, 0); // число: радиус 20, задержка 0
    serviceLooks(c.g, pc, 1e9); // число: квота без предела
    return { near, mid, far, got: foundOf(w, i => c.g.byIndex.get(i) ?? null) };
  };
  it('командир важнее лучника, хотя дальше; из равных — ближний', () => { const r = look(postPrioLook); expect(r.got).toBe(r.mid); });
  it('обычный осмотр — ближайший', () => { const r = look(postEnemyLook); expect(r.got).toBe(r.near); });
});

describe('шаг пишет место запроса пути (cProvince::Step 0x81d20c0, +0x138/+0x13c) ✅ h35 @916', () => {
  it('запрос ждёт волны, человек шагнул — волна пойдёт из новой клетки', () => {
    const f = field(60, 60), m = put(f, 'Swordsman', 60, 60), c = cOf(f), mv = liveOf(m).mv;
    requestRoute(c, m, { x: 90, y: 90 });
    expect([mv.rsFromX, mv.rsFromY]).toEqual([60, 60]);
    m.dir = 2; // число: направление шага
    expect(tryStep(c, m)).toBe(true);
    expect([m.x, m.y]).not.toEqual([60, 60]);
    expect([mv.rsFromX, mv.rsFromY]).toEqual([m.x, m.y]);
  });
});

describe('экономика не обрывает удар охраны (шов manOrdered) ✅ h35 @1828', () => {
  it('в охране: бьёт или идёт — боевой, стоит или переминается — отдан экономике', () => {
    const f = field(60, 60), m = put(f, 'Swordsman', 60, 60);
    liveOf(m).rt.mode = MODE.guard; liveOf(m).mv.userCmd = null;
    const HIT = 4; // число: doing 4 — удар
    const at = (d: number) => { m.doing = d; return ordered(m); };
    expect([at(DOING.stand), at(DOING.fidget), at(DOING.walk), at(HIT)]).toEqual([false, false, true, true]);
  });
});

describe('патрульный ставится на путь при входе, до земли радара (Man_PlaceOnMap 0x8095860) ✅ p5a: ГСЧ входа', () => {
  it('2 Rnd, клетку ищет вход, ST — доля максимума после пересчёта; без патруля — ничего', () => {
    const f = field(60, 60), m = put(f, 'Swordsman', 60, 60), idle = put(f, 'Swordsman', 64, 60), ctx = { ...ctxOf(f.s, f.params), terrain: f.world.terrain };
    const A = mapCellCenter(20, 30), B = mapCellCenter(26, 30);
    m.patrol = [1, 0, A.x, 0, 0, 0, A.y, 0, 0, 0, B.x, 0, 0, 0, B.y, 0, 0, 0]; // число: флаг, индекс, две точки по u32
    const n0 = ctx.rng.count, asked: number[][] = [];
    const at = enterHooks.patrolEnter(f.s, f.province, m, ctx, (x, y) => { asked.push([x, y]); return { x, y }; });
    expect(ctx.rng.count - n0).toBe(2); // число: индекс и точка пути
    expect(asked).toEqual([[at!.x, at!.y]]);
    expect(at!.x).toBeGreaterThanOrEqual(A.x); expect(at!.x).toBeLessThanOrEqual(B.x);
    expect(m.cur[1]).toBe(patrolStamina(m.max[1], f.params.MIN_WALK_STAMINA_PERCENT));
    expect([enterHooks.patrolEnter(f.s, f.province, idle, ctx), ctx.rng.count - n0]).toEqual([null, 2]);
  });
});
