// Этап 88 (замечание 57): правки боя и входа, найденные сверкой вторжений с эталоном (tests/enemy-88-oracle.test.ts держит их же
// кадр в кадр по записям p0 и hero; здесь — малые сцены без файлов игры).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCENES88 } from './lib/enemy-88.ts';
import { portEnter } from './lib/rng-battles.ts';
import { addInferior, fightOf, formPos, gridFor, liveOf, MODE, moveCtx, step } from '../src/combat/index.ts';
import { chase, takeMeleeHit } from '../src/combat/fight.ts';
import { foundOf, postEnemyLook, postPrioLook, serviceLooks } from '../src/combat/look.ts';
import { provLive, RS } from '../src/combat/live.ts';
import { requestRoute, tryStep } from '../src/combat/move.ts';
import { DOING } from '../src/combat/live.ts';
import { combatEnter, combatFrame, goRally, ordered } from '../src/combat/frame.ts';
import { enterHooks } from '../src/combat/enter.ts';
import { patrolMode, patrolStamina } from '../src/combat/patrol.ts';
import { mapCellCenter } from '../src/combat/grid.ts';
import { field, put, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';
import { stepInPlace } from '../src/core/index.ts';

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

describe('строевой патрульный выходит на путь — сброс боя строем (cMan::Process 0x80a5f6e → vslot16) ✅ p5a @6', () => {
  it.each([[1, true], [0, false]] as const)('formationLeading %i: первый осмотр строя без задержки — %s', (lead, formation) => {
    const f = field(60, 60), L = put(f, 'MoJaguar', 60, 60), c = cOf(f), { mv, rt } = liveOf(L);
    const A = mapCellCenter(20, 30), B = mapCellCenter(26, 30);
    L.formationLeading = lead;
    L.patrol = [1, 0, A.x, 0, 0, 0, A.y, 0, 0, 0, B.x, 0, 0, 0, B.y, 0, 0, 0]; // число: флаг, индекс, две точки по u32
    rt.status = 0xd; mv.findRouteCounter = TIMER; mv.route = [0, 0]; mv.routePos = 1; mv.form212 = false; // число: 0xd — стоит, путь уже есть
    patrolMode(c, L, () => false);
    expect([rt.status, !!mv.form212]).toEqual([0, formation]);
  });
});

describe('точка сбора из сохранения (+0x1fe, Man_PlaceOnMap 0x8095860) ✅ p26a: №879 → (65, 195)', () => {
  it('командир и подчинённые получают «идти» туда, точка снимается; (−1, −1) — ничего', () => {
    const f = field(60, 60), L = put(f, 'MoJaguar', 60, 60), x = put(f, 'Jaguar', 61, 60), c = cOf(f);
    expect(addInferior(c, L, x)).toBe(true);
    liveOf(x).mv.userCmd = null; liveOf(L).mv.userCmd = null;
    L.unk1fe = new Array<number>(8).fill(0xff); // число: 8 байт поля
    goRally(c, L);
    expect(liveOf(L).mv.userCmd).toBeNull();
    L.unk1fe = [65, 0, 0, 0, 195, 0, 0, 0]; // число: i32 65, 195 — как в сохранении p26a
    goRally(c, L);
    for (const m of [L, x]) expect(liveOf(m).mv.userCmd).toEqual({ cmd: CMD_MOVE, x: 65, y: 195, flag: false });
    expect(new Set(L.unk1fe)).toEqual(new Set([0xff]));
  });
});

describe('подчинённый нестроевого командира — в охране с первого кадра (Man_PlaceOnMap → Man_GoToWork) ✅ p26a @0', () => {
  it.each([[false, MODE.guard], [true, MODE.rest]] as const)('боевой ИИ %s: mode %i', (ai, mode) => {
    const f = field(60, 60), L = put(f, 'MoJaguar', 60, 60, 7), c = cOf(f);
    put(f, 'Swordsman', 150, 150); // игрок в провинции — враги есть
    const four = [0, 1, 2, 3].map(i => put(f, 'Jaguar', 61 + i, 60, 7)); // число: все четыре фазы номера
    for (const x of four) { expect(addInferior(c, L, x)).toBe(true); liveOf(x).mv.userCmd = null; }
    combatEnter(f.s, f.province); // стоят, анимация с кадра 0: ворота Rest открываются по фазе номера
    if (ai) f.s.battleAi = {} as never;
    f.s.screen = { kind: 'province', province: f.province, accUs: 0, frames: 1 } as never;
    combatFrame(f.s, f.province, { ...ctxOf(f.s, f.params), terrain: f.world.terrain });
    const modes = four.map(x => liveOf(x).rt.mode);
    if (ai) expect(modes).toContain(mode); else expect(modes).toEqual(four.map(() => mode));
  });
});

describe('анимация карты в полосе рамки при входе с врагами (cProvince::vslot1 0x81c81d0) ✅ p26a: ГСЧ входа', () => {
  const has = existsSync(join(SCENES88(), 'p26a/start.tsg'));
  it.skipIf(!has)('клетки (85, 10) и (11, 41) провинции 26 — тип 11 без рамки, в рамке — нет', async () => {
    const p = await portEnter({ dir: '', prov: 26, calls: [], trace: [], start: join(SCENES88(), 'p26a/start.tsg') });
    const at = (t: { w: number; flags: Uint8Array }, x: number, y: number) => t.flags[t.w * y + x + (y >> 1)] & 0x3f; // число: тип — 6 бит
    const open = p.world.terrain!(26, false)!, framed = p.world.terrain!(26, true)!;
    expect([at(open, 85, 10), at(open, 11, 41)]).toEqual([11, 11]); // число: ✅ map.json записи p26a
    expect([at(framed, 85, 10), at(framed, 11, 41)]).toEqual([2, 3]); // число: типы файла карты
  });
});

describe('мёртвый на входе — сразу призрак (Man_PlaceOnMap 0x80959a7 → Man_Vaporize) ✅ m4 @1: 12 лишних вызовов ГСЧ', () => {
  it('HP 0 и doing 0 или 1 из сохранения — doing 10; живой стоит', () => {
    const f = field(60, 60), men = [0, 1, 2].map(i => put(f, 'Swordsman', 60 + 2 * i, 60));
    men[0].cur[0] = 0; men[1].cur[0] = 0; men[1].doing = DOING.walk; men[2].doing = DOING.walk;
    combatEnter(f.s, f.province);
    expect(men.map(m => m.doing)).toEqual([DOING.ghost, DOING.ghost, DOING.stand]);
  });
});

describe('автовход по брифингу — посреди суток: их остаток и проход провинций — после выхода ✅ m4, m10', () => {
  it('дата, экономика и «сутки» ждут выхода; потом — один раз', () => {
    const f = field(60, 60), log: string[] = [], day0 = f.s.save.game.realm.day;
    f.s.screen = { kind: 'realm' }; f.s.timer.locks = 0;
    const mods = { ...f.mods,
      missions: { ...f.mods.missions, day: (_s: unknown, ctx: { dispatch(c: object): void }) => { log.push('миссии'); if (log.length === 1) ctx.dispatch({ type: 'enterProvince', province: f.province }); }, afterDays: () => { log.push('после'); } },
      economy: { ...f.mods.economy, provincesPass: () => { log.push('проход'); } } } as unknown as typeof f.mods;
    const go = (dtUs: number, commands: object[] = []) => stepInPlace(f.s, { dtUs, commands: commands as never }, mods, f.params, f.world);
    go(f.s.save.game.realm.msPerDay * 1000); // число: мс → мкс
    expect([f.s.screen.kind, f.s.save.game.realm.day - day0, log]).toEqual(['province', 0, ['миссии']]);
    const e = go(0, [{ type: 'leaveProvince' }]);
    expect([f.s.screen.kind, f.s.save.game.realm.day - day0, log]).toEqual(['realm', 1, ['миссии', 'проход', 'после']]);
    expect(e.filter(x => x.type === 'days')).toHaveLength(1);
    expect(f.s.dayRest).toBeUndefined();
  });
});

describe('свой патруль при входе в мирную провинцию — снова на пути (Man_PlaceOnMap → Man_GoToWork 0x80a02b0) ✅ b-m2: 230 из 230 @15', () => {
  it('врагов нет: патрульный — в режиме патруля с кадра 1; без патруля — простой', () => {
    const f = field(60, 60), m = put(f, 'Swordsman', 60, 60), idle = put(f, 'Swordsman', 70, 60);
    const A = mapCellCenter(20, 30), B = mapCellCenter(26, 30);
    m.patrol = [1, 0, A.x, 0, 0, 0, A.y, 0, 0, 0, B.x, 0, 0, 0, B.y, 0, 0, 0]; // число: флаг, индекс, две точки по u32
    combatEnter(f.s, f.province);
    if (f.s.screen.kind === 'province') f.s.screen.frames = 1; // число: кадр входа
    combatFrame(f.s, f.province, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
    expect([liveOf(m).rt.mode, liveOf(idle).rt.mode]).toEqual([MODE.patrol, MODE.rest]);
  });
});
