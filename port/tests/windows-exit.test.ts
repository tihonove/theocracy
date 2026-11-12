// Окна выхода (этап 14, кусок В; критерии 9, 10, 11): cVOExit (Realm), cVOProvExit + cConfirmVO (провинция), cConfirmVO
// (главное меню). 1) раскладка по коду — адреса в src/view/panels/windows/exit.ts (notes/windows-exit.md); 2) поведение на
// AppSession (кнопка/клавиша → окно, Yes/No/Cancel, команды ядра, запирание времени); 3) кадры эталона:
//   Realm — tests/realm-panels-frames.test.ts (сценарии realm-s3-built, realm-s6-year, hotkeys-s2-days: quit, quit-closed,
//     key-escape — весь экран 100 %); здесь — меню (menu-exit, весь экран) и провинция (provexit-new, provexit-s3-built,
//     provexit-btn-new: окна поверх живой провинции — сверяется прямоугольник окна, фон под прозрачными углами — из кадра).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession, slotPath } from '../src/app/session.ts';
import { emulateOff, hostilesPresent, paintWindows, windowStack, type WindowsState } from '../src/app/panels/windows.ts';
import { loadGame, menOf, timerLocked, type GameState, type Man } from '../src/core/index.ts';
import { createFrame, rgb565, type Frame, type Rect } from '../src/view/index.ts';
import { panelRegions, type ButtonElement } from '../src/view/panels/index.ts';
import { CONFIRM_PROV_AT, confirmPanel, EXIT_AT, exitFiles, provExitPanel, realmExitPanel } from '../src/view/panels/windows/index.ts';
import { windowCtx } from '../src/app/panels/windows.ts';
import { realmPanelsIdle } from '../src/app/panels/realm.ts';
import { paintRealmPointer } from '../src/view/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { diffArea } from './lib/panel-frames.ts';
import { realmPanelFrame } from './lib/realm-panel-frames.ts';
import { setDir } from './lib/realm-replay.ts';
import { workDir } from './lib/data.ts';
import { click, key, newGame } from './lib/port-saves.ts';

const ESC = 1, ENTER = 0x48; // число: eKeyCode Escape, Return
const hasSet = (s: string) => existsSync(join(setDir(s), 'run.json'));
const center = (r: Rect) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });

async function app0(saves = memoryStore()) {
  const app = await AppSession.open(diskFiles(), {}, {}, saves);
  await app.res.load(exitFiles());
  return app;
}
const btn = (p: ReturnType<typeof realmExitPanel>, id: string, app: AppSession) =>
  p.elements(windowCtx(app.res)).find((e): e is ButtonElement => e.kind === 'button' && e.id === id)!;

describe('раскладка по коду (notes/windows-exit.md)', () => {
  it('cVOExit 0x823acd0: (0x10b, 0xf2) 266×116, Yes (0x48, 0x4e) 0x7b6 Return, No (0x8b, 0x4e) 0x7b8 Escape', async () => {
    const app = await app0();
    const p = realmExitPanel();
    expect(p.rect).toEqual({ x: 267, y: 242, w: 266, h: 116 });
    expect(app.res.image('data/panel/exit/alap.raw')).toMatchObject({ width: 266, height: 116 });
    expect(btn(p, 'exit-yes', app)).toMatchObject({ x: 0x48, y: 0x4e, msg: 0x7b6, hotkey: ENTER });
    expect(btn(p, 'exit-no', app)).toMatchObject({ x: 0x8b, y: 0x4e, msg: 0x7b8, hotkey: ESC });
    expect(panelRegions(p, windowCtx(app.res)).map(r => [r.id, r.rect])).toEqual([
      ['exit-yes', { x: 339, y: 320, w: 55, h: 25 }], ['exit-no', { x: 406, y: 320, w: 55, h: 25 }]]);
  });
  it('cVOProvExit (FUN_081e72f0): 333×116, Escape 0x7be Return, Emulate 0x7ba (выключена — без кнопки ввода), Cancel 0x7c2 Escape', async () => {
    const app = await app0();
    const p = provExitPanel(false);
    expect(p.rect).toEqual({ x: EXIT_AT.x, y: EXIT_AT.y, w: 333, h: 116 });
    expect(app.res.image('data/panel/exit/alapprov.raw')).toMatchObject({ width: 333, height: 116 });
    expect(btn(p, 'pexit-escape', app)).toMatchObject({ x: 0x48, msg: 0x7be, hotkey: ENTER });
    expect(btn(p, 'pexit-emulate', app)).toMatchObject({ x: 0x8b, msg: 0x7ba });
    expect(btn(p, 'pexit-cancel', app)).toMatchObject({ x: 0xce, msg: 0x7c2, hotkey: ESC });
    expect(panelRegions(p, windowCtx(app.res)).map(r => r.rect.x + (r.rect.w >> 1))).toEqual([366, 433, 500]); // ✅ центры кнопок на кадре
    expect(panelRegions(provExitPanel(true), windowCtx(app.res)).map(r => r.id)).toEqual(['pexit-escape', 'pexit-cancel']);
  });
  it('cConfirmVO 0x823cda0: меню — MoveToCenter (267, 242); провинция — (300, 0x13b); Yes 0xa6a Return, No 0xa6b Escape', async () => {
    const app = await app0();
    expect(confirmPanel('menu').rect).toEqual({ x: 267, y: 242, w: 266, h: 116 });
    expect(confirmPanel('escape').rect).toMatchObject(CONFIRM_PROV_AT);
    expect(CONFIRM_PROV_AT).toEqual({ x: 300, y: 315 });
    expect(btn(confirmPanel('emulate'), 'confirm-yes', app)).toMatchObject({ msg: 0xa6a, hotkey: ENTER });
    expect(btn(confirmPanel('emulate'), 'confirm-no', app)).toMatchObject({ msg: 0xa6b, hotkey: ESC });
  });
});

// ---------------------------------------------------------------- поведение
/** Провинция с чужими: копии людей игрока, перекрашенные в племя t (как консоль эталона `man spearman 1 10`). */
export function withForeigners(s: GameState, province: number, tribe: number, n: number): GameState {
  const st = structuredClone(s);
  const p = st.save.game.realm.provinces.items[province];
  const own = menOf(p.men[0]).slice(0, n);
  p.men[tribe].singles.push(...own.map((m): Man => ({ ...structuredClone(m), tribe })));
  return st;
}

describe('Realm: кнопка Exit и Escape → cVOExit (timeLock); No — timeUnlock; Yes — меню', () => {
  it('кнопка: окно, время заперто ещё раз; No — снято; Escape: окно; Return (Yes) — меню, партии нет', async () => {
    const saves = memoryStore();
    await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(join(workDir(), '5-core/saves/s3-built/X.tsg')))]]);
    const app = await app0(saves);
    click(app, center(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await app.settled();
    click(app, center(app.lay.saveLoad.slots[0])); await app.settled();
    expect(app.shell.screen).toBe('realm');
    const locks = app.game!.state.timer.locks;
    app.shell = { ...app.shell, realmPanels: { ...realmPanelsIdle(), mode: 2 } }; // режим Info — окно его сбрасывает
    click(app, center(app.lay.realm.find(b => b.id === 'exit')!.rect));
    expect(app.shell.realmPanels).toMatchObject({ exit: true, mode: 0 });
    expect(app.game!.state.timer.locks).toBe(locks + 1);
    click(app, { x: 433, y: 332 }); // No
    expect(app.shell.realmPanels?.exit).toBe(false);
    expect(app.game!.state.timer.locks).toBe(locks);
    key(app, ESC);
    expect(app.shell.realmPanels?.exit).toBe(true);
    key(app, ESC); // Escape в окне — No
    expect(app.shell.realmPanels?.exit).toBe(false);
    key(app, ESC); key(app, ENTER);
    await app.settled();
    expect(app.shell.screen).toBe('menu');
    expect(app.game).toBeNull();
    expect(app.log.filter(e => e.type === 'quitGame').length).toBe(1);
  });
});

describe('главное меню: Exit → cConfirmVO; Yes/No/Escape закрывают (выхода из программы в браузере нет)', () => {
  it('окно, модально (Prophecy под ним не нажимается); Escape — закрыть; Yes — закрыть, экран — меню', async () => {
    const app = await app0();
    const exit = app.lay.menu.buttons.find(b => b.id === 'exit')!;
    click(app, center(exit.rect));
    expect(app.shell.windows?.menuExit).toBe(true);
    click(app, center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect)); // под окном — не работает
    expect(app.shell.screen).toBe('menu');
    expect(app.log.some(e => e.type === 'startProphecy')).toBe(false);
    key(app, ESC);
    expect(app.shell.windows?.menuExit).toBe(false);
    click(app, center(exit.rect));
    click(app, { x: 366, y: 332 }); // Yes
    expect(app.shell.windows?.menuExit).toBe(false);
    expect(app.shell.screen).toBe('menu');
  });
});

describe('провинция: Escape / кнопка upper/map.raw (FUN_081e72f0)', () => {
  it('без чужих (новая партия, провинция 25) — сразу Realm ✅ (provexit-*: окно только после `man spearman 1 10`)', async () => {
    const app = await app0();
    await newGame(app);
    expect(hostilesPresent(app.game!.state.save.game.realm.provinces.items[25], 0)).toBe(false);
    key(app, ESC); await app.settled();
    expect(app.shell.screen).toBe('realm');
  });
  it('с чужими: окно (без timeLock); Return → подтверждение бегства; Escape — назад; Cancel; кнопка map.raw; Emulate → Yes — команда provinceEmulate', async () => {
    const app = await app0();
    await newGame(app);
    app.game!.state = withForeigners(app.game!.state, 25, 1, 10); // число: провинция 25, племя 1, 10 человек — как консоль эталона
    const locks = app.game!.state.timer.locks;
    key(app, ESC);
    expect(app.shell.screen).toBe('game');
    expect(app.shell.windows?.provExit).toEqual({ confirm: null, emulateOff: false });
    expect(app.game!.state.timer.locks).toBe(locks);
    key(app, ENTER); // Return = Escape (сдаться бегством)
    expect(app.shell.windows?.provExit?.confirm).toBe('escape');
    key(app, ESC); // No подтверждения
    expect(app.shell.windows?.provExit).toEqual({ confirm: null, emulateOff: false });
    click(app, { x: 500, y: 332 }); // Cancel
    expect(app.shell.windows?.provExit).toBeNull();
    const exitBtn = app.lay.provinceBar!.find(b => b.id === 'prov-exit')!;
    click(app, center(exitBtn.rect));
    expect(app.shell.windows?.provExit?.confirm).toBeNull();
    click(app, { x: 433, y: 332 }); // Emulate
    expect(app.shell.windows?.provExit?.confirm).toBe('emulate');
    click(app, { x: 300 + 0x48 + 27, y: 315 + 0x4e + 12 }); // число: Yes подтверждения (300, 315) + (0x48, 0x4e) + полкнопки
    expect(app.shell.windows?.provExit).toBeNull();
    expect(app.log.filter(e => e.type === 'command').at(-1)).toEqual({ type: 'command', command: { type: 'provinceEmulate', tribe: 0, province: 25 } });
    expect(app.log.some(e => e.type === 'unhandled')).toBe(true); // заглушка модуля боя: команда не исполнена, партия та же
    expect(app.shell.screen).toBe('game');
    // бегство: Return, Return
    key(app, ESC); key(app, ENTER); key(app, ENTER);
    expect(app.log.filter(e => e.type === 'command').at(-1)).toMatchObject({ command: { type: 'provinceEscape' } });
  });
  it('Emulate выключена: Prophecy и люди племени 6 (📖 cVOProvExit Disable) — кнопки ввода нет', async () => {
    const app = await app0();
    await newGame(app);
    app.game!.state = withForeigners(app.game!.state, 25, 6, 3); // число: племя 6, 3 человека (рецепт `man cortes 6 3`)
    expect(emulateOff(app.game!.state, app.game!.state.save.game.realm.provinces.items[25])).toBe(true);
    key(app, ESC);
    expect(app.shell.windows?.provExit?.emulateOff).toBe(true);
    click(app, { x: 433, y: 332 });
    expect(app.shell.windows?.provExit?.confirm).toBeNull();
  });
  it('hostilesPresent: игрока нет — нет; чужие племени 9 — не считаются; входящие чужие — считаются', async () => {
    const st = loadGame(new Uint8Array(readFileSync(join(workDir(), '5-core/saves/s3-built/X.tsg'))));
    const p = st.save.game.realm.provinces.items[25];
    expect(hostilesPresent(p, 0)).toBe(false);
    const nine = withForeigners(st, 25, 9, 2).save.game.realm.provinces.items[25]; // число: племя 9, 2 человека
    expect(hostilesPresent(nine, 0)).toBe(false);
    const two = withForeigners(st, 25, 2, 1).save.game.realm.provinces.items[25]; // число: племя 2
    expect(hostilesPresent(two, 0)).toBe(true);
    expect(hostilesPresent(two, 5)).toBe(false); // число: у племени 5 людей в провинции нет
    const ent = structuredClone(p);
    ent.enterPositions = [{ x: 0, y: 0, unk: 0, men: { groups: [], singles: [{ ...menOf(p.men[0])[0], tribe: 3 }] } }]; // число: племя 3
    expect(hostilesPresent(ent, 0)).toBe(true);
  });
});

// ---------------------------------------------------------------- кадры
/** Кадр эталона как Frame (RGB565). */
function frameOf(ref: { width: number; height: number; rgba: Uint8Array }): Frame {
  const f = createFrame();
  for (let i = 0; i < f.px.length; i++) f.px[i] = rgb565(ref.rgba[i * 4], ref.rgba[i * 4 + 1], ref.rgba[i * 4 + 2]); // число: RGBA
  return f;
}

describe('кадры эталона: главное меню (menu-exit) — весь экран', () => {
  it.skipIf(!hasSet('menu-exit'))('Exit (40, 560) → окно, курсор (760, 560): 480 000 пикселей', async () => {
    const app = await app0();
    click(app, { x: 40, y: 560 }); // число: сценарий menu-exit
    app.input({ kind: 'move', x: 760, y: 560 }); for (let i = 0; i < 12; i++) app.tick(0); // число: курсор кадра; 12 кадров — анимация курсора к кадру 0
    const d = diffArea(app.render(), realmPanelFrame('menu-exit', 'menu-exit'), { x: 0, y: 0, w: 800, h: 600 });
    expect(d.residual, JSON.stringify(d.box)).toBe(0);
  });
});

/** Провинция под окном живёт (кадры недетерминированы, Д-39): фон — кадр эталона, поверх — окна порта; сверка — их прямоугольники. */
const PROV_CASES: [string, string, WindowsState, { x: number; y: number }?][] = [
  ['provexit-new', 'provexit-escape', { provExit: { confirm: null, emulateOff: false } }],
  ['provexit-new', 'provexit-hover', { provExit: { confirm: null, emulateOff: false } }, { x: 400, y: 300 }], // число: курсор кадра (сценарий)
  ['provexit-new', 'provexit-confirm-escape', { provExit: { confirm: 'escape', emulateOff: false } }],
  ['provexit-s3-built', 'provexit-escape', { provExit: { confirm: null, emulateOff: false } }],
  ['provexit-s3-built', 'provexit-hover', { provExit: { confirm: null, emulateOff: false } }, { x: 400, y: 300 }], // число: то же
  ['provexit-s3-built', 'provexit-confirm-escape', { provExit: { confirm: 'escape', emulateOff: false } }],
  ['provexit-btn-new', 'provexit-button', { provExit: { confirm: null, emulateOff: false } }],
  ['provexit-btn-new', 'provexit-confirm-emulate', { provExit: { confirm: 'emulate', emulateOff: false } }],
];
describe('кадры эталона: провинция — cVOProvExit и подтверждения (3 набора, 2 состояния каталога: новая партия, s3-built)', () => {
  for (const [set, name, w, ptr] of PROV_CASES) {
    it.skipIf(!hasSet(set))(`${set}/${name}: окна — 100 % прямоугольника`, async () => {
      const app = await app0();
      const ref = realmPanelFrame(set, name);
      const f = frameOf(ref);
      paintWindows(f, w, app.res, null, null);
      if (ptr) paintRealmPointer(f, app.res, ptr.x, ptr.y); // курсор move.spn (FUN_081e72f0: SetPointer 0x86456a0) — поверх окна
      for (const p of windowStack(w)) {
        const d = diffArea(f, ref, p.rect);
        expect(d.residual, `${p.id}: ${JSON.stringify(d.box)}`).toBe(0);
      }
    });
  }
  it.skipIf(!hasSet('provexit-new'))('provexit-cancelled: окна нет (Cancel закрыл) — прямоугольник окна ≠ окну порта', async () => {
    const app = await app0();
    const ref = realmPanelFrame('provexit-new', 'provexit-cancelled');
    const f = frameOf(ref);
    paintWindows(f, { provExit: { confirm: null, emulateOff: false } }, app.res, null, null);
    expect(diffArea(f, ref, provExitPanel(false).rect).residual).toBeGreaterThan(1000); // число: окно на кадре отсутствует
  });
});
