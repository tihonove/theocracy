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
import {
  INFO_PANEL, infoFiles, paintPanel, paintSide, provincePanelFiles, sidePanels, STUB_VALUES, type PanelCtx, type PanelValues, type SidePanels,
} from '../view/panels/index.ts';
import { panelsIdle, panelUi } from './panels.ts';
import { pressedOf } from '../input/index.ts';
import { PROPHECY_TRIBE } from '../view/province/index.ts';
import { writeGameSettings } from '../core/index.ts';
import { paintModePointer, paintRealmPanels, realmPanelFiles, realmPanelOpen, type RealmPanelCtx } from './panels/realm.ts';
import { mapOrigin, REALM_BOTTOM, playerTribeOf } from '../view/index.ts';
import { emulateOff, hostilesPresent, paintWindows, windowsOpen } from './panels/windows.ts';
import { editRowOf, paintEditRow, paintSelectBox } from '../view/panels/windows/index.ts';
import { paintProvincePointer, pointerFiles, provincePointerOf, type ProvPointer } from './panels/cursors.ts';
import { selRect } from './province-input.ts';
import { mapWindow } from '../view/province/index.ts';

/** Файл настроек в хранилище (оригинал: .gamesettings — FUN_0817b230 пишет, FUN_0817b410 читает при старте; Д-20). */
export const GAMESETTINGS_PATH = '.gamesettings';
import { provinceTerrain } from './terrain.ts';
import { panelCommand, panelValuesFor } from './economy-panels.ts';
import { realmPanelsOnEvents, TRIBE_DSC_FILES, tribeDescrFrom } from './realm-world.ts';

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
  /** Входов/выходов провинции в очереди `pending` (ещё не посланы ядру). */
  private transits = 0;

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
  /** Панели провинции (этап 14): набор (этапы 7–10 расширяют через extendPanel) и источники расчётных чисел. */
  panels: SidePanels;
  panelValues: PanelValues = STUB_VALUES;

  /** Источники чисел панелей: экономики партии (economy-panels.ts, этап 15; заглушка — пусто), поверх — panelValues. */
  values(): PanelValues {
    const econ = panelValuesFor(this.game?.runner.modules, this.params);
    return this.panelValues === STUB_VALUES ? econ : { ...econ, ...this.panelValues };
  }

  private constructor(files: FileSource, res: Resources, lay: ShellLayouts, params: Params, frames: number,
    modules: ModuleSpec | string, registry: ModuleRegistry, saves: FileStore) {
    this.files = files; this.res = res; this.lay = lay; this.params = params; this.frames = frames;
    this.modules = modules; this.registry = registry; this.saves = saves;
    this.shell = createShell(frames);
    this.panels = sidePanels(params);
  }

  static async open(files: FileSource, modules: ModuleSpec | string = {}, registry: ModuleRegistry = {},
    saves: FileStore = memoryStore()): Promise<AppSession> {
    const res = new Resources(files);
    await loadShellResources(res);
    const params = paramsFromSelap(await files.read(SELAP_PATH));
    await res.load([...realmPanelFiles(), ...pointerFiles()]); // окна Realm, указатели провинции (этап 14)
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
      panels: () => { const ctx = this.panelCtx(); return ctx ? { ctx, panels: this.panels } : null; },
      realmPanels: () => this.realmPanelCtx(),
      res: this.res,
      provExit: () => this.provExitInfo(),
      provPointer: s => this.provPointerOf(s),
    };
  }

  /** Контекст панелей Realm (этап 14): состояние партии (только чтение), провинция под точкой карты. */
  realmPanelCtx(): RealmPanelCtx | null {
    if (!this.game) return null;
    const state = this.game.state;
    return {
      state, res: this.res, tribe: playerTribeOf(state), values: this.values(), params: this.params,
      provinceAt: (x, y) => { const v = this.realmView(); return v ? realmProvinceAt(this.res, v, x, y) : null; },
      onMap: (x, y) => y >= mapOrigin(this.res).y && y < this.frame.height - this.res.image(REALM_BOTTOM).height,
    };
  }

  /** Указатель провинции по ситуации (этап 14; null — оставить прежний). */
  provPointerOf(s: ShellState): ProvPointer | null {
    const c = s.prov, i = s.province;
    if (!this.game || !c || i === null) return null;
    const sc = { ...screenFromState(this.game.state, i), view: c.view, viewId: c.viewId, panel: c.panel };
    return provincePointerOf(this.res, { screen: sc, pointer: s.pointer, selected: c.selectedMen, mouse: c.input?.mouse ?? 0,
      drag: s.mouseDown ? selRect(c, s.pointer) : null, state: this.game.state });
  }

  /** Открытая провинция для окна выхода (FUN_081e72f0): чужие есть — окно, Emulate выключена (этап 14, кусок В). */
  provExitInfo(): { hostiles: boolean; emulateOff: boolean } | null {
    const i = this.shell.province;
    if (!this.game || i === null) return null;
    const p = this.game.state.save.game.realm.provinces.items[i];
    const sc = screenFromState(this.game.state, i);
    return { hostiles: hostilesPresent(p, sc.people?.playerTribe ?? 0), emulateOff: emulateOff(this.game.state, p) };
  }

  /** Контекст панелей открытой провинции (только чтение состояния партии). */
  panelCtx(): PanelCtx | null {
    const c = this.shell.prov, i = this.shell.province;
    if (!this.game || !c || i === null) return null;
    const g = this.game.state.save.game;
    const tribe = g.scenarioId === 0 ? PROPHECY_TRIBE : g.playerTribe;
    const pn = c.panels ?? panelsIdle(c.panel);
    return { state: this.game.state, province: i, tribe, res: this.res, values: this.values(), params: this.params,
      ui: panelUi(pn, c, pressedOf(this.shell.buttons)) };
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
    }, tribeDescr: tribeDescrFrom(this.res) }; // этап 10: tribe%d.dsc (цены мира/союза)
  }

  /** Партию из байтов .tsg — как загрузка слота (Realm на паузе). */
  startGame(bytes: Uint8Array, settings: Uint8Array | null = null): void {
    const state = loadGame(bytes, settings);
    const runner = createRunner(state, resolveModules(this.modules, this.registry), this.params, ev => this.log.push(...ev), this.world(state));
    this.game = { state, runner };
    this.pending = this.pending.then(() => this.res.load(TRIBE_DSC_FILES)).catch(() => {}); // этап 10: нет файлов — ИИ отказывает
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
          const state = newGame(await this.files.read(INIT_DAT), (await this.saves.get(GAMESETTINGS_PATH)) ?? null);
          await this.res.load(TRIBE_DSC_FILES).catch(() => {}); // этап 10: tribe%d.dsc для ответа ИИ в Diplomacy
          const runner = createRunner(state, resolveModules(this.modules, this.registry), this.params, ev => this.log.push(...ev), this.world(state));
          this.game = { state, runner };
        });
        break;
      case 'enterProvince':
        this.transits++;
        this.pending = this.pending.then(async () => {
          if (!this.game) return;
          // файлы карты — до команды: вход расставляет людей без места по карте (FUN_081ca040, шов World — этап 7)
          await this.res.load(screenFiles(screenFromState(this.game.state, a.province).province));
          this.game.runner.send({ type: 'enterProvince', province: a.province });
          this.game.runner.stepBy(0); // вход исполняется сразу (кадр провинции рисуется уже с расставленными людьми)
          // экран провинции: камера, вид и панель — из сохранения провинции (кусок В)
          const sc = screenFromState(this.game.state, a.province);
          await this.res.load([...infoFiles(), ...provincePanelFiles({ state: this.game.state, province: a.province, tribe: 0, res: this.res, values: STUB_VALUES,
            ui: { selectedMen: [], selectedBuilding: null, pressed: [], down: null, buildPage: 0 } }, this.panels)]);
          this.lay.provinceBar = provinceBarRegions(this.res);
          const prov: ProvCam = { view: sc.view, viewId: sc.viewId, panel: sc.panel, selectedMen: [], selectedBuilding: null, input: provInputIdle(), panels: panelsIdle(sc.panel) };
          if (this.shell.screen === 'game' && this.shell.province === a.province) this.shell = { ...this.shell, prov };
        }).finally(() => { this.transits--; });
        break;
      case 'quitGame':
        this.pending = this.pending.then(() => { this.game = null; });
        break;
      case 'leaveProvince':
        this.transits++;
        this.pending = this.pending.then(() => { this.game?.runner.send({ type: 'leaveProvince' }); }).finally(() => { this.transits--; });
        break;
      case 'togglePause':
        // кнопка Pause (cVOTime::Notify): время заперто — пуск, иначе пауза 📖 (этап 0: «повторный клик — снова пауза» ✅)
        this.afterProvince(() => { if (this.game) this.game.runner.send({ type: timerLocked(this.game.state.timer) ? 'resume' : 'pause' }); });
        break;
      case 'timeScale':
        this.game?.runner.send({ type: 'timeScale', value: a.value });
        break;
      case 'speedKey':
        this.afterProvince(() => this.game?.runner.send({ type: 'speedKey', value: a.value }));
        break;
      case 'settings': // окно Settings Realm: настройки игрока — сразу в состояние; OK — ещё +0x51 и файл .gamesettings
        if (this.game) {
          this.game.state.settings = a.settings;
          if (a.write) {
            this.game.state.save.game.settings51 = a.settings.value51;
            const bytes = writeGameSettings(a.settings);
            this.pending = this.pending.then(() => this.saves.putMany([[GAMESETTINGS_PATH, bytes]]));
          }
        }
        break;
      case 'command': // кнопка панели: команда-заготовка ядра — исполнит модуль аспекта в такте (заглушка — unhandled)
        // команды панелей → команды экономики (economy-panels.ts, этап 15; на заглушке экономики — как есть)
        if (this.game) for (const c of panelCommand(a.command, this.game.state, this.game.runner.modules)) this.game.runner.send(c);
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
          if (b) this.startGame(b, (await this.saves.get(GAMESETTINGS_PATH)) ?? null);
        });
        break;
    }
  }

  /** Пуск/пауза Realm зависят от запирания времени: если вход/выход провинции ещё в очереди (вход грузит файлы) —
   *  исполнить после них, иначе resume отвергнется в провинции, а выход снова поставит паузу. */
  private afterProvince(f: () => void): void {
    if (this.transits > 0) this.pending = this.pending.then(f);
    else f();
  }

  /** Кадр: dt мкс настоящего времени — оболочке (курсор, свиток) и партии (такт ядра). */
  tick(dtUs: number): void {
    this.shell = shellFrame(this.shell, dtUs, this.lay, this.frames, scrollPeriodUs(this.params.INFO_SCROLL_PIXEL_PER_SEC), this.hit());
    if (this.game && (this.shell.screen === 'game' || this.shell.screen === 'realm')) {
      const ev = this.game.runner.stepBy(dtUs);
      // этап 10: ответ другой стороны в Diplomacy — событие исполнителя (diplomacyResult) → окно cDipTextBox
      if (this.shell.screen === 'realm' && this.shell.realmPanels) this.shell = { ...this.shell, realmPanels: realmPanelsOnEvents(this.shell.realmPanels, ev, playerTribeOf(this.game.state)) };
    }
    this.provinceFiles();
  }

  /** Подпись построек открытой провинции (тип, стадия картинки, улучшен ли дворец), файлы которых загружены. */
  private filesKey: string | null = null;
  /** Этап 15: картинки построек и панелей грузятся при входе в провинцию; поставленная из сетки постройка нового типа, смена
   *  стадии стройки (+0xa8) и улучшение дворца дают картинки, которых при входе не было, — без них постройка не рисуется и не
   *  выделяется щелчком (hit.ts). Подпись сменилась — догрузить файлы экрана и панелей (как при входе). */
  private provinceFiles(): void {
    const i = this.shell.province;
    if (!this.game || i === null || !this.shell.prov || this.shell.screen !== 'game') { this.filesKey = null; return; }
    const p = this.game.state.save.game.realm.provinces.items[i];
    const key = p ? p.buildings.map(b => `${b.type}.${b.stage}.${b.upgraded ?? 0}`).join(',') : '';
    if (key === this.filesKey) return;
    const entered = this.filesKey === null; // экран провинции только что открыт — файлы загрузил вход (enterProvince)
    this.filesKey = key;
    if (entered) return;
    const state = this.game.state;
    this.pending = this.pending.then(async () => {
      await this.res.load(screenFiles(screenFromState(state, i).province));
      await this.res.load(provincePanelFiles({ state, province: i, tribe: 0, res: this.res, values: STUB_VALUES,
        ui: { selectedMen: [], selectedBuilding: null, pressed: [], down: null, buildPage: 0 } }, this.panels));
    });
  }

  /** Экран провинции для вида (null — провинция не открыта или её файлы ещё грузятся). */
  provinceScreen(): ProvinceScreen | null {
    const c = this.shell.prov, i = this.shell.province;
    if (!this.game || !c || i === null) return null;
    const sc = screenFromState(this.game.state, i);
    const pc = this.panelCtx(), pn = c.panels ?? panelsIdle(c.panel);
    const pressed = new Set<string>(pn.side.child === 'build' && pn.side.open ? ['build'] : []); // кнопка build нажата, пока открыта сетка (FUN_080fd5d0)
    // рамка выделения (этап 14): пока левая кнопка нажата — selRect в экран, отсечение окном карты, цвет SELECTBOX_*
    const r = this.shell.mouseDown ? selRect(c, this.shell.pointer) : null, win = mapWindow(c.panel), P = this.params;
    const over = r && c.viewId !== 2 ? (f: Frame) => paintSelectBox(f, { x: r.x + win.x - c.view.x, y: r.y + win.y - c.view.y, w: r.w, h: r.h }, win, // число: вид 2 — карта (рамки нет: FUN_081e0510)
      [P.SELECTBOX_R, P.SELECTBOX_G, P.SELECTBOX_B]) : undefined;
    return { ...sc, view: c.view, viewId: c.viewId, panel: c.panel, top: { ...sc.top, view: c.viewId, pressed },
      people: { ...sc.people, selected: new Set(c.selectedMen) }, side: pc ? f => paintSide(f, pc, pn.side, this.panels) : undefined, over };
  }

  /** Province Info открыт — рисовать его вместо провинции (FUN_0807b7e0 — отдельный экран). */
  infoPainter(): ((f: Frame) => void) | null {
    const c = this.shell.prov, pc = this.panelCtx();
    if (!c?.panels?.info || !pc) return null;
    return f => paintPanel(f, INFO_PANEL, pc);
  }

  /** Нарисовать текущий кадр в this.frame. */
  render(): Frame {
    const date = this.game ? formatDay(this.game.state.save.game.realm.day) : '';
    const ps = this.shell.screen === 'game' ? this.provinceScreen() : null;
    const full = this.shell.screen === 'game' ? this.infoPainter() : null;
    const rp = this.shell.screen === 'realm' ? this.shell.realmPanels : undefined, rc = rp ? this.realmPanelCtx() : null;
    const w = this.shell.windows;
    const overlay = rp && rc ? {
      paint: realmPanelOpen(rp) ? (f: Frame) => paintRealmPanels(f, rp, rc, pressedOf(this.shell.buttons), this.shell.buttons.focus) : undefined,
      pointer: (f: Frame, x: number, y: number) => paintModePointer(f, this.res, rp, x, y),
    } : windowsOpen(w) || (this.shell.screen === 'game' && ps) ? {
      paint: windowsOpen(w) ? (f: Frame) => paintWindows(f, w, this.res, this.shell.buttons.focus, pressedOf(this.shell.buttons)) : undefined,
      // указатель провинции по ситуации (move.spn — тот же, что по умолчанию; особые — этап 14)
      pointer: this.shell.screen === 'game' && ps && !full ? (f: Frame, x: number, y: number) => {
        paintProvincePointer(f, this.res, this.shell.provPointer ?? 'move', x, y, this.shell.cursor.frame); return true;
      } : undefined,
    } : null;
    const view = shellView(this.shell, date, this.shell.screen === 'realm' ? this.realmView() : null,
      ps ? { screen: ps, manaGradient: this.params.MANA_GRADIENT, full: full ?? undefined } : null);
    const sh = this.shell;
    if (view.saveLoad && sh.saveName !== null) { // строка ввода имени cVOEditRow (этап 14)
      const row = { text: sh.saveName, ...(sh.nameEdit ?? editRowOf(sh.saveName)) };
      view.saveLoad = { ...view.saveLoad, paintName: (f, r) => paintEditRow(f, this.res, r, row, sh.editPulse ?? 0) };
    }
    renderShell(this.frame, this.res, this.lay, { ...view, overlay });
    return this.frame;
  }
}
