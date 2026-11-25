// Дракон миссии 6 (этап 23): формулы cDragon / cDragonBall / cDragonSplash — stages/23-mechanics/out/dragon.md.
// Каждая проверка — со ссылкой на функцию оригинала; числа — из кода (📖) и файлов анимаций (dragon.gen.ts, ✅ файлы).
import { describe, expect, it } from 'vitest';
import { rngInit, rngNext, rndScaled, type GameEvent, type GameState, type Man, type RngState } from '../src/core/index.ts';
import {
  ballStep, burnAround, chooseTarget, DRAGON_ANIMS, DRAGON_BALL, DRAGON_SPLASH, dragonCommand, dragonStep, DSTATE, freshDragons, isDragonUfo,
  isMissile, isSpellUfo, newDragon, pxToCell, splashStep, tileCounts, tilePx, cellPx, ufoFrame, type Dragon, type DragonBall, type DragonEnv,
  type DragonSplash, type DragonUfo, type MoveCtx, type Ufo,
} from '../src/combat/index.ts';
import { start } from './lib/economy.ts';
import { mctx } from './lib/missions.ts';

const W = 60, H = 80; // число: карта теста (клеток карты)

function env(rng: RngState = rngInit(), men: Man[] = []): DragonEnv & { pushed: DragonUfo[]; events: GameEvent[] } {
  const pushed: DragonUfo[] = [], events: GameEvent[] = [];
  return { W, H, rng, province: 43, men: () => men, push: u => { pushed.push(u); }, emit: e => { events.push(e); }, pushed, events }; // число: провинция М6
}
/** Человек на клетке людей (поля, которые читают счётчики и взрыв). */
function man(x: number, y: number, tribe = 0, index = 1): Man {
  return { x, y, tribe, index, building: 0, doing: 0, cur: [10, 10, 10, 10], items: [] } as unknown as Man; // число: HP > 0
}
const counts = (cells: [number, number, number][]): Uint32Array => {
  const c = new Uint32Array(W * H + H);
  for (const [X, Y, n] of cells) c[Y * W + X + (Y >> 1)] = n;
  return c;
};

describe('пиксели ↔ клетки (FUN_08176b70, FUN_08176cd0, FUN_08179310)', () => {
  it('клетка карты (35,35) → (3360, 1040): центр (105,105), u = 157, v = −53 (точка Start М6)', () => {
    expect(tilePx(35, 35)).toEqual([3360, 1040]); // число: (157 + 53)·16, (157 − 53)·10
  });
  it('пиксель → клетка людей обратно к cellPx на всех клетках (и отрицательных)', () => {
    for (let y = -7; y < 40; y++) for (let x = -5; x < 40; x++) { const [px, py] = cellPx(x, y); expect(pxToCell(px, py)).toEqual({ x, y }); }
  });
});

describe('выбор цели FUN_08176cd0', () => {
  it('плотность = людей·100000 / d²; лучшая — строго больше (первая при равенстве); своя клетка (d² = 0) не берётся', () => {
    const d = newDragon(10, 10), e = env();
    const c = counts([[10, 10, 9], [12, 10, 2], [10, 12, 2], [20, 30, 15]]); // число: d² 4, 4, 500
    d.dir = 0;
    const ch = chooseTarget(d, c, W, H, e.rng);
    expect(ch).toEqual({ total: 28, C: 2, D: 4, A: 50000, tdX: 12, tdY: 10, random: false }); // число: 2·100000/4
    expect(d.found).toBe(true);
    expect(e.rng.count).toBe(0); // ГСЧ не тронут
    expect([d.tgtX, d.tgtY]).toEqual(tilePx(12, 10));
  });
  it('людей нет — случайный сдвиг своей клетки на ⌊18·Rnd + 3⌋ по x и y (2 Rnd), «людей не нашёл»', () => {
    const d = newDragon(10, 10), r = rngInit(), r2 = rngInit();
    const ch = chooseTarget(d, counts([]), W, H, r);
    const dx = rndScaled(r2, 18, 3), dy = rndScaled(r2, 18, 3); // число: FUN_08176cd0
    expect(ch.random).toBe(true);
    expect(r.count).toBe(2);
    expect([d.tgtX, d.tgtY]).toEqual(tilePx(10 + dx, 10 + dy));
    expect(d.found).toBe(false);
  });
  it('точки полёта: fly 400 − 400 % 105 = 315 → (267, 166); show 41 кадр → (173, 108); атака ∓(⌊120·u⌋) = (101, 63), u = (96, 60)/|…| (дизассемблер, ✅ эталон) по направлению', () => {
    expect(DRAGON_ANIMS[1][0].length).toBe(21); // число: fly_left.spn ✅ файл
    expect(DRAGON_ANIMS[0][0].length).toBe(41); // число: show_left.spn ✅ файл
    const sign = [[-1, -1], [1, 1], [1, -1], [-1, 1]]; // число: ветви switch по +0x18
    for (let dir = 0; dir < 4; dir++) { // число: 4 направления
      const d = newDragon(10, 10);
      d.dir = dir;
      chooseTarget(d, counts([[30, 30, 1]]), W, H, rngInit());
      const [sx, sy] = sign[dir];
      expect([d.atkX - d.tgtX, d.atkY - d.tgtY]).toEqual([sx * 101, sy * 63]); // число: ⌊120·0.848⌋, ⌊120·0.53⌋ (✅ console-25)
      expect([d.flyX - d.atkX, d.flyY - d.atkY]).toEqual([sx * 267, sy * 166]); // число: ⌊315·0.8479983⌋, ⌊315·0.52999896⌋
      expect([d.showX - d.flyX, d.showY - d.flyY]).toEqual([sx * 173, sy * 108]); // число: ⌊41·4.2399917⌋, ⌊41·2.6499949⌋
      expect([d.awayX, d.awayY]).toEqual([2 * d.atkX - d.flyX, 2 * d.atkY - d.flyY]);
      expect([d.hideX - d.awayX, d.hideY - d.awayY]).toEqual([-sx * 173, -sy * 108]);
      expect([d.x, d.y]).toEqual([d.showX, d.showY]);
    }
  });
  it('счётчики клетки карты: люди на карте племён 0…7 (полубайт на племя), не в здании и не призраки', () => {
    const men = [man(30, 30, 0), man(31, 30, 7), man(30, 31, 8), man(30, 30, 0), { ...man(30, 30, 1), building: 5 } as Man, { ...man(30, 30, 2), doing: 10 } as Man]; // число: племена, здание, призрак
    const c = tileCounts(men, W, H);
    const t = c.reduce((a, w) => a + [0, 1, 2, 3, 4, 5, 6, 7].reduce((s, k) => s + ((w >>> (4 * k)) & 15), 0), 0); // число: полубайты
    expect(t).toBe(3);
  });
});

/** Прогон дракона до события `action` (не больше max кадров); кадров прошло. */
function until(d: Dragon, e: ReturnType<typeof env>, action: string, max = 2000): number { // число: предел
  for (let n = 1; n <= max; n++) {
    const k = e.events.length;
    dragonStep(d, e);
    if (e.events.slice(k).some(x => x.type === 'dragon' && x.action === action)) return n;
  }
  return -1;
}

describe('автомат cDragon::vslot2 0x8178810', () => {
  const crowd = () => { const men: Man[] = []; for (let i = 0; i < 9; i++) men.push(man(90 + (i % 3), 90 + Math.trunc(i / 3), 0, i + 1)); return men; }; // число: 9 человек в одной клетке
  it('появление: состояние 5, задержка 0 → первый кадр — заход (1 Rnd на направление ⌊4·Rnd⌋), звук dattack', () => {
    const r = rngInit(), d = newDragon(35, 35), e = env(r, crowd());
    const dir = rndScaled(rngInit(), 4); // число: FUN_08176c80
    expect(until(d, e, 'show')).toBe(1);
    expect(d.dir).toBe(dir);
    expect(r.count).toBe(1);
    expect(d.state).toBe(DSTATE.show);
    const ev = e.events.find(x => x.type === 'dragon' && x.action === 'show') as { sound: string; men: number; td: number[] };
    expect(ev.sound).toBe('dattack');
    expect(ev.men).toBe(tileCounts(crowd(), W, H).reduce((a, w) => Math.max(a, w & 15), 0)); // число: полубайт племени 0 — самая людная клетка ближе всех
  });
  it('show: кадров = длина анимации − 1, шагов до fly = ⌊√d²⌋/5 = 40; 41-кадровая — ровно в точку, 42-кадровая — на шаг дальше', () => {
    for (let dir = 0; dir < 4; dir++) { // число: 4 направления
      const d = newDragon(35, 35), e = env(rngInit(), crowd());
      d.dir = dir;
      chooseTarget(d, tileCounts(crowd(), W, H), W, H, e.rng);
      d.state = DSTATE.show; d.frame = 0;
      d.steps = Math.trunc(Math.floor(Math.hypot(d.flyX - d.x, d.flyY - d.y)) / 5); d.goalX = d.flyX; d.goalY = d.flyY; // число: FUN_08178780
      expect(d.steps).toBe(40); // число: ⌊√(173² + 108²)⌋ = 203 → 40
      const n = DRAGON_ANIMS[0][dir].length;
      let k = 0;
      while (d.state === DSTATE.show) { dragonStep(d, e); k++; }
      expect(k).toBe(n);
      const extra = n - 1 - 40; // число: лишние шаги с прежней скоростью
      expect([d.x - d.flyX, d.y - d.flyY]).toEqual([extra * d.vx, extra * d.vy]);
    }
  });
  it('атака: долетел (< 7 и кадр fly = 0) → attack (звук dragon), на кадре 20 — шар в цель, в конце — fly к уходу; затем hide и задержка 30…160 (1 Rnd)', () => {
    const r = rngInit(), d = newDragon(35, 35), e = env(r, crowd());
    until(d, e, 'show');
    const tgt = [d.tgtX, d.tgtY];
    until(d, e, 'attack');
    expect(Math.floor(Math.hypot(d.x - d.atkX, d.y - d.atkY))).toBeLessThan(7); // число: ARRIVE
    expect(e.events.find(x => x.type === 'dragon' && x.action === 'attack')).toMatchObject({ sound: 'dragon' });
    let k = 0;
    while (!e.pushed.length) { dragonStep(d, e); k++; }
    expect(k).toBe(21); // число: шаг с кадром 0x14 — 21-й после перехода в attack (кадр 0 → 1 … 20)
    const b = e.pushed[0] as DragonBall;
    const off = [[0x22, -13], [-34, -24], [-31, -12], [32, 0]][d.dir]; // число: DAT_08644880
    expect([b.sx, b.sy, b.tx, b.ty]).toEqual([d.x + off[0], d.y + off[1], ...tgt]);
    expect(b.steps).toBe(Math.trunc(Math.floor(Math.hypot(b.tx - b.sx, b.ty - b.sy)) / 5)); // число: ctor cDragonBall
    expect(d.state).toBe(DSTATE.fly); // кадр 20 — последний у 21-кадровой attack: в том же шаге — fly к уходу
    expect([d.goalX, d.goalY]).toEqual([d.awayX, d.awayY]);
    until(d, e, 'hide');
    expect([d.goalX, d.goalY]).toEqual([d.hideX, d.hideY]);
    const c0 = r.count;
    const hideN = until(d, e, 'none');
    expect(hideN).toBe(DRAGON_ANIMS[3][d.dir].length); // число: hide — кадров − 1 шагов и кадр перехода
    expect(r.count).toBe(c0 + 1);
    const dl = d.delay;
    expect(dl).toBeGreaterThanOrEqual(30); expect(dl).toBeLessThanOrEqual(160); // число: ⌊30 + 131·Rnd⌋
    expect(until(d, e, 'show')).toBe(dl + 1); // задержка кадров, затем новый заход
  });
  it('людей нет: после show — fly к уходу и дальше висит там навсегда (prev не меняется) 📖', () => {
    const d = newDragon(35, 35), e = env(rngInit(), []);
    until(d, e, 'show');
    expect(d.found).toBe(false);
    for (let i = 0; i < 400; i++) dragonStep(d, e); // число: кадров
    expect(d.state).toBe(DSTATE.fly);
    expect([d.x, d.y]).toEqual([d.awayX, d.awayY]);
    expect(e.events.some(x => x.type === 'dragon' && x.action === 'attack')).toBe(false);
  });
  it('смерть (+0x22): в клетке пещеры, направление от миссии, звук ddeath; анимация die (26 кадров) — и удалить', () => {
    const d = newDragon(35, 35), e = env(rngInit(), crowd());
    until(d, e, 'attack');
    d.dieReq = true; d.dieX = 40; d.dieY = 50; d.dieDir = 3; // число: клетка пещеры − 1, направление 3
    expect(dragonStep(d, e)).toBe(false);
    expect([d.x, d.y, d.dir, d.state, d.frame]).toEqual([...tilePx(40, 50), 3, DSTATE.die, 1]); // число: тот же кадр — шаг die
    expect(e.events.find(x => x.type === 'dragon' && x.action === 'die')).toMatchObject({ sound: 'ddeath' });
    let n = 1;
    while (!dragonStep(d, e)) n++;
    expect(n + 1).toBe(DRAGON_ANIMS[4][3].length); // число: die_down — 26 кадров
    expect(d.live).toBe(false);
  });
  it('ожидание +0x84 > 0 — кадр пропущен', () => {
    const d = newDragon(1, 1), e = env();
    d.wait = 2; // число: кадра
    dragonStep(d, e); dragonStep(d, e);
    expect(d.state).toBe(DSTATE.none);
    expect(e.rng.count).toBe(0);
  });
});

describe('шар cDragonBall::vslot2 0x8179ce0 и взрыв cDragonSplash::vslot2 0x8179260', () => {
  it('шар: шаг = остаток / шагов (деление C); ⌊√d²⌋ < 2 — взрыв в цели, удалить', () => {
    const e = env();
    const b: DragonBall = { kind: 'ball', sx: 0, sy: 0, tx: 103, ty: -47, x: 0, y: 0, frame: 0, wait: 0, steps: 22 }; // число: ⌊√(103² + 47²)⌋ = 113 → 22
    let n = 0;
    while (!ballStep(b, e)) n++;
    expect(n).toBe(22);
    expect([b.x, b.y]).toEqual([103, -47]);
    expect(e.pushed).toEqual([{ kind: 'splash', x: 103, y: -47, frame: 0, wait: 0 }]);
    const w: DragonBall = { ...b, x: 0, y: 0, frame: 0, wait: 1, steps: 5 }; // число: ожидание 1
    ballStep(w, e);
    expect([w.x, w.wait, w.frame]).toEqual([0, 0, 0]);
  });
  it('взрыв: люди гибнут на кадре 10, конец — на кадре ≥ 24 − 2', () => {
    expect(DRAGON_SPLASH.length).toBe(24); // число: splash.spn ✅ файл
    expect(DRAGON_BALL.length).toBe(20); // число: ball.spn ✅ файл
    const e = env(), burns: number[] = [];
    const s: DragonSplash = { kind: 'splash', x: 3360, y: 1040, frame: 0, wait: 0 }; // число: точка
    let n = 0;
    while (!splashStep(s, e, (x, y) => { burns.push(n); expect({ x, y }).toEqual(pxToCell(3360, 1040)); return 0; })) n++; // число: точка
    expect(burns).toEqual([10]); // число: кадр
    expect(n).toBe(22); // число: 24 − 2
    const w: DragonSplash = { kind: 'splash', x: 0, y: 0, frame: 0, wait: 1 };
    expect(splashStep(w, e, () => 0)).toBe(false);
    expect(w.wait).toBe(0);
  });
});

describe('гибель от взрыва FUN_08179310', () => {
  /** Мини-контекст: провинция с одним племенем; Man_Die — hp 0 и (у подчинённого) RemoveFromTeam в конец одиночек. */
  function burnCtx(groups: { leader: Man; members: Man[] }[], singles: Man[], tribe = 0) {
    const died: number[] = [];
    const men: { groups: typeof groups; singles: Man[] }[] = [];
    men[tribe] = { groups, singles };
    const c = {
      p: { men }, leaderOf: () => null,
      env: { die: (f: { man: Man }) => {
        died.push(f.man.index);
        for (const g of groups) { const k = g.members.indexOf(f.man); if (k >= 0) { g.members.splice(k, 1); singles.push(f.man); } }
        for (const g of groups) if (g.leader === f.man) { singles.push(...g.members); g.members.length = 0; }
      } },
    } as unknown as MoveCtx;
    return { c, died };
  }
  it('радиус ⌊√(dx² + dy²)⌋ < 11 клеток людей; мёртвые и призраки — мимо; племя 9 — мимо', () => {
    const a = man(10, 10, 0, 1), b = man(20, 10, 0, 2), far = man(21, 10, 0, 3), ghost = { ...man(10, 10, 0, 4), doing: 10 } as Man; // число: клетки, призрак
    const { c, died } = burnCtx([], [a, b, far, ghost]);
    expect(burnAround(c, 10, 10)).toBe(2); // число: (10,10) и (20,10): ⌊√100⌋ = 10 < 11
    expect(died).toEqual([1, 2]);
    expect(a.cur[0]).toBe(0);
    const it9 = man(10, 10, 9, 5);
    const { c: c9, died: d9 } = burnCtx([], [it9], 9); // число: племя предметов
    expect(burnAround(c9, 10, 10)).toBe(0);
    expect(d9).toEqual([]);
  });
  it('погибший подчинённый уходит в конец одиночек — обход подчинённых этого командира обрывается, но одиночки проверяются', () => {
    const l = man(50, 50, 0, 10), m1 = man(10, 10, 0, 11), m2 = man(11, 10, 0, 12), s1 = man(12, 10, 0, 13); // число: клетки, номера
    const { c, died } = burnCtx([{ leader: l, members: [m1, m2] }], [s1]);
    burnAround(c, 10, 10);
    expect(died).toEqual([11, 13]); // число: m2 рядом, но не проверен в этом взрыве
    expect(m2.cur[0]).toBeGreaterThan(0);
  });
  it('погиб командир — его оставшиеся подчинённые уходят в одиночки и проверяются в том же взрыве', () => {
    const l = man(10, 10, 0, 10), m1 = man(10, 11, 0, 11), m2 = man(11, 10, 0, 12); // число: клетки, номера
    const { c, died } = burnCtx([{ leader: l, members: [m1, m2] }], []);
    burnAround(c, 10, 10);
    expect(died).toEqual([11, 10, 12]); // число: m1 (обход обрывается), командир, затем m2 — уже из одиночек
  });
});

describe('команды миссии и ufoList', () => {
  it('dragonSpawn: дракон (свежий) в хвост ufoList, прежняя семья дракона снята; dragonDie — поля смерти; без дракона — unhandled', () => {
    const s: GameState = start(), ctx = mctx(s);
    const p = s.save.game.realm.provinces.items[43]; // число: провинция М6
    p.combat = { queue: [], ufos: [{ kind: 'splash', x: 0, y: 0, frame: 0, wait: 0 }] };
    expect(dragonCommand(s, { type: 'dragonDie', province: 43, x: 1, y: 2, dir: 3 }, ctx)).toBe(true); // число: поля команды
    expect(ctx.events.at(-1)).toMatchObject({ type: 'unhandled' });
    expect(dragonCommand(s, { type: 'dragonSpawn', province: 43, x: 35, y: 35 }, ctx)).toBe(true); // число: клетка Start
    expect(p.combat.ufos).toHaveLength(1);
    const d = p.combat.ufos![0] as Dragon;
    expect([d.kind, d.x, d.y, d.state, d.delay, d.fresh]).toEqual(['dragon', 3360, 1040, DSTATE.none, 0, true]); // число: tilePx(35,35)
    dragonCommand(s, { type: 'dragonDie', province: 43, x: 40, y: 50, dir: 3 }, ctx); // число: поля команды
    expect([d.dieReq, d.dieX, d.dieY, d.dieDir]).toEqual([true, 40, 50, 3]); // число: поля команды
    expect(dragonCommand(s, { type: 'dragonSpawn', province: 999, x: 1, y: 1 }, ctx)).toBe(true); // число: нет провинции
    expect(dragonCommand(s, { type: 'pause' }, ctx)).toBe(false);
  });
  it('вход (combatEnter): из ufoList остаётся только свежий дракон; виды ufo различаются', () => {
    const d = newDragon(1, 1); d.fresh = true;
    const old = newDragon(2, 2); // число: клетка
    const list: Ufo[] = [old, d, { spell: 3 }, { kind: 'ball', sx: 0, sy: 0, tx: 0, ty: 0, x: 0, y: 0, frame: 0, wait: 0, steps: 0 }]; // число: номер заклинания
    expect(freshDragons(list)).toEqual([d]);
    expect(d.fresh).toBeUndefined();
    expect(list.map(u => [isDragonUfo(u), isSpellUfo(u), isMissile(u)])).toEqual([[true, false, false], [true, false, false], [false, true, false], [true, false, false]]);
    const arrow = { kind: 0, shooter: 1, target: 2, caste: 6, tx: 0, ty: 0, bx: 0, by: 0, sx: 0, sy: 0, dx: 0, dy: 0, len: 1, done: 0, speed: 1, att: 0, first: false } as Ufo; // число: стрела (kind 0 — число)
    expect([isDragonUfo(arrow), isMissile(arrow)]).toEqual([false, true]);
  });
  it('шаг 11: вставленный во время шага шагает в том же кадре, если вставивший не последний (обход cProvince::Do)', () => {
    const ball: DragonBall = { kind: 'ball', sx: 0, sy: 0, tx: 1, ty: 0, x: 0, y: 0, frame: 0, wait: 0, steps: 0 }; // число: шар у цели
    const splash: DragonSplash = { kind: 'splash', x: 0, y: 0, frame: 0, wait: 0 };
    const p = { combat: { queue: [], ufos: [ball, splash] as Ufo[] }, men: [] };
    const r = rngInit();
    rngNext(r);
    const c = { p, g: { W, H, byIndex: new Map() }, rng: r, province: 43, emit: () => undefined } as unknown as MoveCtx; // число: провинция
    ufoFrame(c);
    // шар долетел (взрыв — в хвост, после splash): шар удалён, старый взрыв шагнул, новый — тоже (вставлен не последним)
    const list = p.combat.ufos as DragonSplash[];
    expect(list.map(u => [u.kind, u.frame])).toEqual([['splash', 1], ['splash', 1]]);
    // последний вставляет — новый ждёт кадра
    const b2: DragonBall = { ...ball };
    p.combat.ufos = [b2];
    ufoFrame(c);
    expect((p.combat.ufos as DragonSplash[]).map(u => [u.kind, u.frame])).toEqual([['splash', 0]]);
  });
});
