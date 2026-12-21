// Этап 84, замечание 55: кто под курсором (app/hover-target.ts) и что видно — вся цепочка страницы игры в node (AppSession,
// события мыши; время не идёт). Состояние built/hit-foe (этап 33): свой мечник, враг-мечник рядом, постройки 25-й.
//   человек — рамка (вид) и блок (PanelUi.hover); постройка — только блок; никого; над боковой панелью — никого ✅ (U-open-*);
//   враг при выделенном своём — рамка и курсор-меч (атака) 📖 (кадры B-s* — рамка ✅, курсор не снят); тянут рамку
//   выделения — рамки нет (cProvince::Paint: dragX = −1) 📖; человек в постройке — рамки нет 📖; дальний вид — рамка 4×4;
//   наведение не меняет состояние партии: тот же ввод команд с наведением и без — сохранение байт в байт.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AppSession, slotPath } from '../src/app/session.ts';
import { combatPose } from '../src/app/combat-view.ts';
import { saveGame, type Man } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { REGISTRY } from '../src/registry.ts';
import { frameToRgba } from '../src/view/index.ts';
import { cellCenter, FAR, hoverRect, MAN_H, MAN_W, manShift, mapWindow, menOnMap } from '../src/view/province/index.ts';
import { click, key } from './lib/port-saves.ts';

const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const MODS = 'economy=original,combat=original,magic=original,realm=original,missions=original'; // без ИИ: враг стоит
const RIGHT = 2, F2 = 0x27, F1 = 0x26, SPACE = 0x51; // число: правая кнопка; eKeyCode F2 / F1
const TOWN25 = { x: 421, y: 358 }; // число: город 25 на карте Realm
const FOE_AT = { x: 117, y: 206 }; // число: клетка врага built/hit-foe
const SWORDSMAN = 26; // число: каста Swordsman
const FRAME = 83333; // число: кадр провинции, мкс
const PANEL_AT = { x: 720, y: 330 }; // число: точка боковой панели (U-open-02 эталона)
const BLUE = [49, 48, 255]; // число: 0xff3030 в кадре

async function enter(): Promise<AppSession> {
  const s = await cat.find(e => e.id === 'built/hit-foe')!.load(src);
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(s)]]);
  const app = await AppSession.open(files, MODS, REGISTRY, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
  click(app, { x: b.x + 5, y: b.y + 5 }); await app.settled(); // число: внутри кнопки
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
  click(app, TOWN25, RIGHT); await app.settled(); app.tick(0);
  expect(app.shell).toMatchObject({ screen: 'game', province: 25 });
  return app;
}
const prov = (app: AppSession) => app.game!.state.save.game.realm.provinces.items[25];
const men = (app: AppSession) => menOnMap(prov(app));
const foeOf = (app: AppSession) => men(app).find(m => m.tribe === 1 && m.x === FOE_AT.x && m.y === FOE_AT.y)!;
const ownOf = (app: AppSession) => men(app).find(m => m.tribe === 0 && m.caste === SWORDSMAN)!;
/** Точка тела человека на экране: центр клетки (+ сдвиг идущего) − камера + окно, на 15 пикс. выше ног. */
function bodyOf(app: AppSession, m: Man): { x: number; y: number } {
  const c = app.shell.prov!, win = mapWindow(c.panel, c.slide?.off), sh = manShift(m, combatPose(m));
  if (c.viewId === 1) { const hw = FAR.mw >> 1; return { x: m.x * FAR.mw - (m.y & 1 ? hw : 0) + hw + Math.trunc(sh.x / 5) - c.view.x + win.x, y: m.y * (FAR.mh >> 1) + Math.trunc(sh.y / 5) - c.view.y + win.y - 1 }; } // число: FUN_080992d0 — сдвиг / 5; −1 — внутри 4×4
  const q = cellCenter(m.x, m.y, MAN_W, MAN_H);
  return { x: q.x + sh.x - c.view.x + win.x, y: q.y + sh.y - c.view.y + win.y - 15 }; // число: 15 пикс. выше ног
}
const move = (app: AppSession, p: { x: number; y: number }) => { app.input({ kind: 'move', ...p }); app.tick(0); };
/** Синие пиксели рамки в кадре страницы. */
function bluePixels(app: AppSession): number {
  const rgba = frameToRgba(app.render());
  let n = 0;
  for (let i = 0; i < rgba.length; i += 4) if (rgba[i] === BLUE[0] && rgba[i + 1] === BLUE[1] && rgba[i + 2] === BLUE[2]) n++;
  return n;
}
const rectOf = (app: AppSession, m: Man) => {
  const c = app.shell.prov!;
  return hoverRect(m, c.view, mapWindow(c.panel, c.slide?.off), c.viewId === 1, combatPose)!;
};

describe('замечание 55: кто под курсором и что видно (страница игры)', () => {
  it('свой человек: рамка его касты на экране и блок сведений (PanelUi.hover.man); увёл курсор — ни того, ни другого', async () => {
    const app = await enter();
    const own = ownOf(app);
    move(app, bodyOf(app, own));
    expect(app.hoverNow().man).toBe(own);
    expect(app.provinceScreen()!.hover).toBe(own);
    expect(app.panelCtx()!.ui.hover).toEqual({ man: own.index, building: null });
    const r = rectOf(app, own);
    expect([r.w, r.h]).toEqual([20, 30]); // число: MAN_RECTS мечника
    const rgba = frameToRgba(app.render()), px = (x: number, y: number) => [...rgba.subarray((y * 800 + x) * 4, (y * 800 + x) * 4 + 3)];
    expect(px(r.x, r.y + r.h - 1)).toEqual(BLUE); expect(px(r.x + r.w - 1, r.y + r.h - 1)).toEqual(BLUE);
    expect(bluePixels(app)).toBeGreaterThan(0);
    // в сторону, где никого нет (к нижнему краю окна карты слева): ни рамки, ни блока
    const empty = findEmpty(app);
    move(app, empty);
    expect(app.hoverNow()).toEqual({ man: null, building: null });
    expect(app.provinceScreen()!.hover).toBeNull();
    expect(app.panelCtx()!.ui.hover).toEqual({ man: null, building: null });
    expect(bluePixels(app)).toBe(0);
  }, 120_000);

  it('выделен свой, курсор на враге — рамка на враге, указатель «атака», блок врага над блоком выделенного', async () => {
    const app = await enter();
    const own = ownOf(app), foe = foeOf(app);
    click(app, bodyOf(app, own));
    expect(app.shell.prov!.selectedMen).toEqual([own.index]);
    app.tick(FRAME); // выделение уходит ядру в начале кадра провинции («труба», этапы 39, 50)
    move(app, bodyOf(app, foe));
    expect(app.hoverNow().man).toBe(foe);
    expect(app.provinceScreen()!.hover).toBe(foe);
    expect(app.provPointerOf(app.shell)).toBe('attack');
    expect(app.panelCtx()!.ui).toMatchObject({ selectedMen: [own.index], hover: { man: foe.index, building: null } });
    expect(bluePixels(app)).toBeGreaterThan(0);
    // наведён на самого выделенного — рамка на нём, блок — его же (два одинаковых блока, кадр A10 эталона)
    move(app, bodyOf(app, own));
    expect(app.panelCtx()!.ui.hover?.man).toBe(own.index);
  }, 120_000);

  it('идущий враг при выделенном своём: рамка на кадре — со сдвигом идущего, на нарисованном спрайте (e2e: враги с ИИ идут)', async () => {
    const app = await enter();
    const own = ownOf(app), foe = foeOf(app);
    click(app, bodyOf(app, own)); app.tick(FRAME);
    app.game!.runner.send({ type: 'manMove', tribe: 1, province: 25, men: [foe.index], x: foe.x - 6, y: foe.y }); // число: враг уходит влево
    let f = foe;
    for (let i = 0; i < 60; i++) { app.tick(FRAME); f = men(app).find(m => m.index === foe.index)!; if (manShift(f, combatPose(f)).x !== 0) break; } // число: предел кадров
    expect(manShift(f, combatPose(f)).x).not.toBe(0);
    move(app, bodyOf(app, f));
    expect(app.hoverNow().man).toBe(f);
    expect(app.provPointerOf(app.shell)).toBe('attack');
    const r = rectOf(app, f), q = frameToRgba(app.render());
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0;
    for (let y = 30; y < 576; y++) for (let x = 0; x < 640; x++) { const i = (y * 800 + x) * 4; if (q[i] === BLUE[0] && q[i + 1] === BLUE[1] && q[i + 2] === BLUE[2]) { n++; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } } // число: окно карты 640×546
    expect({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }).toEqual(r); // рамка в кадре = hoverRect со сдвигом
    expect(n).toBeGreaterThanOrEqual(60); // число: из 96 — часть под курсором
  }, 120_000);

  it('постройка под курсором — блок постройки (PanelUi.hover.building), рамки нет', async () => {
    const app = await enter();
    const p = findBuilding(app);
    expect(p, 'точка над постройкой в окне карты').not.toBeNull();
    move(app, p!);
    const h = app.hoverNow();
    expect(h.man).toBeNull();
    expect(h.building).not.toBeNull();
    expect(app.panelCtx()!.ui.hover).toEqual({ man: null, building: h.building!.index });
    expect(app.provinceScreen()!.hover).toBeNull();
    expect(bluePixels(app)).toBe(0);
  }, 120_000);

  it('курсор над боковой панелью — никого', async () => {
    const app = await enter();
    if (!app.shell.prov!.panel) { key(app, SPACE); for (let i = 0; i < 14; i++) app.tick(FRAME); } // число: пробел — выезд панели, 0xa0 / 0xf кадров
    expect(app.shell.prov!.panel).toBe(true);
    expect(app.shell.prov!.slide?.off ?? 0).toBe(0);
    move(app, PANEL_AT);
    expect(app.hoverNow()).toEqual({ man: null, building: null });
    expect(app.panelCtx()!.ui.hover).toEqual({ man: null, building: null });
  }, 120_000);

  it('тянут рамку выделения через человека — рамки под курсором нет; отпустили — снова есть', async () => {
    const app = await enter();
    const own = ownOf(app), at = bodyOf(app, own), empty = findEmpty(app);
    move(app, empty);
    app.input({ kind: 'down', ...empty, button: 0, qualifier: 0 }); app.tick(0);
    move(app, at);
    expect(app.shell.mouseDown).toBeTruthy();
    expect(app.hoverNow().man).toBe(own);
    expect(app.provinceScreen()!.hover).toBeNull();
    app.input({ kind: 'up', ...at, button: 0, qualifier: 0 }); app.tick(0);
    expect(app.provinceScreen()!.hover).toBe(own);
  }, 120_000);

  it('человек в постройке — рамки нет (hoverRect: building ≠ 0)', async () => {
    const app = await enter();
    const own = ownOf(app), b = prov(app).buildings[0]!;
    expect(hoverRect({ ...own, building: b.index } as Man, { x: 0, y: 0 }, mapWindow(true), false)).toBeNull();
    expect(hoverRect({ ...own, building: b.index } as Man, { x: 0, y: 0 }, mapWindow(true), true)).toBeNull();
  }, 120_000);

  it('дальний вид (F2): рамка 4×4 на человеке под курсором', async () => {
    const app = await enter();
    key(app, F2); await app.settled(); app.tick(0);
    expect(app.shell.prov!.viewId).toBe(1);
    const own = ownOf(app);
    move(app, bodyOf(app, own));
    const m = app.hoverNow().man;
    expect(m).not.toBeNull();
    const r = rectOf(app, m!);
    expect([r.w, r.h]).toEqual([4, 4]); // число: FUN_080992d0
    expect(bluePixels(app)).toBeGreaterThan(0);
    key(app, F1); await app.settled(); app.tick(0);
  }, 120_000);

  it('наведение не меняет партию: те же команды с наведением и без — сохранение байт в байт', async () => {
    const run = async (hover: boolean) => {
      const app = await enter();
      const own = ownOf(app), foe = foeOf(app);
      click(app, bodyOf(app, own));
      for (let i = 0; i < 24; i++) { // число: кадров
        if (hover) { move(app, bodyOf(app, foe)); move(app, bodyOf(app, own)); move(app, PANEL_AT); move(app, findEmpty(app)); }
        app.tick(FRAME);
      }
      const cmds = app.log.filter(a => (a as { type: string }).type === 'command').length;
      return { bytes: saveGame(app.game!.state), cmds };
    };
    const a = await run(false), b = await run(true);
    expect(b.cmds).toBe(a.cmds);
    expect(Buffer.from(b.bytes).equals(Buffer.from(a.bytes))).toBe(true);
  }, 300_000);
});

/** Точка окна карты, под которой никого (ни человека, ни постройки). */
function findEmpty(app: AppSession): { x: number; y: number } {
  const c = app.shell.prov!, win = mapWindow(c.panel, c.slide?.off);
  for (let y = win.y + win.h - 10; y > win.y; y -= 10) for (let x = win.x + 10; x < win.x + win.w; x += 10) { // число: шаг поиска
    move(app, { x, y });
    const h = app.hoverNow();
    if (!h.man && !h.building) return { x, y };
  }
  throw new Error('нет пустой точки');
}
/** Точка окна карты над постройкой (без человека). */
function findBuilding(app: AppSession): { x: number; y: number } | null {
  const c = app.shell.prov!, win = mapWindow(c.panel, c.slide?.off);
  for (let y = win.y + 10; y < win.y + win.h; y += 8) for (let x = win.x + 10; x < win.x + win.w; x += 8) { // число: шаг поиска
    move(app, { x, y });
    const h = app.hoverNow();
    if (h.building && !h.man) return { x, y };
  }
  return null;
}
