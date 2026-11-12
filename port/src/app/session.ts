// Приложение без браузера: файлы игры → ресурсы, оболочка, партия (ядро) и кадр 800×600. Браузерная страница
// (main.ts) только переводит события DOM в InputEvent, даёт dt от настенных часов и выводит кадр на canvas.
// Тот же код гоняют тесты в node (tests/app-session.test.ts).

import {
  createRunner, formatDay, loadGame, MS_PER_DAY_AT_SCALE_1, newGame, paramsFromSelap, resolveModules, saveGame, SELAP_PATH, timerLocked, withTitle,
  type GameEvent, type GameState, type ModuleRegistry, type ModuleSpec, type Params, type Runner, type World,
} from '../core/index.ts';
import type { InputEvent } from '../input/index.ts';
import {
  createFrame, cursorFrames, loadShellResources, realmProvinceAt, realmSliderAt, realmViewOf, renderShell, Resources, SAVE_SLOTS,
  scrollPeriodUs, shellLayouts, SLIDER, slotTitle, type FileSource, type Frame, type RealmView, type ShellLayouts,
} from '../view/index.ts';
import { memoryStore, type FileStore } from '../platform/store.ts';
import { createShell, shellFrame, shellInput, shellView, type Action, type ProvCam, type ShellHit, type ShellState } from './shell.ts';
import { mapPath, sceneMap, screenFiles, screenFromState, type ProvinceScreen } from '../view/province/index.ts';
import { provInputIdle, provinceBarRegions, type ProvinceCtx } from './province-input.ts';
import { provinceTerrain } from './terrain.ts';

/** Путь слота в хранилище сохранений — как у оригинала: save/save%02d.tsg (FUN_0819ea00). */
export const slotPath = (i: number): string => `save/save${String(i).padStart(2, '0')}.tsg`; // число: ширина «%02d»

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
  /** Хранилище сохранений (браузер — IndexedDB, тесты — память): байты saveGame ядра по пути save/saveNN.tsg. */
  readonly saves: FileStore;

  private constructor(files: FileSource, res: Resources, lay: ShellLayouts, params: Params, frames: number,
    modules: ModuleSpec | string, registry: ModuleRegistry, saves: FileStore) {
    this.files = files; this.res = res; this.lay = lay; this.params = params; this.frames = frames;
    this.modules = modules; this.registry = registry; this.saves = saves;
    this.shell = createShell(frames);
  }

  static async open(files: FileSource, modules: ModuleSpec | string = {}, registry: ModuleRegistry = {},
    saves: FileStore = memoryStore()): Promise<AppSession> {
    const res = new Resources(files);
    await loadShellResources(res);
    const params = paramsFromSelap(await files.read(SELAP_PATH));
    return new AppSession(files, res, shellLayouts(res), params, cursorFrames(res), modules, registry, saves);
  }

  /** Вид Realm текущей партии (null — партии нет). */
  realmView(): RealmView | null {
    return this.game ? realmViewOf(this.game.state, { manaGradient: this.params.MANA_GRADIENT, msAtScale1: MS_PER_DAY_AT_SCALE_1 }) : null;
  }

  private hit(): ShellHit {
    return {
      provinceAt: (x, y) => { const v = this.realmView(); return v ? realmProvinceAt(this.res, v, x, y) : null; },
      scaleAt: (x, y) => realmSliderAt(this.res, x, y),
      scaleAtX: x => {
        const w = this.res.image(SLIDER.img).width;
        return realmSliderAt(this.res, Math.min(SLIDER.x + w - 1, Math.max(SLIDER.x, x)), SLIDER.y);
      },
      date: this.game ? formatDay(this.game.state.save.game.realm.day) : '',
      province: () => this.provinceCtx(),
    };
  }

  /** Мир открытой провинции для ввода (только чтение состояния игры). */
  provinceCtx(): ProvinceCtx | null {
    const i = this.shell.province;
    if (!this.game || i === null || !this.shell.prov) return null;
    const sc = screenFromState(this.game.state, i);
    return { res: this.res, province: sc.province, grid: sceneMap(this.res, sc.province).grid, playerTribe: sc.people?.playerTribe ?? 0,
      speed: this.game.state.save.game.settings51 };
  }

  /** Шов World ядра: карта провинции из загруженных файлов вида (нет файлов — null, правило пропускается). */
  private world(state: GameState): World {
    return { terrain: i => {
      const p = state.save.game.realm.provinces.items[i];
      return p && this.res.has(mapPath(p)) ? provinceTerrain(this.res, p) : null;
    } };
  }

  /** Партию из байтов .tsg — как загрузка слота (Realm на паузе). */
  startGame(bytes: Uint8Array): void {
    const state = loadGame(bytes);
    const runner = createRunner(state, resolveModules(this.modules, this.registry), this.params, ev => this.log.push(...ev), this.world(state));
    this.game = { state, runner };
  }

  /** Подписи 10 слотов: имя позиции из первых 64 байт файла или null (FUN_0819ea00). */
  async listSlots(): Promise<(string | null)[]> {
    const out: (string | null)[] = [];
    for (let i = 0; i < SAVE_SLOTS; i++) out.push(slotTitle((await this.saves.get(slotPath(i))) ?? null));
    return out;
  }

  /** Событие ввода. Действия, которым нужны файлы (загрузка init.dat), — асинхронно; `settled()` ждёт их. */
  input(e: InputEvent): void {
    const r = shellInput(this.shell, e, this.lay, this.frames, this.hit());
    this.shell = r.state;
    for (const a of r.actions) this.act(a);
  }

  settled(): Promise<void> { return this.pending; }

  private act(a: Action): void {
    this.log.push(a);
    switch (a.type) {
      case 'startProphecy':
        this.pending = this.pending.then(async () => {
          // старт кампании как у оригинала (FUN_081457e0(2) и далее — core/newgame.ts): init.dat + playerTribe 0 и др.
          const state = newGame(await this.files.read(INIT_DAT));
          const runner = createRunner(state, resolveModules(this.modules, this.registry), this.params, ev => this.log.push(...ev), this.world(state));
          this.game = { state, runner };
        });
        break;
      case 'enterProvince':
        this.pending = this.pending.then(async () => {
          if (!this.game) return;
          // файлы карты — до команды: вход расставляет людей без места по карте (FUN_081ca040, шов World — этап 7)
          await this.res.load(screenFiles(screenFromState(this.game.state, a.province).province));
          this.game.runner.send({ type: 'enterProvince', province: a.province });
          this.game.runner.stepBy(0); // вход исполняется сразу (кадр провинции рисуется уже с расставленными людьми)
          // экран провинции: камера, вид и панель — из сохранения провинции (кусок В)
          const sc = screenFromState(this.game.state, a.province);
          this.lay.provinceBar = provinceBarRegions(this.res);
          const prov: ProvCam = { view: sc.view, viewId: sc.viewId, panel: sc.panel, selectedMen: [], selectedBuilding: null, input: provInputIdle() };
          if (this.shell.screen === 'game' && this.shell.province === a.province) this.shell = { ...this.shell, prov };
        });
        break;
      case 'quitGame':
        this.pending = this.pending.then(() => { this.game = null; });
        break;
      case 'leaveProvince':
        this.pending = this.pending.then(() => { this.game?.runner.send({ type: 'leaveProvince' }); });
        break;
      case 'togglePause':
        // кнопка Pause (cVOTime::Notify): время заперто — пуск, иначе пауза 📖 (этап 0: «повторный клик — снова пауза» ✅)
        if (this.game) this.game.runner.send({ type: timerLocked(this.game.state.timer) ? 'resume' : 'pause' });
        break;
      case 'timeScale':
        this.game?.runner.send({ type: 'timeScale', value: a.value });
        break;
      case 'speedKey':
        this.game?.runner.send({ type: 'speedKey', value: a.value });
        break;
      case 'listSlots':
        this.pending = this.pending.then(async () => { this.shell = { ...this.shell, slots: await this.listSlots() }; });
        break;
      case 'saveSlot':
        this.pending = this.pending.then(async () => {
          if (!this.game) return;
          const g = this.game.state;
          // имя позиции — в заголовок (withTitle ядра), остальное — saveGame ядра как есть
          const bytes = saveGame({ ...g, save: withTitle(g.save, a.name) });
          await this.saves.putMany([[slotPath(a.slot), bytes]]);
        });
        break;
      case 'loadSlot':
        this.pending = this.pending.then(async () => {
          const b = await this.saves.get(slotPath(a.slot));
          if (b) this.startGame(b);
        });
        break;
    }
  }

  /** Кадр: dt мкс настоящего времени — оболочке (курсор, свиток) и партии (такт ядра). */
  tick(dtUs: number): void {
    this.shell = shellFrame(this.shell, dtUs, this.lay, this.frames, scrollPeriodUs(this.params.INFO_SCROLL_PIXEL_PER_SEC), this.hit());
    if (this.game && (this.shell.screen === 'game' || this.shell.screen === 'realm')) this.game.runner.stepBy(dtUs);
  }

  /** Экран провинции для вида (null — провинция не открыта или её файлы ещё грузятся). */
  provinceScreen(): ProvinceScreen | null {
    const c = this.shell.prov, i = this.shell.province;
    if (!this.game || !c || i === null) return null;
    const sc = screenFromState(this.game.state, i);
    return { ...sc, view: c.view, viewId: c.viewId, panel: c.panel, top: { ...sc.top, view: c.viewId }, people: { ...sc.people, selected: new Set(c.selectedMen) } };
  }

  /** Нарисовать текущий кадр в this.frame. */
  render(): Frame {
    const date = this.game ? formatDay(this.game.state.save.game.realm.day) : '';
    const ps = this.shell.screen === 'game' ? this.provinceScreen() : null;
    renderShell(this.frame, this.res, this.lay, shellView(this.shell, date, this.shell.screen === 'realm' ? this.realmView() : null,
      ps ? { screen: ps, manaGradient: this.params.MANA_GRADIENT } : null));
    return this.frame;
  }
}
