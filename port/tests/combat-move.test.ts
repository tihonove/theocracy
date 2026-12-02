// Шаг, ходьба, приказы и кадр людей (этап 8, кусок Г) — правила по mechanics.md (разделы в тестах) и адресам оригинала.
// Поле — tests/lib/move.ts (карта кодом; кадры — такт ядра с настоящим модулем боя).
import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, STEP_WAIT, type SimContext } from '../src/core/index.ts';
import {
  animOf, combatEnter, step, driven, liveOf, MAN_ANIMS, MODE, ordered, resetLive, STATUS, stepToward, menOnMap, DOING,
} from '../src/combat/index.ts';
import { field, frame, put, setCell, walk, withEconomy, BLD, FOREST, ROCK, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';
import type { Building } from '../src/core/index.ts';

const sctx = (f: Field): SimContext => ({ ...ctxOf(f.s, f.params), terrain: f.world.terrain });
const gaps = (path: [number, number, number][]) => path.slice(2).map((p, i) => p[0] - path[i + 1][0]);

describe('§2.2 шаг и скорость', () => {
  it('мечник прямо: 8 кадров на шаг ⌈(100·8 − 50)/((8·100)>>3)⌉; первый шаг — через кадр после приказа (путь в конце кадра)', () => {
    const f = field();
    const m = put(f, 'Swordsman', 30, 30);
    const r = walk(f, m, { x: 36, y: 30 });
    expect(r.path.map(p => p[1])).toEqual([30, 31, 32, 33, 34, 35, 36]);
    expect(r.path[1][0]).toBe(3); // кадр приказа — запрос; следующий — путь есть, status 0; затем шаг (✅ R2–R5: время совпало)
    expect(new Set(gaps(r.path))).toEqual(new Set([8]));
  });
  it('по диагонали — вдвое быстрее по кадрам (k = 2): 4 кадра', () => {
    const f = field();
    const m = put(f, 'Swordsman', 30, 30, 0, 3); // число: смотрит по диагонали 3
    const r = walk(f, m, { x: 33, y: 36 });
    expect(new Set(gaps(r.path))).toEqual(new Set([4]));
  });
  it('поворот — 45° за кадр: разворот 6 → 2 стоит 4 кадра до первого шага', () => {
    const f = field();
    const m = put(f, 'Swordsman', 30, 30, 0, 6); // число: смотрит влево
    const r = walk(f, m, { x: 34, y: 30 });
    expect(r.path[1][0]).toBe(7); // на 4 кадра позже, чем без поворота
  });
  it('у бойца скорость ·ST/maxST: ST половина — 15 кадров на шаг; скорость < 20 — стоит (status 0xd)', () => {
    const f = field();
    const m = put(f, 'Swordsman', 30, 30);
    m.cur[1] = m.max[1] >> 1;
    const r = walk(f, m, { x: 33, y: 30 });
    expect(gaps(r.path)[0]).toBeGreaterThanOrEqual(15);
    const f2 = field();
    const w = put(f2, 'Swordsman', 30, 30);
    w.cur[1] = Math.trunc(w.max[1] / 10);
    frame(f2, [{ type: 'manMove', tribe: 0, province: f2.province, men: [w.index], x: 40, y: 30 }]);
    for (let i = 0; i < 10; i++) frame(f2);
    expect([w.x, w.y]).toEqual([30, 30]);
  });
  it('лес — SPEED_PERCENT_IN_FOREST: шаг дольше', () => {
    const f = field();
    for (let X = 0; X < 40; X++) setCell(f, X, 10, FOREST);
    const m = put(f, 'Slave', 30, 30);
    const r = walk(f, m, { x: 36, y: 30 });
    const g = gaps(r.path);
    expect(Math.max(...g)).toBeGreaterThan(8);
    expect(f.params.SPEED_PERCENT_IN_FOREST).toBeLessThan(100);
  });
  it('анимации из .idx: мечник — стоит 20, идёт 8, умирает 47, удар 11 (событие 2 на кадре 5)', () => {
    expect(MAN_ANIMS[26]![0][1].n).toBe(8);
    expect(MAN_ANIMS[26]![0][0].n).toBe(20);
    expect(MAN_ANIMS[26]![0][4].events).toEqual([[5, 2]]);
    expect(MAN_ANIMS[25]![0][1].n).toBe(7); // раб: 7 кадров ходьбы
    const f = field(); const s = put(f, 'Slave', 30, 30); s.unkB1 = 1;
    expect(animOf(s, 1)?.n).toBe(8); // shape 1 — раб с деревом (slavewood)
  });
});

describe('§2.3 WalkToTarget: ожидание и объезд, недостижимая цель', () => {
  it('стоящий с загрузки (unk_164 = 1, Man_ResetRuntime) не ждут — объезд сразу', () => {
    const f = field();
    const m = put(f, 'Swordsman', 30, 30);
    put(f, 'Slave', 33, 30);
    const r = walk(f, m, { x: 36, y: 30 });
    expect([m.x, m.y]).toEqual([36, 30]);
    expect(r.path.some(p => p[1] === 33 && p[2] === 30)).toBe(false);
  });
  it('впереди тот, кто сам не ждёт (unk_164 = 0), — ждать до 20 кадров', () => {
    const f = field();
    const m = put(f, 'Swordsman', 30, 30);
    frame(f, [{ type: 'manMove', tribe: 0, province: f.province, men: [m.index], x: 36, y: 30 }]);
    frame(f); // путь проложен по свободному полю; потом впереди встаёт человек
    const s = put(f, 'Slave', 32, 30);
    liveOf(s).mv.blockWait = 0;
    for (let i = 0; i < 12; i++) frame(f);
    expect([m.x, m.y]).toEqual([31, 30]);
    expect(liveOf(m).mv.blockWait).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) frame(f);
    expect([m.x, m.y]).not.toEqual([31, 30]);
  });
  it('окружён людьми (FUN_08153360: все 8 соседей заняты — отказ сразу): стоит, запрос каждые 10 кадров', () => {
    const f = field();
    const m = put(f, 'Swordsman', 30, 30);
    for (let d = 0; d < 8; d++) { const n = step(30, 30, d); put(f, 'Slave', n.x, n.y); }
    frame(f, [{ type: 'manMove', tribe: 0, province: f.province, men: [m.index], x: 50, y: 30 }]);
    const seen: number[] = [];
    for (let i = 0; i < 40; i++) { frame(f); if (liveOf(m).mv.findRouteCounter === 10) seen.push(i); } // число: таймер 10
    expect([m.x, m.y, liveOf(m).rt.mode, liveOf(m).rt.status]).toEqual([30, 30, MODE.move, STATUS.needRoute]);
    expect(seen.length).toBeGreaterThanOrEqual(3);
    expect(seen[1] - seen[0]).toBe(10);
  });
  it('цель на скале: жадная идёт, сколько может (неполный путь ≤ 1000 шагов), волна отказывает ✅ R6, R7', () => {
    const f = field();
    setCell(f, 10, 10, ROCK);
    const m = put(f, 'Swordsman', 37, 30);
    frame(f, [{ type: 'manMove', tribe: 0, province: f.province, men: [m.index], x: 31, y: 30 }]);
    frame(f);
    expect(liveOf(m).mv.rsState).toBe(4); // число: rsState 4 — отказ волны
    expect(liveOf(m).mv.routeLen).toBeGreaterThan(0);
  });
});

describe('§4.3 приказы (userCmd), §2.4 здание', () => {
  it('приказ исполняется после конца анимации: идущий меняет цель только по концу шага', () => {
    const f = field();
    const m = put(f, 'Swordsman', 30, 30);
    frame(f, [{ type: 'manMove', tribe: 0, province: f.province, men: [m.index], x: 40, y: 30 }]);
    frame(f); frame(f);
    expect(m.doing).toBe(DOING.walk);
    frame(f, [{ type: 'manMove', tribe: 0, province: f.province, men: [m.index], x: 20, y: 30 }]);
    expect(liveOf(m).mv.userCmd?.x).toBe(20);
    expect(liveOf(m).mv.destX).toBe(40);
    for (let i = 0; i < 8; i++) frame(f);
    expect(liveOf(m).mv.destX).toBe(20);
  });
  it('в здание (MoveToBuilding): шаг в след — вход (+0xe9, workers); выйти (userCmd 5) — на свободную клетку', () => {
    const f = field();
    const b = { type: 1, index: 77, tribe: 0, x: 15, y: 10, w: 1, h: 1, stage: 2, unkC: 0, unk19: 0, stock: [0, 0, 0, 0, 0, 0, 0], needLeft: [0, 0, 0, 0, 0, 0, 0],
      assignedMen: new Array(42).fill(0), capacity: 0, constructTicksLeft: 0, constructResource: 7, menInside: 0, workers: [], underConstruction: 0, unkB9: 0 } as unknown as Building; // число: поля постройки
    f.s.save.game.realm.provinces.items[f.province].buildings.push(b);
    setCell(f, 15, 10, BLD);
    const m = put(f, 'Swordsman', 30, 36);
    frame(f, [{ type: 'manToBuilding', tribe: 0, province: f.province, men: [m.index], building: 77 }]);
    for (let i = 0; i < 300 && !m.building; i++) frame(f);
    expect(m.building).toBe(77);
    expect(b.workers).toEqual([m.index]);
    frame(f, [{ type: 'manLeave', tribe: 0, province: f.province, men: [m.index] }]);
    // этап 50 (п. 10): вход — шаг TryStep → 1, анимация ходьбы доигрывает внутри (✅ c/hut-wait: 5…21 кадр), приказ «выйти»
    // исполняется после неё (было: 5 кадров — вход без шага)
    for (let i = 0; i < 40 && m.building; i++) frame(f); // число: предел кадров
    expect(m.building).toBe(0);
    expect(b.workers).toEqual([]);
    expect(menOnMap(f.s, f.province, 0)).toContain(m);
  });
  it('стоп и охрана: Rest (6, 0xd), Guard (7, 0xd) с точкой; неизвестный человек/закрытая провинция — отказ', () => {
    const f = field();
    const m = put(f, 'Swordsman', 30, 30);
    frame(f, [{ type: 'manGuard', tribe: 0, province: f.province, men: [m.index], strict: true }]);
    // приказ исполнен (Man_Guard: точка, guardFlag 1), но в мирной провинции ветка Guard сразу уводит в простой
    // (cMan::Process mode 7: FUN_080a0400 = 0 → Man_GoToWork) 📖 — точка охраны остаётся
    for (let i = 0; i < 3; i++) frame(f);
    expect([liveOf(m).rt.mode, liveOf(m).rt.status, liveOf(m).mv.guardX]).toEqual([MODE.rest, STATUS.stand, 30]);
    frame(f, [{ type: 'manStop', tribe: 0, province: f.province, men: [m.index] }]);
    for (let i = 0; i < 3; i++) frame(f);
    expect(liveOf(m).rt.mode).toBe(MODE.rest);
    frame(f, [{ type: 'manMove', tribe: 0, province: f.province + 1, men: [m.index], x: 1, y: 1 },
      { type: 'manToBuilding', tribe: 0, province: f.province, men: [m.index], building: 9999 }]);
    expect(f.events.filter(e => e.type === 'unhandled').length).toBe(2);
  });
  it('отряд: приказ нестроевому командиру — подчинённым тот же MoveTo (5.4); подчинённый в Rest собирается у командира', () => {
    const f = field();
    const p = f.s.save.game.realm.provinces.items[f.province];
    const lead = put(f, 'Comm1', 30, 30), a = put(f, 'Swordsman', 30, 32), b = put(f, 'Swordsman', 31, 32);
    lead.formationLeading = 0; // нестроевой (vslot36 = 0)
    p.men[0].singles = p.men[0].singles.filter(x => ![lead, a, b].includes(x));
    p.men[0].groups.push({ leader: lead, members: [a, b] } as never);
    frame(f, [{ type: 'manMove', tribe: 0, province: f.province, men: [lead.index], x: 45, y: 30 }]);
    expect([a, b].every(x => liveOf(x).rt.mode === MODE.move && liveOf(x).mv.destX === 45)).toBe(true);
    for (let i = 0; i < 400; i++) frame(f);
    expect([lead.x, lead.y]).toEqual([45, 30]);
    expect(Math.abs(a.x - 45) + Math.abs(a.y - 30)).toBeLessThan(10);
  });
});

describe('§4.1 кадр людей: гейт «раз в 4 кадра», ГСЧ', () => {
  it('контрольная сумма: 1 Rnd каждый кадр; стоящий одиночка переминается (FUN_0809c340, ≥ 1 Rnd на такт логики)', () => {
    const f = field();
    let c0 = f.s.rng.main.count;
    for (let i = 0; i < 20; i++) frame(f);
    expect(f.s.rng.main.count - c0).toBe(20);
    put(f, 'Swordsman', 30, 30);
    c0 = f.s.rng.main.count;
    for (let i = 0; i < 40; i++) frame(f);
    const extra = f.s.rng.main.count - c0 - 40;
    expect(extra).toBeGreaterThanOrEqual(10);
    expect(extra).toBeLessThanOrEqual(20);
  });
  it('детерминизм: тот же вход — то же состояние (JSON)', () => {
    const run = () => {
      const f = field();
      const m = put(f, 'Swordsman', 30, 30); put(f, 'Archer', 33, 31);
      walk(f, m, { x: 50, y: 40 });
      return JSON.stringify(f.s.save.game.realm.provinces.items[f.province].men) + JSON.stringify(f.s.rng);
    };
    expect(run()).toBe(run());
  });
  it('§7 живое состояние не пишется в .tsg; вход в провинцию — Man_ResetRuntime (mode 6, status 0xd) и Man_PlaceOnMap → SetDoing(0): endFrame стояния (этап 26)', () => {
    const f = field();
    const m = put(f, 'Swordsman', 30, 30);
    walk(f, m, { x: 33, y: 30 });
    expect(m.combat).toBeDefined();
    const back = loadGame(saveGame(f.s));
    expect(back.save.game.realm.provinces.items[f.province].men[0].singles.some(x => x.combat)).toBe(false);
    liveOf(m).rt.mode = MODE.move;
    combatEnter(f.s, f.province);
    const stand = m.doing === DOING.stand ? animOf(m, DOING.stand)!.n : 1; // число: Man_ResetRuntime — endFrame 1
    expect([liveOf(m).rt.mode, liveOf(m).rt.status, liveOf(m).mv.frame, liveOf(m).mv.endFrame, liveOf(m).mv.blockWait]).toEqual([MODE.rest, STATUS.stand, 0, stand, 1]);
    expect(resetLive(m).rt.mode).toBe(MODE.rest);
  });
});

describe('шов ядра stepToward / manOrdered (замена moveToward экономики)', () => {
  it('ждать (запрос) → поворот → шаг; к точке: −1 — дошёл; нет карты — null', () => {
    const f = field();
    const m = put(f, 'Slave', 30, 30, 0, 2); // число: смотрит вправо
    m.workBuilding = 0;
    const ctx = sctx(f);
    expect(stepToward(f.s, f.province, m, { x: 32, y: 30 }, ctx)).toBe(STEP_WAIT);
    frame(f); // очередь обслуживается в кадре боя
    expect(driven(m)).toBe(false);
    expect(ordered(m)).toBe(false);
    // этап 50, п. 13 (✅ a/s3): путь пришёл — status 1 → 0, в этом кадре не идёт (cMan::Process: break); шаг — в следующем
    expect(stepToward(f.s, f.province, m, { x: 32, y: 30 }, ctx)).toBe(STEP_WAIT);
    expect(liveOf(m).rt.status).toBe(STATUS.walk);
    expect(stepToward(f.s, f.province, m, { x: 32, y: 30 }, ctx)).toBe(2);
    m.x = 32;
    expect(stepToward(f.s, f.province, m, { x: 32, y: 30 }, ctx)).toBe(-1);
    expect(liveOf(m).rt.mode).toBe(MODE.rest);
    expect(stepToward(f.s, f.province, m, { x: 1, y: 1 }, { ...ctx, terrain: undefined })).toBeNull();
  });
  it('«стоп» идущему к цели экономики (этап 20, combat-route-minus1): Man_GoToWork стирает цель (FUN_0809c5e0: (−1, −1)), ' +
    'простой mode 6 → цель выдаётся заново (cWorker::vslot52 0x80b3000 → Man_CmdToBuilding), запроса к (−1, −1) нет', () => {
    const f = field();
    const m = put(f, 'Slave', 30, 30, 0, 2); // число: смотрит вправо
    m.workBuilding = 0;
    const ctx = sctx(f), goal = { x: 36, y: 30 };
    expect(stepToward(f.s, f.province, m, goal, ctx)).toBe(STEP_WAIT);
    frame(f);
    expect(stepToward(f.s, f.province, m, goal, ctx)).toBe(STEP_WAIT); // этап 50: status 1 → 0 — кадр без шага
    expect(stepToward(f.s, f.province, m, goal, ctx)).toBe(2);
    frame(f, [{ type: 'manStop', tribe: 0, province: f.province, men: [m.index] }]);
    const mv = liveOf(m).mv, rt = liveOf(m).rt;
    expect([rt.mode, rt.status, mv.destX, mv.destY, mv.goalKey]).toEqual([MODE.rest, STATUS.stand, -1, -1, '']);
    expect(stepToward(f.s, f.province, m, goal, ctx)).toBe(STEP_WAIT); // цель выдана заново
    expect([rt.mode, mv.destX, mv.destY, mv.rsToX, mv.rsToY]).toEqual([MODE.move, 36, 30, 36, 30]);
    expect(() => frame(f)).not.toThrow();
    // состояние из дампа автопрогона: ключ цели остался, mode 6, цель-точка (−1, −1), status 3 — тоже выдать заново
    mv.goalKey = '36,30'; rt.mode = MODE.rest; rt.status = 3; mv.destX = -1; mv.destY = -1; mv.findRouteCounter = 0; // число: status 3 — из дампа
    expect(stepToward(f.s, f.province, m, goal, ctx)).toBe(STEP_WAIT);
    expect([rt.mode, mv.rsToX, mv.rsToY]).toEqual([MODE.move, 36, 30]);
    expect(() => frame(f)).not.toThrow();
  });
  it('работник по приказу игрока — manOrdered (экономика его не водит); дошёл — снова её', () => {
    const f = withEconomy(field());
    const m = put(f, 'Slave', 30, 30);
    m.workBuilding = 0;
    frame(f, [{ type: 'manMove', tribe: 0, province: f.province, men: [m.index], x: 33, y: 30 }]);
    expect(ordered(m)).toBe(true);
    for (let i = 0; i < 60; i++) frame(f);
    expect([m.x, m.y]).toEqual([33, 30]);
    expect(ordered(m)).toBe(false);
  });
});

describe('шов ядра manReferenced (этап 20, Р-4)', () => {
  it('ссылки живых на человека провинции: цель боя (+0x10f) — есть; живого состояния нет (после Load) — нет', async () => {
    const { fightOf, referencedIn } = await import('../src/combat/index.ts');
    const f = field();
    const a = put(f, 'Swordsman', 30, 30), b = put(f, 'Swordsman', 32, 30);
    frame(f);
    expect(referencedIn(f.s, f.province, b.index)).toBe(false);
    fightOf(a).attackTarget = b.index;
    expect(referencedIn(f.s, f.province, b.index)).toBe(true);
    const back = loadGame(saveGame(f.s));
    expect(referencedIn(back, f.province, b.index)).toBe(false);
  });
});

describe('кадр: смерть, хуки куска Д, объезд грубого пути', () => {
  it('HP ≤ 0: анимация смерти (doing 2, 47 кадров у мечника), затем Man_Vaporize (doing 10, с карты прочь)', () => {
    const f = field();
    const m = put(f, 'Swordsman', 30, 30);
    frame(f);
    m.cur[0] = 0;
    for (let i = 0; i < 25; i++) frame(f);
    expect(m.doing).toBe(DOING.dying);
    for (let i = 0; i < 60; i++) frame(f);
    expect(m.doing).toBe(DOING.ghost);
  });
  it('хук needGuard (FUN_080a0400, «в провинции враги» — кусок Д): стоящий в Rest встаёт в Guard на месте', async () => {
    const { combatFrame } = await import('../src/combat/index.ts');
    const f = field();
    const m = put(f, 'Swordsman', 30, 30);
    f.s.screen = { kind: 'province', province: f.province, accUs: 0, frames: 5 }; // число: кадр после входа
    for (let i = 0; i < 4; i++) combatFrame(f.s, f.province, sctx(f), { needGuard: () => true });
    expect([liveOf(m).rt.mode, liveOf(m).mv.guardX]).toEqual([MODE.guard, 30]);
  });
  it('грубый путь упёрся в стоящего (unk_164 ≠ 0): объезд в окне к клетке через 3 направления (FUN_08150570)', () => {
    const f = field(80, 80);
    const m = put(f, 'Swordsman', 30, 60);
    frame(f, [{ type: 'manMove', tribe: 0, province: f.province, men: [m.index], x: 150, y: 60 }]);
    frame(f);
    expect(liveOf(m).mv.rsCoarse).toBe(1);
    put(f, 'Slave', 34, 60); // встал на пути после прокладки
    let fine = false;
    for (let i = 0; i < 80; i++) { frame(f); if (liveOf(m).mv.rsCoarse === 0) fine = true; }
    expect(fine).toBe(true);
    for (let i = 0; i < 1500 && liveOf(m).rt.mode !== MODE.rest; i++) frame(f);
    expect([m.x, m.y]).toEqual([150, 60]);
  });
});

