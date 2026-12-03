// Этап 51, заход 2б, часть 3: стык с этапом 52 (плавная камера, веб-режим). Спрайт обрушения стены М11 (app/wall-view.ts,
// этап 51 кусок К) и призрак постройки «в руке» (view/province/buildings.ts) рисуются в том же paintProvince, что земля, от той
// же камеры s.view — значит в веб-режиме (камера в любом пикселе, не только в шагах прокрутки) и в классическом они стоят на
// карте одинаково. Проверка сеансом: те же камера и курсор — кадр окна карты в обоих режимах один; камера веб-режима сдвинута
// на нецелый шаг (7, 5 пикселей), курсор — на столько же назад (та же точка мира) — окно карты сдвинуто ровно на (7, 5).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { BUILD_HOTKEY } from '../src/app/panels.ts';
import { WALL_DESTRUCT } from '../src/app/wall-view.ts';
import { BUILDING_TYPES } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { createFrame, type Frame } from '../src/view/index.ts';
import { BUILD_PANEL, buildButtonId, panelRegions } from '../src/view/panels/index.ts';
import { mapWindow, paintProvinceScreen } from '../src/view/province/index.ts';
import type { ModeId } from '../src/app/web-mode.ts';
import { click, key } from './lib/port-saves.ts';

const PROV = 25; // число: провинция игрока Prophecy
const ENTER = 0x48; // число: eKeyCode Return — Ok заставки
const WALL = { x: 0xecf, y: 0xb21 }; // число: точка cWallDestruct (m11.ts WALL_UFO_AT)
const DX = 7, DY = 5; // число: сдвиг камеры веб-режима — не кратен клетке
const INSET = 80; // число: отступ от краёв окна карты — углы окна (до 80 пикселей) и полосы низа
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });

/** Сеанс режима `mode`: новая партия, Goldsmith1 «в руке», объект обрушения (кадр 5) в провинции, камера у стены. */
async function session(mode: ModeId): Promise<AppSession> {
  const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, memoryStore(), undefined, { mode });
  expect(app.modeId).toBe(mode);
  click(app, center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect));
  key(app, ENTER);
  await app.settled(); app.tick(0);
  expect(app.shell).toMatchObject({ screen: 'game', province: PROV });
  key(app, BUILD_HOTKEY);
  const t = BUILDING_TYPES.indexOf('Goldsmith1');
  click(app, center(panelRegions(BUILD_PANEL, app.panelCtx()!).find(r => r.id === buildButtonId(t))!.rect));
  await app.settled(); app.tick(0);
  expect(app.shell.prov!.panels!.placing).toBe(t);
  app.game!.state.save.game.realm.provinces.items[PROV].wallUfo = { ...WALL, counter: 5 }; // число: кадр анимации
  await app.res.load([WALL_DESTRUCT]);
  return app;
}
/** Кадр сеанса с камерой `view` и курсором `p` (экран). */
function shot(app: AppSession, view: { x: number; y: number }, p: { x: number; y: number }): Frame {
  app.shell = { ...app.shell, prov: { ...app.shell.prov!, view } };
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.shell = { ...app.shell, prov: { ...app.shell.prov!, view } };
  const sc = app.provinceScreen()!;
  expect(sc.ghost, 'призрак под курсором').not.toBeNull();
  expect(sc.missiles?.length, 'спрайт обрушения').toBe(1);
  const f = createFrame();
  paintProvinceScreen(f, app.res, sc, app.params);
  return f;
}

describe('стык этапов 51 и 52: обрушение стены и призрак постройки — от камеры карты в обоих режимах', () => {
  it('те же камера и курсор — окно карты одинаково; веб-камера на (7, 5) дальше — окно сдвинуто ровно на (7, 5)', async () => {
    const classic = await session('classic'), web = await session('web');
    const win = mapWindow(classic.shell.prov!.panel, classic.shell.prov!.slide?.off);
    const v0 = { x: WALL.x - (win.w >> 1), y: WALL.y - (win.h >> 1) }; // число: стена — в середине окна
    const p0 = { x: win.x + (win.w >> 1) - 60, y: win.y + (win.h >> 1) + 40 }; // число: курсор рядом со стеной
    const a = shot(classic, v0, p0), b = shot(web, v0, p0);
    const at = (f: Frame, x: number, y: number) => f.px[y * f.width + x];
    let same = 0, diff = 0;
    for (let y = win.y; y < win.y + win.h; y++) for (let x = win.x; x < win.x + win.w; x++) if (at(a, x, y) === at(b, x, y)) same++; else diff++;
    expect(diff, 'классика и веб при той же камере').toBe(0);
    const c = shot(web, { x: v0.x + DX, y: v0.y + DY }, { x: p0.x - DX, y: p0.y - DY });
    expect(web.provinceScreen()!.ghost).toMatchObject({ x: classic.provinceScreen()!.ghost!.x, y: classic.provinceScreen()!.ghost!.y });
    // углы окна (paintCorners) и полосы низа рисуются поверх по экрану — сравнивается середина окна (отступ INSET)
    let moved = 0, bad = 0;
    for (let y = win.y + INSET; y < win.y + win.h - INSET; y++) for (let x = win.x + INSET; x < win.x + win.w - INSET; x++) { moved++; if (at(c, x, y) !== at(a, x + DX, y + DY)) bad++; }
    expect(bad, `сдвиг окна на (${DX}, ${DY}): пикселей не на месте из ${moved}`).toBe(0);
    // спрайт и призрак — в сравниваемой середине окна: без них кадр там иной
    const inner = (f: Frame, g: Frame) => { let n = 0; for (let y = win.y + INSET; y < win.y + win.h - INSET; y++) for (let x = win.x + INSET; x < win.x + win.w - INSET; x++) if (at(f, x, y) !== at(g, x, y)) n++; return n; };
    const noGhost = shot2(classic, v0, { x: win.x + win.w + 10, y: win.y + 10 }); // число: курсор вне окна карты — призрака нет
    expect(inner(a, noGhost), 'пиксели призрака').toBeGreaterThan(1000); // число: призрак Goldsmith1 — тысячи пикселей
    classic.game!.state.save.game.realm.provinces.items[PROV].wallUfo = null;
    const noWall = shot2(classic, v0, p0);
    expect(inner(a, noWall), 'пиксели спрайта обрушения').toBeGreaterThan(100); // число: кадр анимации — сотни пикселей
  }, 240_000);
});

/** Кадр без проверки спрайта обрушения. */
function shot2(app: AppSession, view: { x: number; y: number }, p: { x: number; y: number }): Frame {
  app.shell = { ...app.shell, prov: { ...app.shell.prov!, view } };
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.shell = { ...app.shell, prov: { ...app.shell.prov!, view } };
  const f = createFrame();
  paintProvinceScreen(f, app.res, app.provinceScreen()!, app.params);
  return f;
}
