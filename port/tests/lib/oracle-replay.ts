// Этап 31, кусок В (критерий 11): сценарий эталона (строки out/run: move, click, rclick, down, up, key, sleep, console, type,
// shot …) — в сеанс порта AppSession. Тот же ввод, что получил эталон; паузы `sleep` — кадрами провинции (PROVINCE_FRAME_US),
// `wait_log` — пропуск (журнал игры — у эталона), `shot <имя>` — вызов onShot (сверка кадра делает тест). Консоль разработчика
// эталона (обход этапа 0, у игры порта её нет) — onConsole: тест исполняет команду правкой состояния (как консоль: `man` — новые
// люди касты у курсора).
import type { AppSession } from '../../src/app/session.ts';
import { PROVINCE_FRAME_US } from '../../src/core/index.ts';
import { keyCodeOf } from '../../src/input/index.ts';

export interface ReplayHooks {
  onShot: (name: string) => void | Promise<void>;
  onConsole?: (cmd: string, at: { x: number; y: number }) => void;
  /** Метки живого сеанса эталона: номер строки → кадр провинции (0x84ca135) перед действием. Есть — паузы в провинции кадров не
   *  дают: перед строкой с меткой сеанс идёт ровно до того же кадра провинции (от первой метки), как эталон. */
  marks?: Readonly<Record<string, number>>;
}
/** Кадр провинции сеанса (cProvince::Do), вне провинции — null. */
const provFrame = (app: AppSession): number | null => (app.game?.state.screen.kind === 'province' ? app.game.state.screen.frames : null);
const KEY_NAMES: Readonly<Record<string, string>> = { space: ' ', Return: 'Enter' };
const RIGHT = 2; // число: правая кнопка (InputEvent.button)

/** Строки сценария → ввод сеанса. Возвращает число исполненных `shot`. */
export async function replayLines(app: AppSession, lines: readonly string[], h: ReplayHooks): Promise<number> {
  let at = { x: 0, y: 0 }, inConsole = false, shots = 0, base: { oracle: number; port: number } | null = null;
  const step = async () => { app.tick(0); await app.settled(); app.tick(0); };
  for (const [i, l] of lines.entries()) {
    const mark = h.marks?.[String(i)];
    if (mark !== undefined && provFrame(app) !== null) {
      base ??= { oracle: mark, port: provFrame(app)! };
      const want = base.port + mark - base.oracle;
      if (provFrame(app)! > want) throw new Error(`строка ${i} «${l}»: сеанс на кадре ${provFrame(app)! - base.port}, эталон — ${mark - base.oracle}`);
      while (provFrame(app)! < want) app.tick(PROVINCE_FRAME_US);
      await app.settled();
    }
    const m = /^(\S+)\s*(.*)$/.exec(l.trim());
    if (!m) continue;
    const [, op, rest] = m as unknown as [string, string, string];
    const [a, b] = rest.split(/\s+/);
    if (op === 'wait_log' || op === 'wait_frame') continue;
    if (op === 'console') { inConsole = true; continue; }
    if (inConsole) {
      if (op === 'type') h.onConsole?.(rest.replace(/^"|"$/g, ''), at);
      if (op === 'keyup' && a === 'Alt_L') inConsole = false; // Alt+C — консоль закрыта
      if (op === 'sleep') await sleep(app, Number(a), !!h.marks);
      continue;
    }
    switch (op) {
      case 'move': at = { x: Number(a), y: Number(b) }; app.input({ kind: 'move', ...at }); app.tick(0); break;
      case 'click': case 'rclick': {
        at = { x: Number(a), y: Number(b) };
        const button = op === 'rclick' ? RIGHT : 0;
        app.input({ kind: 'move', ...at }); app.tick(0);
        app.input({ kind: 'down', ...at, button }); app.tick(0);
        app.input({ kind: 'up', ...at, button }); await step();
        break;
      }
      case 'down': app.input({ kind: 'down', ...at, button: 0 }); app.tick(0); break;
      case 'up': app.input({ kind: 'up', ...at, button: 0 }); await step(); break;
      case 'key': app.input({ kind: 'key', code: keyCodeOf(KEY_NAMES[a!] ?? a!), qualifier: 0 }); await step(); break;
      case 'keydown': case 'keyup': break; // модификаторы — только у консоли и Shift-постановки (не в этих сценариях)
      case 'sleep': await sleep(app, Number(a), !!h.marks); break;
      case 'shot': shots++; await h.onShot(a!); break;
      default: throw new Error(`replayLines: неизвестная строка «${l}»`);
    }
  }
  return shots;
}

/** Пауза эталона — кадры провинции порта (в Realm — тот же шаг времени); с метками в провинции — ничего. */
async function sleep(app: AppSession, sec: number, marked: boolean): Promise<void> {
  if (marked && provFrame(app) !== null) return; // в провинции время ведут метки
  const n = Math.round(sec * 1e6 / PROVINCE_FRAME_US);
  for (let i = 0; i < n; i++) app.tick(PROVINCE_FRAME_US);
  await app.settled();
}
