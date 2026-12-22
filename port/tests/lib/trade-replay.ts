// Этап 16, кусок Б: прогон сценария съёмки эталона (run.json набора, stages/16-panels-rest/src/trade_frames.py) на AppSession
// порта — тот же старт (Load → слот 0 = in.tsg набора: сохранение этапа 10), те же клики и клавиши, кадр в каждой точке «shot»;
// строки «mark cargo k v0 … v6» — склад отряда k (+0xa4) в памяти эталона после нажатия стрелки ящика — сверяются с портом.
// sleep — кадры оболочки без хода времени (Realm после загрузки на паузе).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { AppSession, slotPath } from '../../src/app/session.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { keyCodeOf } from '../../src/input/index.ts';
import { memoryStore } from '../../src/platform/store.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import type { Frame } from '../../src/view/index.ts';
import type { GameState } from '../../src/core/index.ts';
import { workDir } from './data.ts';
import { mutedSettings } from '../../src/view/panels/index.ts';

export const RECREATE_TRADE_FRAMES = 'python3 -I stages/16-panels-rest/src/trade_frames.py shoot  (из корня репозитория; живой эталон под блокировкой)';
const SETTLE = 12; // число: кадров оболочки на «sleep» (как tests/lib/realm-replay.ts)
const KEY_NAMES: Readonly<Record<string, string>> = { Escape: 'Escape', Return: 'Enter', BackSpace: 'Backspace' };
/** Модули партии — как /play.html (PLAY_MODULES): Realm (исполнители караванов), экономика (догон провинции в Province Info). */
export const TRADE_MODULES = PLAY_MODULES;

/** Набор — имя в work/16-panels-rest/frames или путь от work/ (со «/»: наборы других этапов в том же формате, этап 89). */
export const tradeSetDir = (set: string): string => set.includes('/') ? join(workDir(), set) : join(workDir(), '16-panels-rest/frames', set);
export const hasTradeSet = (set: string, frame?: string): boolean =>
  existsSync(join(tradeSetDir(set), 'run.json')) && (!frame || existsSync(join(tradeSetDir(set), `${frame}.png`)));
export const tradeRun = (set: string): { lines: string[]; frames: string[]; saves: string[] } => JSON.parse(readFileSync(join(tradeSetDir(set), 'run.json'), 'utf8'));

export function tradeFrame(set: string, name: string): { width: number; height: number; rgba: Uint8Array } {
  const p = join(tradeSetDir(set), `${name}.png`);
  if (!existsSync(p)) throw new Error(`Нет кадра эталона ${p}. Пересоздать: ${RECREATE_TRADE_FRAMES}`);
  const b = readFileSync(p);
  return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
}

export interface TradeShot { name: string; frame: Frame; app: AppSession }
export interface CargoMark { line: number; unit: number; oracle: number[]; port: number[] }
/** Состояние порта в момент, когда эталон записал сохранение slot (строка «wait_log "^save: save/saveNN.tsg"»). */
export interface SaveMark { slot: number; state: GameState }

/** Прогнать сценарий набора; onShot — кадр в точке «shot»; возвращает приложение и сверки «mark cargo». */
export async function tradeReplay(set: string, onShot: (s: TradeShot) => void, modules = TRADE_MODULES): Promise<{ app: AppSession; marks: CargoMark[]; saves: SaveMark[] }> {
  const run = tradeRun(set);
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(join(tradeSetDir(set), 'in.tsg')))]]);
  const app = await AppSession.open(diskFiles(), modules, REGISTRY, saves);
  const marks: CargoMark[] = [], saved: SaveMark[] = [];
  const settle = () => { for (let i = 0; i < SETTLE; i++) app.tick(0); };
  for (const [n, line] of run.lines.entries()) {
    const [cmd, ...a] = line.split(' ');
    if (cmd === 'move') { app.input({ kind: 'move', x: +a[0], y: +a[1] }); app.tick(0); }
    else if (cmd === 'click' || cmd === 'rclick') {
      const x = +a[0], y = +a[1], button = cmd === 'click' ? 0 : 2; // число: кнопки мыши (MouseEvent.button)
      app.input({ kind: 'move', x, y }); app.tick(0);
      app.input({ kind: 'down', x, y, button }); app.tick(0);
      app.input({ kind: 'up', x, y, button }); app.tick(0);
      await app.settled();
    } else if (cmd === 'down' || cmd === 'up') {
      app.input({ kind: cmd, x: app.shell.pointer.x, y: app.shell.pointer.y, button: 0 }); app.tick(0);
      await app.settled();
    } else if (cmd === 'key') {
      const code = keyCodeOf(KEY_NAMES[a[0]] ?? a[0]);
      app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0);
      app.input({ kind: 'keyup', code }); app.tick(0);
      await app.settled();
    } else if (cmd === 'sleep' || cmd === 'wait_log') {
      await app.settled(); settle();
      const m = /save\/save(\d+)\.tsg/.exec(line);
      if (m && app.game) saved.push({ slot: Number(m[1]), state: structuredClone(app.game.state) });
    }
    else if (cmd === 'mark' && a[0] === 'cargo') {
      app.tick(0);
      const unit = +a[1], u = app.game!.state.save.game.realm.realmUnits.items[unit];
      const port = Array.from({ length: 7 }, (_, i) => { const b = u.unkA4, o = 4 * i; return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }); // число: 7 × u32 LE (+0xa4)
      marks.push({ line: n, unit, oracle: a.slice(2).map(Number), port });
    } else if (cmd === 'shot') { settle(); onShot({ name: a[0], frame: app.render(), app }); }
    // эталон снят с `--mute`: запускатель кладёт .gamesettings с Soundfx 0 и Ambient 0 — в окне Settings нули (этап 21: без
    // файла порт берёт умолчание игры 179/204, поэтому для сверки кадров настройки задаются явно, как у эталона)
    if (app.game && app.game.state.settings === null) app.game.state.settings = mutedSettings(app.game.state.save.game.settings51);
  }
  return { app, marks, saves: saved };
}
