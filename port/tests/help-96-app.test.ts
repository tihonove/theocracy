// Этап 96, критерий 2: путь человека в AppSession — Load слота → Realm / провинция → Shift+F1 → раздел → страница → прокрутка →
// выход туда, откуда пришли. Классика (кадр 800) и веб-режим (1422). Партия стоит: сохранение до и после — байт в байт.
import { describe, expect, it, vi } from 'vitest';
import { AppSession, INIT_DAT, slotPath } from '../src/app/session.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { newGame, saveGame, type UiSound } from '../src/core/index.ts';
import { keyCodeOf, qualifierOf, type InputEvent } from '../src/input/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import type { GameFiles } from '../src/platform/files.ts';
import { buildGameManifest } from '../src/platform/node/game-manifest.ts';
import { parseGameManifest } from '../src/platform/upload.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { HELP_BUTTONS, HELP_FIELD, helpMenu, helpPage, helpSub } from '../src/view/help/index.ts';
import { OWN_PROVINCE_AT } from './lib/port-saves.ts';
import { HAS_HELP } from './lib/help96.ts';

const HOME = 25, WEB_W = 1422, FRAME = 83_334; // число: своя провинция; ширина веб-кадра; мкс кадра провинции
type Pt = { x: number; y: number };
const mid = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const SHIFT_F1: InputEvent = { kind: 'key', code: keyCodeOf('F1', 'F1'), qualifier: qualifierOf({ shiftKey: true }) };
const key = (k: string): InputEvent => ({ kind: 'key', code: keyCodeOf(k, k), qualifier: 0 });

/** Где человек в провинции: камера, вид, выделение, панель. */
const place = (app: AppSession) => { const c = app.shell.prov; return { screen: app.shell.screen, province: app.shell.province, view: c?.view, id: c?.viewId, men: c?.selectedMen, panel: c?.panel }; };

async function open(web: boolean, province: boolean, files: GameFiles = diskFiles()) {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(newGame(await files.read(INIT_DAT), null))]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves, undefined, { mode: web ? 'web' : 'classic' });
  if (web) app.resize(WEB_W);
  const cx = () => centerShift(app.frameWidth());
  /** Щелчок по точке картинки 800×600. */
  const press = (p: Pt, button = 0) => { const q = { x: p.x + cx(), y: p.y }; app.input({ kind: 'move', ...q }); app.tick(0); app.input({ kind: 'down', ...q, button }); app.tick(0); app.input({ kind: 'up', ...q, button }); app.tick(0); };
  press(mid(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await app.settled();
  press(mid(app.lay.saveLoad.slots[0]!)); await app.settled(); app.tick(0);
  if (province) { press(OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); expect(app.shell).toMatchObject({ screen: 'game', province: HOME }); }
  expect(app.shell.screen).toBe(province ? 'game' : 'realm');
  return { app, press };
}

describe.skipIf(!HAS_HELP).each([['классика', false], ['веб-режим', true]] as const)('Shift+F1: %s', (_, web) => {
  it.each([['провинция', true], ['Realm', false]] as const)('%s → Hotkeys → прокрутка → выход; пока открыта — сохранение то же', async (_n, province) => {
    const { app, press } = await open(web, province);
    if (!province) { app.input(key('Backspace')); app.tick(FRAME); expect(app.game!.state.timer.locks).toBe(0); } // Realm: время идёт
    app.tick(FRAME);
    const before = saveGame(app.game!.state), shell = place(app), tick = app.game!.state.tick;
    const ui: UiSound[] = [];
    vi.spyOn(app.game!.runner.modules.sound, 'ui').mockImplementation(u => { ui.push(u); });
    app.input(SHIFT_F1); app.input({ kind: 'keyup', code: SHIFT_F1.kind === 'key' ? SHIFT_F1.code : 0 }); await app.settled(); app.tick(FRAME);
    expect(app.help).toMatchObject({ menu: null, page: null });
    expect(app.shell.pointer.x).toBe(Math.min(799, Math.max(0, app.rawPointer()!.x - centerShift(app.frameWidth())))); // число: курсор — в точках картинки 800
    expect([app.layoutOf(), app.stoneScreen(), app.musicScreen()]).toEqual(['center', false, null]);
    press(mid(helpMenu(app.res)[0]!.rect)); await app.settled();
    press(mid(helpSub(app.res, app.help!.sub).find(s => s.text === 'Hotkeys')!.rect)); await app.settled();
    expect(app.help!.page).toMatch(/gameplay\/hotkeys\.cfg$/);
    expect(app.helpMissing).toEqual([]);
    expect(helpPage(app.res, app.help!.page)!.h).toBeGreaterThan(HELP_FIELD.h);
    const v = app.frameVersion(), top = app.render().px.slice();
    app.input(key('ArrowDown'));
    expect(app.help!.y).toBe(-10); expect(app.frameVersion()).toBeGreaterThan(v);
    expect(app.render().px).not.toEqual(top);
    if (web) expect([app.render().width, app.render().px[0]]).toEqual([WEB_W, 0]); // чёрные поля
    const at = { x: HELP_FIELD.x + 50 + centerShift(app.frameWidth()), y: HELP_FIELD.y + 50 };
    expect(app.wheel(at.x, at.y, 60)).toBe(web); expect(app.help!.y).toBe(web ? -70 : -10); // колесо — только веб-режим
    for (let i = 0; i < 40; i++) app.tick(FRAME); // партия стоит
    expect(app.game!.state.tick).toBe(tick);
    expect(saveGame(app.game!.state)).toEqual(before); // пока справка открыта, партия не меняется
    const from = app.log.length;
    if (province) app.input(key('Escape'));
    else press((b => ({ x: b.x + 60, y: b.y + 17 }))(HELP_BUTTONS.find(b => b.id === 'help-exit')!)); // число: середина 120×34
    expect(app.help).toBeNull();
    expect(app.shell.screen).toBe(province ? 'game' : 'realm');
    if (province) expect(saveGame(app.game!.state)).toEqual(before);
    else { // этап 107: таймер Realm справка не запирает (FUN_08131400) — накопленные сутки одним кадром, не больше 10 ✅ эталон help100
      const days = app.log.slice(from).filter(e => e.type === 'days') as { count: number }[];
      expect(days).toHaveLength(1);
      expect(days[0]!.count).toBe(Math.min(10, Math.floor((42 * FRAME) / 1000 / app.game!.state.save.game.realm.msPerDay))); // число: предел кадра; 42 кадра справки (1 + 1 до неё + 40), мкс → мс
    }
    if (province) expect(place(app)).toEqual(shell);
    else expect(ui).toEqual([{ kind: 'button', id: 'help-exit' }]); // пункты меню — без звука
    app.tick(FRAME); await app.settled();
    expect(app.help).toBeNull();
    app.input({ kind: 'key', code: keyCodeOf('F1', 'F1'), qualifier: 0 }); await app.settled();
    expect(app.help).toBeNull(); // без Shift — вид, не справка
  }, 60_000);
});

describe('Shift+F1: где не открывается', () => {
  it.skipIf(!HAS_HELP)('«принеси свои файлы»: справка принимается (вся data/help/config и английские тексты — в манифесте загрузки)', async () => {
    const want = diskFiles().list().filter(p => p.startsWith('data/help/config/') || p.startsWith('data/help/texts/english/') || p.startsWith('data/help/menugfx/'));
    const have = new Set((await parseGameManifest(JSON.stringify(buildGameManifest()))).entries.map(e => e.path));
    expect(want.length).toBeGreaterThan(60); expect(want.filter(p => !have.has(p))).toEqual([]); // число: не пустой список
  });
  it.skipIf(!HAS_HELP)('главное меню (Shift+F1 — ничего; справка из меню — Help и Shift+H, этап 98), окно выхода', async () => {
    const files = diskFiles();
    const menu = await AppSession.open(files, PLAY_MODULES, REGISTRY, memoryStore(), undefined, { mode: 'classic' });
    menu.input(SHIFT_F1); await menu.settled(); expect(menu.help).toBeNull();
    const { app } = await open(false, false);
    app.input(key('Escape')); app.tick(0); expect(app.shell.realmPanels?.exit).toBeTruthy();
    app.input(SHIFT_F1); await app.settled(); expect(app.help).toBeNull();
  }, 60_000);
  it.skipIf(!HAS_HELP)('нет data/help у пользователя — экран не открывается, список недостающего есть, игра идёт дальше', async () => {
    const all = diskFiles();
    const cut: GameFiles = { origin: 'без справки', list: () => all.list().filter(p => !p.startsWith('data/help/')), has: p => !p.startsWith('data/help/') && all.has(p),
      read: p => (p.startsWith('data/help/') ? Promise.reject(new Error(p)) : all.read(p)) };
    const { app } = await open(false, true, cut);
    app.input(SHIFT_F1); await app.settled();
    expect(app.help).toBeNull(); expect(app.helpMissing.length).toBeGreaterThan(5);
    app.input(key('F2')); app.tick(FRAME); expect(app.shell.prov?.viewId).toBe(1);
  }, 60_000);
});
