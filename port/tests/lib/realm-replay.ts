// Прогон сценария съёмки эталона (run.json набора кадров, stages/14-panels/src/frames_realm.py) на AppSession порта:
// те же клики и клавиши, что эталону, тот же старт (Load → слот 0 = сохранение каталога), кадр в каждой точке «shot».
// sleep — кадры оболочки без хода времени (Realm после загрузки на паузе; анимация курсора успевает вернуться к кадру 0).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession, GAMESETTINGS_PATH, slotPath } from '../../src/app/session.ts';
import { keyCodeOf } from '../../src/input/index.ts';
import { PROVINCE_FRAME_US } from '../../src/core/index.ts';
import { memoryStore } from '../../src/platform/store.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import type { Frame } from '../../src/view/index.ts';
import { workDir } from './data.ts';

const SETTLE = 12; // число: кадров оболочки на «sleep» (cSprClick: шаг раз в 3 кадра, 5 кадров спрайта)
const KEY_NAMES: Readonly<Record<string, string>> = {
  Escape: 'Escape', F5: 'F5', Return: 'Enter', Left: 'ArrowLeft', Right: 'ArrowRight', Up: 'ArrowUp', Down: 'ArrowDown',
  BackSpace: 'Backspace', space: ' ', Home: 'Home', End: 'End', Insert: 'Insert', Delete: 'Delete',
};

export interface Shot { name: string; frame: Frame; app: AppSession }

export const setDir = (set: string): string => join(workDir(), '14-panels/frames', set);
export const runOf = (set: string): { state: string; lines: string[] } => JSON.parse(readFileSync(join(setDir(set), 'run.json'), 'utf8'));

/**
 * Прогнать сценарий набора. settingsFrom — набор, чей .gamesettings берётся стартовым (по умолчанию — сам набор:
 * у наборов без смены настроек файл после прогона тот же, что до). until — остановиться после этого кадра (дальше — консоль эталона).
 */
export async function replay(set: string, onShot: (s: Shot) => void, settingsFrom = set, until?: string, provFrame = false): Promise<AppSession> {
  const run = runOf(set) as { state: string; lines: string[]; scenarios?: string[] };
  const fresh = run.scenarios?.includes('prophecy'); // новая партия: эталон начинает с заставки Prophecy
  const st = /oracle\/(.+)@X/.exec(run.state)?.[1];
  if (!st && !fresh) throw new Error(`${set}: не знаю состояния ${run.state}`);
  const saves = memoryStore();
  const gs = join(setDir(settingsFrom), 'gamesettings');
  if (st) await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(join(workDir(), '5-core/saves', st, 'X.tsg')))]]);
  if (existsSync(gs)) await saves.putMany([[GAMESETTINGS_PATH, new Uint8Array(readFileSync(gs))]]);
  const app = await AppSession.open(diskFiles(), {}, {}, saves);
  if (fresh) { // сценарий prophecy этапа 0: меню → Prophecy (заставка)
    const b = app.lay.menu.buttons.find(x => x.id === 'single')!.rect;
    const p = { x: b.x + (b.w >> 1), y: b.y + (b.h >> 1) };
    app.input({ kind: 'move', ...p }); app.tick(0); app.input({ kind: 'down', ...p, button: 0 }); app.tick(0); app.input({ kind: 'up', ...p, button: 0 }); app.tick(0);
    await app.settled();
  }
  const settle = () => { for (let i = 0; i < SETTLE; i++) app.tick(0); };
  for (const line of run.lines) {
    const [cmd, ...a] = line.split(' ');
    if (cmd === 'move') { app.input({ kind: 'move', x: +a[0], y: +a[1] }); app.tick(0); }
    else if (cmd === 'click' || cmd === 'rclick') {
      const x = +a[0], y = +a[1], button = cmd === 'click' ? 0 : 2; // число: кнопки мыши (MouseEvent.button)
      app.input({ kind: 'move', x, y }); app.tick(0);
      app.input({ kind: 'down', x, y, button }); app.tick(0);
      app.input({ kind: 'up', x, y, button }); app.tick(0);
      await app.settled();
    } else if (cmd === 'key') {
      const code = keyCodeOf(KEY_NAMES[a[0]] ?? a[0]);
      app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0);
      app.input({ kind: 'keyup', code }); app.tick(0);
      await app.settled();
    } else if (cmd === 'type') { // xdotool type: заглавная — с Shift (qualifier 1)
      for (const ch of a.join(' ')) {
        const code = keyCodeOf(ch === ' ' ? ' ' : ch.toLowerCase()), q = ch !== ch.toLowerCase() ? 1 : 0;
        app.input({ kind: 'key', code, qualifier: q }); app.tick(0);
        app.input({ kind: 'keyup', code }); app.tick(0);
      }
      await app.settled();
    } else if (cmd === 'down' || cmd === 'up') { // кнопка мыши в текущей точке
      app.input({ kind: cmd, x: app.shell.pointer.x, y: app.shell.pointer.y, button: 0 }); app.tick(0);
      await app.settled();
    } else if (cmd === 'sleep' || cmd === 'wait_log') { await app.settled(); settle(); if (provFrame && cmd === 'sleep' && app.game?.state.screen.kind === 'province') app.tick(PROVINCE_FRAME_US); } // provFrame (этап 50, п. 12): пауза эталона в провинции — хотя бы кадр (труба: выделение показывается с кадра)
    else if (cmd === 'shot') { settle(); onShot({ name: a[0], frame: app.render(), app }); if (a[0] === until) break; }
  }
  return app;
}
