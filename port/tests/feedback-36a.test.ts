// Этап 36, кусок А — замечание человека 15 («не всегда кликается строящееся здание — оно не становится выбранным в боковом
// меню»). Разбор — stages/36-feedback-6/out/feedback.md. Вся цепочка — в node тем же кодом страницы игры (AppSession, ввод —
// события мыши и клавиш; время не идёт: tick(0)), ход и точки — как у эталона (stages/36-feedback-6/src/oracle_bld.py,
// запись out/records/oracle-bld.json):
//   у оригинала щелчок левой (FUN_081e0510, событие 1): свой человек под курсором — выделить; иначе постройка, чей след
//   (маска +0x5c, FUN_081b4770) занимает клетку карты под точкой (FUN_0813bde0) — своя: FUN_080bb1c0 (+0x40e74), снять людей,
//   сообщение 0x2a боковой панели (панель людей/постройки → панель постройки) — при КАЖДОМ щелчке; не своя / нет — снять
//   людей, выбор постройки остаётся. Постройка поставлена (0x2c) — сетка построек → панель людей 📖.
//   Порт до этапа: (1) после постановки оставалась сетка построек — щелчок по новой стройке не показывал её панель;
//   (2) повторный щелчок по уже выбранной постройке (после щелчка по человеку) не возвращал её панель; (3) ближний вид —
//   попадание по непрозрачному пикселю картинки стадии (а картинка только что поставленной стройки ещё грузится — мимо);
//   (4) щелчок мимо снимал выбор постройки.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AppSession } from '../src/app/session.ts';
import { nearClickCell, provInputIdle, provMouseDown, provMouseUpHit, type ProvCamLike, type ProvinceCtx } from '../src/app/province-input.ts';
import { buildingAtMapCell, ordersAt, selectedOwn, type OrderCtx } from '../src/app/combat-orders.ts';
import { BUILDING_TYPES, type Province } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { Resources } from '../src/view/index.ts';
import { sideBuilding, sidePlaced } from '../src/view/panels/index.ts';
import { buildingAt, buildingFile, buildingRect, cellCenter, manAtNear, mapWindow, menOnMap, sceneMap, screenFiles } from '../src/view/province/index.ts';
import { combatPose } from '../src/app/combat-view.ts';
import { footprintCells, footprintOf } from '../src/economy/place.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB36A_STATES, FB36_SITE } from '../states/built/feedback-36a.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { playLabFrame } from '../src/app/playthrough-lab.ts';
import { click, key, newGame } from './lib/port-saves.ts';

const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
type Grid = { xs: number[]; rows: { wy: number; row: string[] }[] };
type Bld = { index: number; tribe: number; x: number; y: number; w: number; h: number; stage: number; uc: number };
type Sel = { viewX: number; viewY: number; selMan: number; selBld: number };
const REC = JSON.parse(readFileSync(new URL('../../stages/36-feedback-6/out/records/oracle-bld.json', import.meta.url), 'utf8')) as {
  start: Sel; placed: Record<string, Bld>; afterPlace: Sel; site1: Sel & { at: number[] }; man: Sel & { man: number; at: number[] };
  site2: Sel & { at: number[] }; temple1: Sel; ground: Sel & { at: number[] }; temple2: Sel;
  site: Bld & { building: number }; nearGrid: Grid; done?: Bld & { building: number }; doneGrid?: Grid; farView: Sel; farGrid: Grid;
};
const BUILD_PANEL = { x: 371, y: 13 }, HUT_ICON = { x: 672, y: 58 }, PLACE_AT = { x: 320, y: 500 }; // число: как у эталона (oracle_bld.py, work.txt этапа 0)
const OFF = { x: 330, y: 560 }; // число: «увести курсор» — как у эталона
const WIN_Y = 30; // число: окно карты провинции — с y = 30
const TEMPLE = 477, TEMPLE_CELL = { x: 43, y: 69 }; // число: храм провинции 25 (init.dat) и клетка его следа — как у эталона
const FOREIGN = 3; // число: чужое племя для примера
const F2 = 0x27, RIGHT = 2; // число: eKeyCode F2 (KeyTableConvert); правая кнопка
const FAR_CW = 18, FAR_CH = 12, NEAR_CW = 96, NEAR_CH = 60; // число: клетки ближнего / дальнего вида (как oracle_bld.cell_world)

const prov = (app: AppSession) => app.game!.state.save.game.realm.provinces.items[25];
const cam = (app: AppSession) => app.shell.prov!;
/** Мир вида → экран: мир − камера + окно (0, 30). */
const scr = (app: AppSession, wx: number, wy: number) => ({ x: wx - cam(app).view.x, y: wy - cam(app).view.y + WIN_Y });
const cellWorld = (c: { x: number; y: number }, far: boolean) => {
  const w = cellCenter(c.x, c.y);
  return far ? { x: Math.trunc((w.x * FAR_CW) / NEAR_CW), y: Math.trunc((w.y * FAR_CH) / NEAR_CH) } : w;
};

/** Новая партия → провинция 25 → Building Panel → Lumberyard → щелчок (320, 500): как у эталона, без ожидания (картинка
 *  стройки ещё не загружена — так и у человека сразу после щелчка). */
async function placed(): Promise<AppSession> {
  const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
  await newGame(app);
  click(app, BUILD_PANEL);
  expect(cam(app).panels!.side.child).toBe('build');
  click(app, HUT_ICON);
  expect(cam(app).panels!.placing).toBe(BUILDING_TYPES.indexOf('Hut'));
  click(app, PLACE_AT);
  app.input({ kind: 'move', ...OFF }); app.tick(0);
  return app;
}

/** Сетка щелчков, как у эталона: перед точкой выбран храм; B — выбрана постройка b, «-» — остался храм, #n — другая. */
function grid(app: AppSession, b: number, g: Grid, far: boolean): Grid {
  const rows = g.rows.map(({ wy, row }) => ({
    wy, row: g.xs.map((wx, k) => {
      if (row[k] === 'x' || row[k] === '?') return row[k];
      if (cam(app).selectedBuilding !== TEMPLE) {
        const t = cellWorld(TEMPLE_CELL, far);
        click(app, scr(app, t.x, t.y));
      }
      click(app, scr(app, wx, wy));
      const s = cam(app).selectedBuilding;
      return s === b ? 'B' : s === TEMPLE ? '-' : `#${s}`;
    }),
  }));
  return { xs: g.xs, rows };
}
/** Сравнение сеток без точек, где у эталона под курсором был человек (`@` — люди ходят, порт стоит: tick(0)). */
function compare(port: Grid, oracle: Grid): { same: number; diff: string[] } {
  let same = 0;
  const diff: string[] = [];
  oracle.rows.forEach(({ wy, row }, r) => row.forEach((o, k) => {
    if (o.includes('@') || o === 'x' || o === '?') return;
    const p = port.rows[r].row[k];
    if (p === o) same++; else diff.push(`(${oracle.xs[k]}, ${wy}): эталон ${o}, порт ${p}`);
  }));
  return { same, diff };
}

describe('строка 15: щелчок по стройке — как у эталона (oracle_bld)', () => {
  it('состояния воспроизведения — в каталоге (built/fb36-*) и открываются в лаборатории (view=play)', async () => {
    for (const b of FB36A_STATES) expect(BUILT_STATES).toContain(b);
    expect(FB36A_STATES.map(b => b.id)).toEqual(['fb36-site', 'fb36-site-half', 'fb36-sites']);
    for (const b of FB36A_STATES) {
      const s = await openSession(cat, src, parseAddress(`view=play&state=built/${b.id}&t=1`));
      const f = await playLabFrame(s.files, s.state);
      expect(f.px.reduce((a, v) => a + (v ? 1 : 0), 0)).toBeGreaterThan(800 * 300); // число: кадр в основном не чёрный
      const p = s.state.save.game.realm.provinces.items[25]!;
      const site = p.buildings.find(x => x.x === FB36_SITE.x && x.y === FB36_SITE.y)!;
      expect(site).toMatchObject({ type: BUILDING_TYPES.indexOf('Hut'), underConstruction: 1, stage: b.id === 'fb36-site-half' ? 1 : 0 });
    }
  }, 180_000);

  it('постановка → панель людей (0x2c); стройка → её панель; раб → люди; снова стройка → её панель; мимо — выбор и панель остаются', async () => {
    const app = await placed();
    const nb = prov(app).buildings.at(-1)!, ob = Object.values(REC.placed)[0];
    expect({ index: nb.index, x: nb.x, y: nb.y, w: nb.w, h: nb.h, stage: nb.stage, uc: nb.underConstruction })
      .toEqual({ index: ob.index, x: ob.x, y: ob.y, w: ob.w, h: ob.h, stage: ob.stage, uc: ob.uc }); // ✅ та же стройка, что у эталона
    expect(cam(app).view).toEqual({ x: REC.afterPlace.viewX, y: REC.afterPlace.viewY });
    // сразу после постановки: сетка построек сменилась панелью людей (✅ кадр placed эталона), постройка не выбрана
    expect(cam(app).panels!.side).toEqual({ open: true, child: 'men' });
    expect(cam(app).selectedBuilding ?? 0).toBe(REC.afterPlace.selBld);
    // щелчок по стройке — выбрана, её панель (✅ site-1: Lumberyard «Under Construction»)
    click(app, { x: REC.site1.at[0], y: REC.site1.at[1] });
    expect(cam(app).selectedBuilding).toBe(REC.site1.selBld);
    expect(cam(app).panels!.side.child).toBe('bld');
    // щелчок по своему рабу — выделен он, панель людей (✅ man)
    click(app, { x: REC.man.at[0], y: REC.man.at[1] });
    expect(cam(app).selectedMen).toEqual([REC.man.selMan]);
    expect(cam(app).panels!.side.child).toBe('men');
    expect(cam(app).selectedBuilding).toBe(REC.man.selBld); // выбор постройки при выделении человека не снимается
    // снова по стройке (уже выбранной) — снова её панель (✅ site-2); до этапа 36 оставалась панель людей
    click(app, { x: REC.site2.at[0], y: REC.site2.at[1] });
    expect(cam(app).selectedBuilding).toBe(REC.site2.selBld);
    expect(cam(app).panels!.side.child).toBe('bld');
    expect(cam(app).selectedMen).toEqual([]);
    // храм → точка (560, 300) → храм — как у эталона (temple-1, ground, temple-2; точка у края храма: снятие выбора мимо проверяет
    // сетка ниже — «-» у эталона = храм остался выбранным)
    const t = cellWorld(TEMPLE_CELL, false);
    click(app, scr(app, t.x, t.y));
    expect(cam(app).selectedBuilding).toBe(REC.temple1.selBld);
    click(app, { x: REC.ground.at[0], y: REC.ground.at[1] });
    expect(cam(app).selectedBuilding).toBe(REC.ground.selBld);
    expect(cam(app).panels!.side.child).toBe('bld');
    click(app, scr(app, t.x, t.y));
    expect(cam(app).selectedBuilding).toBe(REC.temple2.selBld);
  }, 120_000);

  it('сетка щелчков по стройке (ближний вид), по готовой постройке и по стройке в дальнем виде — точка в точку с эталоном', async () => {
    const app = await placed();
    const b = REC.site.building;
    const near = compare(grid(app, b, REC.nearGrid, false), REC.nearGrid);
    expect(near.diff).toEqual([]);
    expect(near.same).toBeGreaterThan(300); // число: точек сетки ближнего вида (без занятых людьми)
    expect(REC.nearGrid.rows.flatMap(r => r.row).filter(c => c === 'B').length).toBeGreaterThan(50); // число: попаданий у эталона
    if (REC.done && REC.doneGrid) {
      const d = compare(grid(app, REC.done.building, REC.doneGrid, false), REC.doneGrid);
      expect(d.diff).toEqual([]);
      expect(d.same).toBeGreaterThan(100); // число: точек сетки готовой постройки
    }
    app.input({ kind: 'move', x: 300, y: 300 }); app.tick(0); // число: курсор над картой — как у эталона перед F2
    key(app, F2);
    expect(cam(app).viewId).toBe(1);
    expect(cam(app).view).toEqual({ x: REC.farView.viewX, y: REC.farView.viewY });
    const far = compare(grid(app, b, REC.farGrid, true), REC.farGrid);
    expect(far.diff).toEqual([]);
    expect(far.same).toBeGreaterThan(150); // число: точек сетки дальнего вида
  }, 300_000);

  it('правая кнопка с постройкой «в руке» (0x2c) — сетка построек тоже сменяется панелью людей', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    click(app, BUILD_PANEL);
    click(app, HUT_ICON);
    click(app, PLACE_AT, RIGHT);
    expect(cam(app).panels).toMatchObject({ placing: null, side: { child: 'men' } });
  }, 120_000);
});

describe('строка 15: попадание по клетке следа (FUN_0813bde0 → FUN_081b4770), не по картинке', () => {
  const ctxOf = (res: Resources, province: Province): ProvinceCtx => ({ res, province, grid: sceneMap(res, province).grid, playerTribe: 0, speed: 0 });
  /** Левый щелчок в точку мира ближнего вида (камера — так, чтобы точка была в окне). */
  function pick(ctx: ProvinceCtx, w: { x: number; y: number }, sel: number | null = null) {
    const win = mapWindow(false), view = { x: w.x - 300, y: w.y - 250 }; // число: точка — в середине окна
    const p = { x: w.x - view.x + win.x, y: w.y - view.y + win.y };
    let c: ProvCamLike = { view, viewId: 0, panel: false, selectedMen: [], selectedBuilding: sel, input: provInputIdle() };
    c = provMouseDown(c, p, 0, ctx);
    return provMouseUpHit(c, p, 0, 0, ctx);
  }

  it('fb36-sites: центр каждой клетки следа выбирает стройку (любой размер и стадия), пустая клетка маски Farm1 — нет', async () => {
    for (const id of ['fb36-sites', 'fb36-site-half']) {
      const s = await cat.find(e => e.id === `built/${id}`)!.load(src);
      const p = s.save.game.realm.provinces.items[25]!;
      const res = new Resources(files);
      await res.load(screenFiles(p));
      const ctx = ctxOf(res, p);
      const sites = p.buildings.filter(b => b.underConstruction && b.tribe === 0);
      expect(sites.length).toBe(id === 'fb36-sites' ? 4 : 1); // число: Hut, Store1, Barrack1, Farm1 / одна лесопилка
      for (const b of sites) {
        for (const c of footprintCells(b.type, b.x, b.y)) {
          const r = pick(ctx, cellCenter(c.x, c.y));
          expect.soft(r.cam.selectedBuilding, `${BUILDING_TYPES[b.type]} клетка (${c.x}, ${c.y})`).toBe(b.index);
          expect.soft(r.bldClick).toBe(true);
        }
        // клетки вокруг и «дыры» маски (Farm1: две нулевые клетки) — не эта стройка
        const own = new Set(footprintCells(b.type, b.x, b.y).map(c => `${c.x},${c.y}`)), f = footprintOf(b.type);
        let outside = 0;
        for (let y = b.y - 2; y < b.y + f.w + f.h + 2; y++) for (let x = b.x - f.h - 1; x < b.x + f.w + 2; x++) { // число: запас 1–2 клетки
          if (own.has(`${x},${y}`) || buildingAtMapCell(p, { x, y })) continue;
          outside++;
          expect.soft(pick(ctx, cellCenter(x, y)).cam.selectedBuilding, `${BUILDING_TYPES[b.type]}: мимо (${x}, ${y})`).toBeNull();
        }
        expect(outside).toBeGreaterThan(4); // число: проверено клеток вокруг
      }
    }
  }, 180_000);

  it('где картинка стадии и след расходятся — решает след (до этапа 36 ближний вид брал пиксель картинки)', async () => {
    const s = await cat.find(e => e.id === 'built/fb36-sites')!.load(src);
    const p = s.save.game.realm.provinces.items[25]!;
    const res = new Resources(files);
    await res.load(screenFiles(p));
    const ctx = ctxOf(res, p);
    const big = { x: 0, y: 0, w: 1 << 15, h: 1 << 15 }; // число: окно «весь мир» для проверки по картинке
    let byCell = 0, byPicture = 0;
    for (const b of p.buildings.filter(x => x.underConstruction)) {
      expect(res.has(buildingFile(b)!)).toBe(true);
      const r = buildingRect(b);
      for (let y = r.y - 4; y < r.y + r.h + 4; y += 1) for (let x = r.x - 4; x < r.x + r.w + 4; x += 1) { // число: запас 4 пикс. вокруг
        const cell = buildingAtMapCell(p, nearClickCell({ x, y }));
        const pic = buildingAt({ x, y }, res, p, { x: 0, y: 0 }, big);
        if ((cell?.index ?? null) === (pic?.index ?? null)) continue;
        const got = pick(ctx, { x, y }).cam.selectedBuilding;
        expect.soft(got, `(${x}, ${y})`).toBe(cell?.tribe === 0 ? cell.index : null);
        if (cell) byCell++; else byPicture++;
      }
    }
    expect(byCell).toBeGreaterThan(0); // есть точки «след, но не картинка»
    expect(byPicture).toBeGreaterThan(0); // и «картинка, но не след»
  }, 180_000);

  it('щелчок мимо постройки (и по чужой) выбор постройки не снимает; по своей — bldClick и при уже выбранной', async () => {
    const s = await cat.find(e => e.id === 'built/fb36-site')!.load(src);
    const p = s.save.game.realm.provinces.items[25]!;
    const res = new Resources(files);
    await res.load(screenFiles(p));
    const ctx = ctxOf(res, p);
    const site = p.buildings.find(x => x.x === FB36_SITE.x && x.y === FB36_SITE.y)!;
    const away = cellCenter(FB36_SITE.x - 6, FB36_SITE.y + 4); // число: пустая клетка левее и ниже стройки
    expect(buildingAtMapCell(p, nearClickCell(away))).toBeNull();
    expect(pick(ctx, away, site.index)).toMatchObject({ bldClick: false, cam: { selectedBuilding: site.index } });
    const temple = p.buildings.find(b => b.index === TEMPLE)!;
    temple.tribe = FOREIGN; // храм — чужой (копия состояния каталога)
    const foreign = cellCenter(TEMPLE_CELL.x, TEMPLE_CELL.y);
    expect(buildingAtMapCell(p, nearClickCell(foreign))?.index).toBe(TEMPLE);
    expect(pick(ctx, foreign, site.index)).toMatchObject({ bldClick: false, cam: { selectedBuilding: site.index } });
    const again = pick(ctx, cellCenter(site.x, site.y + 1), site.index);
    expect(again).toMatchObject({ bldClick: true, cam: { selectedBuilding: site.index } });
  }, 120_000);
});

describe('боковая панель: 0x2a и 0x2c (cVOProvince::Notify 0xc2)', () => {
  it('0x2a (щелчок по своей постройке): люди/постройка → постройка; сетка и выбор касты остаются; скрытая — открывается', () => {
    expect(sideBuilding({ open: false, child: 'men' })).toEqual({ open: true, child: 'bld' });
    expect(sideBuilding({ open: true, child: 'bld' })).toEqual({ open: true, child: 'bld' });
    expect(sideBuilding({ open: true, child: 'build' })).toEqual({ open: true, child: 'build' });
    expect(sideBuilding({ open: true, child: 'bldsel' })).toEqual({ open: true, child: 'bldsel' });
  });
  it('0x2c (постройки в руке больше нет): сетка → люди (FUN_080fd4f0), остальное как было', () => {
    expect(sidePlaced({ open: true, child: 'build' })).toEqual({ open: true, child: 'men' });
    for (const child of ['men', 'bld', 'bldsel'] as const) expect(sidePlaced({ open: true, child })).toEqual({ open: true, child });
  });
});

// Правая кнопка в ближнем виде (FUN_081e0510, событие 2, mouseState 0) 📖: человек под курсором (+0x40e44) — раньше постройки;
// иначе постройка, чей след занимает клетку карты под точкой (FUN_0813bde0(this + 0x102cd, &local_6c) — та же клетка local_6c,
// что у левой кнопки и в дальнем виде) — «в здание» (0x1a); иначе «идти» (0x12). До правки куска В ближний вид брал пиксель
// картинки стадии (hit.ts buildingAt): картинка не загружена / нет пикселя — «идти».
describe('правая кнопка в ближнем виде: постройка — по клетке следа (кусок В)', () => {
  async function setup(load: boolean) {
    const s = await cat.find(e => e.id === 'built/fb36-site')!.load(src);
    const p = s.save.game.realm.provinces.items[25]!;
    const site = p.buildings.find(x => x.x === FB36_SITE.x && x.y === FB36_SITE.y)!;
    const res = new Resources(files);
    await res.load(screenFiles(p).filter(f => load || f !== buildingFile(site))); // без картинки стройки — как на странице до догрузки
    const c: OrderCtx = { res, province: p, index: 25, playerTribe: 0, grid: sceneMap(res, p).grid }; // число: провинция 25, племя игрока 0
    const slave = selectedOwn(c, menOnMap(p).filter(m => m.tribe === 0).map(m => m.index)).find(m => m.building === 0)!;
    expect(slave).toBeTruthy();
    return { p, res, site, c, slave };
  }
  /** Приказ правой по точке мира w (окно карты, камера — точка в середине окна); null — под точкой человек (он раньше постройки). */
  function order(c: OrderCtx, sel: number, w: { x: number; y: number }) {
    if (manAtNear(w, c.province, { pose: combatPose })) return null;
    const win = mapWindow(false), view = { x: w.x - 300, y: w.y - 250 }; // число: точка — в середине окна
    return ordersAt(c, [sel], { x: w.x - view.x + win.x, y: w.y - view.y + win.y }, view, win);
  }

  it('картинка стройки не загружена: правый щелчок по клеткам следа (центр и края ромба) — «в здание»', async () => {
    const { p, res, site, c, slave } = await setup(false);
    expect(res.has(buildingFile(site)!)).toBe(false);
    let n = 0;
    for (const q of footprintCells(site.type, site.x, site.y)) {
      const m = cellCenter(q.x, q.y);
      for (const [dx, dy] of [[0, 0], [-36, 0], [36, 0], [0, -11], [0, 11]]) { // число: центр и края ромба клетки 96 × 30
        const w = { x: m.x + dx, y: m.y + dy };
        expect(buildingAtMapCell(p, nearClickCell(w))?.index).toBe(site.index);
        const o = order(c, slave.index, w);
        if (!o) continue;
        n++;
        expect.soft(o, `(${w.x}, ${w.y})`).toEqual([{ type: 'manToBuilding', tribe: 0, province: 25, men: [slave.index], building: site.index }]);
      }
    }
    expect(n).toBeGreaterThan(10); // число: проверено точек без людей
    // мимо следа — «идти»
    const away = cellCenter(FB36_SITE.x - 6, FB36_SITE.y + 4); // число: пустая клетка левее и ниже стройки
    expect(order(c, slave.index, away)?.[0]?.type).toBe('manMove');
  }, 120_000);

  it('картинка загружена: где картинка и след расходятся — решает след (пиксель картинки вне следа — не постройка)', async () => {
    const { p, res, site, c, slave } = await setup(true);
    expect(res.has(buildingFile(site)!)).toBe(true);
    const big = { x: 0, y: 0, w: 1 << 15, h: 1 << 15 }; // число: окно «весь мир» для проверки по картинке
    const r = buildingRect(site);
    let byCell = 0, byPicture = 0;
    for (let y = r.y - 4; y < r.y + r.h + 4; y++) for (let x = r.x - 4; x < r.x + r.w + 4; x++) { // число: запас 4 пикс. вокруг
      const cell = buildingAtMapCell(p, nearClickCell({ x, y }));
      const pic = buildingAt({ x, y }, res, p, { x: 0, y: 0 }, big);
      if ((cell?.index ?? null) === (pic?.index ?? null)) continue;
      const o = order(c, slave.index, { x, y });
      if (!o) continue;
      if (cell) { byCell++; expect.soft(o, `след (${x}, ${y})`).toEqual([{ type: 'manToBuilding', tribe: 0, province: 25, men: [slave.index], building: cell.index }]); }
      else { byPicture++; expect.soft(o[0]?.type, `картинка (${x}, ${y})`).toBe('manMove'); }
    }
    expect(byCell).toBeGreaterThan(0); // есть точки «след, но не картинка»
    expect(byPicture).toBeGreaterThan(0); // и «картинка, но не след»
  }, 120_000);
});
