// Приложение без браузера: файлы игры → ресурсы, оболочка, партия (ядро) и кадр 800×600. Браузерная страница
// (main.ts) только переводит события DOM в InputEvent, даёт dt от настенных часов и выводит кадр на canvas.
// Тот же код гоняют тесты в node (tests/app-session.test.ts).

import {
  createRunner, formatDay, loadGame, paramsFromSelap, resolveModules, SELAP_PATH,
  type GameEvent, type GameState, type ModuleRegistry, type ModuleSpec, type Params, type Runner,
} from '../core/index.ts';
import type { InputEvent } from '../input/index.ts';
import {
  createFrame, cursorFrames, loadShellResources, renderShell, Resources, scrollPeriodUs, shellLayouts,
  type FileSource, type Frame, type ShellLayouts,
} from '../view/index.ts';
import { createShell, shellFrame, shellInput, shellView, type Action, type ShellState } from './shell.ts';

export const INIT_DAT = 'data/campaign/init.dat';

export interface Game { state: GameState; runner: Runner }

export class AppSession {
  shell: ShellState;
  game: Game | null = null;
  readonly frame: Frame = createFrame();
  /** Журнал действий и событий ядра (для отладки и тестов). */
  readonly log: (Action | GameEvent)[] = [];
  private pending: Promise<void> = Promise.resolve();

  readonly files: FileSource;
  readonly res: Resources;
  readonly lay: ShellLayouts;
  readonly params: Params;
  /** Кадров у курсора (arrow.spn). */
  readonly frames: number;
  readonly modules: ModuleSpec | string;
  readonly registry: ModuleRegistry;

  private constructor(files: FileSource, res: Resources, lay: ShellLayouts, params: Params, frames: number,
    modules: ModuleSpec | string, registry: ModuleRegistry) {
    this.files = files; this.res = res; this.lay = lay; this.params = params; this.frames = frames;
    this.modules = modules; this.registry = registry;
    this.shell = createShell(frames);
  }

  static async open(files: FileSource, modules: ModuleSpec | string = {}, registry: ModuleRegistry = {}): Promise<AppSession> {
    const res = new Resources(files);
    await loadShellResources(res);
    const params = paramsFromSelap(await files.read(SELAP_PATH));
    return new AppSession(files, res, shellLayouts(res), params, cursorFrames(res), modules, registry);
  }

  /** Событие ввода. Действия, которым нужны файлы (загрузка init.dat), — асинхронно; `settled()` ждёт их. */
  input(e: InputEvent): void {
    const r = shellInput(this.shell, e, this.lay, this.frames);
    this.shell = r.state;
    for (const a of r.actions) this.act(a);
  }

  settled(): Promise<void> { return this.pending; }

  private act(a: Action): void {
    this.log.push(a);
    switch (a.type) {
      case 'startProphecy':
        this.pending = this.pending.then(async () => {
          const state = loadGame(await this.files.read(INIT_DAT));
          const runner = createRunner(state, resolveModules(this.modules, this.registry), this.params, ev => this.log.push(...ev));
          this.game = { state, runner };
        });
        break;
      case 'enterProvince':
        this.pending = this.pending.then(() => { this.game?.runner.send({ type: 'enterProvince', province: a.province }); });
        break;
      case 'quitGame':
        this.pending = this.pending.then(() => { this.game = null; });
        break;
    }
  }

  /** Кадр: dt мкс настоящего времени — оболочке (курсор, свиток) и партии (такт ядра). */
  tick(dtUs: number): void {
    this.shell = shellFrame(this.shell, dtUs, this.lay, this.frames, scrollPeriodUs(this.params.INFO_SCROLL_PIXEL_PER_SEC));
    if (this.game && this.shell.screen === 'game') this.game.runner.stepBy(dtUs);
  }

  /** Нарисовать текущий кадр в this.frame. */
  render(): Frame {
    const date = this.game ? formatDay(this.game.state.save.game.realm.day) : '';
    renderShell(this.frame, this.res, this.lay, shellView(this.shell, date));
    return this.frame;
  }
}
