// Этап 52 (критерии 2, 5, 7): плавная камера провинции веб-режима — provSmoothFrame / shellCameraFrame (src/app/province-input.ts,
// shell.ts), числа — src/app/web-mode.ts. Средняя скорость — как у оригинала (588 / 372 / 480 пикс./с при S = 80, research.md п. 2),
// шаг ∝ dt при любой частоте кадров; классический режим — прежний provScrollFrame в кадр провинции.
import { beforeAll, describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { provSmoothFrame, setView, type ProvinceCtx, type SmoothCam } from '../src/app/province-input.ts';
import { shellCameraFrame, type ShellHit, type ShellState } from '../src/app/shell.ts';
import { maxStepPx, SCROLL } from '../src/app/web-mode.ts';
import { PROVINCE_FRAME_US, saveGame } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { VIEW_FAR, VIEW_MAP, VIEW_NEAR } from '../src/view/province/index.ts';

const files = diskFiles();
const ENTER = 0x48, UP = 0x32, RIGHT = 0x33, DOWN = 0x34, LEFT = 0x35, F2 = 0x27, F3 = 0x28, CTRL = 4, TAB = 0x45; // число: eKeyCode, бит Ctrl квалификатора (keysel.ts)
type Pt = { x: number; y: number };

async function province(mode: 'web' | 'classic'): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
  const b = app.lay.menu.buttons.find(x => x.id === 'single')!.rect, p = { x: b.x + (b.w >> 1), y: b.y + (b.h >> 1) };
  app.input({ kind: 'move', ...p }); app.tick(0); app.input({ kind: 'down', ...p, button: 0, qualifier: 0 }); app.tick(0); app.input({ kind: 'up', ...p, button: 0, qualifier: 0 }); app.tick(0);
  app.input({ kind: 'key', code: ENTER, qualifier: 0 }); app.tick(0);
  await app.settled(); app.tick(0);
  if (!app.shell.prov) throw new Error('нет провинции');
  app.input({ kind: 'move', x: 400, y: 300 }); // число: середина окна карты
  return app;
}
const hitOf = (app: AppSession): ShellHit => (app as unknown as { hit(): ShellHit }).hit();
const ctxOf = (app: AppSession): ProvinceCtx => hitOf(app).province!()!;
/** Камера в точку (как прыжок): остаток плавной камеры сброшен. */
const place = (app: AppSession, v: Pt) => { app.shell = { ...app.shell, prov: { ...app.shell.prov!, view: v, input: { ...app.shell.prov!.input!, smooth: undefined } } }; };
const view = (app: AppSession): Pt => ({ ...app.shell.prov!.view });
const key = (app: AppSession, code: number, qualifier = 0) => app.input({ kind: 'key', code, qualifier });
const keyUp = (app: AppSession, code: number) => app.input({ kind: 'keyup', code });

/** Только камера (без партии): n шагов shellCameraFrame по dt. */
function run(app: AppSession, n: number, dt: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) { app.shell = shellCameraFrame(app.shell, dt, hitOf(app)); out.push(view(app)); }
  return out;
}

let web: AppSession, classic: AppSession;
const MID: Pt = { x: 1800, y: 1100 }; // число: камера ближнего вида провинции 25 далеко от границ (1536…, 960…)
let ENTRY: Pt; // камера входа в провинцию 25 (свои люди и постройки в окне)
beforeAll(async () => { web = await province('web'); ENTRY = view(web); classic = await province('classic'); }, 120_000);

describe('плавная камера: средняя скорость оригинала при любой частоте кадров (шаг ∝ dt)', () => {
  for (const hz of [30, 60, 144]) { // число: частоты монитора
    it(`${hz} Гц: стрелки 588 / 372, край 480 пикс./с (установившаяся, ±1 %)`, () => {
      const dt = Math.round(1e6 / hz), n1 = Math.round(0.5 * hz), n2 = hz; // число: разгон 0,5 с, замер 1 с
      place(web, MID); key(web, RIGHT); key(web, DOWN);
      run(web, n1, dt); const a = view(web); run(web, n2, dt); const b = view(web);
      keyUp(web, RIGHT); keyUp(web, DOWN); run(web, hz, dt);
      const sec = (n2 * dt) / 1e6;
      expect((b.x - a.x) / sec).toBeGreaterThan(588 * 0.99); expect((b.x - a.x) / sec).toBeLessThan(588 * 1.01); // число: ±1 %
      expect((b.y - a.y) / sec).toBeGreaterThan(372 * 0.99); expect((b.y - a.y) / sec).toBeLessThan(372 * 1.01); // число: ±1 %
      place(web, MID); web.input({ kind: 'move', x: 799, y: 599 }); // число: правый нижний угол экрана
      run(web, 2, dt); const c = view(web); run(web, n2, dt); const d = view(web);
      web.input({ kind: 'move', x: 400, y: 300 }); run(web, hz, dt);
      for (const v of [(d.x - c.x) / sec, (d.y - c.y) / sec]) { expect(v).toBeGreaterThan(480 * 0.99); expect(v).toBeLessThan(480 * 1.01); } // число: ±1 %
    });
  }
  it('путь удержания и затухания одинаков при 30, 60 и 144 Гц (±2 пикс.)', () => {
    const paths = [30, 60, 144].map(hz => { // число: частоты монитора
      const dt = Math.round(1e6 / hz);
      place(web, MID); key(web, RIGHT); run(web, Math.round(0.6 * hz), dt); keyUp(web, RIGHT); run(web, hz, dt); // число: 0,6 с удержания
      return view(web).x - MID.x;
    });
    expect(Math.max(...paths) - Math.min(...paths)).toBeLessThanOrEqual(2); // число: пикс.
  });
  it('доезд после отпускания одинаков при 30, 60 и 144 Гц (≈ v·τ = 49 пикс., ±1)', () => {
    const coast = [30, 60, 144].map(hz => { // число: частоты монитора
      const dt = Math.round(1e6 / hz);
      place(web, MID); key(web, RIGHT); run(web, hz, dt); keyUp(web, RIGHT); // число: 1 с удержания
      const a = view(web).x; run(web, hz, dt);
      return view(web).x - a;
    });
    for (const c of coast) { expect(c).toBeGreaterThanOrEqual(47); expect(c).toBeLessThanOrEqual(50); } // число: 49 ± (дробный остаток)
  });
  it('скорость от «скорости прокрутки» игры (settings51): S = 40 — вдвое медленнее', () => {
    const s0 = web.game!.state.save.game.settings51;
    web.game!.state.save.game.settings51 = 40; // число: половина S по умолчанию
    place(web, MID); key(web, RIGHT); run(web, 30, 16667); const a = view(web); run(web, 60, 16667); const b = view(web); keyUp(web, RIGHT); run(web, 60, 16667); // число: кадры 60 Гц
    web.game!.state.save.game.settings51 = s0;
    expect((b.x - a.x) / 1.00002).toBeGreaterThan(294 * 0.99); expect((b.x - a.x) / 1.00002).toBeLessThan(294 * 1.01); // число: 588/2 пикс. за 60 кадров по 16 667 мкс
  });
});

describe('плавная камера: по кадрам — монотонно, шаг не больше порога, стоп без отскока', () => {
  it('стрелки: каждый кадр 60 Гц сдвиг (не раз в кадр провинции), шаг ≤ maxStepPx, после отпускания доезжает и встаёт', () => {
    place(web, MID); key(web, RIGHT); key(web, DOWN);
    const hold = run(web, 120, 16667); // число: 2 с по 60 Гц
    keyUp(web, RIGHT); keyUp(web, DOWN);
    const tail = run(web, 60, 16667); // число: 1 с
    const all = [MID, ...hold, ...tail], lim = maxStepPx(80); // число: S по умолчанию
    for (let i = 1; i < all.length; i++) {
      expect(all[i].x - all[i - 1].x).toBeGreaterThanOrEqual(0); expect(all[i].y - all[i - 1].y).toBeGreaterThanOrEqual(0);
      expect(all[i].x - all[i - 1].x).toBeLessThanOrEqual(lim.x); expect(all[i].y - all[i - 1].y).toBeLessThanOrEqual(lim.y);
    }
    expect(hold.slice(10).every((v, i) => v.x !== hold[9 + i].x)).toBe(true); // после разгона — движение в каждом кадре
    const stop = tail.findIndex((v, i) => i > 0 && v.x === tail[i - 1].x && v.y === tail[i - 1].y && tail.slice(i).every(w => w.x === v.x && w.y === v.y));
    expect(stop).toBeGreaterThan(0); expect(stop).toBeLessThan(40); // число: встала за ⅔ с
    const coast = tail.at(-1)!.x - hold.at(-1)!.x;
    expect(coast).toBeGreaterThan(40); expect(coast).toBeLessThan(60); // число: путь затухания ≈ v·τ = 49 пикс. (оригинал 46)
    expect(web.shell.prov!.input!.smooth!.kv).toEqual({ x: 0, y: 0 });
  });
  it('шаг кадра пропорционален dt: длинный кадр (100 мс) — не дальше предела maxDtUs', () => {
    place(web, MID); key(web, RIGHT); run(web, 60, 16667); // число: разгон 1 с
    const a = view(web).x; run(web, 1, 100000); const d = view(web).x - a; // число: кадр 100 мс
    keyUp(web, RIGHT); run(web, 60, 16667);
    expect(d).toBeLessThanOrEqual(maxStepPx(80).x); // число: S по умолчанию
    expect(d).toBeGreaterThanOrEqual(Math.floor(588 * SCROLL.maxDtUs / 1e6) - 1); // число: ровно предел dt, ±1
  });
  it('край: сразу скорость края; курсор ушёл — затухание ~40 пикс. и стоп', () => {
    place(web, MID); web.input({ kind: 'move', x: 799, y: 300 }); // число: правый край
    const s = run(web, 1, 16667)[0];
    expect(s.x - MID.x).toBe(8); // число: 480 · 0,016667 = 8,0
    run(web, 59, 16667); web.input({ kind: 'move', x: 400, y: 300 }); // число: 1 с; середина
    const a = view(web).x; const tail = run(web, 60, 16667);
    expect(tail.at(-1)!.x - a).toBeGreaterThanOrEqual(35); expect(tail.at(-1)!.x - a).toBeLessThanOrEqual(42); // число: v·τ = 40 (оригинал 38)
    for (let i = 1; i < tail.length; i++) expect(tail[i].x).toBeGreaterThanOrEqual(tail[i - 1].x);
  });
  it('граница вида: упор — стоит, скорость и остаток в ноль, отпустил — назад не едет', () => {
    place(web, { x: 0, y: 0 }); run(web, 1, 0); const min = view(web); // граница вида (BoundCoord)
    key(web, LEFT); key(web, UP); const p = run(web, 30, 16667); keyUp(web, LEFT); keyUp(web, UP); // число: ½ с
    const t = run(web, 30, 16667);
    for (const v of [...p, ...t]) expect(v).toEqual(min);
    expect(web.shell.prov!.input!.smooth).toMatchObject({ sub: { x: 0, y: 0 }, kv: { x: 0, y: 0 } });
  });
});

describe('плавная камера: где не идёт и прыжки', () => {
  it('окно Settings, окно построений, не экран игры — камера стоит (как классическая прокрутка)', () => {
    place(web, MID); key(web, RIGHT);
    const s0 = web.shell;
    for (const s of [{ ...s0, windows: { settings: {} } } as unknown as ShellState, { ...s0, team: {} } as unknown as ShellState,
      { ...s0, screen: 'realm' } as ShellState]) // не экран игры (как у shellProvinceFrame), даже если prov ещё есть
      expect(shellCameraFrame(s, 16667, hitOf(web))).toBe(s); // число: кадр 60 Гц
    keyUp(web, RIGHT);
  });
  it('карта провинции (F3) — камера стоит, скорости в ноль', () => {
    place(web, MID); key(web, F3); web.tick(0); expect(web.shell.prov!.viewId).toBe(VIEW_MAP);
    key(web, RIGHT); const v = run(web, 30, 16667); keyUp(web, RIGHT); // число: ½ с
    for (const x of v) expect(x).toEqual(MID);
    expect(web.shell.prov!.input!.smooth!.kv).toEqual({ x: 0, y: 0 });
    web.shell = { ...web.shell, prov: setView(web.shell.prov!, VIEW_NEAR, ctxOf(web)) };
  });
  it('F2 (смена вида) — прыжок: камера как у setView, дробный остаток сброшен, дальше едет от новой камеры', () => {
    place(web, MID); key(web, RIGHT); run(web, 7, 16667); keyUp(web, RIGHT); // число: полкадра разгона — остаток не ноль
    const before = web.shell.prov!;
    expect(before.input!.smooth!.sub.x).not.toBe(0);
    const expected = setView(before, VIEW_FAR, ctxOf(web)).view;
    key(web, F2); web.tick(0);
    expect(web.shell.prov!.viewId).toBe(VIEW_FAR);
    expect(view(web)).toEqual(expected); // прыжок не испорчен остатком
    run(web, 1, 0);
    expect(web.shell.prov!.input!.smooth).toMatchObject({ sub: { x: 0, y: 0 }, glide: { x: 0, y: 0 }, at: expected, viewId: VIEW_FAR });
    web.shell = { ...web.shell, prov: setView(web.shell.prov!, VIEW_NEAR, ctxOf(web)) }; run(web, 60, 16667); // число: затухание
  });
  it('прыжок извне (вход, Load, entryCamera — камера переставлена) — остаток и скольжение сброшены, камера не сдвинута им', () => {
    place(web, MID); key(web, DOWN); run(web, 5, 16667); keyUp(web, DOWN); // число: разгон
    const c = web.shell.prov!, jumped = { ...c, view: { x: 2000, y: 1500 }, input: { ...c.input!, smooth: { ...c.input!.smooth!, kv: { x: 0, y: 0 }, mv: { x: 0, y: 0 }, glide: { x: 300, y: 300 }, sub: { x: 0.9, y: 0.9 } } } }; // число: камера и остаток
    const r = provSmoothFrame(jumped, { x: 400, y: 300 }, 0, ctxOf(web)); // число: середина окна
    expect(r.view).toEqual({ x: 2000, y: 1500 }); // число: та же камера
    expect(r.input!.smooth).toMatchObject({ sub: { x: 0, y: 0 }, glide: { x: 0, y: 0 }, at: { x: 2000, y: 1500 } }); // число: то же
  });
  it('прыжок по одной оси (x или y камеры переставлен) — остаток и скольжение сброшены', () => {
    place(web, MID); run(web, 1, 0);
    for (const d of [{ x: 10, y: 0 }, { x: 0, y: 10 }]) { // число: сдвиг извне
      const c = web.shell.prov!, sm = { sub: { x: 0.9, y: 0.9 }, kv: { x: 0, y: 0 }, mv: { x: 0, y: 0 }, glide: { x: 100, y: 100 }, at: { x: c.view.x - d.x, y: c.view.y - d.y }, viewId: c.viewId } as SmoothCam; // число: остаток, скольжение
      const r = provSmoothFrame({ ...c, input: { ...c.input!, smooth: sm } }, { x: 400, y: 300 }, 0, ctxOf(web)); // число: середина; dt 0
      expect(r.view, JSON.stringify(d)).toEqual(c.view);
      zero(r.input!.smooth!.sub); zero(r.input!.smooth!.glide);
    }
  });
  it('Ctrl+Tab — скольжение к выделенному: тот же путь, что у оригинала (mv + mv/2 + …), монотонно', () => {
    const p = web.game!.state.save.game.realm.provinces.items[25].men[0]!; // число: провинция 25, племя игрока
    const man = [...p.singles, ...p.groups.map(g => g.leader)].find(m => m.cur[0] > 0)!;
    const cl = classic, pc = classic.shell.prov!;
    for (const app of [web, cl]) {
      place(app, MID);
      app.shell = { ...app.shell, prov: { ...app.shell.prov!, selectedMen: [man.index], selSlots: [man.index] } };
      key(app, TAB, CTRL);
    }
    const target = (() => { for (let i = 0; i < 40; i++) cl.tick(PROVINCE_FRAME_US); return view(cl); })(); // число: 40 кадров провинции
    const path = run(web, 120, 16667); // число: 2 с
    expect(Math.abs(target.x - MID.x) + Math.abs(target.y - MID.y)).toBeGreaterThan(100); // число: скольжение есть
    expect(view(web)).toEqual(target);
    expect(Math.abs(smoothOf(web).glide.x) + Math.abs(smoothOf(web).glide.y)).toBe(0); // остаток < stopGlidePx — ровно ноль
    for (let i = 1; i < path.length; i++) {
      expect(Math.sign(path[i].x - path[i - 1].x) * Math.sign(target.x - MID.x)).toBeGreaterThanOrEqual(0);
      expect(Math.sign(path[i].y - path[i - 1].y) * Math.sign(target.y - MID.y)).toBeGreaterThanOrEqual(0);
    }
    cl.shell = { ...cl.shell, prov: { ...pc, view: MID } };
  });
});

/** Ноль без знака (−0 и +0 — одно). */
const zero = (p: Pt) => { expect(Math.abs(p.x)).toBe(0); expect(Math.abs(p.y)).toBe(0); };
const smoothOf = (app: AppSession) => app.shell.prov!.input!.smooth!;

describe('плавная камера: направления, оси, пороги (этап 52, кр. 7 — мутации V1, V2, V9–V11, V14–V16)', () => {
  it('четыре края экрана: знак и ось — шаг кадра 60 Гц ±8 пикс. (S = 80) и ±4 (S = 40) по своей оси, по другой 0; ушёл — скорость края в ноль', () => {
    const s0 = web.game!.state.save.game.settings51;
    const edges: [Pt, Pt][] = [[{ x: 0, y: 300 }, { x: -1, y: 0 }], [{ x: 799, y: 300 }, { x: 1, y: 0 }], [{ x: 400, y: 0 }, { x: 0, y: -1 }], [{ x: 400, y: 599 }, { x: 0, y: 1 }]]; // число: столбцы 0 / 799, строки 0 / 599
    for (const S of [80, 40]) for (const [p, dir] of edges) { // число: S по умолчанию и половина
      web.game!.state.save.game.settings51 = S;
      place(web, MID); web.input({ kind: 'move', ...p });
      const s = run(web, 1, 16667)[0], step = 8 * S / 80; // число: 480 · 0,016667 = 8,0 при S = 80
      expect({ x: s.x - MID.x, y: s.y - MID.y }, `край ${JSON.stringify(p)}, S = ${S}`).toEqual({ x: dir.x * step, y: dir.y * step });
      web.input({ kind: 'move', x: 400, y: 300 }); run(web, 60, 16667); // число: середина; 1 с затухания
      zero(smoothOf(web).mv); // ниже stopPxPerSec — ровно ноль
    }
    web.game!.state.save.game.settings51 = s0;
  });
  it('четыре стрелки: знак и ось — влево = −вправо, вверх = −вниз, по другой оси 0', () => {
    const d = new Map<number, Pt>();
    for (const code of [UP, RIGHT, DOWN, LEFT]) {
      place(web, MID); key(web, code); run(web, 12, 16667); keyUp(web, code); run(web, 60, 16667); // число: 0,2 с (не до границы вида) и 1 с
      d.set(code, { x: view(web).x - MID.x, y: view(web).y - MID.y });
      zero(smoothOf(web).kv);
    }
    expect(d.get(RIGHT)!.x).toBeGreaterThan(50); expect(d.get(RIGHT)!.y).toBe(0); // число: пикс.
    expect(d.get(DOWN)!.y).toBeGreaterThan(50); expect(d.get(DOWN)!.x).toBe(0); // число: пикс.
    expect(d.get(LEFT)).toEqual({ x: -d.get(RIGHT)!.x, y: 0 });
    expect(d.get(UP)).toEqual({ x: 0, y: -d.get(DOWN)!.y });
  });
  it('дробный шаг: камера — целая часть к нулю, дробь в остатке (вправо +0,6 и влево −0,6 — камера стоит)', () => {
    for (const [p, sub] of [[{ x: 799, y: 300 }, 0.6], [{ x: 0, y: 300 }, -0.6]] as const) { // число: край; 480 · 0,00125 = 0,6 пикс.
      place(web, MID); web.input({ kind: 'move', ...p });
      expect(run(web, 1, 1250)[0]).toEqual(MID); // число: такт 1,25 мс
      expect(smoothOf(web).sub.x).toBeCloseTo(sub, 6); // число: точность
      web.input({ kind: 'move', x: 400, y: 300 }); run(web, 60, 16667); // число: середина; затухание
    }
  });
  it('разгон с покоя: крошечный такт (0,1 мс) — скорость стрелки не обнулена порогом стопа (порог — только без цели)', () => {
    place(web, MID); key(web, RIGHT); run(web, 1, 100); // число: такт 0,1 мс
    expect(smoothOf(web).kv.x).toBeGreaterThan(0.5); // число: 588 · (1 − e^(−0,0012)) ≈ 0,7 < stopPxPerSec
    keyUp(web, RIGHT); run(web, 60, 16667); // число: затухание
  });
  it('смена вида при той же камере — тоже прыжок: остаток сброшен', () => {
    place(web, MID); run(web, 1, 0);
    const c = web.shell.prov!, sm = { ...c.input!.smooth!, sub: { x: 0.9, y: 0.9 }, at: c.view, viewId: VIEW_NEAR } as SmoothCam; // число: остаток
    const r = provSmoothFrame({ ...c, viewId: VIEW_MAP, input: { ...c.input!, smooth: sm } }, { x: 400, y: 300 }, 16667, ctxOf(web)); // число: середина; кадр 60 Гц
    expect(r.view).toEqual(c.view);
    zero(r.input!.smooth!.sub);
    expect(r.input!.smooth!.viewId).toBe(VIEW_MAP);
  });
  it('упор в границу: скорость края и скольжение по этой оси — в ноль', () => {
    place(web, { x: 0, y: 0 }); run(web, 1, 0); const min = view(web);
    const c = web.shell.prov!, sm = { sub: { x: 0, y: 0 }, kv: { x: 0, y: 0 }, mv: { x: -480, y: -480 }, glide: { x: -300, y: -300 }, at: min, viewId: c.viewId }; // число: скорость края, остаток скольжения
    const r = provSmoothFrame({ ...c, input: { ...c.input!, smooth: sm } }, { x: 400, y: 300 }, 16667, ctxOf(web)); // число: середина; кадр 60 Гц
    expect(r.view).toEqual(min);
    zero(r.input!.smooth!.mv); zero(r.input!.smooth!.glide);
  });
  it('карта (вид 2): скорости, скольжение и скорость Ctrl+Tab оригинала (input.mv) — в ноль, камера стоит', () => {
    place(web, MID); run(web, 1, 0);
    const c = web.shell.prov!, sm = { sub: { x: 0, y: 0 }, kv: { x: 100, y: 100 }, mv: { x: 200, y: 200 }, glide: { x: 50, y: 50 }, at: c.view, viewId: VIEW_MAP } as SmoothCam; // число: скорости и скольжение
    const r = provSmoothFrame({ ...c, viewId: VIEW_MAP, input: { ...c.input!, mv: { x: 20, y: 10 }, smooth: sm } }, { x: 799, y: 599 }, 16667, ctxOf(web)); // число: mv оригинала; угол; кадр 60 Гц
    expect(r.view).toEqual(c.view);
    zero(r.input!.mv); zero(r.input!.smooth!.kv); zero(r.input!.smooth!.mv); zero(r.input!.smooth!.glide);
  });
  it('стоп затухания — ниже 2 пикс./с: последняя ненулевая скорость стрелок и края < 2 / e^(−dt/τ)', () => {
    const lastNonZero = (get: () => number) => { let last = 0; for (let i = 0; i < 60; i++) { run(web, 1, 16667); const v = get(); if (v) last = v; } return Math.abs(last); }; // число: 1 с по 60 Гц
    place(web, MID); key(web, RIGHT); run(web, 30, 16667); keyUp(web, RIGHT); // число: ½ с
    expect(lastNonZero(() => smoothOf(web).kv.x)).toBeLessThan(2.5); // число: 2 / e^(−16667/83333) ≈ 2,44
    place(web, MID); web.input({ kind: 'move', x: 799, y: 300 }); run(web, 30, 16667); web.input({ kind: 'move', x: 400, y: 300 }); // число: правый край ½ с; середина
    expect(lastNonZero(() => smoothOf(web).mv.x)).toBeLessThan(2.5); // число: то же
  });
  it('порядок такта: камера — до кадра провинции (указатель под курсором — по камере этого такта, как у оригинала после прокрутки)', () => {
    place(web, ENTRY); run(web, 1, 0); web.tick(0);
    const step = Math.trunc(588 * SCROLL.maxDtUs / 1e6); // число: установившаяся скорость стрелки × предел dt (такт длиннее предела)
    const kindAt = (p: Pt, dx: number) => hitOf(web).provPointer!({ ...web.shell, pointer: p, prov: { ...web.shell.prov!, view: { x: ENTRY.x + dx, y: ENTRY.y } } });
    let p: Pt | undefined;
    for (let y = 80; y < 560 && !p; y += 6) for (let x = 40; x < 600 && !p; x += 6) { // число: точки окна карты
      const a = kindAt({ x, y }, 0), b = kindAt({ x, y }, step);
      if (a && b && a !== b) p = { x, y };
    }
    expect(p, 'нет точки, где указатель меняется от сдвига камеры').toBeDefined();
    const want = kindAt(p!, step);
    web.input({ kind: 'move', ...p! }); web.tick(0);
    const c = web.shell.prov!;
    web.shell = { ...web.shell, provPointer: kindAt(p!, 0)!, prov: { ...c, input: { ...c.input!, arrows: [false, true, false, false], smooth: { ...c.input!.smooth!, kv: { x: 588, y: 0 }, at: c.view, viewId: c.viewId } } } }; // число: скорость стрелки
    web.tick(PROVINCE_FRAME_US); // кадр провинции в этом такте (due)
    expect(view(web).x - ENTRY.x).toBe(step);
    expect(web.shell.provPointer).toBe(want);
    web.shell = { ...web.shell, prov: { ...web.shell.prov!, input: { ...web.shell.prov!.input!, arrows: [false, false, false, false] } } };
    run(web, 60, 16667); // число: затухание
  });
  it('длинный кадр (100 и 250 мс) — как кадр ровно maxDtUs: затухание стрелок и края, разгон с покоя, скольжение (камера, остаток, скорости)', () => {
    place(web, MID); run(web, 1, 0);
    const c = web.shell.prov!;
    const cases: [string, Partial<SmoothCam>, boolean[], Pt][] = [
      ['затухание стрелок', { kv: { x: 588, y: -372 } }, [false, false, false, false], { x: 400, y: 300 }], // число: установившиеся скорости; середина
      ['затухание края', { mv: { x: -480, y: 480 } }, [false, false, false, false], { x: 400, y: 300 }], // число: скорость края; середина
      ['разгон с покоя', {}, [true, true, false, false], { x: 400, y: 300 }], // вверх и вправо
      ['скольжение Ctrl+Tab', { glide: { x: 300, y: -200 } }, [false, false, false, false], { x: 400, y: 300 }], // число: остаток пути
    ];
    for (const [name, part, arrows, ptr] of cases) {
      const sm = { sub: { x: 0.25, y: -0.25 }, kv: { x: 0, y: 0 }, mv: { x: 0, y: 0 }, glide: { x: 0, y: 0 }, ...part, at: c.view, viewId: c.viewId } as SmoothCam; // число: дробный остаток
      const at = (dt: number) => { const r = provSmoothFrame({ ...c, input: { ...c.input!, arrows: arrows as [boolean, boolean, boolean, boolean], smooth: sm } }, ptr, dt, ctxOf(web)); return { view: r.view, smooth: r.input!.smooth }; };
      const ref = at(SCROLL.maxDtUs);
      expect(ref.view, name).not.toEqual(c.view); // кадр сдвигает камеру
      for (const dt of [100_000, 250_000]) expect(at(dt), `${name}, ${dt} мкс`).toEqual(ref); // число: кадры 100 и 250 мс (main.ts пропускает до 250)
    }
  });
  it('через сессию: такт 100 мс на затухании (после стрелки и после края) — камера и плавное состояние как при такте maxDtUs', () => {
    for (const go of [() => key(web, RIGHT), () => web.input({ kind: 'move', x: 799, y: 300 })]) { // число: правый край
      place(web, MID); go(); for (let i = 0; i < 30; i++) web.tick(16667); // число: ½ с по 60 Гц
      keyUp(web, RIGHT); web.input({ kind: 'move', x: 400, y: 300 }); web.tick(0); // число: середина
      const s0 = web.shell;
      web.tick(100_000); const a = { view: view(web), smooth: smoothOf(web) }; // число: кадр 100 мс
      web.shell = s0; web.tick(SCROLL.maxDtUs); const b = { view: view(web), smooth: smoothOf(web) };
      expect(a).toEqual(b);
      run(web, 60, 16667); // число: затухание
    }
  });
  it('отрицательный dt — как 0: камера и скорость стоят', () => {
    place(web, MID); run(web, 1, 0);
    const c = web.shell.prov!, sm = { ...c.input!.smooth!, kv: { x: 588, y: 0 } }; // число: установившаяся скорость стрелки
    const r = provSmoothFrame({ ...c, input: { ...c.input!, arrows: [false, true, false, false], smooth: sm } }, { x: 400, y: 300 }, -16667, ctxOf(web)); // число: середина; −кадр 60 Гц
    expect(r.view).toEqual(MID);
    expect(r.input!.smooth!.kv).toEqual({ x: 588, y: 0 }); // число: то же
  });
});

/** Кнопка или клавиша в сессии: ввод и такт 0 (кадр оболочки без кадра провинции). */
const clickAt = (app: AppSession, p: Pt) => { app.input({ kind: 'move', ...p }); app.tick(0); app.input({ kind: 'down', ...p, button: 0, qualifier: 0 }); app.tick(0); app.input({ kind: 'up', ...p, button: 0, qualifier: 0 }); app.tick(0); };
const ESC = 1, TEAM = 0x1f; // число: eKeyCode Escape, t (TEAM_KEY)

describe('плавная камера через сессию: каждый вид и каждое окно (этап 52, кр. 7 — заход 3: H3, S74, P1, P4, W5)', () => {
  /** Ожидаемый путь — одна плавная камера (shellCameraFrame) от того же состояния; сессия (кадры провинции идут) — тот же. */
  const sameAsSmoothOnly = (n: number) => {
    let s = web.shell; const want: Pt[] = [], got: Pt[] = [];
    for (let i = 0; i < n; i++) { s = shellCameraFrame(s, 16667, hitOf(web)); want.push({ ...s.prov!.view }); } // число: кадр 60 Гц
    for (let i = 0; i < n; i++) { web.tick(16667); got.push(view(web)); } // число: то же
    expect(got).toEqual(want);
    return got;
  };
  it('ближний и дальний вид: путь камеры в сессии — только плавный (кадр провинции не добавляет классический шаг), стрелка и край', () => {
    for (const vid of [VIEW_NEAR, VIEW_FAR] as const) {
      web.shell = { ...web.shell, prov: setView(web.shell.prov!, vid, ctxOf(web)) };
      place(web, { x: -9999, y: -9999 }); run(web, 1, 0); const lo = view(web); // число: за границей — граница вида
      place(web, lo); key(web, RIGHT);
      const a = sameAsSmoothOnly(12); // число: 0,2 с — два-три кадра провинции
      expect(a.at(-1)!.x - lo.x, `вид ${vid}`).toBeGreaterThan(20); // число: пикс. — едет
      keyUp(web, RIGHT); run(web, 60, 16667); // число: затухание
      place(web, lo); web.input({ kind: 'move', x: 799, y: 300 }); // число: правый край
      sameAsSmoothOnly(12); // число: то же
      web.input({ kind: 'move', x: 400, y: 300 }); run(web, 60, 16667); // число: середина; затухание
    }
    web.shell = { ...web.shell, prov: setView(web.shell.prov!, VIEW_NEAR, ctxOf(web)) };
  });
  it('карта (вид 2) через сессию: стрелка и край — камера стоит, классические скорости (input.kv / mv) не копятся', () => {
    place(web, MID); web.shell = { ...web.shell, prov: setView(web.shell.prov!, VIEW_MAP, ctxOf(web)) }; const v0 = view(web);
    key(web, RIGHT); web.input({ kind: 'move', x: 799, y: 599 }); // число: угол
    for (let i = 0; i < 12; i++) { web.tick(16667); expect(view(web)).toEqual(v0); } // число: 0,2 с
    zero(web.shell.prov!.input!.kv); zero(web.shell.prov!.input!.mv);
    keyUp(web, RIGHT); web.input({ kind: 'move', x: 400, y: 300 }); // число: середина
    web.shell = { ...web.shell, prov: setView(web.shell.prov!, VIEW_NEAR, ctxOf(web)) };
  });
  it('окно Settings, окно построений, окно итогов боя — через сессию: зажатая стрелка и курсор у края, камера стоит', () => {
    const hold = (open: () => void, close: () => void) => {
      place(web, MID); web.tick(0); key(web, RIGHT); open(); web.input({ kind: 'move', x: 799, y: 300 }); // число: правый край
      for (let i = 0; i < 12; i++) { web.tick(16667); expect(view(web)).toEqual(MID); } // число: 0,2 с
      close(); keyUp(web, RIGHT); web.input({ kind: 'move', x: 400, y: 300 }); web.tick(0); // число: середина
    };
    const btn = web.lay.provinceBar!.find(r => r.id === 'prov-sound')!.rect;
    hold(() => { clickAt(web, { x: btn.x + (btn.w >> 1), y: btn.y + (btn.h >> 1) }); expect(web.shell.windows?.settings).toBeTruthy(); },
      () => { key(web, ESC); web.tick(0); expect(web.shell.windows?.settings ?? null).toBeNull(); });
    hold(() => { key(web, TEAM); web.tick(0); expect(web.shell.team).toBeTruthy(); }, () => { web.shell = { ...web.shell, team: undefined }; });
    hold(() => { web.shell = { ...web.shell, windows: { battleStat: { victory: true } as never } }; }, () => { web.shell = { ...web.shell, windows: undefined }; });
  });
  it('окно выхода из провинции (не Settings, не окно построений): курсор у края — камера едет, как классическая прокрутка (этап 53, заход 2)', () => {
    for (const app of [classic, web]) {
      place(app, MID); app.tick(0);
      app.shell = { ...app.shell, windows: { provExit: { confirm: null, emulateOff: true } as never } };
      app.input({ kind: 'move', x: 799, y: 300 }); // число: правый край
      for (let i = 0; i < 12; i++) app.tick(16667); // число: 0,2 с
      expect(view(app).x, app === web ? 'веб' : 'классика').toBeGreaterThan(MID.x);
      app.shell = { ...app.shell, windows: undefined };
      app.input({ kind: 'move', x: 400, y: 300 }); for (let i = 0; i < 60; i++) app.tick(16667); // число: середина; затухание
    }
  });
  it('вход в провинцию командой ядра в такте (как «Load → провинция»): курсор у края и зажатая стрелка — камера на первом такте не прыгает', async () => {
    const r = await province('web'); key(r, ESC); for (let i = 0; i < 5; i++) { r.tick(16667); await r.settled(); } // число: такты до Realm
    expect(r.shell.screen).toBe('realm');
    const bytes = saveGame(r.game!.state); // партия на карте Realm
    const enter = async (edge: boolean) => {
      const app = await province('web');
      if (edge) { app.input({ kind: 'move', x: 799, y: 599 }); key(app, RIGHT); key(app, DOWN); } // число: угол
      app.startGame(bytes); app.game!.runner.send({ type: 'enterProvince', province: 25 }); app.tick(0); // число: провинция 25
      expect(app.game!.state.screen.kind).toBe('province');
      return view(app);
    };
    expect(await enter(true)).toEqual(await enter(false));
  }, 120_000);
  it('рядом с краем — не край: столбцы 1 и 798, строки 1 и 598 — камера стоит', () => {
    for (const p of [{ x: 1, y: 300 }, { x: 798, y: 300 }, { x: 400, y: 1 }, { x: 400, y: 598 }]) { // число: соседи столбцов 0 / 799 и строк 0 / 599
      place(web, MID); web.input({ kind: 'move', ...p });
      for (const v of run(web, 10, 16667)) expect(v, JSON.stringify(p)).toEqual(MID); // число: кадры 60 Гц
      zero(smoothOf(web).mv);
    }
    web.input({ kind: 'move', x: 400, y: 300 }); // число: середина
  });
  it('упор по одной оси не трогает другую: путь по другой оси (дробный остаток, скорость стрелки, скорость края) — как без упора', () => {
    place(web, { x: -9999, y: -9999 }); run(web, 1, 0); const lo = view(web); // число: за границей — граница вида
    const path = (start: Pt, keys: number[], ptr: Pt, axis: 'x' | 'y') => {
      place(web, start); web.input({ kind: 'move', ...ptr }); for (const k of keys) key(web, k);
      const p = run(web, 40, 16667).map(v => v[axis]); // число: кадры 60 Гц
      for (const k of keys) keyUp(web, k); web.input({ kind: 'move', x: 400, y: 300 }); // число: середина
      return [...p, ...run(web, 60, 16667).map(v => v[axis])]; // число: затухание — тоже по другой оси, как без упора
    };
    const mid = { x: 400, y: 300 }; // число: середина экрана
    expect(path({ x: lo.x, y: MID.y }, [LEFT, DOWN], mid, 'y')).toEqual(path(MID, [DOWN], mid, 'y')); // упор по x (стрелка влево)
    expect(path({ x: MID.x, y: lo.y }, [UP, RIGHT], mid, 'x')).toEqual(path(MID, [RIGHT], mid, 'x')); // упор по y (стрелка вверх)
    expect(path({ x: lo.x, y: MID.y }, [], { x: 0, y: 599 }, 'y')).toEqual(path(MID, [], { x: 400, y: 599 }, 'y')); // число: левый нижний угол — упор по x краем
    expect(path({ x: MID.x, y: lo.y }, [], { x: 799, y: 0 }, 'x')).toEqual(path(MID, [], { x: 799, y: 300 }, 'x')); // число: правый верхний угол — упор по y краем
    // скольжение: упор по x гасит только x
    run(web, 1, 0); place(web, { x: lo.x, y: MID.y }); run(web, 1, 0);
    const c = web.shell.prov!, sm = { sub: { x: 0, y: 0 }, kv: { x: 0, y: 0 }, mv: { x: 0, y: 0 }, glide: { x: -300, y: 300 }, at: c.view, viewId: c.viewId } as SmoothCam; // число: остаток скольжения
    const r = provSmoothFrame({ ...c, input: { ...c.input!, smooth: sm } }, { x: 400, y: 300 }, 16667, ctxOf(web)); // число: середина; кадр 60 Гц
    zero({ x: r.input!.smooth!.glide.x, y: 0 }); expect(r.input!.smooth!.glide.y).toBeGreaterThan(200); expect(r.view.y).toBeGreaterThan(MID.y); // число: 300 · e^(−0,2) ≈ 246
  });
  it('пороги остановки — точные: 2 пикс./с у скоростей стрелок и края, 0,5 пикс. у скольжения (на пороге — ещё едет, ниже — стоп)', () => {
    place(web, MID); run(web, 1, 0);
    const c = web.shell.prov!;
    const at = (kv: number, mv: number, g: number) => provSmoothFrame({ ...c, input: { ...c.input!, smooth: { sub: { x: 0, y: 0 }, kv: { x: kv, y: 0 }, mv: { x: 0, y: mv }, glide: { x: 0, y: g }, at: c.view, viewId: c.viewId } } }, { x: 400, y: 300 }, 0, ctxOf(web)).input!.smooth!; // число: середина; dt 0 — скорости не меняются
    const on = at(2, 2, 0.5); // число: ровно пороги (web-mode.ts stopPxPerSec, stopGlidePx)
    expect([on.kv.x, on.mv.y, on.glide.y]).toEqual([2, 2, 0.5]); // число: то же
    const below = at(1.999, 1.999, 0.499); // число: чуть ниже порогов
    expect([below.kv.x, below.mv.y, below.glide.y].map(Math.abs)).toEqual([0, 0, 0]);
    const above = at(-2, -2, -0.5); // число: пороги с другим знаком
    expect([above.kv.x, above.mv.y, above.glide.y]).toEqual([-2, -2, -0.5]); // число: то же
  });
});

describe('классический режим: прокрутка — прежняя (раз в кадр провинции, provScrollFrame)', () => {
  it('стрелка: камера стоит между кадрами провинции, шаг 25, 37, 43, 46, 48, 49…; плавной камеры нет', () => {
    place(classic, MID); key(classic, RIGHT);
    const xs: number[] = [];
    let f = classic.game!.state.screen.kind === 'province' ? classic.game!.state.screen.frames : 0, prev = view(classic).x, between = 0;
    for (let i = 0; i < 60; i++) { // число: 1 с по 60 Гц
      classic.tick(16667); // число: кадр 60 Гц
      const sc = classic.game!.state.screen, fr = sc.kind === 'province' ? sc.frames : f, x = view(classic).x;
      if (fr !== f) { xs.push(x - prev); prev = x; f = fr; } else if (x !== prev) between++;
    }
    keyUp(classic, RIGHT); for (let i = 0; i < 30; i++) classic.tick(16667); // число: затухание
    expect(between).toBe(0);
    expect(xs.slice(0, 7)).toEqual([25, 37, 43, 46, 48, 49, 49]); // число: шаги оригинала (research.md п. 1)
    expect(classic.shell.prov!.input!.smooth).toBeUndefined();
  });
  it('веб-режим через сессию: камера двигается между кадрами провинции', () => {
    place(web, MID); key(web, RIGHT);
    let moved = 0, f = -1;
    for (let i = 0; i < 60; i++) { // число: 1 с по 60 Гц
      const x0 = view(web).x; web.tick(16667); // число: кадр 60 Гц
      const sc = web.game!.state.screen, fr = sc.kind === 'province' ? sc.frames : -1;
      if (fr === f && view(web).x !== x0) moved++;
      f = fr;
    }
    keyUp(web, RIGHT); for (let i = 0; i < 30; i++) web.tick(16667); // число: затухание
    expect(moved).toBeGreaterThan(30); // число: большинство кадров без кадра провинции
  });
  it('веб-режим через сессию (партия идёт): скорость стрелки — 588 пикс./с, классическая прокрутка не добавляется', () => {
    place(web, MID); key(web, RIGHT);
    for (let i = 0; i < 30; i++) web.tick(16667); // число: разгон ½ с
    const a = view(web).x;
    for (let i = 0; i < 60; i++) web.tick(16667); // число: 1 с
    const d = view(web).x - a;
    keyUp(web, RIGHT); for (let i = 0; i < 60; i++) web.tick(16667); // число: затухание
    expect(d).toBeGreaterThan(588 * 0.99); expect(d).toBeLessThan(588 * 1.01); // число: ±1 %
  });
  it('версия кадра: дробный остаток и скорости (smooth) не в ключе — между кадрами провинции версия растёт только со сдвигом камеры', () => {
    place(web, MID); web.tick(0); key(web, RIGHT);
    for (let i = 0; i < 30; i++) web.tick(16667); // число: разгон
    keyUp(web, RIGHT);
    let v = web.frameVersion(), bad = 0, f = web.game!.state.screen.kind === 'province' ? web.game!.state.screen.frames : -1;
    for (let i = 0; i < 120; i++) { // число: затухание и покой 2 с
      const x0 = view(web).x; web.tick(4000); // число: короткий такт (250 Гц) — остаток меняется, камера не каждый раз
      const sc = web.game!.state.screen, fr = sc.kind === 'province' ? sc.frames : -1, nv = web.frameVersion();
      if (nv !== v && fr === f && view(web).x === x0) bad++;
      v = nv; f = fr;
    }
    expect(bad).toBe(0);
  });
  it('версия кадра (этап 19): в веб-режиме растёт каждый кадр, пока камера едет; в покое стоит', () => {
    place(web, MID); web.tick(0); key(web, RIGHT);
    for (let i = 0; i < 20; i++) web.tick(16667); // число: разгон
    let bumps = 0, v = web.frameVersion();
    for (let i = 0; i < 30; i++) { web.tick(16667); const nv = web.frameVersion(); if (nv !== v) bumps++; v = nv; } // число: ½ с
    expect(bumps).toBe(30); // число: каждый кадр
    keyUp(web, RIGHT); for (let i = 0; i < 60; i++) web.tick(16667); // число: затухание
  });
});
