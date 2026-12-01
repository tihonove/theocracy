// Этап 40, кусок В: общие куски тестов против записей эталона этапа (work/40-shell-tails-3/: сохранения saves/<id>/save00.tsg,
// прогоны oracle/<id>/ — кадры, game.log, JSON замеров). Пересоздать: stages/40-shell-tails-3/src/ (README в out/part-c-scroll.md).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { AppSession, slotPath } from '../../src/app/session.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { keyCodeOf } from '../../src/input/index.ts';
import { memoryStore } from '../../src/platform/store.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { mutedSettings } from '../../src/view/panels/index.ts';
import { workDir } from './data.ts';

export const T3 = (...p: string[]): string => join(workDir(), '40-shell-tails-3', ...p);
export const hasT3 = (...p: string[]): boolean => existsSync(T3(...p));
export function t3Frame(run: string, name: string): { width: number; height: number; rgba: Uint8Array } {
  const b = readFileSync(T3('oracle', run, `${name}.png`));
  return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
}
export const t3Json = <T>(...p: string[]): T => JSON.parse(readFileSync(T3(...p), 'utf8')) as T;

const SETTLE = 12; // число: кадров оболочки на «sleep» (как tests/lib/trade-replay.ts)

/** Приложение после Load сохранения saves/<id>/save00.tsg (слот 1) — Realm, как сценарий load эталона. */
export async function t3Loaded(id: string): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(T3('saves', id, 'save00.tsg')))]]);
  const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
  const act = (kind: 'move' | 'down' | 'up', x: number, y: number) => { app.input(kind === 'move' ? { kind, x, y } : { kind, x, y, button: 0 }); app.tick(0); };
  for (const [x, y] of [[43, 291], [400, 156]] as const) { act('move', x, y); act('down', x, y); act('up', x, y); await app.settled(); } // число: Load, слот 1 (сценарий load этапа 0)
  for (let i = 0; i < SETTLE; i++) app.tick(0);
  if (app.game && app.game.state.settings === null) app.game.state.settings = mutedSettings(app.game.state.save.game.settings51);
  return app;
}
/** Строки живого сеанса эталона (move/down/up/click/rclick/key/sleep) → те же события порта. */
export async function t3Do(app: AppSession, ...lines: string[]): Promise<void> {
  for (const line of lines) {
    const [cmd, ...a] = line.split(' ');
    if (cmd === 'move') { app.input({ kind: 'move', x: +a[0]!, y: +a[1]! }); app.tick(0); }
    else if (cmd === 'click' || cmd === 'rclick') {
      const x = +a[0]!, y = +a[1]!, button = cmd === 'click' ? 0 : 2; // число: кнопки мыши (MouseEvent.button)
      app.input({ kind: 'move', x, y }); app.tick(0);
      app.input({ kind: 'down', x, y, button }); app.tick(0);
      app.input({ kind: 'up', x, y, button }); app.tick(0);
      await app.settled();
    } else if (cmd === 'down' || cmd === 'up') { app.input({ kind: cmd, x: app.shell.pointer.x, y: app.shell.pointer.y, button: 0 }); app.tick(0); }
    else if (cmd === 'key') {
      const code = keyCodeOf(a[0] === 'Escape' ? 'Escape' : a[0]!);
      app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0);
      app.input({ kind: 'keyup', code }); app.tick(0);
      await app.settled();
    } else if (cmd === 'sleep') { await app.settled(); for (let i = 0; i < SETTLE; i++) app.tick(0); }
  }
}
