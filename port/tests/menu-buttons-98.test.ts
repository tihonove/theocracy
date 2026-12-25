// Этап 98: нижние кнопки стартового меню (cApplication::Start case 6 → FUN_08131400, case 5 → FUN_08145920; app/menu-buttons.ts).
// Путь человека в AppSession: меню → Help (щелчок или Shift+H) → экран справки → Escape / Exit → снова меню; меню → Credits →
// 9 картинок (Space, левый щелчок) / Escape / правый щелчок → снова меню; меню → Intro (case 3 → ролик intro.mpg) → ролик (очередь
// роликов оболочки; проигрыватель здесь — «тест»: videoStarted / videoDone) → снова меню. Классика (кадр 800) и веб-режим (1422).
// Разбор — stages/98-menu-buttons/out/research.md; кадры против эталона — tests/menu-buttons-98-oracle.test.ts.
import { describe, expect, it, vi } from 'vitest';
import { menuButtonAction, MENU_CREDITS, MENU_HELP, MENU_INTRO } from '../src/app/menu-buttons.ts';
import { AppSession } from '../src/app/session.ts';
import { regionsOf, shellInput, createShell, type ShellHit } from '../src/app/shell.ts';
import { centerShift, MENU_WEB } from '../src/app/web-mode.ts';
import { keyCodeOf, qualifierOf, type InputEvent } from '../src/input/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import type { GameFiles } from '../src/platform/files.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { originalSound, recordingMixer } from '../src/sound/index.ts';
import { muteMusicPlayer } from '../src/sound/music.ts';
import { HELP_BUTTONS, helpMenu, helpSub } from '../src/view/help/index.ts';
import { HAS_HELP } from './lib/help96.ts';
import { CREDITS_FILES } from '../src/view/index.ts';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { gameDir } from '../src/platform/node/gamedir.ts';

const HAS_CREDITS = (() => { try { return CREDITS_FILES.every(f => existsSync(join(gameDir(), f))); } catch { return false; } })();

const WEB_W = 1422, FRAME = 16_667; // число: ширина веб-кадра; мкс кадра меню
type Pt = { x: number; y: number };
const mid = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const key = (k: string, shift = false): InputEvent => ({ kind: 'key', code: keyCodeOf(k, k), qualifier: qualifierOf({ shiftKey: shift }) });
const hit = (a: AppSession): ShellHit => (a as unknown as { hit(): ShellHit }).hit();

async function open(web: boolean, files: GameFiles = diskFiles()) {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, memoryStore(), undefined, { mode: web ? 'web' : 'classic' });
  if (web) app.resize(WEB_W);
  const cx = () => centerShift(app.frameWidth());
  const press = (p: Pt, button = 0) => { const q = { x: p.x + cx(), y: p.y }; app.input({ kind: 'move', ...q }); app.tick(0); app.input({ kind: 'down', ...q, button }); app.tick(0); app.input({ kind: 'up', ...q, button }); app.tick(0); };
  const helpBtn = app.lay.menu.buttons.find(b => b.id === MENU_HELP)!;
  return { app, press, helpAt: mid(helpBtn.rect) };
}

describe('пункт → действие', () => {
  it('Help — экран справки (то же действие, что Shift+F1); Credits — титры; Intro — ролик intro; прочие — не наши', () => {
    expect(menuButtonAction(MENU_HELP)).toEqual({ type: 'openHelp' });
    expect(menuButtonAction(MENU_CREDITS)).toEqual({ type: 'openCredits' });
    expect(menuButtonAction(MENU_INTRO)).toEqual({ type: 'playVideo', name: 'intro' }); // только intro.mpg ✅ movies-game.tlog
    for (const id of ['single', 'load', 'exit', 'multi', 'tutorial', 'scenario']) expect(menuButtonAction(id)).toBeNull();
  });
  it('оболочка: отпускание над Help — действие openHelp, экран остаётся menu; Shift+H — то же, h — ничего', async () => {
    const { app, press, helpAt } = await open(false);
    press(helpAt);
    expect(app.log).toContainEqual({ type: 'openHelp' });
    expect(app.shell.screen).toBe('menu');
    const s = createShell(app.frames);
    expect(shellInput(s, key('h', true), app.lay, app.frames, hit(app)).actions).toEqual([{ type: 'openHelp' }]); // +0xbc = 0x13, +0xc0 = 1
    expect(shellInput(s, key('h'), app.lay, app.frames, hit(app)).actions).toEqual([]); // h без Shift — ничего ✅ M06
  });
  it('веб-режим: Help, Credits и Intro не серые и получают ввод (MENU_WEB.enabled)', async () => {
    for (const id of [MENU_HELP, MENU_CREDITS, MENU_INTRO]) expect(MENU_WEB.enabled).toContain(id);
    const { app } = await open(true);
    for (const id of [MENU_HELP, MENU_CREDITS, MENU_INTRO]) expect(app.lay.menu.disabled!.ids.has(id), id).toBe(false);
    expect(regionsOf(app.shell, app.lay, hit(app)).map(r => r.id).sort()).toEqual(['credits', 'help', 'intro', 'load', 'single', 'tutorial']);
  });
});

describe.skipIf(!HAS_HELP).each([['классика', false], ['веб-режим', true]] as const)('меню → Help → назад: %s', (_, web) => {
  it.each([['щелчок', 'Escape'], ['Shift+H', 'Exit']] as const)('%s → Hotkeys → %s → меню', async (how, out) => {
    const { app, press, helpAt } = await open(web);
    const before = app.render().px.slice();
    if (how === 'щелчок') press(helpAt); else app.input(key('h', true));
    await app.settled(); app.tick(FRAME);
    expect(app.help).toMatchObject({ menu: null, page: null });
    expect(app.game).toBeNull();
    expect(app.shell.screen).toBe('menu');
    expect([app.layoutOf(), app.musicScreen()]).toEqual(['center', null]); // музыка меню идёт дальше (у FUN_08131400 нет FUN_081a3a70)
    expect(app.render().px).not.toEqual(before);
    if (web) expect([app.render().width, app.render().px[0]]).toEqual([WEB_W, 0]); // чёрные поля
    press(mid(helpMenu(app.res)[0]!.rect)); await app.settled();
    press(mid(helpSub(app.res, app.help!.sub).find(s => s.text === 'Hotkeys')!.rect)); await app.settled();
    expect(app.help!.page).toMatch(/gameplay\/hotkeys\.cfg$/);
    expect(app.helpMissing).toEqual([]);
    if (out === 'Escape') app.input(key('Escape'));
    else press((b => ({ x: b.x + 60, y: b.y + 17 }))(HELP_BUTTONS.find(b => b.id === 'help-exit')!)); // число: середина 120×34
    expect(app.help).toBeNull();
    expect(app.shell.screen).toBe('menu');
    expect(app.shell.buttons).toEqual({ focus: null, armed: null });
    app.tick(FRAME); await app.settled();
    expect(app.help).toBeNull();
  }, 60_000);
});

describe.skipIf(!HAS_HELP)('Help из меню: звук и края', () => {
  it('нажатие Help звучит как прочие пункты меню (button1), пункты справки — без звука, Exit — button1', async () => {
    const reg = { ...REGISTRY, sound: { original: () => originalSound({ mixer: recordingMixer() }) } };
    const app = await AppSession.open(diskFiles(), 'sound=original', reg, memoryStore(), muteMusicPlayer(), { mode: 'classic' });
    const ui = vi.fn();
    (app as unknown as { sound: { ui: unknown } }).sound.ui = ui;
    const p = mid(app.lay.menu.buttons.find(b => b.id === MENU_HELP)!.rect);
    const click = (q: Pt) => { app.input({ kind: 'move', ...q }); app.tick(0); app.input({ kind: 'down', ...q, button: 0 }); app.tick(0); app.input({ kind: 'up', ...q, button: 0 }); app.tick(0); };
    click(p); await app.settled();
    expect(app.help).not.toBeNull();
    const n = ui.mock.calls.length;
    expect(n).toBeGreaterThan(0);
    const e = (b => ({ x: b.x + 60, y: b.y + 17 }))(HELP_BUTTONS.find(b => b.id === 'help-exit')!); // число: середина 120×34
    click(e);
    expect(ui.mock.calls.slice(n).map(c => c[0])).toEqual([{ kind: 'button', id: 'help-exit' }]);
    expect(app.help).toBeNull();
  }, 60_000);
  it('нет data/help у пользователя — справка не открывается, меню работает дальше (Load)', async () => {
    const all = diskFiles();
    const cut: GameFiles = { origin: 'без справки', list: () => all.list().filter(p => !p.startsWith('data/help/')), has: p => !p.startsWith('data/help/') && all.has(p),
      read: p => (p.startsWith('data/help/') ? Promise.reject(new Error(p)) : all.read(p)) };
    const { app, press, helpAt } = await open(false, cut);
    press(helpAt); await app.settled();
    expect(app.help).toBeNull(); expect(app.helpMissing.length).toBeGreaterThan(5);
    expect(app.shell.screen).toBe('menu');
    press(mid(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await app.settled();
    expect(app.shell.screen).toBe('load');
  }, 60_000);
  it('Shift+F1 в меню — по-прежнему ничего (у меню справка только на Shift+H)', async () => {
    const { app } = await open(false);
    app.input(key('F1', true)); await app.settled();
    expect(app.help).toBeNull();
  }, 60_000);
});

describe.skipIf(!HAS_CREDITS).each([['классика', false], ['веб-режим', true]] as const)('меню → Credits → назад: %s', (_, web) => {
  async function credits(web: boolean, files?: GameFiles) {
    const o = await open(web, files);
    const at = mid(o.app.lay.menu.buttons.find(b => b.id === MENU_CREDITS)!.rect);
    o.press(at); await o.app.settled(); o.app.tick(FRAME);
    return o;
  }
  it('9 картинок: Space и левый щелчок — следующая; Return, →, 12 с без ввода — ничего; на 9-й Space — меню', async () => {
    const { app, press } = await credits(web);
    expect(app.credits).toEqual({ index: 0 });
    expect([app.shell.screen, app.game, app.layoutOf(), app.musicScreen()]).toEqual(['menu', null, 'center', null]); // музыка меню идёт (у FUN_08145920 нет FUN_081a3a70)
    const f0 = app.render().px.slice();
    for (let t = 0; t < 12_000_000; t += 100_000) app.tick(100_000); // число: 12 с, ✅ C02 = C01
    app.input(key('Enter')); app.input(key('ArrowRight')); // ✅ C11 = C10
    expect(app.credits).toEqual({ index: 0 });
    expect(app.render().px).toEqual(f0);
    for (let i = 1; i < 9; i++) { // число: картинки 2…9
      if (i % 2) app.input(key(' ')); else press({ x: 400, y: 300 }); // число: середина картинки
      expect(app.credits).toEqual({ index: i });
    }
    if (web) expect([app.render().width, app.render().px[0]]).toEqual([WEB_W, 0]); // чёрные поля
    const p = { ...app.shell.pointer };
    app.input(key(' ')); // ✅ M08
    expect([app.credits, app.shell.screen, app.game]).toEqual([null, 'menu', null]);
    expect(app.shell.pointer).toEqual(p); // курсор меню — где мышь
    expect(app.musicScreen()).toBe('menu');
  }, 60_000);
  it.each([['Escape', 'key'], ['правый щелчок', 'right']] as const)('%s — меню; вход заново — с первой картинки', async (_, how) => {
    const o = await credits(web);
    const { app } = o;
    app.input(key(' ')); expect(app.credits).toEqual({ index: 1 });
    if (how === 'key') app.input(key('Escape')); // ✅ M09
    else { const q = { x: 400 + centerShift(app.frameWidth()), y: 300 }; app.input({ kind: 'down', ...q, button: 2 }); app.tick(0); app.input({ kind: 'up', ...q, button: 2 }); app.tick(0); } // ✅ M10
    expect([app.credits, app.shell.screen]).toEqual([null, 'menu']);
    o.press(mid(app.lay.menu.buttons.find(b => b.id === MENU_CREDITS)!.rect)); await app.settled();
    expect(app.credits).toEqual({ index: 0 }); // ✅ C12, C13
  }, 60_000);
  it('нет data/credits у пользователя — титры не открываются, меню работает дальше (Load)', async () => {
    const all = diskFiles();
    const cut: GameFiles = { origin: 'без титров', list: () => all.list().filter(p => !p.startsWith('data/credits/')), has: p => !p.startsWith('data/credits/') && all.has(p),
      read: p => (p.startsWith('data/credits/') ? Promise.reject(new Error(p)) : all.read(p)) };
    const { app, press } = await credits(web, cut);
    expect(app.credits).toBeNull();
    expect(app.shell.screen).toBe('menu');
    press(mid(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await app.settled();
    expect(app.shell.screen).toBe('load');
  }, 60_000);
});

describe.skipIf(!HAS_CREDITS)('Credits из меню: звук', () => {
  it('нажатие Credits — button1, как прочие пункты; листание и выход — без звука (✅ sound.log)', async () => {
    const reg = { ...REGISTRY, sound: { original: () => originalSound({ mixer: recordingMixer() }) } };
    const app = await AppSession.open(diskFiles(), 'sound=original', reg, memoryStore(), muteMusicPlayer(), { mode: 'classic' });
    const ui = vi.fn();
    (app as unknown as { sound: { ui: unknown } }).sound.ui = ui;
    const p = mid(app.lay.menu.buttons.find(b => b.id === MENU_CREDITS)!.rect);
    const click = (q: Pt) => { app.input({ kind: 'move', ...q }); app.tick(0); app.input({ kind: 'down', ...q, button: 0 }); app.tick(0); app.input({ kind: 'up', ...q, button: 0 }); app.tick(0); };
    click(p); await app.settled();
    expect(app.credits).not.toBeNull();
    const n = ui.mock.calls.length;
    expect(n).toBeGreaterThan(0);
    click({ x: 400, y: 300 }); app.input(key(' ')); app.input(key('Escape')); // число: середина картинки
    expect(app.credits).toBeNull();
    expect(ui.mock.calls.length).toBe(n);
  }, 60_000);
});

describe.each([['классика', false], ['веб-режим', true]] as const)('меню → Intro → назад: %s', (_, web) => {
  const STOP = 4, MENU = 0; // число: режимы cCDPlayer (sound/music.ts): стоп, меню
  async function intro(has: (n: string) => boolean) {
    const calls: number[] = [];
    const player = { ...muteMusicPlayer(), play: (t: number) => { calls.push(t); } };
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, memoryStore(), player as never, { mode: web ? 'web' : 'classic' });
    if (web) app.resize(WEB_W);
    app.enableVideos(has);
    for (let i = 0; i < 3; i++) app.tick(FRAME); // меню взяло дорожку 3
    expect([app.music.state.mode, calls]).toEqual([MENU, [3]]);
    const cx = centerShift(app.frameWidth());
    const press = (p: Pt, button = 0) => { const q = { x: p.x + cx, y: p.y }; app.input({ kind: 'move', ...q }); app.tick(0); app.input({ kind: 'down', ...q, button }); app.tick(0); app.input({ kind: 'up', ...q, button }); app.tick(0); };
    const at = mid(app.lay.menu.buttons.find(b => b.id === MENU_INTRO)!.rect);
    return { app, press, at, calls };
  }
  it('ролик есть: идёт только intro, ввод теряется (щелчок, Space — не пропуск), музыка стоп; после — меню и снова дорожка 3 ✅', async () => {
    const { app, press, at, calls } = await intro(() => true);
    press(at);
    expect(app.log).toContainEqual({ type: 'playVideo', name: 'intro' });
    expect(app.videoNow()).toBe('intro');
    app.videoStarted(); app.tick(FRAME);
    expect(app.music.state.mode).toBe(STOP); // cCDPlayer::Stop при найденном ролике ✅
    const before = JSON.stringify(app.shell);
    press(at); app.input(key(' ')); app.input(key('Enter')); app.tick(FRAME); // ✅ V02: щелчок и Space ролик не прерывают
    expect([app.videoNow(), app.videos.queue]).toEqual(['intro', ['intro']]); // второго Intro нет (наблюдение e98-m не повторяем — differences.md)
    expect(JSON.stringify(app.shell)).toBe(before); // экран стоит
    app.videoDone(); // Escape (пропуск — страница, video-cues.ts skipKey) или ролик кончился
    for (let i = 0; i < 3; i++) app.tick(FRAME);
    expect([app.videoNow(), app.shell.screen, app.game, app.music.state.mode, calls]).toEqual([null, 'menu', null, MENU, [3, 3]]); // ✅ CD play tracks 3..3
    press(mid(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await app.settled(); // ввод снова меню
    expect(app.shell.screen).toBe('load');
  }, 60_000);
  it('ролика нет у пользователя — сразу меню, музыка не тронута (✅ M11: «no movie found», затем меню)', async () => {
    const { app, press, at, calls } = await intro(() => false);
    press(at);
    expect(app.log).toContainEqual({ type: 'playVideo', name: 'intro' });
    expect(app.videoNow()).toBeNull();
    for (let i = 0; i < 3; i++) app.tick(FRAME);
    expect([app.shell.screen, app.music.state.mode, calls]).toEqual(['menu', MENU, [3]]);
    press(at); expect(app.videoNow()).toBeNull(); // пункт снова нажимается
  }, 60_000);
});
