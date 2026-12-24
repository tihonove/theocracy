// Приложение: автомат экранов (src/app/shell.ts) и сессия (src/app/session.ts) в node на файлах игры с диска.
// Переходы — по коду оригинала: меню FUN_0812e980 → cApplication::Start 0x8144650 (1 — Prophecy) → заставка
// (cScenarioCampaign::vslot1 0x82297b0) → Ok: FUN_081fa470(realm, провинция 25) / Back: в меню.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { PROPHECY_START_PROVINCE } from '../src/app/shell.ts';
import { shellLabFrame, ShellLabRun } from '../src/app/lab-views.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { compareRgba, cursorInit, cursorProcess, type TextButton } from '../src/view/index.ts';
import { oracleFrame } from './lib/shell-frames.ts';

const files = diskFiles();
const center = (b: TextButton) => ({ x: b.rect.x + (b.rect.w >> 1), y: b.rect.y + (b.rect.h >> 1) });

/** Клик как у человека: перемещение, кадр, нажатие, кадр, отпускание, кадр. */
function click(app: AppSession, p: { x: number; y: number }) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
  app.input({ kind: 'up', ...p, button: 0 }); app.tick(0);
}
const btn = (app: AppSession, screen: 'menu' | 'intro', id: string) => (screen === 'menu' ? app.lay.menu : app.lay.intro).buttons.find(b => b.id === id)!;

describe('автомат экранов', () => {
  it('меню: работают Prophecy и Load (кусок Б), Tutorials (этап 97); Exit — окно подтверждения (этап 14); остальные пункты нарисованы и на клик не реагируют', async () => {
    const app = await AppSession.open(files);
    expect(app.shell.screen).toBe('menu');
    for (const id of ['scenario', 'multi', 'help', 'credits', 'intro', 'exit']) { // этап 97: Tutorials работает (tests/tutorial-97-*.test.ts)
      click(app, center(btn(app, 'menu', id)));
      expect(app.shell.screen, id).toBe('menu');
      if (id === 'exit') { // этап 14: окно cConfirmVO «Are you sure…»; Escape (No) — закрыть
        expect(app.shell.windows?.menuExit).toBe(true);
        app.input({ kind: 'key', code: 1, qualifier: 0 });
        expect(app.shell.windows?.menuExit).toBe(false);
      }
    }
    app.input({ kind: 'key', code: 0x13, qualifier: 1 }); // Help по горячей клавише — тоже ничего
    expect(app.shell.screen).toBe('menu');
    expect(app.log).toEqual([]);
    click(app, center(btn(app, 'menu', 'single')));
    expect(app.shell.screen).toBe('intro');
    await app.settled();
    expect(app.game?.state.save.game.realm.day).toBeGreaterThan(0);
    expect(app.log[0]).toEqual({ type: 'startProphecy' });
  });

  it('заставка: Pause останавливает свиток, Replay — с начала, Back — в меню (партия выброшена)', async () => {
    const app = await AppSession.open(files);
    click(app, center(btn(app, 'menu', 'single')));
    await app.settled();
    for (let i = 0; i < 30; i++) app.tick(100000); // 3 с
    const s3 = app.shell.scroll.scroll;
    expect(s3).toBeGreaterThan(-336 + 40);
    click(app, center(btn(app, 'intro', 'pause')));
    app.tick(2000000);
    expect(app.shell.scroll.scroll).toBe(s3);
    click(app, center(btn(app, 'intro', 'replay')));
    expect(app.shell.scroll).toMatchObject({ scroll: -336, running: true });
    click(app, center(btn(app, 'intro', 'back')));
    await app.settled();
    expect(app.shell.screen).toBe('menu');
    expect(app.game).toBeNull();
  });

  it('заставка: Ok (и Enter) → экран игры, команда ядра enterProvince 25 — партия в провинции 25', async () => {
    const app = await AppSession.open(files);
    click(app, center(btn(app, 'menu', 'single')));
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); // Enter = горячая клавиша Ok
    await app.settled();
    expect(app.shell).toMatchObject({ screen: 'game', province: PROPHECY_START_PROVINCE });
    app.tick(83333);
    expect(app.game!.state.screen).toMatchObject({ kind: 'province', province: 25 });
    expect(app.log.some(e => (e as { type: string }).type === 'enteredProvince')).toBe(true);
    const f = app.render();
    expect(f.px.some(v => v !== 0)).toBe(true); // заглушка: надпись и курсор
  });

  it('курсор cSprClick: держим кнопку — кадр растёт раз в 3 кадра до последнего, отпустили — назад к 0', () => {
    let c = cursorInit(false, 5);
    for (let i = 0; i < 2; i++) c = cursorProcess(c, true, 5);
    expect(c).toEqual({ frame: 0, phase: 2 });
    c = cursorProcess(c, true, 5);
    expect(c).toEqual({ frame: 1, phase: 0 });
    for (let i = 0; i < 30; i++) c = cursorProcess(c, true, 5);
    expect(c.frame).toBe(4);
    for (let i = 0; i < 30; i++) c = cursorProcess(c, false, 5);
    expect(c.frame).toBe(0);
    expect(cursorInit(true, 5).frame).toBe(4);
  });
});

describe('виды лаборатории: кадр считается в node (критерий 13)', () => {
  it('«стартовый экран» = кадр menu эталона, 100 %', async () => {
    const f = await shellLabFrame(files, 'menu');
    expect(compareRgba(f, oracleFrame('menu', 'menu0')).matched).toBe(480000);
  });
  it('«заставка Prophecy»: экран заставки, свиток идёт по тактам (t × dt)', async () => {
    const run = await ShellLabRun.open(files, 'intro');
    expect(run.app.shell.screen).toBe('intro');
    run.frameAt(30, 100000);
    expect(run.app.shell.scroll.scroll).toBe(-336 + Math.floor(3000000 / 66666));
    const f = await shellLabFrame(files, 'intro', 0, 0);
    expect(f.width * f.height).toBe(480000);
  });
});
