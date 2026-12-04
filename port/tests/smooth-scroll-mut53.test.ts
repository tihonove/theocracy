// Этап 53, кр. 11 (остаток этапа 52): тесты на мутации правок этапа 52, которые прежние тесты не ловили
// (stages/53-wide-screen/src/mutate52.py, out/mutations-52.md). Плавная камера веб-режима — provSmoothFrame (src/app/province-input.ts),
// числа — src/app/web-mode.ts.
import { beforeAll, describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { provSmoothFrame, type ProvinceCtx, type SmoothCam } from '../src/app/province-input.ts';
import { shellCameraFrame, shellProvinceFrame, type ShellHit } from '../src/app/shell.ts';
import { SCROLL } from '../src/app/web-mode.ts';
import { loadGame } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { createFrame, Resources } from '../src/view/index.ts';
import { cellAt, cellIndex, cellTopLeft, FAR, inGrid, NEAR, paintBuildings, paintPeople, paintPeopleFar, paintProvince, paintTerrain, paintTerrainCached, sceneMap, screenFiles, screenFromState, screenVisibility, waterTables,
  type ProvinceMap, type ProvinceScreen, type Visibility } from '../src/view/province/index.ts';
import { gameFile } from './lib/data.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';

const files = diskFiles();
const ENTER = 0x48, UP = 0x32, RIGHT = 0x33, DOWN = 0x34, LEFT = 0x35; // число: eKeyCode
type Pt = { x: number; y: number };
type Arrows = [boolean, boolean, boolean, boolean];
const DT = 16667; // число: кадр 60 Гц, мкс
const MID: Pt = { x: 1800, y: 1100 }; // число: камера ближнего вида провинции 25 далеко от границ
const CENTER: Pt = { x: 400, y: 300 }; // число: середина экрана

let web: AppSession;
const hitOf = (app: AppSession): ShellHit => (app as unknown as { hit(): ShellHit }).hit();
const ctxOf = (app: AppSession): ProvinceCtx => hitOf(app).province!()!;
const view = (): Pt => ({ ...web.shell.prov!.view });
const smoothOf = () => web.shell.prov!.input!.smooth!;
const place = (v: Pt) => { web.shell = { ...web.shell, prov: { ...web.shell.prov!, view: v, input: { ...web.shell.prov!.input!, smooth: undefined } } }; };
const key = (code: number) => web.input({ kind: 'key', code, qualifier: 0 });
const keyUp = (code: number) => web.input({ kind: 'keyup', code });
const run = (n: number, dt = DT): Pt[] => { const out: Pt[] = []; for (let i = 0; i < n; i++) { web.shell = shellCameraFrame(web.shell, dt, hitOf(web)); out.push(view()); } return out; };
const zero = (p: Pt) => { expect(Math.abs(p.x)).toBe(0); expect(Math.abs(p.y)).toBe(0); };
/** Один шаг provSmoothFrame от заданного плавного состояния (камера — MID, если не сказано иное). */
const step = (part: Partial<SmoothCam>, arrows: Arrows, ptr: Pt, dt: number, v: Pt = MID, at: Pt = v) => {
  const c = web.shell.prov!;
  const sm = { sub: { x: 0, y: 0 }, kv: { x: 0, y: 0 }, mv: { x: 0, y: 0 }, glide: { x: 0, y: 0 }, at, viewId: c.viewId, ...part } as SmoothCam;
  const r = provSmoothFrame({ ...c, view: v, input: { ...c.input!, arrows, smooth: sm } }, ptr, dt, ctxOf(web));
  return { view: r.view, smooth: r.input!.smooth! };
};
const NONE: Arrows = [false, false, false, false];

beforeAll(async () => {
  web = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode: 'web' });
  const b = web.lay.menu.buttons.find(x => x.id === 'single')!.rect, p = { x: b.x + (b.w >> 1), y: b.y + (b.h >> 1) };
  web.input({ kind: 'move', ...p }); web.tick(0); web.input({ kind: 'down', ...p, button: 0, qualifier: 0 }); web.tick(0); web.input({ kind: 'up', ...p, button: 0, qualifier: 0 }); web.tick(0);
  key(ENTER); web.tick(0); await web.settled(); web.tick(0);
  if (!web.shell.prov) throw new Error('нет провинции');
  web.input({ kind: 'move', ...CENTER });
}, 120_000);

describe('плавная камера: остаток мутаций этапа 52 (этап 53, кр. 11)', () => {
  it('числа веб-режима — как в настройках (web-mode.ts, out/differences.md этапа 52)', () => {
    expect(SCROLL).toEqual({ refSpeed: 80, arrowsPxPerSec: { x: 588, y: 372 }, edgePxPerSec: 480, tauUs: SCROLL.tauUs, maxDtUs: 33334, stopPxPerSec: 2, stopGlidePx: 0.5 }); // число: web-mode.ts
  });

  it('край и стрелка по одной оси — пути складываются (порог шага maxStepPx — стрелки + край), скорость стрелки остаётся', () => {
    const r = step({ kv: { x: 588, y: -372 } }, [true, true, false, false], { x: 799, y: 0 }, DT); // число: установившиеся скорости; правый верхний угол
    const k = DT / 1e6;
    expect(r.view).toEqual({ x: MID.x + Math.trunc((588 + 480) * k), y: MID.y - Math.trunc((372 + 480) * k) }); // число: 17,8 → 17 и −14,2 → −14
    expect(r.smooth.kv).toEqual({ x: 588, y: -372 }); // число: цель достигнута — та же
    expect(r.smooth.mv).toEqual({ x: 480, y: -480 }); // число: скорость края
  });
  it('целая часть пути к нулю — и для отрицательного пути ровно −1 (−0,6 остатка − 0,4 скольжения): камера −1, остаток 0', () => {
    for (const s of [1, -1]) { // число: знак
      const r = step({ sub: { x: 0.6 * s, y: 0.6 * s }, glide: { x: 0.4 * s, y: 0.4 * s } }, NONE, CENTER, 0); // число: остаток + скольжение ниже порога = ±1; dt 0
      expect(r.view, `знак ${s}`).toEqual({ x: MID.x + s, y: MID.y + s });
      zero(r.smooth.sub); zero(r.smooth.glide);
    }
  });
  it('упор в большую границу (вправо / вниз): стоит, скорость, остаток и скольжение по оси — в ноль; назад едет как с места', () => {
    place({ x: 99999, y: 99999 }); run(1, 0); const hi = view(); // число: за границей — граница вида
    expect(hi.x).toBeLessThan(99999);
    key(RIGHT); key(DOWN); web.input({ kind: 'move', x: 799, y: 599 }); // число: правый нижний угол
    for (const v of run(30)) expect(v).toEqual(hi); // число: ½ с
    const sm = smoothOf();
    zero(sm.sub); zero(sm.kv); zero(sm.mv); zero(sm.glide);
    keyUp(RIGHT); keyUp(DOWN); web.input({ kind: 'move', ...CENTER });
    const r = step({ glide: { x: 300, y: 300 } }, NONE, CENTER, DT, hi); // число: скольжение за границу
    expect(r.view).toEqual(hi); zero(r.smooth.glide); zero(r.smooth.sub);
    key(LEFT); key(UP); const back = run(20); keyUp(LEFT); keyUp(UP); // число: ⅓ с
    place(hi); key(LEFT); key(UP); const fresh = run(20); keyUp(LEFT); keyUp(UP); // то же с места
    expect(back).toEqual(fresh);
    expect(back.at(-1)!.x).toBeLessThan(hi.x);
    run(60); // число: затухание
  });
  it('прыжок (камеру переставили) сбрасывает остаток и скольжение, но не скорости: стрелки и край затухают дальше от новой камеры', () => {
    const at = { x: MID.x - 500, y: MID.y - 500 }; // число: камера до прыжка
    const r = step({ kv: { x: 588, y: 0 }, mv: { x: 0, y: 480 }, sub: { x: 0.9, y: 0.9 }, glide: { x: 100, y: 100 } }, NONE, CENTER, DT, MID, at); // число: скорости, остаток, скольжение
    const ref = step({ kv: { x: 588, y: 0 }, mv: { x: 0, y: 480 } }, NONE, CENTER, DT); // число: то же без остатка и скольжения
    expect(r).toEqual(ref);
    expect(r.view.x).toBeGreaterThan(MID.x + 5); expect(r.view.y).toBeGreaterThan(MID.y + 5); // число: путь затухания за кадр ≈ 8,9 и 7,3
  });

  it('обе стрелки одной оси (← и →, ↑ и ↓) — цель 0: камера стоит, скорость не растёт (как у оригинала: +a − a)', () => {
    for (const arrows of [[false, true, false, true], [true, false, true, false]] as Arrows[]) {
      const r = step({}, arrows, CENTER, DT);
      expect(r.view, JSON.stringify(arrows)).toEqual(MID);
      zero(r.smooth.kv);
    }
  });
  it('стоп — в том же такте, где скорость (остаток) упала ниже порога: 2,2 пикс./с · e^(−dt/τ) ≈ 1,8 → 0; скольжение 0,55 → 0,45 → 0', () => {
    const r = step({ kv: { x: 2.2, y: 0 }, mv: { x: 0, y: -2.2 }, glide: { x: 0.55, y: 0 } }, NONE, CENTER, DT); // число: чуть выше порогов
    expect(Math.abs(r.smooth.kv.x)).toBe(0); expect(Math.abs(r.smooth.mv.y)).toBe(0); expect(Math.abs(r.smooth.glide.x)).toBe(0);
  });
  it('кадр провинции оболочки: без флага — классический (прокрутка), с флагом веб — без прокрутки, но выделение умерших чистится', () => {
    place(MID); run(1, 0);
    const c = web.shell.prov!, s = { ...web.shell, prov: { ...c, input: { ...c.input!, arrows: [false, true, false, false] as Arrows } } };
    const def = shellProvinceFrame(s, 1, hitOf(web)), cl = shellProvinceFrame(s, 1, hitOf(web), false);
    expect(def).toEqual(cl);
    expect(def.prov!.view.x).toBeGreaterThan(MID.x);
    const dead = 0x7fff; // число: номер человека, которого в провинции нет
    const sel = { ...s, prov: { ...s.prov, selectedMen: [dead], selSlots: [dead] } };
    for (const smooth of [false, true]) {
      const r = shellProvinceFrame(sel, 1, hitOf(web), smooth);
      expect(r.prov!.selectedMen, `smooth ${smooth}`).toEqual([]);
      if (smooth) expect(r.prov!.view).toEqual(MID);
    }
  });
});

// Кэш земли (src/view/province/terrain-cache.ts): «кэш == paintTerrain с нуля» на случаях, которых нет в tests/terrain-cache.test.ts.
describe('кэш земли: остаток мутаций этапа 52 (этап 53, кр. 11)', () => {
  type Win = { x: number; y: number; w: number; h: number };
  type Call = { view: Pt; win?: Win; far?: boolean; dark?: boolean; vis?: Visibility; water?: { tables: ReturnType<typeof waterTables>; step: number } };
  const WIN: Win = { x: 0, y: 30, w: 800, h: 546 }; // число: окно карты без панели
  let res: Resources, map: ProvinceMap, vis: Visibility, tables: ReturnType<typeof waterTables>, entry: Pt, s25: ProvinceScreen;
  beforeAll(async () => {
    res = new Resources(files);
    s25 = screenFromState(loadGame(gameFile('data/campaign/init.dat')), 25); // число: провинция 25
    await res.load(screenFiles(s25.province));
    map = sceneMap(res, s25.province); vis = screenVisibility(res, s25)!; tables = waterTables(res); entry = s25.view;
  });
  /** Вызовы подряд в два кадра с одним шумом: paintTerrain и paintTerrainCached — после каждого кадры равны. */
  const same = (calls: Call[]) => {
    const a = createFrame(), b = createFrame();
    for (let i = 0; i < a.px.length; i++) a.px[i] = b.px[i] = (i * 2654435761) >>> 16; // число: шум (Кнут)
    for (const [n, c] of calls.entries()) {
      const sc = c.far ? FAR : NEAR, win = c.win ?? WIN;
      paintTerrain(a, res, map, c.view, win, sc, c.dark, c.vis, c.water);
      paintTerrainCached(b, res, map, c.view, win, sc, c.dark, c.vis, c.water);
      let i = 0; while (i < a.px.length && a.px[i] === b.px[i]) i++;
      expect(i, `вызов ${n}: первый другой пиксель (${i % 800}, ${Math.floor(i / 800)})`).toBe(a.px.length);
    }
  };
  it('первый кадр буфера — «тёмная» земля; затем светлая и снова тёмная', () => {
    same([{ view: entry, vis, dark: true }, { view: entry, vis }, { view: { x: entry.x + 5, y: entry.y + 3 }, vis, dark: true }]); // число: сдвиг камеры
  });
  it('сверка вида клеток — до последнего столбца и последней строки окна: туман весь ↔ свет весь при каждом сдвиге камеры на 0…cw пикс.', () => {
    const fog: Visibility = { ...vis, count: vis.count.map(() => 0), sides: vis.sides.map(() => 0) }; // все клетки в тумане
    const lit: Visibility = { ...vis, count: vis.count.map(() => 1), sides: vis.sides.map(() => 0) }; // все видимы
    for (const far of [false, true]) {
      const sc = far ? FAR : NEAR, base = far ? { x: 300, y: 200 } : entry; // число: камера дальнего вида внутри карты
      for (let k = 0; k <= sc.cw; k++) { const v = { x: base.x + k, y: base.y + (k % (sc.ch + 1)) }; same([{ view: v, far, vis: fog }, { view: v, far, vis: lit }, { view: v, far, vis: fog }]); }
    }
  });
  it('сцена провинции (paintProvince): земля — с туманом и масштабом вида, те же пиксели, что paintTerrain + постройки + люди', () => {
    for (const far of [false, true]) {
      const sc = far ? FAR : NEAR, v = far ? { x: 300, y: 200 } : entry; // число: камера дальнего вида внутри карты
      const a = createFrame(), b = createFrame();
      paintProvince(a, res, { province: s25.province, view: v, win: WIN, scale: sc, vis });
      paintTerrain(b, res, map, v, WIN, sc, false, vis);
      paintBuildings(b, res, s25.province.buildings, v, WIN, sc, false, vis.litBuilding);
      if (far) paintPeopleFar(b, s25.province, v, WIN); else paintPeople(b, res, s25.province, v, WIN);
      expect(Buffer.from(a.px.buffer).equals(Buffer.from(b.px.buffer)), far ? 'дальний' : 'ближний').toBe(true);
    }
  });
  it('сверка вида клеток: сменилась одна клетка, задевающая окно только последним столбцом / последней строкой', () => {
    const shot = (v: Pt, sc: typeof NEAR, x: Visibility) => { const f = createFrame(); paintTerrain(f, res, map, v, WIN, sc, false, x); return Buffer.from(f.px.buffer); };
    let found = 0;
    for (const far of [false, true]) for (const lastCol of [true, false]) {
      const sc = far ? FAR : NEAR, c0 = cellAt(far ? 700 : entry.x + 400, far ? 500 : entry.y + 300, sc.cw, sc.ch); // число: точка внутри карты
      search: for (let dy = 0; dy < 12; dy++) for (let dx = 0; dx < 12; dx++) { // число: клетки около точки
        const cx = c0.x + dx, cy = c0.y + dy;
        if (!inGrid(map.grid, cx, cy)) continue;
        const i = cellIndex(map.grid, cx, cy), tl = cellTopLeft(cx, cy, sc.cw, sc.ch);
        const v = lastCol ? { x: tl.x - (WIN.w - 1), y: tl.y - 200 } : { x: tl.x - 300, y: tl.y - (WIN.h - 1) }; // число: клетка — с последнего столбца / строки окна; середина по другой оси
        const a: Visibility = { ...vis, count: vis.count.map((n, k) => (k === i ? 0 : n)), sides: vis.sides.map((n, k) => (k === i ? 0 : n)) };
        const b: Visibility = { ...a, count: a.count.map((n, k) => (k === i ? 1 : n)) };
        if (shot(v, sc, a).equals(shot(v, sc, b))) continue; // клетка в окне не видна — ищем дальше
        same([{ view: v, far, vis: a }, { view: v, far, vis: b }, { view: v, far, vis: a }]);
        found++; break search;
      }
    }
    expect(found).toBe(4); // число: ближний / дальний × столбец / строка
  });
});
