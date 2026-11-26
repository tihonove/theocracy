// Этап 24, кусок Г (критерий 8): палатка лагеря «в руке» — призрак под курсором и отказ места, как у оригинала.
// Источник (📖): cVOProvince::Notify 0xc5 (клавиша l / кнопка sator — FUN_081afeb0: постройка 0x34 в руке, mouseState 5);
// FUN_081dcb50 (событие 1 карты: клетка призрака под курсором, placingOnMap — FUN_081e76a0); cProvince::Paint 0x81d93b0 шаг 7
// (FUN_081b10a0 ближний / FUN_081b1ae0 дальний: палитра vslot5 ? 2·племя : 0x10, cGD vslot 0x3c PutAnimBitmapAlfa_I);
// FUN_081e0510 событие 0 case 5 (vslot5 = 0 → cWarningMsg warning_bldplace_* + звук 0xb, постройка в руке, дальше как
// mouseState 0 — рамка; годно → в список построек, mouseState 0, сообщение 0x2c); событие 2 case 5 — 0x2c (снять).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { ghostCell, shellInput, type ShellHit } from '../src/app/shell.ts';
import { placingCamp, TENT } from '../src/app/panels.ts';
import { soundActions } from '../src/app/sound.ts';
import { createFrame, type Frame } from '../src/view/frame.ts';
import { buildingImagePos, buildingRect, FAR, ghostFiles, ghostRect, maskOffset, NEAR, paintGhost, mapWindow, VIEW_FAR, VIEW_NEAR, type Ghost } from '../src/view/province/index.ts';
import { BUILDING_GFX } from '../src/view/province/tables.gen.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import type { TextButton } from '../src/view/index.ts';
import type { Command } from '../src/core/index.ts';

const files = diskFiles();
const KEY_L = 0x17, KEY_ENTER = 0x48, KEY_F2 = 0x27; // число: eKeyCode l, Return, F2 (KeyTableConvert)
const RIGHT = 2; // число: правая кнопка (событие 2 карты)
const BAD = { x: 200, y: 480 }, GOOD = { x: 350, y: 480 }, ROCK = { x: 60, y: 470 }; // число: точки экрана (код места 3, 0, 1 — порт и эталон, tent_frames.py)
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const step = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
function click(app: AppSession, p: { x: number; y: number }, button = 0) {
  step(app, { kind: 'move', ...p }); step(app, { kind: 'down', ...p, button }); step(app, { kind: 'up', ...p, button });
}
async function inProvince(): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  click(app, center(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
  step(app, { kind: 'key', code: KEY_ENTER, qualifier: 0 });
  await app.settled(); app.tick(0);
  return app;
}
const prov = (app: AppSession) => app.game!.state.save.game.realm.provinces.items[25]; // число: провинция Prophecy
const tents = (app: AppSession) => prov(app).buildings.filter(b => b.type === TENT);
const builds = (app: AppSession) => app.log.filter((a): a is { type: 'command'; command: Command } => a.type === 'command' && (a as { command?: Command }).command?.type === 'build');

describe('палатка в руке: ввод (FUN_081e0510 case 5)', () => {
  it('l → движение → отказ (в руке, предупреждение, команды нет) → годное место → команда → рука пуста', async () => {
    const app = await inProvince();
    step(app, { kind: 'key', code: KEY_L, qualifier: 0 });
    await app.settled(); app.tick(0);
    expect(placingCamp(app.shell.prov!.panels!)).toBe(true);
    // движение: призрак в клетке под курсором (FUN_081dcb50), годность — vslot5 (economy/place.ts)
    step(app, { kind: 'move', ...BAD });
    const g1 = app.provinceScreen()!.ghost!;
    expect(g1).toMatchObject({ type: TENT, tribe: 0, ok: false });
    expect({ x: g1.x, y: g1.y }).toEqual(ghostCell(TENT, BAD, app.shell.prov!.view, mapWindow(false), VIEW_NEAR));
    // отказ: в руке, предупреждение в полосе (код 3 — warning_bldplace_obstruct), команды build нет
    click(app, BAD);
    app.tick(100_000);
    expect(placingCamp(app.shell.prov!.panels!)).toBe(true);
    expect(builds(app)).toEqual([]);
    expect(app.msgBar.msgs.map(m => m.key)).toContain('warning_bldplace_obstruct');
    expect(tents(app)).toEqual([]);
    // после отказа палатка идёт за курсором: другое негодное (код 1) и годное место
    step(app, { kind: 'move', ...ROCK });
    expect(app.provinceScreen()!.ghost).toMatchObject({ ok: false });
    step(app, { kind: 'move', ...GOOD });
    const g2 = app.provinceScreen()!.ghost!;
    expect(g2.ok).toBe(true);
    click(app, GOOD);
    expect(builds(app).map(a => a.command)).toEqual([{ type: 'build', tribe: 0, province: 25, building: TENT, x: g2.x, y: g2.y }]);
    app.tick(100_000); // такт: команда в ядро → buildingPlaced → 0x2c
    expect(tents(app)).toHaveLength(1);
    expect(tents(app)[0]).toMatchObject({ x: g2.x, y: g2.y });
    expect(placingCamp(app.shell.prov!.panels!)).toBe(false);
    expect(app.provinceScreen()!.ghost).toBeNull();
  }, 120000);

  it('правая кнопка по карте — 0x2c: палатка снята (FUN_081e0510 событие 2, case 5); l дважды — тоже (0xc5 с 0)', async () => {
    const app = await inProvince();
    step(app, { kind: 'key', code: KEY_L, qualifier: 0 });
    click(app, GOOD, RIGHT);
    expect(placingCamp(app.shell.prov!.panels!)).toBe(false);
    expect(builds(app)).toEqual([]);
    step(app, { kind: 'key', code: KEY_L, qualifier: 0 });
    step(app, { kind: 'key', code: KEY_L, qualifier: 0 });
    expect(placingCamp(app.shell.prov!.panels!)).toBe(false);
  }, 120000);

  it('призрак — только над окном карты (placingOnMap, FUN_081e76a0) и не в виде карты; дальний вид — своя клетка', async () => {
    const app = await inProvince();
    step(app, { kind: 'key', code: KEY_L, qualifier: 0 });
    step(app, { kind: 'move', x: 400, y: 590 }); // число: нижняя полоса — вне окна карты
    expect(app.provinceScreen()!.ghost).toBeNull();
    step(app, { kind: 'move', x: 400, y: 10 }); // число: верхняя полоса
    expect(app.provinceScreen()!.ghost).toBeNull();
    step(app, { kind: 'key', code: KEY_F2, qualifier: 0 });
    await app.settled(); app.tick(0);
    expect(app.shell.prov!.viewId).toBe(VIEW_FAR);
    expect(placingCamp(app.shell.prov!.panels!)).toBe(true); // смена вида постройку из руки не снимает
    const p = { x: 300, y: 480 }; // число: годное место дальнего вида (tent_frames.py)
    step(app, { kind: 'move', ...p });
    const g = app.provinceScreen()!.ghost!;
    expect({ x: g.x, y: g.y }).toEqual(ghostCell(TENT, p, app.shell.prov!.view, mapWindow(false), VIEW_FAR));
    expect(g.ok).toBe(true);
  }, 120000);
});

describe('палатка в руке: оболочка без сеанса', () => {
  it('отказ: действие placeRefused с кодом (звук cannot — soundActions), щелчок дальше — рамка (dragX)', async () => {
    const app = await inProvince();
    step(app, { kind: 'key', code: KEY_L, qualifier: 0 });
    step(app, { kind: 'move', ...BAD });
    const hit = (app as unknown as { hit(): ShellHit }).hit();
    const r = shellInput(app.shell, { kind: 'down', ...BAD, button: 0 }, app.lay, 1, hit);
    expect(r.actions).toEqual([{ type: 'placeRefused', code: 3 }]); // число: «Cannot close down areas»
    expect(soundActions(r.actions)).toEqual([{ kind: 'cannot' }]);
    expect(r.state.prov!.panels!.placing).toBe(TENT);
    expect(r.state.prov!.input?.drag).toBeTruthy();
    const ok = shellInput(app.shell, { kind: 'down', ...GOOD, button: 0 }, app.lay, 1, hit);
    expect(ok.actions.map(a => a.type)).toEqual(['command']);
    expect(ok.state.prov!.input?.drag ?? null).toBeNull(); // годное — рамка не начинается (return после 0x2c)
  }, 120000);
});

describe('призрак: рисование (FUN_081b10a0 / FUN_081b1ae0)', () => {
  const gfx = BUILDING_GFX[TENT]!;
  it('файлы — стадия 0, ближний и дальний; сдвиг дальнего вида — l1·9 − 0x15 (у постройки − 0x13 — на 2 правее) ✅ tent 05/07', async () => {
    expect(ghostFiles(TENT)).toEqual(['data/builds/tent.spn', 'data/builds/stent.spn']);
    const app = await inProvince();
    await app.res.load(ghostFiles(TENT));
    const win = mapWindow(false), view = { x: 0, y: 0 }, g: Ghost = { type: TENT, tribe: 0, x: 36, y: 105, ok: true }; // число: клетка tent 05
    const b = { ...prov(app).buildings[0], type: TENT, x: g.x, y: g.y, w: gfx.w, h: gfx.h, stage: 0 };
    const fr = app.res.sprite('data/builds/stent.spn').sprite.frames[0];
    const far = ghostRect(app.res, g, view, win, FAR)!, bld = buildingImagePos(b, FAR);
    expect(win.x + bld.x + fr.x - far.x).toBe(2); // число: 0x15 − 0x13
    const near = ghostRect(app.res, g, view, win, NEAR)!, bn = buildingImagePos(b, NEAR), fn = app.res.sprite('data/builds/tent.spn').sprite.frames[0];
    expect(near.x - (win.x + bn.x + fn.x)).toBe(0); // ближний — как проход 1 (FUN_081b0bf0: 0x30, 0x60, 0x1e)
    expect(maskOffset(gfx.mask, gfx.w, gfx.h, NEAR)).toEqual({ x: bn.x - buildingRect(b, NEAR).x, y: bn.y - buildingRect(b, NEAR).y });
  }, 120000);
  it('Alfa: (экран + картинка) >> 1 по каналам; палитра 2·племя (годно) / 0x10 (нельзя); отсечение окном', async () => {
    const app = await inProvince();
    await app.res.load(ghostFiles(TENT));
    const sp = app.res.sprite('data/builds/tent.spn'), fr = sp.sprite.frames[0];
    const win = { x: 0, y: 30, w: 800, h: 546 }, view = { x: 0, y: 0 }; // число: окно карты ближнего вида (MAP_WINDOW)
    const g: Ghost = { type: TENT, tribe: 0, x: 4, y: 8, ok: true }; // число: клетка
    const paint = (ok: boolean, bg: number): Frame => { const f = createFrame(); f.px.fill(bg); paintGhost(f, app.res, { ...g, ok }, view, win, NEAR); return f; };
    const r = buildingRect({ x: g.x, y: g.y, w: gfx.w, h: gfx.h }, NEAR), o = maskOffset(gfx.mask, gfx.w, gfx.h, NEAR);
    let k = -1;
    for (let i = 0; i < fr.pixels.length && k < 0; i++) if (fr.pixels[i]) k = i;
    const sx = k % fr.width, sy = Math.floor(k / fr.width);
    const at = (win.y + r.y + o.y + fr.y + sy) * 800 + win.x + r.x + o.x + fr.x + sx; // число: ширина кадра
    const half = (a: number, b: number) => (((a >> 11) + (b >> 11)) >> 1) << 11 | ((((a >> 5) & 0x3f) + ((b >> 5) & 0x3f)) >> 1) << 5 | (((a & 0x1f) + (b & 0x1f)) >> 1);
    expect(paint(true, 0).px[at]).toBe(half(0, sp.pal[0][fr.pixels[k]]));
    expect(paint(false, 0xffff).px[at]).toBe(half(0xffff, sp.pal[0x10][fr.pixels[k]])); // число: белый фон; палитра 0x10
    // вне окна карты — не рисуется
    const f = createFrame(); paintGhost(f, app.res, { ...g, y: -40 }, view, win, NEAR); // число: клетка выше окна
    expect(f.px.subarray(0, 30 * 800).every(v => v === 0)).toBe(true); // число: верхняя полоса 30 строк
  }, 120000);
});
