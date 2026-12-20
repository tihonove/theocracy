// Экраны «Load Game» / «Save Game» (критерий 12, вид и слоты): раскладка FUN_0819ea00, cVOLoadSaveReq 0x819e370/0x819e730,
// cVOListReq::Const3 (libmvos 0x48a80), cVOAButton::PaintText 0x465d0, окно имени FUN_0819d6e0 / cVOInputString::vslot1
// 0x819e040; кадры эталона — stages/6-shell/src/frames.py (load-empty, realm-<состояние>: load-list, save-list, save-name).
// Хранение: байты saveGame ядра в хранилище платформы (память) через AppSession; сохранение → загрузка — то же состояние.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { editName, REALM_HOTKEYS } from '../src/app/shell.ts';
import { formatDay, loadGame, saveGame, timerLocked } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import {
  compareRgba, createFrame, knobX, rgb565, paintRealmPointer, paintSaveLoad, SLIDER, renderShell, SAVE_SLOTS, saveLoadLayout, scrollStart, slotTitle,
  type Rect, type SaveLoadView,
} from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { EDIT_BG, EDIT_FONT, editRowOf, paintEditRow } from '../src/view/panels/windows/index.ts';
import { oracleFrame, shellRes } from './lib/shell-frames.ts';

const PARK = { x: 60, y: 560 }; // курсор кадров списков (frames.py LIST_PARK)
const save = (st: string) => new Uint8Array(readFileSync(join(workDir(), '5-core/saves', st, 'X.tsg')));

async function frameOf(v: SaveLoadView) {
  const { res } = await shellRes();
  const f = createFrame();
  paintSaveLoad(f, res, saveLoadLayout(res), v);
  paintRealmPointer(f, res, PARK.x, PARK.y);
  return f;
}
/** Слоты набора realm-<состояние>: слот 1 — само состояние, слот 5 — s1-orders (frames.py). */
const slotsOf = (st: string) => {
  const s: (string | null)[] = new Array(SAVE_SLOTS).fill(null);
  s[0] = slotTitle(save(st)); s[4] = slotTitle(save('s1-orders'));
  return s;
};

/** Пересечение двух прямоугольников масок (каждый расширен на 1 пикс.), пикс. */
function overlap(a: Rect, b: Rect): number {
  const x0 = Math.max(a.x - 1, b.x - 1), y0 = Math.max(a.y - 1, b.y - 1), x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
  return x1 >= x0 && y1 >= y0 ? (x1 - x0 + 1) * (y1 - y0 + 1) : 0;
}

describe('экраны сохранения и загрузки против кадров эталона — 480 000 пикселей', () => {
  it('Load без сохранений: 10 слотов «Empty slot.»', async () => {
    const r = compareRgba(await frameOf({ mode: 'load', slots: new Array(SAVE_SLOTS).fill(null), pressed: null, name: null }), oracleFrame('load-empty', 'load-empty'));
    expect(r.matched, JSON.stringify(r.firstDiff)).toBe(480000);
  });
  for (const st of ['s0-start', 's4-console', 's7-days']) {
    for (const mode of ['load', 'save'] as const) {
      it(`${mode === 'load' ? 'Load' : 'Save'} со слотами 1 и 5 (oracle/${st}@X, s1-orders@X): подписи — имя позиции из файла`, async () => {
        const r = compareRgba(await frameOf({ mode, slots: slotsOf(st), pressed: null, name: null }), oracleFrame(`realm-${st}`, `${mode}-list`));
        expect(r.matched, JSON.stringify(r.firstDiff)).toBe(480000);
      });
    }
  }
  it('окно имени: весь экран, кроме ленты слота 2 под окном (застывший фокус); строка ввода — cVOEditRow этапа 14 (яркость курсора — из кадра)', async () => {
    const { res } = await shellRes();
    await res.load([EDIT_FONT, EDIT_BG]);
    const lay = saveLoadLayout(res);
    const ref = oracleFrame('realm-s0-start', 'save-name');
    const j = ((lay.nameRow.y + 1) * 800 + lay.nameRow.x) * 4; // число: курсор при pos 0 — (x, y + 1); RGBA
    const v = Array.from({ length: 32 }, (_, i) => i * 5).find(k => { // число: 32 значения яркости 0…155
      const c = rgb565(k, k, k);
      return ref.rgba[j] === Math.floor((c >> 11) * 255 / 31) && ref.rgba[j + 1] === Math.floor(((c >> 5) & 0x3f) * 255 / 63); // число: 565 → 8 бит
    });
    expect(v).toBeDefined();
    // лента слота 2 под окном светлее на Add (8, 8, 8) — фокус кнопки, застывший под модальным окном (кликнули её); в наборах
    // editrow-* (тот же клик) его нет — зависит от того, успел ли кадр обработать кнопку до окна ❓; вид этапа 6 фокус списка не рисует
    const m = lay.slots[1];
    const r = compareRgba(await frameOf({ mode: 'save', slots: slotsOf('s0-start'), pressed: null, name: '1419/07/04',
      paintName: (f, row) => paintEditRow(f, res, row, editRowOf('1419/07/04'), v!) }), ref, undefined,
      (x, y) => x >= m.x && y >= m.y && x < m.x + m.w && y < m.y + m.h);
    expect(r.matched, JSON.stringify(r.firstDiff)).toBe(r.total);
    expect(480000 - r.total).toBe(m.w * m.h); // маска — только лента слота 2
  });
});

describe('раскладка и подписи по коду', () => {
  it('окно с центром (400, 300); 10 лент через 9 пикс. от (0x39, 0x2e); Cancel (0xb0, 0x172)', async () => {
    const { res } = await shellRes();
    const lay = saveLoadLayout(res);
    expect(lay.panel).toEqual({ x: 198, y: 99 });
    expect(lay.slots.map(s => s.y)).toEqual([145, 176, 207, 238, 269, 300, 331, 362, 393, 424]);
    expect(lay.slots[0]).toEqual({ x: 255, y: 145, w: 294, h: 22 });
    expect(lay.cancel).toEqual({ x: 374, y: 469, w: 55, h: 25 });
  });
  it('подпись слота — байты до \\0 из первых 64 (FUN_0819ea00: cFile::Read(…, 0x40)); нет файла — null', () => {
    expect(slotTitle(null)).toBeNull();
    expect(slotTitle(new Uint8Array([0x41, 0x42, 0, 0x43]))).toBe('AB');
    const long = new Uint8Array(100).fill(0x41);
    expect(slotTitle(long)).toHaveLength(64);
    expect(slotTitle(save('s0-start'))).toBe('1419/07/04');
  });
  it('строка ввода: печатные клавиши (Shift — заглавные), BackSpace, не длиннее 0x28', () => {
    expect(editName('ab', 0x36, 0)).toBe('a');
    expect(editName('a', 13, 0)).toBe('ab');
    expect(editName('a', 13, 1)).toBe('aB');
    expect(editName('a', 1, 0)).toBe('a'); // Escape — не символ
    expect(editName('x'.repeat(0x28), 13, 0)).toHaveLength(0x28);
  });
  it('renderShell: экраны load/save и заглушка без данных', async () => {
    const { res, lay } = await shellRes();
    const f = createFrame();
    const ui = { pointer: PARK, cursor: { frame: 0, phase: 0 }, pressed: null, scroll: scrollStart(), game: null };
    renderShell(f, res, lay, { ...ui, screen: 'load', saveLoad: { mode: 'load', slots: new Array(SAVE_SLOTS).fill(null), pressed: null, name: null } });
    expect(compareRgba(f, oracleFrame('load-empty', 'load-empty')).matched).toBe(480000);
    renderShell(f, res, lay, { ...ui, screen: 'save' });
    expect(f.px[1000]).toBe(0);
  });
});

// ---------------------------------------------------------------- сессия: ввод → действия, слоты в хранилище
const center = (r: Rect) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
function click(app: AppSession, p: { x: number; y: number }, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
const key = (app: AppSession, code: number, qualifier = 0) => { app.input({ kind: 'key', code, qualifier }); app.tick(0); };
const ESC = 1, ENTER = 0x48;

async function toRealm(app: AppSession) {
  click(app, center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect));
  await app.settled();
  click(app, center(app.lay.intro.buttons.find(b => b.id === 'ok')!.rect));
  await app.settled();
  expect(app.shell.screen).toBe('game'); // Ok заставки — сразу провинция 25 (кусок А)
  key(app, ESC);
  await app.settled();
  app.tick(0);
  expect(app.shell.screen).toBe('realm');
}

describe('Realm и слоты в сессии (ввод → команды ядра, хранилище)', () => {
  it('провинция → Escape → Realm; правый клик по своей провинции → вход (enterProvince 25); Escape — снова Realm', async () => {
    const app = await AppSession.open(diskFiles());
    await toRealm(app);
    expect(app.log.some(e => e.type === 'leaveProvince')).toBe(true);
    click(app, { x: 421, y: 352 }, 2);
    await app.settled();
    expect(app.shell.screen).toBe('game');
    expect(app.shell.province).toBe(25);
    expect(app.log.filter(e => e.type === 'enterProvince').at(-1)).toEqual({ type: 'enterProvince', province: 25 });
    key(app, ESC); await app.settled();
    expect(app.shell.screen).toBe('realm');
    click(app, { x: 760, y: 300 }, 2); // мимо карты — ничего
    expect(app.shell.screen).toBe('realm');
    expect(app.render().px.length).toBe(480000);
  });
  it('Pause (кнопка и BackSpace): resume/pause ядра; ползунок — timeScale; Exit → окно → Yes — в меню, партия выброшена', async () => {
    const app = await AppSession.open(diskFiles());
    await toRealm(app);
    const g = app.game!;
    const was = timerLocked(g.state.timer);
    const pause = app.lay.realm.find(b => b.id === 'pause')!.rect;
    click(app, center(pause));
    expect(timerLocked(g.state.timer)).toBe(!was);
    expect(app.log.some(e => e.type === (was ? 'resumed' : 'paused'))).toBe(true);
    key(app, REALM_HOTKEYS.pause);
    expect(timerLocked(g.state.timer)).toBe(was);
    // ползунок: щелчок по дорожке — ничего (этап 82, cVOSlider ввода не берёт); бегунок взять и вести вправо — timeScale
    click(app, { x: SLIDER.x + 100, y: 10 });
    expect(app.log.some(e => e.type === 'timeScale')).toBe(false);
    const k = knobX(app.res, app.realmView()!.scale) + 5; // число: точка взятия — 5 пикс. от левого края бегунка
    app.input({ kind: 'move', x: k, y: 10 }); app.tick(0);
    app.input({ kind: 'down', x: k, y: 10, button: 0 }); app.tick(0);
    app.input({ kind: 'move', x: k + 60, y: 10 }); app.tick(0);
    app.input({ kind: 'up', x: k + 60, y: 10, button: 0 }); app.tick(0);
    expect(app.log.some(e => e.type === 'timeScale')).toBe(true);
    expect(g.state.save.game.realm.msPerDay).toBeLessThan(1000);
    click(app, center(app.lay.realm.find(b => b.id === 'exit')!.rect)); // окно cVOExit; Return — Yes
    expect(app.shell.realmPanels?.exit).toBe(true);
    key(app, ENTER);
    await app.settled();
    expect(app.shell.screen).toBe('menu');
    expect(app.game).toBeNull();
  });
  it('Save → слот 3 → имя (по умолчанию дата, правка клавишами) → Ok: байты saveGame в save/save02.tsg; Load из меню — то же состояние', async () => {
    const saves = memoryStore();
    const app = await AppSession.open(diskFiles(), {}, {}, saves);
    await toRealm(app);
    const before = structuredClone(app.game!.state.save);
    const date = formatDay(before.game.realm.day);
    click(app, center(app.lay.realm.find(b => b.id === 'save')!.rect));
    await app.settled();
    expect(app.shell.screen).toBe('save');
    expect(app.shell.slots).toEqual(new Array(SAVE_SLOTS).fill(null));
    click(app, center(app.lay.saveLoad.slots[2]));
    expect(app.shell.saveName).toBe(date);
    key(app, 13); key(app, 0x36); // «b», BackSpace
    expect(app.shell.saveName).toBe(date);
    click(app, center(app.lay.saveLoad.nameCancel)); // Cancel окна имени — назад к списку
    expect(app.shell.saveName).toBeNull();
    click(app, center(app.lay.saveLoad.slots[2]));
    key(app, ENTER);
    await app.settled();
    expect(app.shell.screen).toBe('realm');
    const bytes = await saves.get(slotPath(2));
    expect(bytes).toBeDefined();
    expect(slotTitle(bytes!)).toBe(date);
    const reread = loadGame(bytes!);
    // то же состояние: дата, казна/мана племён, владельцы и постройки провинций (люди отрядов — в обратном порядке при
    // каждой загрузке, как у оригинала: Д-1, loadNormalize ядра)
    expect(reread.save.game.realm.day).toBe(before.game.realm.day);
    expect(reread.save.game.tribes).toEqual(before.game.tribes);
    expect(reread.save.game.realm.provinces.items.map(p => [p.owner, p.buildings])).toEqual(before.game.realm.provinces.items.map(p => [p.owner, p.buildings]));
    expect(saveGame(app.game!.state).length).toBe(bytes!.length);
    // в меню и загрузка
    click(app, center(app.lay.realm.find(b => b.id === 'exit')!.rect));
    key(app, ENTER); // Yes окна выхода
    await app.settled();
    click(app, center(app.lay.menu.buttons.find(b => b.id === 'load')!.rect));
    await app.settled();
    expect(app.shell.screen).toBe('load');
    expect(app.shell.slots[2]).toBe(date);
    click(app, center(app.lay.saveLoad.slots[0])); // пустой — ничего
    expect(app.shell.screen).toBe('load');
    click(app, center(app.lay.saveLoad.slots[2]));
    await app.settled();
    expect(app.shell.screen).toBe('realm');
    expect(app.game!.state.save).toEqual(reread.save); // загрузка из хранилища = чтение тех же байтов
    expect(app.game!.state.save.game.realm.day).toBe(before.game.realm.day);
    expect(app.game!.state.save.game.tribes).toEqual(before.game.tribes);
    expect(timerLocked(app.game!.state.timer)).toBe(true); // после загрузки Realm на паузе ✅ (этап 0)
    // Cancel списка — туда, откуда пришли
    click(app, center(app.lay.realm.find(b => b.id === 'save')!.rect)); await app.settled();
    click(app, center(app.lay.saveLoad.cancel));
    expect(app.shell.screen).toBe('realm');
  });
});
