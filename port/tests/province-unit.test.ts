// Вид провинции: геометрия, обход, маска постройки, камера, кувшины маны, попадание, люди дальнего вида, оболочка и
// лаборатория (кадр считается в node). Источники — в комментариях src/view/province/*.ts; числа ✅ — из кадров эталона.
import { describe, expect, it } from 'vitest';
import { loadGame, type GameState } from '../src/core/index.ts';
import { createFrame } from '../src/view/index.ts';
import {
  boundView, buildingAt, buildingFile, buildingRect, CASTE_ANIMS, cellAt, cellCenter, cellTopLeft, cellUnder, farToNear, FAR,
  FAR_COLORS, jugLevel, manAnim, manAt, manCellUnder, manFrame, manRect, maskOffset, menFarOrder, menInRect, menOnMap,
  nearToFar, paintPeopleFar, peopleOnScreen, screenFiles, screenFromState, switchView, walkCells, worldPx, BUILDING_GFX,
  CELL_W, CELL_H, MAN_W, MAN_H, WIN_FULL, WIN_PANEL, inGrid, cellIndex, rowLen, manCellToMapCell, worldToScreen, screenToWorld,
} from '../src/view/province/index.ts';
import { provinceLabFrame, provinceLabOpts, provinceLabScreen } from '../src/app/lab-views.ts';
import { AppSession } from '../src/app/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { gameFile } from './lib/data.ts';
import { provRes } from './lib/province-frames.ts';

const init = (): GameState => loadGame(gameFile('data/campaign/init.dat'));
const P25 = 0x19; // число: провинция 25

describe('геометрия (FUN_081b0a10, FUN_08075f40)', () => {
  it('клетка ↔ мир: cellAt — обратная к cellCenter (обе сетки)', () => {
    for (const [cw, ch] of [[CELL_W, CELL_H], [MAN_W, MAN_H], [FAR.cw, FAR.ch]])
      for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
        const c = cellCenter(x, y, cw, ch);
        expect(cellAt(c.x, c.y, cw, ch)).toEqual({ x, y });
        expect(cellAt(c.x + (cw >> 2) - 1, c.y, cw, ch)).toEqual({ x, y });
      }
  });
  it('клетка (x, y) — прямоугольник постройки 1×1', () => {
    expect(cellTopLeft(42, 67)).toEqual({ x: 42 * 96 - 48, y: 67 * 30 - 30 });
    expect(buildingRect({ x: 42, y: 67, w: 1, h: 1 })).toEqual({ x: 42 * 96 - 48, y: 1980, w: 96, h: 60 });
  });
  it('обход окна: строки сверху вниз, клетки слева направо, ровно задевающие окно', () => {
    const view = { x: 3549, y: 1978 }, win = WIN_FULL, seen: [number, number][] = [];
    walkCells(view, win, CELL_W, CELL_H, (x, y, sx, sy) => {
      seen.push([y, x]);
      expect(sx + CELL_W > win.x && sx < win.x + win.w && sy + CELL_H > win.y && sy < win.y + win.h).toBe(true);
    });
    const sorted = [...seen].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    expect(seen).toEqual(sorted);
    let n = 0;
    for (let y = 0; y < 200; y++) for (let x = 0; x < 100; x++) {
      const t = cellTopLeft(x, y), sx = t.x - view.x, sy = t.y - view.y + win.y;
      if (sx + CELL_W > 0 && sx < 800 && sy + CELL_H > 30 && sy < 576) n++;
    }
    expect(seen.length).toBe(n);
  });
  it('сетка движка: W клеток в чётной строке, W+1 в нечётной', () => {
    const g = { w: 10, h: 4 };
    expect(rowLen(g, 0)).toBe(10); expect(rowLen(g, 1)).toBe(11);
    expect(inGrid(g, 10, 1)).toBe(true); expect(inGrid(g, 10, 0)).toBe(false); expect(inGrid(g, 0, 4)).toBe(false);
    expect(cellIndex(g, 0, 2)).toBe(21);
    expect(manCellToMapCell(0, 0)).toEqual(cellAt(16, 0));
  });
});

describe('постройки (FUN_081b0bf0, таблицы из кода)', () => {
  it('маска храма Bossbld 6×6: сдвиг (96, 0) — храм кадра province-new в (291, 32) ✅', () => {
    const g = BUILDING_GFX[38];
    expect(g.name).toBe('Bossbld');
    expect(maskOffset(g.mask, 6, 6)).toEqual({ x: 96, y: 0 });
    expect(maskOffset(g.mask, 6, 6, FAR)).toEqual({ x: 4 * 9 - 0x13, y: 0 });
    expect(maskOffset([1, 1, 1, 1], 2, 2)).toEqual({ x: 0, y: 0 });
    expect(maskOffset([0, 0, 0, 0], 2, 2)).toEqual({ x: 3 * 48 - 96, y: 30 });
    expect(maskOffset([], 0, 0)).toEqual({ x: 48 - 96, y: -30 });
  });
  it('картинка по стадии: [стадия·2] ближний, [+1] дальний; улучшенный храм — bossup', () => {
    const b = init().save.game.realm.provinces.items[P25].buildings.find(x => x.type === 38)!;
    expect(buildingFile(b)).toBe('data/builds/boss-c.spn');
    expect(buildingFile(b, true)).toBe('data/builds/sboss-c.spn');
    expect(buildingFile({ ...b, upgraded: 1 })).toBe('data/builds/bossup-c.spn');
    expect(buildingFile({ ...b, type: 999 })).toBeNull();
  });
});

describe('люди', () => {
  it('анимации по касте/варианту/действию (CASTE_ANIMS из кода)', () => {
    expect(manAnim({ caste: 25, unkB1: 0, doing: 0 })).toEqual({ spn: 'data/mananim/slave_stand.spn', idx: 'data/mananim/slave_stand.idx' });
    expect(manAnim({ caste: 25, unkB1: 1, doing: 1 })?.spn).toBe('data/mananim/slavewood_walk.spn');
    expect(manAnim({ caste: 25, unkB1: 99, doing: 77 })?.spn).toBe('data/mananim/slave_stand.spn');
    expect(manAnim({ caste: 9, unkB1: 0, doing: 0 })).toBeNull();
    expect(CASTE_ANIMS.length).toBe(42);
  });
  it('кадр = idx[шаг]·8 + направление; матрица и порядок дальнего вида', async () => {
    const { res } = await provRes();
    const p = init().save.game.realm.provinces.items[P25];
    await res.load(screenFiles(p));
    const m = menOnMap(p).find(x => x.caste === 25)!;
    expect(manFrame(res, m, 19, 1)).toBe(19 * 8 + 1);
    expect(manFrame(res, m, -1, 0)).toBe(20 * 8);
    expect(manFrame(res, { ...m, caste: 9 })).toBeNull();
    expect(menFarOrder(p).length).toBe(menOnMap(p).length);
    const f = createFrame();
    paintPeopleFar(f, p, { x: 340, y: 192 }, WIN_FULL, { playerTribe: 0, selected: new Set([m.index]) });
    const c0 = FAR_COLORS[0], col = ((c0[0] >> 3) << 11) | ((c0[1] >> 2) << 5) | (c0[2] >> 3);
    expect([...f.px].filter(x => x === col).length).toBeGreaterThan(100);
  });
});

describe('камера (FUN_081d8c30, FUN_081d8970, BoundCoord) ✅ «Coord1» и кадры эталона', () => {
  it('ближний → дальний → граница с рамкой: (3549, 1978) → (340, 177) → y = 192 ✅', () => {
    expect(nearToFar({ x: 3549, y: 1978 }, WIN_FULL)).toEqual({ x: 340, y: 177 });
    expect(boundView({ x: 340, y: 177 }, WIN_FULL, { w: 5000, h: 5000 }, true)).toEqual({ x: 340, y: 192 });
  });
  it('дальний → ближний с точкой (320, 270) окна 640: (340, 192) → (3200, 2037) ✅', () => {
    expect(farToNear({ x: 340, y: 192 }, { x: 320, y: 270 }, WIN_PANEL)).toEqual({ x: 3200, y: 2037 });
  });
  it('границы: без рамки x ≥ 0, y ≥ 2·клетка; справа и снизу — мир', () => {
    expect(boundView({ x: -5, y: 0 }, WIN_FULL, { w: 2000, h: 2000 }, false, false)).toEqual({ x: 0, y: 120 });
    expect(boundView({ x: 1900, y: 1900 }, WIN_FULL, { w: 2000, h: 2000 }, false, false)).toEqual({ x: 1200, y: 2000 - 120 - 546 });
    expect(boundView({ x: 0, y: 0 }, WIN_FULL, { w: 100, h: 100 }, true)).toEqual({ x: 100 - 288 - 800 + Math.trunc((288 - (100 - 288 - 800)) / 2), y: 100 - 192 - 546 + Math.trunc((192 - (100 - 192 - 546)) / 2) });
    expect(worldPx({ w: 10, h: 20 }, false)).toEqual({ w: 960 - 48, h: 600 - 30 }); // FUN_080781d0: W·0x60 − 0x30, H·0x1e − 0x1e
  });
  it('смена вида на экране: туда и обратно, тот же вид — без изменений', async () => {
    const { res } = await provRes();
    const s = screenFromState(init(), P25);
    await res.load(screenFiles(s.province));
    expect(switchView(res, s, 0)).toBe(s);
    const far = switchView(res, s, 1);
    expect(far.view).toEqual({ x: 340, y: 192 });
    expect(far.top.view).toBe(1);
    expect(switchView(res, far, 0).viewId).toBe(0);
  });
});

describe('кувшины маны (FUN_0815a0a0, MANA_GRADIENT) ✅ province-s6-year', () => {
  it('уровень 0…11, дробная часть отбрасывается', () => {
    expect(jugLevel(0, 1000)).toBe(0);
    expect(jugLevel(1000, 1000)).toBe(5);
    expect(jugLevel(1e9, 1000)).toBe(10);
  });
});

describe('попадание (hit.ts)', () => {
  it('человек, постройка, клетка под точкой', async () => {
    const { res } = await provRes();
    const s = screenFromState(init(), P25), p = s.province, win = WIN_FULL;
    await res.load(screenFiles(p));
    const on = peopleOnScreen(p, s.view, win);
    const { man, c } = on[on.length >> 1];
    const r = manRect(man, c);
    expect(manAt({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }, p, s.view, win)).not.toBeNull();
    expect(manAt({ x: 5, y: 5 }, p, s.view, win)).toBeNull();
    expect(menInRect({ x: c.x - 1, y: c.y - 1, w: 3, h: 3 }, p, s.view, win)).toContain(man);
    expect(buildingAt({ x: 500, y: 150 }, res, p, s.view, win)?.type).toBe(38); // храм ✅ кадр province-new
    expect(buildingAt({ x: 5, y: 5 }, res, p, s.view, win)).toBeNull();
    const w = screenToWorld({ x: 400, y: 300 }, s.view, win);
    expect(worldToScreen(w, s.view, win)).toEqual({ x: 400, y: 300 });
    expect(cellUnder({ x: 400, y: 300 }, s.view, win)).toEqual(cellAt(w.x, w.y));
    expect(manCellUnder(c, s.view, win)).toEqual({ x: man.x, y: man.y });
  });
});

describe('экран провинции в оболочке и лаборатории (кадр в node)', () => {
  it('Ok заставки → провинция 25: камера из сохранения, кадр не заглушка', async () => {
    const app = await AppSession.open(diskFiles());
    const b = app.lay.menu.buttons.find(x => x.id === 'single')!;
    const click = (x: number, y: number) => { app.input({ kind: 'move', x, y }); app.tick(0); app.input({ kind: 'down', x, y, button: 0 }); app.input({ kind: 'up', x, y, button: 0 }); };
    click(b.rect.x + 5, b.rect.y + 5);
    await app.settled();
    click(464, 537); // число: Ok заставки (frames.py OK)
    await app.settled();
    expect(app.shell.screen).toBe('game');
    expect(app.shell.prov?.view).toEqual({ x: 3549, y: 1978 });
    const ps = app.provinceScreen()!;
    const f = app.render();
    const ref = createFrame();
    const { paintProvinceScreen } = await import('../src/view/province/index.ts');
    paintProvinceScreen(ref, app.res, ps, app.params);
    let same = 0;
    for (let i = 0; i < f.px.length; i++) if (f.px[i] === ref.px[i]) same++;
    expect(same).toBeGreaterThan(f.px.length - 1000); // отличие — только курсор
    app.input({ kind: 'key', code: 1, qualifier: 0, down: true } as never); // число: Escape → Realm
    expect(app.shell.prov).toBeNull();
  });
  it('виды province и panels по каждому собранному состоянию провинции', async () => {
    const files = diskFiles();
    expect(provinceLabOpts(new URLSearchParams('prov=25&v=1&x=1&panel=0&px='))).toEqual({ prov: 25, v: 1, x: 1, y: undefined, panel: 0, px: undefined, py: undefined });
    for (const id of ['prov-empty', 'prov-construction', 'prov-crowd', 'prov-tribes', 'prov-walk', 'prov-far']) {
      const st = BUILT_STATES.find(b => b.id === id)!.build(init());
      const f = await provinceLabFrame(files, 'province', st);
      expect(f.px.some(x => x !== 0)).toBe(true);
    }
    const st = init();
    const p = await provinceLabFrame(files, 'panels', st, { v: 1, panel: 1, x: 400, y: 300 });
    expect(p.px[300 * 800 + 400]).toBe(0); // чёрное поле между полосами
    const app = await AppSession.open(files);
    const sc = await provinceLabScreen(app, st, { v: 1, x: 350, y: 200, panel: 1 });
    expect(sc).toMatchObject({ viewId: 1, view: { x: 350, y: 200 }, panel: true });
  }, 60_000); // число: шесть кадров
});
