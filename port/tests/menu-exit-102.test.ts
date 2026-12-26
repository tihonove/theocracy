// Этап 102, замечание 67: Exit стартового меню → окно «Are you sure…» → Yes — выход из программы. Что это значит, решает страница
// игры (AppSession.open exit → route.ts exitToLauncher → лаунчер); No и Escape — остаться. Без страницы (лаборатория, тесты против
// эталона) всё как раньше: в классике Yes закрывает окно, в веб-режиме пункт серый и без ввода (tests/feedback-60-28.test.ts).
// Источник: cApplication::Start 0x8144650 — `while (id != 8)`; пункт 7 → cConfirmVO (cApplication.c:4213). Нужны файлы игры.
import { describe, expect, it } from 'vitest';
import { windowRegions } from '../src/app/panels/windows.ts';
import { AppSession } from '../src/app/session.ts';
import { MENU_EXIT } from '../src/app/shell.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { muteMusicPlayer } from '../src/sound/music.ts';

type Rect = { x: number; y: number; w: number; h: number };
const W = 1066, ESC = 1; // число: ширина веб-кадра окна 1280×720; eKeyCode Escape

async function open(mode: 'web' | 'classic', page: boolean) {
  const out = { exits: 0 };
  const a = await AppSession.open(diskFiles(), {}, {}, memoryStore(), muteMusicPlayer(), { mode, ...(page ? { exit: () => { out.exits++; } } : {}) });
  if (mode === 'web') a.resize(W);
  const press = async (r: Rect) => {
    const p = { x: r.x + (r.w >> 1) + (mode === 'web' ? centerShift(W) : 0), y: r.y + (r.h >> 1) };
    a.input({ kind: 'move', ...p }); a.tick(0);
    a.input({ kind: 'down', ...p, button: 0, qualifier: 0 }); a.tick(0);
    a.input({ kind: 'up', ...p, button: 0, qualifier: 0 }); a.tick(0);
    await a.settled();
  };
  const menu = () => press(a.lay.menu.buttons.find(b => b.id === MENU_EXIT)!.rect);
  const win = (id: string) => press(windowRegions(a.shell.windows, a.res).find(r => r.id === id)!.rect);
  return { a, out, menu, win };
}

for (const mode of ['classic', 'web'] as const) describe(`Exit стартового меню, страница игры: ${mode}`, () => {
  it('окно «Are you sure…»: No и Escape — остаёмся; Yes — выход один раз, окно закрыто, экран прежний', async () => {
    const { a, out, menu, win } = await open(mode, true);
    expect(a.lay.menu.disabled?.ids.has(MENU_EXIT) ?? false).toBe(false); // в веб-режиме живой, не серый
    await menu();
    expect(a.shell.windows?.menuExit).toBe(true);
    await win('confirm-no');
    expect([a.shell.windows?.menuExit, out.exits]).toEqual([false, 0]);
    await menu();
    a.input({ kind: 'key', code: ESC, qualifier: 0 }); a.tick(0);
    expect([a.shell.windows?.menuExit, out.exits]).toEqual([false, 0]);
    await menu();
    await win('confirm-yes');
    expect([a.shell.windows?.menuExit, out.exits, a.shell.screen]).toEqual([false, 1, 'menu']);
  });
});

describe('без страницы (лаборатория, тесты против эталона) — как раньше', () => {
  it('классика: Yes закрывает окно и больше ничего', async () => {
    const { a, out, menu, win } = await open('classic', false);
    await menu();
    await win('confirm-yes');
    expect([a.shell.windows?.menuExit, out.exits, a.shell.screen, a.game]).toEqual([false, 0, 'menu', null]);
  });
  it('веб: пункт серый, окна нет; кадр классики со страницей и без — один и тот же', async () => {
    const w = await open('web', false);
    expect(w.a.lay.menu.disabled!.ids.has(MENU_EXIT)).toBe(true);
    await w.menu();
    expect(w.a.shell.windows?.menuExit ?? false).toBe(false);
    const p = await open('classic', true), l = await open('classic', false);
    expect(Buffer.from(p.a.render().px.buffer).equals(Buffer.from(l.a.render().px.buffer))).toBe(true);
  });
});
