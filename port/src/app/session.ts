// Приложение без браузера: файлы игры → ресурсы, оболочка, партия (ядро) и кадр 800×600. Браузерная страница
// (main.ts) только переводит события DOM в InputEvent, даёт dt от настенных часов и выводит кадр на canvas.
// Тот же код гоняют тесты в node (tests/app-session.test.ts).

import { isQuotaError } from '../platform/quota.ts';
import {
  createRunner, parseModuleSpec, defaultParams, provinceFrameDue, formatDay, loadGame, MS_PER_DAY_AT_SCALE_1, newGame, paramsFromSelap, resolveModules, saveGame, SELAP_PATH, timerLocked, withTitle,
  type Command, type GameEvent, type GameState, type ModuleRegistry, type ModuleSpec, type Params, type Runner, type World,
} from '../core/index.ts';
import type { InputEvent } from '../input/index.ts';
import {
  createFrame, cursorFrames, loadShellResources, SCREEN_W, realmProvinceAt, realmKnobAt, realmSliderDragTo, realmViewOf, renderShell, Resources, SAVE_SLOTS,
  scrollPeriodUs, shellLayouts, SLIDER, slotTitle, type FileSource, type Frame, type RealmView, type ShellLayouts,
} from '../view/index.ts';
import { memoryStore, type FileStore } from '../platform/store.ts';
import { createShell, ghostCell, MENU_EXIT, manSelectOf, provinceLayer, shellBoxFrame, shellCameraFrame, shellFrame, shellInput, shellProvinceFrame, shellRepeatFrame, shellSlideFrame, shellToProvince, shellToRealm, shellView, type Action, type ProvCam, type ShellHit, type ShellState } from './shell.ts';
import { mapPath, sceneMap, screenFiles, screenFromState, screenPeople, type ProvinceScreen } from '../view/province/index.ts';
import { battleBlinkOn, battleButtonStep, battleShown } from './battle-button.ts';
import { camWindow, entryCamera, playerEntryPoint, provBoundCam, provInputIdle, provinceBarRegions, provKeyUp, type ProvinceCtx } from './province-input.ts';
import { paceRealm, type PaceResult } from './realm-pace.ts';
import { centerShift, fitWidth, MENU_WEB, MODES, REALM_FILL, REPEAT_CLOCK, WIDE_CHROME, type ModeId, type RealmFill, type ViewMode } from './web-mode.ts';
import { buildRealmWide, buildRealmWideSteps, buildSaveBg, buildSideFill, composeCenter, composeRealmWide, quiltStoneSteps, realmWideFiles, stoneRows, type QuiltStone, type RealmWide } from '../view/realm/wide.ts';
import { REALM_MAP } from '../view/realm/map.ts';
import { REALM_TOPBAR } from '../view/realm/realm.ts';
import { grayFont, MENU_FONT } from '../view/menu.ts';
import { run } from '../view/realm/synth.ts';
import {
  INFO_PANEL, infoFiles, paintPanel, paintSide, provincePanelFiles, sidePanels, storagePanel, STUB_VALUES, type PanelCtx, type PanelValues, type SidePanels,
} from '../view/panels/index.ts';
import { ghostStage, infoWheelInput, LIMIT_FOCUS, panelsIdle, panelUi, placingCamp } from './panels.ts';
import { clockFrames, pressedOf } from '../input/index.ts';
import { LETTER_BUTTON, PROPHECY_TRIBE } from '../view/province/index.ts';
import { menOf, readGameSettings, readSave, writeGameSettings, type Man, type Province, type UiSound } from '../core/index.ts';
import { openLetter, paintModePointer, paintRealmPanels, realmInfoWheel, realmPanelCtx, realmTradeWheel, realmPanelFiles, realmPanelOpen, realmPanelsIdle, realmPanelStack, type RealmPanelCtx } from './panels/realm.ts';
import { infoBarFrame, infoBarOpen, infoHelpAt } from './info-help.ts';
import { unitOrderCheck } from './panels/realm-orders.ts';
import { mapOrigin, REALM_BOTTOM, playerTribeOf, realmPulseRgb } from '../view/index.ts';
import { emulateOff, frozenItems, hostilesPresent, paintWindows, windowCtx, windowsOpen, windowStack } from './panels/windows.ts';
import { editRowOf, paintEditRow, paintSelectBox } from '../view/panels/windows/index.ts';
import { paintProvincePointer, pointerFiles, provincePointerOf, type ProvPointer } from './panels/cursors.ts';
import { selRect } from './province-input.ts';
import { menOnMap, VIEW_FAR } from '../view/province/index.ts';

import { MissionWindows, missionsReal, objectivesEnabled } from './missions/windows.ts';
import { PROPHECY_VIDEO, VideoCues, WIN_VIDEO } from './video-cues.ts';
import { creditsInput, creditsStart, type Credits } from './credits.ts';
import { helpInput, helpLoaded, helpPressed, helpStart, helpView, helpWheel, type Help } from './help.ts';
import { helpBaseFiles, loadHelpConfig, paintHelp } from '../view/help/index.ts';
import { CREDITS_FILES, paintCredits } from '../view/index.ts';
import { SAVE_BG } from '../view/index.ts';

/** Файл настроек в хранилище (оригинал: .gamesettings — FUN_0817b230 пишет, FUN_0817b410 читает при старте; Д-20). */
export const GAMESETTINGS_PATH = '.gamesettings';
import { provinceTerrain } from './terrain.ts';
import { mapFlags, placeError, PLACE_WARNING } from '../economy/index.ts';
import { ghostFiles, VIEW_MAP, type Ghost } from '../view/province/index.ts';
import { combatFiles, combatPose } from './combat-view.ts';
import { hasDragon } from './dragon-view.ts';
import { hasPunt } from './punt-view.ts';
import { fogEyes, manSpellLooks, spellFiles, ufoSprites } from './magic-view.ts';
import { ordersAt, type OrderCtx } from './combat-orders.ts';
import { battleStatOf } from './combat-stat.ts';
import {
  gameOverFiles, gameOverLayout, LOCALE_SDB, paintGameOver, scrollPause, scrollReplay, scrollStart, scrollTick, type IntroLayout, type ScrollState,
} from '../view/index.ts';
import { paintRealmPointer } from '../view/realm/realm.ts';
import { battleStatFiles, pauseFiles } from '../view/panels/windows/index.ts';
import { economyReal, panelCommand, panelValuesFor } from './economy-panels.ts';
import { magicReal, withMagicValues } from './magic-values.ts';
import { panelSpellCommand, spellOrderAt, spellTargetFor, type SpellSelection } from './magic-orders.ts';
import { realmPanelsOnEvents, TRIBE_DSC_FILES, tribeDescrFrom, tribeFormsFrom } from './realm-world.ts';
import { gameTextFrom, MAN_CFG_FILES } from './missions/world.ts';
import { realmClickSound, soundActions, soundInput, soundListenerOf, viewButtonSound, viewMessage } from './sound.ts';
import { slideViewMessage } from './side-slide.ts';
import type { Sound } from '../sound/index.ts';
import { CdMusic, musicInit, musicScreenOf, muteMusicPlayer, type MusicPlayer, type MusicScreen } from '../sound/index.ts';
import { cdTracksOf, musicGain, MUSIC_VOLUME_PATH, readMusicVolume, writeMusicVolume } from './music.ts';
import { charPanelFiles, charPanelMan, letterKey, sidePlaced, type PowerLetter, type SettingsUi } from '../view/panels/index.ts';
import { msgBarEmpty, msgBarHover, msgBarPost, msgBarTick, msgBarVisible, paintMsgBar, type HelpRef, type MsgBar } from './msgbar.ts';
import { msgEventOf, MsgInterval, paintRealmBar, realmMsgOf, realmQueueBar } from './realm-msg.ts';
import { FONT_RED, msgFont } from '../view/panels/index.ts';
import { LETTER_IMG, letterRect } from '../view/index.ts';
import type { BarMsg } from '../core/index.ts';
import { manUnderPointer, provinceHelp } from './hover-help.ts';
import { HOVER_NONE, hoverTarget, hoverUi, type HoverTarget } from './hover-target.ts';
import { realmHelpAt, realmWindowHelpAt, realmHoverIdle, realmHoverLit, realmHoverStep, type RealmHover } from './realm-help.ts';
import { charinfoIdle, charinfoStep, type Charinfo } from './charinfo.ts';
import { teamDragMan, teamFrame, teamHelpText, teamViewOf } from './teamhandler.ts';
import { paintManPointer, teamFiles, teamPanel, teamPressed } from '../view/panels/windows/index.ts';
import { governorWarning, govWarnIdle, noManToAssign, tooManyToBuilding, tutorActive, tutorDone, tutorNew, tutorOff, tutorStep, warningOfEvent, workChanges, workSnapshot, type GovWarn, type Tutor } from './warnings.ts';
import { WARNING_NOMANTYPE } from './keysel.ts';
import { mapEnterAllowed } from './realm-enter.ts';
import { piped, pipeOnEnter } from './pipe.ts';
import { lessonOfVideo, tutorialBack, tutorialFrame, tutorialInput, tutorialLayout, tutorialPressed, tutorialStart, tutorialVideo, tutorialView, type Tutorial } from './tutorial.ts';
import { paintTutorialSelect, tutorialBaseFiles, tutorialFiles, type TutorialLayout } from '../view/tutorial/select.ts';
import { parseSubtitles, SUBTITLE_FONT, subtitleFile, SubtitleStrip } from '../view/tutorial/subtitles.ts';

/** Путь слота в хранилище сохранений — как у оригинала: save/save%02d.tsg (FUN_0819ea00). */
export const slotPath = (i: number): string => `save/save${String(i).padStart(2, '0')}.tsg`; // число: ширина «%02d»

export const INIT_DAT = 'data/campaign/init.dat';
const GAME_AZTEC = 1, GAME_WIN = 2; // число: коды исхода обработчику миссий (core GAME_END: 1 AZTEC, 2 YOU WIN)
/** Кадров провинции с входа (screen.frames ядра); не в провинции — −1. Растёт — в этом такте был кадр провинции. */
const provinceFrames = (s: GameState): number => (s.screen.kind === 'province' ? s.screen.frames : -1);

export interface Game { state: GameState; runner: Runner }

/** Параметры вида провинции по умолчанию — один раз: screenFromState без них зовёт defaultParams() (0,25 мс) на каждый вызов,
 *  а сессия зовёт его несколько раз за такт (указатель, ввод, панели; этап 19 — профиль). Значения те же. */
const VIEW_PARAMS = defaultParams();
const screenOf = (s: GameState, i: number): ProvinceScreen => screenFromState(s, i, {}, VIEW_PARAMS);

/** Ресурсы со счётчиком законченных загрузок (этап 19): после догрузки тот же экран рисует другое (кадр без файла — пропуск). */
class CountedResources extends Resources {
  loads = 0;
  override async load(paths: readonly string[]): Promise<void> {
    try { await super.load(paths); } finally { this.loads++; }
  }
}

/** Ключ оболочки для версии кадра: состояние оболочки как есть (JSON), кроме счётчиков, которые тикают каждый вызов, а картинку
 *  меняют реже, — от них берётся только видимое: курсор — кадр (phase — счётчик cSprClick::Process), указатель провинции —
 *  шаги кадров (us/count — таймер 33 мс), свиток — строка (accUs — накопитель), автоповтор зажатых кнопок (этап 38: buttons.rep
 *  k / acc, buttons.box d / w — счётчики задержки; видно только то, что они меняют в состоянии). Лишнее поле в ключе — лишняя
 *  перерисовка, пропущенное — застывший экран. */
/** Этап 61: режим 4 cCDPlayer — стоп (начальный режим конструктора, sound/music.ts musicInit). */
const MUSIC_STOP_MODE = musicInit().mode;

const shellKey = (s: ShellState): string => JSON.stringify(s, (k, v: unknown) => {
  if (k === 'cursor') return (v as ShellState['cursor']).frame;
  if (k === 'ptrAnim') return (v as NonNullable<ShellState['ptrAnim']>).steps;
  if (k === 'accUs') return undefined;
  if (k === 'rep' || k === 'acc' || k === 'box') return undefined; // этап 38: счётчики повтора (input/repeat.ts)
  if (k === 'smooth') return undefined; // этап 52: скорости и дробный остаток плавной камеры — видна только целая камера (view)
  return v;
});

/** Замечание 64: вид шага очереди страницы: запись сохранения, запись настроек, прочий шаг, «тихий» (ошибка — не ошибка). */
export type StepKind = 'save' | 'settings' | 'step' | 'quiet';
/** encode — партию не удалось записать в байты (saveGame ядра бросил: ошибка игры, хранилище ни при чём; байтов нет). */
export interface StepError { kind: StepKind; message: string; quota: boolean; at: number; slot?: number; name?: string; bytes?: Uint8Array; encode?: boolean }
/** Запись слота не удалась. stage: 'encode' — saveGame бросил (байтов нет), 'store' — хранилище отказало (байты партии есть — их
 *  можно скачать файлом). */
export class SaveFailed extends Error {
  readonly slot: number; readonly saveName: string; readonly bytes: Uint8Array | null; readonly stage: 'encode' | 'store';
  constructor(cause: unknown, slot: number, name: string, bytes: Uint8Array | null, stage: 'encode' | 'store' = 'store') {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
    this.name = cause instanceof Error ? cause.name : 'SaveFailed';
    this.slot = slot; this.saveName = name; this.bytes = bytes; this.stage = stage;
  }
}

export class AppSession {
  shell: ShellState;
  game: Game | null = null;
  readonly frame: Frame = createFrame();
  /** Журнал действий и событий ядра (для отладки и тестов). */
  readonly log: (Action | GameEvent)[] = [];
  /** Этап 24, кусок Б: полоса сообщений открытой провинции (cVOProvMsgBar DAT_084c9134; при входе — новая), подсказки обучения
   *  (DAT_0865a664 и флаги — глобальные, не в сохранении) и глобальные предупреждения наместника — app/msgbar.ts, warnings.ts. */
  msgBar: MsgBar = msgBarEmpty();
  /** Этап 24, кусок В: где был курсор в прошлый кадр провинции (Intuition +0xa0/+0xa4 в цикле FUN_080bb590). */
  private helpPointer: { x: number; y: number } | null = null;
  /** Этап 31, кусок А: общий буфер подсказки портрета FUN_080c6810 (app/charinfo.ts). */
  private charinfo: Charinfo = charinfoIdle();
  tutor: Tutor = tutorOff();
  private govWarn: GovWarn = govWarnIdle();
  private pending: Promise<void> = Promise.resolve();
  /** Этап 39 (п. 16), этап 50 (п. 12): «труба» DAT_08645360 — команды провинции (приказы правой кнопкой, кнопки панелей,
   *  клавиши — app/pipe.ts) ждут кадра провинции и исполняются в его начале, по порядку подачи (cProvince::Do: FUN_0817c150,
   *  FUN_0817c030). Escape (FUN_081e72f0: +0x40aad := 1) прерывает цикл кадров до Do и трубу не чистит — остаток исполняет
   *  первый кадр следующего входа ✅ pipe12 B (приказы выделенным — впустую: выделение при входе пусто ✅ c/esc). */
  private pipe: Command[] = [];
  /** Этап 69: счётчик снимков F8 (DAT_084ca147, с нуля за сеанс программы) и приёмник снимка — платформа (app/main.ts: PNG
   *  кадра на скачивание); нет — снимка нет (тесты, лаборатория). */
  screenshots = 0;
  onScreenshot?: (name: string) => void;
  /** Провинция, в которой наполнялась труба (вход в другую — остаток отброшен, app/pipe.ts pipeOnEnter ❓). */
  private pipeProvince: number | null = null;
  /** Этап 50 (п. 12): выделение у оригинала — сообщения трубы (cProvince::vslot14/15/18, FUN_081e1aa0 0xe, FUN_081d0e20 7…):
   *  SelectedMen меняет cProvince::Do в начале следующего кадра. Оболочка считает выделение сразу (shell.prov.selectedMen — с
   *  учётом поданных сообщений: по нему строятся следующие приказы того же кадра, как у оригинала из трубы по порядку), а
   *  показывает (панель, рамки людей, указатель, портрет) — исполненное: пока в трубе есть выделение, — то, что было до него. */
  private selShown: readonly number[] | null = null;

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
  /** Этап 21: модуль звука страницы (null — немой) и реестр партий с ним. */
  readonly sound: Sound | null;
  private readonly gameRegistry: ModuleRegistry;
  /** Этап 22: музыка — cCDPlayer (один на страницу, живёт с её запуска; свой ГСЧ) над проигрывателем страницы (немой — тесты). */
  readonly music: CdMusic;
  /** Этап 22: громкость музыки порта 0…255 (ползунок Settings порта; файл MUSIC_VOLUME_PATH — по OK). */
  musicVolume: number;
  /** Этап 9: выбранная кнопка заклинания жрецов (Man.spellNo — в .tsg нет; app/magic-orders.ts). */
  readonly spellSel: SpellSelection = new Map();
  /** Этап 52: режим страницы (web-mode.ts) — классический (по умолчанию: тесты, лаборатория) или веб (/play.html). */
  mode: ViewMode = MODES.classic;
  modeId: ModeId = 'classic';
  /** Этап 75: часы бюджета шага Realm, мс (страница — performance.now): есть — кадр монитора в Realm режется на такты по
   *  границам суток (app/realm-pace.ts); null — один такт ядра на tick, как раньше (тесты, лаборатория, сверки с эталоном). */
  paceClock: (() => number) | null = null;
  /** Этап 75: итог шага Realm последнего tick (null — шага не было: не Realm, время заперто, без часов). Для замеров. */
  lastPace: PaceResult | null = null;
  /** Этап 57: вид экрана Realm в широком кадре (web-mode.ts REALM_FILL): black — картинка по центру, чёрные поля (этап 53;
   *  умолчание сессии — тесты, лаборатория), wide — широкий Realm (умолчание /play.html, main.ts). */
  realmFill: RealmFill = REALM_FILL.def;
  /** Широкий фон Realm (wide.ts) — на ширину. */
  private realmWideBg: { key: string; wide: RealmWide | null } | null = null;
  /** Синтезированный камень боков (на наибольший бок; не зависит от ширины) — собирается один раз, заранее и кусками между
   *  кадрами (quiltJob): первый кадр Realm его не ждёт; пока не готов — Realm с чёрными полями (как black). */
  private quiltStone: QuiltStone | null = null;
  private quiltJob: Generator<void, QuiltStone> | null = null;
  /** Сборка широкого фона Realm заранее (startRealmBg): ширина и шаги. */
  private realmBgJob: { key: string; g: Generator<void, RealmWide | null> } | null = null;
  /** Замер сборки камня: от начала до конца (мс), из них работа кусками (мс), кусков, самый долгий кусок (мс) — страница,
   *  out/perf.md. */
  quiltStats = { wallMs: 0, busyMs: 0, slices: 0, maxSliceMs: 0 };
  /** Этап 102 (замечание 67): что значит «выйти из программы» (Exit стартового меню → Yes) — страница игры уводит на лаунчер. */
  private exitProgram: (() => void) | null = null;
  /** Кадр 800 рисуется без курсора (широкий Realm: курсор — в широкий кадр). */
  private skipPointer = false;

  /** Источники чисел панелей: экономики партии (economy-panels.ts, этап 15; заглушка — пусто), поверх — panelValues. */
  values(): PanelValues {
    const econ = withMagicValues(panelValuesFor(this.game?.runner.modules, this.params), this.game?.runner.modules, this.params, this.spellSel); // этап 9: магия
    const ci = this.charinfo.name, withCi: PanelValues = ci ? { ...econ, 'man.charinfoName': () => ci } : econ; // этап 31, кусок А
    return this.panelValues === STUB_VALUES ? withCi : { ...withCi, ...this.panelValues };
  }

  private constructor(files: FileSource, res: Resources, lay: ShellLayouts, params: Params, frames: number,
    modules: ModuleSpec | string, registry: ModuleRegistry, saves: FileStore, music: MusicPlayer, musicVolume: number) {
    this.files = files; this.res = res; this.lay = lay; this.params = params; this.frames = frames;
    this.music = new CdMusic(music); // конструктор cCDPlayer при старте программы (cApplication.c:4624): CDROMSTOP 📖 ✅
    this.musicVolume = musicVolume;
    this.music.volume(musicGain(musicVolume));
    this.modules = modules; this.registry = registry; this.saves = saves;
    // этап 21: звук — один на страницу (меню и партии): та же реализация, что в наборе модулей, общая для всех партий
    const spec = typeof modules === 'string' ? parseModuleSpec(modules) : modules;
    const make = spec.sound ? registry.sound?.[spec.sound] : undefined;
    this.sound = make ? (make() as Sound) : null;
    this.gameRegistry = this.sound && spec.sound ? { ...registry, sound: { ...registry.sound, [spec.sound]: () => this.sound! } } : registry;
    this.shell = createShell(frames);
    this.panels = sidePanels(params);
  }

  static async open(files: FileSource, modules: ModuleSpec | string = {}, registry: ModuleRegistry = {},
    saves: FileStore = memoryStore(), music: MusicPlayer = muteMusicPlayer(), opts: { mode?: ModeId; paceClock?: () => number; exit?: () => void } = {}): Promise<AppSession> {
    const res = new CountedResources(files);
    await loadShellResources(res);
    const params = paramsFromSelap(await files.read(SELAP_PATH));
    await res.load([...realmPanelFiles(), ...pointerFiles()]); // окна Realm, указатели провинции (этап 14)
    const app = new AppSession(files, res, shellLayouts(res), params, cursorFrames(res), modules, registry, saves, music, readMusicVolume(null));
    app.modeId = opts.mode ?? 'classic'; app.mode = MODES[app.modeId]; // этап 52: веб-режим — только по явной просьбе (main.ts)
    app.exitProgram = opts.exit ?? null; // этап 102: «выход из программы» — только у страницы игры (main.ts)
    app.paceClock = opts.paceClock ?? null; // этап 75: шаг Realm по границам суток — только по явной просьбе (main.ts)
    if (app.modeId === 'web') app.lay.menu = { ...app.lay.menu, disabled: { ids: new Set(app.lay.menu.buttons.map(b => b.id).filter(id => !MENU_WEB.enabled.includes(id) && !(opts.exit && id === MENU_EXIT))), font: grayFont(res.font(MENU_FONT), MENU_WEB.gray) } }; // этап 60: серые пункты меню
    // этап 22: громкость музыки порта из хранилища — в очереди (settled), не задерживая открытие (хранилище может ждать)
    app.enqueue(async () => app.setMusicVolume(readMusicVolume(await saves.get(MUSIC_VOLUME_PATH).catch(() => undefined))));
    if (app.sound) { // этап 21: громкость меню — из .gamesettings (как при старте игры); без звука хранилище не трогаем
      const gs = await saves.get(GAMESETTINGS_PATH).catch(() => undefined);
      if (gs) { try { app.sound.master(readGameSettings(gs).volume); } catch { /* битый файл — по умолчанию */ } }
    }
    return app;
  }

  /** Этап 82, замечание 51: значение ползунка шкалы времени (cVOTime +0x1f0), последнее поставленное бегунком; null — по мс на
   *  сутки (view realm.ts scaleOf). */
  sliderValue: number | null = null;
  /** Вид Realm текущей партии (null — партии нет). */
  realmView(): RealmView | null {
    return this.game ? realmViewOf(this.game.state, { manaGradient: this.params.MANA_GRADIENT, msAtScale1: MS_PER_DAY_AT_SCALE_1,
      sel: this.shell.realmPanels?.sel, lit: realmHoverLit(this.realmHover), pulseUs: this.realmUs, sliderValue: this.sliderValue,
      sliderHeld: this.shell.screen === 'realm' && this.shell.sliderDrag != null }) : null;
  }
  /** Экран Realm для вида: + текст полосы cRealm (этап 40, кусок Б). */
  private realmScreenView(): RealmView | null {
    const v = this.realmView();
    if (!v || !this.res.has(LETTER_BUTTON)) return v; // этап 34: выделенный отряд — select.raw (FUN_0812cc80, +0x4d)
    const bar = this.realmBarNow();
    const rp = this.shell.realmPanels, open = !!(rp && realmPanelOpen(rp));
    // этап 68: текст полосы (сообщения очереди ядра) и кнопка письма — ребёнок полосы, поверх fopanel3.raw
    return { ...v, bar: f => paintRealmBar(f, this.res, bar, !open && pressedOf(this.shell.buttons) === 'letter', open ? rp?.frozen?.realm === 'letter' : this.shell.buttons.focus === 'letter') };
  }

  /** Этап 40, кусок Б: подсветка провинции под курсором (FUN_081f9300, app/realm-help.ts) — не в сохранении: новая партия / загрузка — сброс. */
  realmHover: RealmHover = realmHoverIdle();
  /** Часы пульса подсветки (FUN_081f8ff0 берёт микросекунды системного времени; у порта — сумма dtUs тактов). */
  realmUs = 0;
  /** Полоса Realm (сам cRealm — cVOProvMsgBar, FUN_081fc4b0): подсказка под курсором (+0x78…+0x84) и часы; сообщения (этап 68) —
   *  очередь ядра realm.msgBar (core/msgbar.ts), сюда — их вид на каждый Process (realmBarOf). */
  realmBar: MsgBar = msgBarEmpty();
  /** Этап 68: часы сообщений, по которые очередь ядра уже состарена (realmMsgAge): после провинции разница больше 10 — часы общие. */
  private msgAgedAt = 0;
  /** Этап 68: интервал между сообщениями одного номера (60 с системного времени — шов «время»: сумма dt кадров оболочки). */
  readonly msgInterval = new MsgInterval();
  /** Этап 68: время оболочки, мкс (сумма dt кадров) — для интервала сообщений. */
  wallUs = 0;
  /** Этап 83 (замечание 53): часы кадров окон без ограничителя (ящики ▲/▼ с разгоном, JewelBox) — остаток периода, мкс, и
   *  счётчик кадров с открытия (только чтение: e2e считает по нему кадры удержания). */
  windowAccUs = 0;
  windowFrames = 0;
  /** Этап 68: номера сообщений очереди ядра для «та же строка» (+0x80 сравнивает указатели) — по объекту сообщения. */
  private msgIds = new WeakMap<object, number>();
  private msgNextId = 1;
  /** Полоса Realm с сообщениями очереди ядра (вид: id — по объекту, срок не считается — его убирает ядро). */
  private realmBarNow(): MsgBar {
    const r = this.game?.state.save.game.realm;
    return r ? realmQueueBar(r, this.realmBar, m => { let id = this.msgIds.get(m); if (id === undefined) { id = this.msgNextId++; this.msgIds.set(m, id); } return id; }) : this.realmBar;
  }
  private msgHeld: number | null = null;
  /** Этап 68: события такта → сообщения (FUN_0806a170 / FUN_08069fd0 → FUN_08069f40): интервал номера, готовый текст; в Realm — в
   *  очередь ядра (realmMsgPost), в провинции — в её полосу (текущая полоса DAT_084c912c; research.md §1.7). */
  private realmMessages(from: number): void {
    const g = this.game;
    if (g?.state.dayRest?.letter) { this.msgHeld ??= from; return; } // этап 90: сутки прерваны письмом — сообщения после них
    from = this.msgHeld ?? from; this.msgHeld = null;
    if (!g || !this.res.has(LOCALE_SDB)) return;
    for (let k = from; k < this.log.length; k++) {
      const ev = msgEventOf(this.log[k] as GameEvent);
      if (!ev) continue;
      let m: BarMsg | null;
      try { m = realmMsgOf(ev, g.state, this.res); } catch { continue; } // нет строки в .sdb — сообщения нет
      if (!m || !this.msgInterval.pass(ev.code, this.wallUs)) continue;
      if (g.state.screen.kind === 'province') this.msgBar = msgBarPost(this.msgBar, '', m.left, msgFont(m) === FONT_RED, m.text);
      else g.runner.send({ type: 'realmMsgPost', msg: m });
    }
  }
  /** Строка карты cBigMap +0x50: провинция под курсором в последнем событии указателя над картой (сообщение 1; окно открыто —
   *  не обновляется). null — HTLE_RealmMap. */
  realmMapProv: number | null = null;
  private realmPtr: { x: number; y: number } | null = null;
  private realmFor: object | null = null;
  /** Ключ кадра для пульса подсветки: цвета подсвеченных провинций (меняются со временем). */
  private realmPulseKey(): string {
    if (this.shell.screen !== 'realm') return '';
    const v = this.realmView();
    return v ? v.provinces.filter(p => p.highlight).map(p => realmPulseRgb(p.highlight, v.pulseUs ?? 0).join(',')).join(';') : '';
  }
  /** GetHelpText фокуса экрана Realm (app/realm-help.ts). */
  realmHelp(): HelpRef | null {
    if (!this.game) return null;
    const rp = this.shell.realmPanels, rc = this.realmPanelCtx(), p = this.shell.pointer;
    const open = !!(rp && rc && realmPanelOpen(rp));
    if (open) { // верхнее окно — его объекты; вне окна — объекты под ним (полоса, кнопки, карта со застывшей строкой)
      const top = realmPanelStack(rp!).at(-1)!;
      const w = realmWindowHelpAt({ panel: top.panel, ctx: realmPanelCtx(rc!, top.province, null, top.pressed), trade: rp!.trade }, p.x, p.y);
      if (w !== undefined) return w;
    }
    const v = this.realmView(), st = this.game.state, tribe = st.save.game.tribes[playerTribeOf(st)];
    return realmHelpAt({ res: this.res, mana: tribe?.mana ?? [], provinceAt: (x, y) => (v ? realmProvinceAt(this.res, v, x, y) : null),
      ...(open ? { frozenMap: this.realmMapProv } : {}) }, p.x, p.y);
  }
  /** Кадр цикла Realm FUN_081a67a0: сообщение 0x40 карте (cBigMap::vslot2 0x81a96f0) — пока окна Realm нет (окна модальны). */
  private realmFrame(): void {
    if (this.game !== this.realmFor) { this.realmFor = this.game; this.realmHover = realmHoverIdle(); this.realmBar = msgBarEmpty(this.msgBar.clock); this.msgAgedAt = this.realmBar.clock; this.realmPtr = null; }
    const rp = this.shell.realmPanels;
    if (!this.game || this.shell.screen !== 'realm') return;
    const v = this.realmView(), p = this.shell.pointer;
    // полоса: Process 0x40, затем подсказка фокуса (цикл FUN_081a67a0: курсор сдвинулся или сообщений нет) ❓ порядок — как провинция
    const moved = !this.realmPtr || this.realmPtr.x !== p.x || this.realmPtr.y !== p.y;
    const open = !!(rp && realmPanelOpen(rp));
    const onMap = p.y >= mapOrigin(this.res).y && p.y < this.frame.height - this.res.image(REALM_BOTTOM).height && p.x >= 0 && p.x < this.frame.width; // прямоугольник cBigMap
    if (!open && onMap) this.realmMapProv = v ? realmProvinceAt(this.res, v, p.x, p.y) : null; // сообщение 1 карте (модальное окно его не пускает)
    if (!(rp && (rp.info !== null || rp.tradeInfo != null))) { // Province Info — свой экран и своя полоса (FUN_0807b7e0): цикл Realm стоит
      // окно открыто — Process полосы (0x40, ProcessTree) не доходит: +0x84 стоит ✅ память c1-t0; подсказка (цикл) — ставится
      // этап 68: сообщения — из очереди ядра; часы общие (после провинции — её часы); Process — команда realmMsgAge ядру
      if (!open) this.realmBar = { ...this.realmBar, clock: Math.max(this.realmBar.clock, this.msgBar.clock) };
      const b = msgBarHover(open ? this.realmBarNow() : msgBarTick(this.realmBarNow()), this.realmHelp(), moved);
      this.realmBar = { ...b, msgs: [], current: -1 };
      if (!open && this.game.state.screen.kind === 'realm' && this.realmBar.clock !== this.msgAgedAt) {
        this.game.runner.send({ type: 'realmMsgAge', by: this.realmBar.clock - this.msgAgedAt });
        this.msgAgedAt = this.realmBar.clock;
      }
      this.realmPtr = { ...p };
    }
    if (open) return;
    this.realmHover = realmHoverStep(this.realmHover, v && onMap ? realmProvinceAt(this.res, v, p.x, p.y) : null);
  }

  private hit(): ShellHit {
    return {
      provinceAt: (x, y) => { const v = this.realmView(); return v ? realmProvinceAt(this.res, v, x, y) : null; },
      canEnter: p => !!this.game && mapEnterAllowed(this.game.state.save, p), // FUN_081a9500 (этап 30, К6)
      sliderGrab: (x, y) => { // этап 82: взят — значение ползунка = показанное (cVOSlider +0x84), дальше его ведёт бегунок
        const v = this.realmView(), g = v ? realmKnobAt(this.res, v.scale, x, y) : null;
        if (v && g !== null) this.sliderValue = v.scale;
        return g;
      },
      sliderDragTo: (grab, x) => realmSliderDragTo(this.res, grab, x),
      sliderValue: () => this.realmView()?.scale ?? 0,
      date: this.game ? formatDay(this.game.state.save.game.realm.day) : '',
      province: () => this.provinceCtx(),
      panels: () => { const ctx = this.panelCtx(); return ctx ? { ctx, panels: this.panels } : null; },
      realmPanels: () => this.realmPanelCtx(),
      res: this.res,
      provExit: () => this.provExitInfo(),
      provPointer: s => this.provPointerOf(s),
      orders: (c, x, y) => this.ordersOf(c, x, y),
      placeError: (type, cell) => this.placeErrorAt(type, cell),
      letter: () => (this.shell.screen === 'realm' && this.game && this.game.state.save.game.realm.msgBar.letterButton !== 0 && this.res.has(LETTER_IMG) ? letterRect(this.res) : null), // этап 68
    };
  }

  /** Контекст панелей Realm (этап 14): состояние партии (только чтение), провинция под точкой карты. */
  realmPanelCtx(): RealmPanelCtx | null {
    if (!this.game) return null;
    const state = this.game.state;
    return {
      state, res: this.res, tribe: playerTribeOf(state), values: this.values(), params: this.params,
      canOrder: unitOrderCheck(state, this.game.runner.modules, this.params), // этап 16: кнопки Caravan Command Panel
      provinceAt: (x, y) => { const v = this.realmView(); return v ? realmProvinceAt(this.res, v, x, y) : null; },
      onMap: (x, y) => y >= mapOrigin(this.res).y && y < this.frame.height - this.res.image(REALM_BOTTOM).height,
    };
  }

  /** Указатель провинции по ситуации (этап 14; null — оставить прежний). */
  provPointerOf(s: ShellState): ProvPointer | null {
    const c = s.prov, i = s.province;
    if (!this.game || !c || i === null) return null;
    const s0 = screenOf(this.game.state, i), sight = this.sightOf(s0);
    // этап 33: человек под курсором — со сдвигом идущего и только видимый (как приказ: FUN_081dd510 / FUN_081dd990)
    const sc = { ...s0, view: c.view, viewId: c.viewId, panel: c.panel, slide: c.slide?.off, ...this.wideOf(c), people: { ...s0.people, pose: combatPose, ...(sight ? { sight } : {}) } };
    return provincePointerOf(this.res, { screen: sc, pointer: s.pointer, selected: this.shownProv(c).selectedMen, mouse: c.input?.mouse ?? 0,
      drag: s.mouseDown ? selRect(c, s.pointer) : null, state: this.game.state,
      spellTarget: magicReal(this.game.runner.modules) ? spellTargetFor(this.spellSel) : undefined }); // этап 9: курсор spellcast по выбранному заклинанию
  }

  /** Этап 8: приказ правой кнопкой — выделенным своим (app/combat-orders.ts). */
  ordersOf(c: ProvCam, x: number, y: number): Command[] {
    const i = this.shell.province;
    if (!this.game || i === null) return [];
    const ctx = this.orderCtx(i);
    // FUN_081e0510 (событие 2): приказ этапа 8 (этап 24, кусок Е: и в дальнем виде), за ним — команда заклинания 0x21/0x22
    // выделенным колдунам (app/magic-orders.ts; этап 40, кусок Г: ближний и дальний вид одинаково, все выделенные)
    const far = c.viewId === VIEW_FAR, win = camWindow(c);
    const orders = ordersAt(ctx, c.selectedMen, { x, y }, c.view, win, far);
    return magicReal(this.game.runner.modules) ? [...orders, ...spellOrderAt(ctx, c.selectedMen, { x, y }, c.view, win, this.spellSel, far)] : orders;
  }

  private orderCtx(i: number): OrderCtx {
    const sc = screenOf(this.game!.state, i);
    // этап 33: человек под курсором — только видимый игроку (Man_IsVisibleToPlayer ≠ 2: туман, как у кадра провинции)
    const sight = this.sightOf(sc);
    // этап 36: клетки карты с флагами (постройки, край) — групповой приказ не шлёт в непроходимую клетку (FUN_081c0fb0)
    const terrain = this.res.has(mapPath(sc.province)) ? provinceTerrain(this.res, sc.province, this.game!.state.edgeFramed ?? true) : undefined;
    return { res: this.res, province: sc.province, index: i, playerTribe: sc.people?.playerTribe ?? 0, grid: sceneMap(this.res, sc.province).grid, tribes: this.game!.state.save.game.tribes, ...(terrain ? { terrain } : {}), ...(sight ? { sight } : {}) };
  }

  /** Этап 33: видимость людей игроку (Man_IsVisibleToPlayer — fog.ts manSight, тем же туманом, что кадр провинции): для
   *  выбора под курсором (FUN_081dd510 / FUN_081dd990 — ≠ 2), курсора и подсказки. Считается при первом вызове (файлы карты
   *  к нему загружены — щелчок по карте). */
  private sightOf(sc: ProvinceScreen): ((m: Man) => number) | undefined {
    if (!sc.fog) return undefined;
    let f: ((m: Man) => number) | undefined;
    return m => (f ??= screenPeople(this.res, { ...sc, people: { ...sc.people, pose: combatPose }, fog: { ...sc.fog!, eyes: fogEyes(sc.province) } })?.sight ?? (() => 0))(m);
  }

  /** Открытая провинция для окна выхода (FUN_081e72f0): чужие есть — окно, Emulate выключена (этап 14, кусок В). */
  provExitInfo(): { hostiles: boolean; emulateOff: boolean } | null {
    const i = this.shell.province;
    if (!this.game || i === null) return null;
    const p = this.game.state.save.game.realm.provinces.items[i];
    const sc = screenOf(this.game.state, i);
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
      ui: { ...panelUi(pn, this.shownProv(c), pressedOf(this.shell.buttons)), hover: hoverUi(this.hoverNow()), ...frozenItems(this.shell.windows?.charPanel) } }; // этап 84: блок под курсором
  }

  /** Этап 85: контекст окна Character Info (партия открытой провинции) и догрузка его файлов (большой портрет, картинки слотов —
   *  не обязательные для Prophecy: нет файла — окно рисуется без него; неудача не повторяется в каждом кадре). */
  private charPanelCtx(): PanelCtx | null {
    const pc = this.panelCtx(), cp = this.shell.windows?.charPanel;
    if (!pc || !cp) return pc;
    const miss = charPanelFiles(charPanelMan(pc, cp.man)).filter(p => !this.res.has(p) && !this.charPanelMissing.has(p));
    if (miss.length) {
      for (const p of miss) this.charPanelMissing.add(p);
      void Promise.all(miss.map(p => this.res.load([p]).then(() => this.charPanelMissing.delete(p), () => undefined)));
    }
    return pc;
  }
  private readonly charPanelMissing = new Set<string>();

  /** Этап 84, замечание 55: кто под курсором экрана провинции (app/hover-target.ts) — человек (+0x40e44) или постройка
   *  (+0x40e48); не экран партии, окно построений, модальное окно — никого. Только чтение. */
  hoverNow(): HoverTarget {
    const c = this.shell.prov, i = this.shell.province;
    if (!this.game || !c || i === null || this.shell.screen !== 'game' || this.shell.team || c.panels?.info || windowsOpen(this.shell.windows)) return HOVER_NONE; // модальное окно, Province Info — никого ❓ (assumptions.md этапа 84)
    const sc = screenOf(this.game.state, i);
    return hoverTarget({ province: sc.province, view: c.view, viewId: c.viewId, panel: c.panel, slide: c.slide?.off, fw: this.layerCam(c).fw,
      people: { ...sc.people, pose: combatPose, sight: this.sightOf(sc) }, mana: sc.top.mana }, this.shell.pointer);
  }

  /** Мир открытой провинции для ввода (только чтение состояния игры). */
  provinceCtx(): ProvinceCtx | null {
    const i = this.shell.province;
    if (!this.game || i === null || !this.shell.prov) return null;
    const sc = screenOf(this.game.state, i);
    const sight = this.sightOf(sc); // этап 33: невидимый игроку под щелчок не попадает
    return { res: this.res, province: sc.province, grid: sceneMap(this.res, sc.province).grid, playerTribe: sc.people?.playerTribe ?? 0,
      speed: this.game.state.save.game.settings51, framed: this.game.state.edgeFramed ?? true, ...(sight ? { sight } : {}) };
  }

  /** Шов World ядра: карта провинции из загруженных файлов вида (нет файлов — null, правило пропускается). */
  private world(state: GameState): World {
    return { terrain: (i, framed = true) => {
      const p = state.save.game.realm.provinces.items[i];
      return p && this.res.has(mapPath(p)) ? provinceTerrain(this.res, p, framed) : null;
    }, tribeDescr: tribeDescrFrom(this.res), tribeForms: tribeFormsFrom(this.res), // этап 10: tribe%d.dsc (цены мира/союза); этап 17: строй
    gameText: gameTextFrom(this.res) }; // этап 12: misiNNN.man (расстановка людей миссий)
  }

  /** Этап 50 (п. 12): новая партия (старт, загрузка) — остаток трубы прошлой отброшен ❓ (у оригинала труба глобальная и её
   *  ничто, кроме cNetGame, не чистит — не снималось; номера людей прошлой партии новой не принадлежат). .tsg трубу не хранит. */
  private dropPipe(): void { this.pipe = []; this.pipeProvince = null; }

  /** Этап 50 (п. 12): камера с показанным (исполненным) выделением. */
  private shownProv(c: ProvCam): ProvCam { return this.selShown ? { ...c, selectedMen: [...this.selShown], selSlots: [...this.selShown] } : c; }

  /** Партию из байтов .tsg — как загрузка слота (Realm на паузе). */
  startGame(bytes: Uint8Array, settings: Uint8Array | null = null): void {
    const state = loadGame(bytes, settings);
    const runner = createRunner(state, resolveModules(this.modules, this.gameRegistry), this.params, ev => this.log.push(...ev), this.world(state), this.mode.rules);
    runner.listener = () => soundListenerOf(this.shell); // этап 21: камера вида — звуку
    this.game = { state, runner };
    this.dropPipe();
    this.sliderValue = null; // этап 82: cVOTime строится заново (FUN_081ae4d0) — значение по мс на сутки
    this.credits = null; // этап 30: титры прошлой партии — закрыть
    this.help = null; // этап 96
    this.resetWindows(); // этап 12: окна прошлой партии не показывать
    this.enqueue(() => this.res.load(TRIBE_DSC_FILES), 'quiet'); // этап 10: нет файлов — ИИ отказывает
    this.enqueue(() => this.res.load(MAN_CFG_FILES), 'quiet'); // этап 12: нет файлов — людей миссий нет
  }

  /** Подписи 10 слотов: имя позиции из первых 64 байт файла или null (FUN_0819ea00). */
  async listSlots(): Promise<(string | null)[]> {
    const out: (string | null)[] = [];
    for (let i = 0; i < SAVE_SLOTS; i++) out.push(slotTitle((await this.saves.get(slotPath(i))) ?? null));
    return out;
  }

  /** Этап 30 (мостик страницы игры, не правило игры): положить свой .tsg (сохранённый лабораторией, снятый с эталона) в слот
   *  хранилища — дальше Load главного меню, как своё сохранение. slot не задан — первый пустой; пустых нет — ошибка.
   *  Не читается ядром (readSave) — ошибка, слот не трогается. → номер слота (0…9). */
  async importSave(bytes: Uint8Array, slot?: number): Promise<number> {
    readSave(bytes); // бросает на чужом файле
    let i = slot;
    if (i === undefined) {
      const slots = await this.listSlots();
      i = slots.indexOf(null);
      if (i < 0) throw new Error(`all ${SAVE_SLOTS} slots are in use — choose a slot to replace`);
    }
    if (!Number.isInteger(i) || i < 0 || i >= SAVE_SLOTS) throw new Error(`no slot ${i}`);
    await this.saves.putMany([[slotPath(i), bytes]]);
    if (this.shell.screen === 'load' || this.shell.screen === 'save') this.shell = { ...this.shell, slots: await this.listSlots() }; // экран слотов открыт — подписи заново
    return i;
  }

  /** Этап 102 (мостик страницы игры, не правило игры): «Продолжить» лаунчера — сразу загрузить слот, как Load главного меню →
   *  щелчок по слоту (оболочка: экран Realm, slotsFrom «меню»; действие loadSlot). Пустой слот — ничего (остаётся меню). → загружен ли. */
  async loadAtStart(slot: number): Promise<boolean> {
    if (slot < 0 || slot >= SAVE_SLOTS || !(await this.saves.get(slotPath(slot)))) return false;
    this.shell = { ...shellToRealm(this.shell, this.frames), slotsFrom: 'menu' };
    this.act({ type: 'loadSlot', slot });
    return true;
  }

  /** Этап 67: слот хранилища сменился извне (облако скачало сохранение) — открытое окно Load/Save перечитывает подписи
   *  (в очереди pending; оболочка берётся после чтения — как в listSlots выше). */
  refreshSlots(): void {
    this.enqueue(async () => {
      const slots = await this.listSlots();
      if (this.shell.screen === 'load' || this.shell.screen === 'save') this.shell = { ...this.shell, slots };
    });
  }

  // ---------------------------------------------------------------- этап 53: логический кадр W×600 (веб-режим)
  /** Ширина логического кадра (design.md §1–2). SCREEN_W — кадр оригинала: render() отдаёт this.frame, ввод — как есть. */
  private fw = SCREEN_W;
  /** Широкий кадр fw × 600 (null — fw = SCREEN_W). */
  private wide: Frame | null = null;
  /** Сырая точка мыши в логическом кадре (null — мыши ещё не было): по ней точка игры пересчитывается при смене размера
   *  и слоя. */
  private raw: { x: number; y: number } | null = null;
  /** Кнопки, нажатые в заполнителе: нажатие игре не пошло — не идёт и отпускание. */
  private readonly dropped = new Set<number>();
  /** Слой, по которому сейчас считается точка игры (смена — пересчёт по сырой, relayer). */
  private layer: 'center' | 'province' = 'center';

  /** Ширина логического кадра (canvas страницы). */
  frameWidth(): number { return this.fw; }
  /** Сырая точка мыши в логическом кадре (тесты). */
  rawPointer(): { x: number; y: number } | null { return this.raw && { ...this.raw }; }
  /** Слой экрана в широком кадре: province — провинция во всю ширину (экран провинции без своих экранов 800×600 поверх —
   *  shell.ts provinceLayer; не титры, не конец партии, не брифинг миссии); center — картинка 800×600 по центру, заполнитель
   *  по бокам. */
  layoutOf(): 'center' | 'province' {
    return !this.help && !this.tutorial && !this.credits && !this.gameOver && !this.missionWins.info && !!this.game && provinceLayer(this.shell) ? 'province' : 'center';
  }
  /** Ширина кадра для камеры провинции (ProvCam.fw): кадр оригинала — без поля (JSON оболочки классики прежний). */
  private camFw(): { fw?: number } { return this.fw === SCREEN_W ? {} : { fw: this.fw }; }
  /** Камера для вида и наведения: широкая — только в слое province; под экраном 800×600 (итоги боя) провинция — картинка
   *  оригинала по центру, её точка — точка слоя center (ширина кадра оригинала). */
  private layerCam(c: ProvCam): ProvCam { return c.fw === undefined || provinceLayer(this.shell) ? c : { ...c, fw: undefined }; }
  /** Широкий экран провинции для вида (ProvinceScreen.wide): ширина кадра камеры слоя и разрезы полос (web-mode.ts). */
  private wideOf(c: ProvCam): { wide?: { fw: number; chrome: typeof WIDE_CHROME } } {
    const fw = this.layerCam(c).fw;
    return fw === undefined ? {} : { wide: { fw, chrome: WIDE_CHROME } };
  }

  /** Этап 53: новая ширина кадра (окно страницы сменило размер). Только веб-режим (у классического границы — 800);
   *  ширина приводится к границам режима (fitWidth). Партию не трогает; сырая точка держится за центр кадра (картинка не
   *  сдвигается под курсором), точка игры пересчитывается. Открытая провинция — ширина окна карты новая, центр окна тот же
   *  (view.x −= половина прибавки, затем границы вида — design.md §9). */
  resize(width: number): void {
    const w = fitWidth(width, this.mode.frame);
    if (w === this.fw) return;
    const d = centerShift(w) - centerShift(this.fw);
    this.fw = w;
    this.wide = w === SCREEN_W ? null : createFrame(w, this.frame.height);
    if (this.raw) this.raw = { x: Math.min(w - 1, Math.max(0, this.raw.x + d)), y: this.raw.y };
    const c = this.shell.prov;
    if (c) {
      const { fw: _, ...rest } = c, pc = this.provinceCtx();
      const cam: ProvCam = { ...rest, ...this.camFw(), view: { x: c.view.x - d, y: c.view.y } };
      this.shell = { ...this.shell, prov: pc ? provBoundCam(cam, pc) : cam };
    }
    this.layer = this.layoutOf();
    this.syncPointer();
  }

  /** Точка логического кадра → точка игры: слой province — как есть; center — сдвиг на центр, x прижат к краю картинки
   *  (кадр оригинала: сдвиг 0, сырая точка уже в [0, 800) — как есть). */
  private toScreen(p: { x: number; y: number }): { x: number; y: number } {
    if (this.layer === 'province') return { x: p.x, y: p.y };
    // этап 82: бегунок шкалы времени взят — x по строке полосы (у оригинала строка указателя не важна: cVODragBox::Bound прижимает
    // y), иначе в широком Realm указатель ниже полосы (строки карты — по центру) сдвигал бы бегунок на (W − 800)/2
    const held = this.shell.screen === 'realm' && this.shell.sliderDrag != null;
    const sp = this.splitRow(held ? { x: p.x, y: SLIDER.y } : p);
    if (sp) return { x: sp.x, y: p.y };
    return { x: Math.min(SCREEN_W - 1, Math.max(0, p.x - centerShift(this.fw))), y: p.y };
  }

  /** Точка игры отстала от сырой (смена размера, слоя) — движение мыши в новую точку. */
  private syncPointer(): void {
    if (!this.raw) return;
    const p = this.toScreen(this.raw);
    if (p.x !== this.shell.pointer.x || p.y !== this.shell.pointer.y) this.deliver({ kind: 'move', ...p });
  }

  /** Слой сменился (вход в провинцию, открылся Province Info, окно итогов…) — точка игры по сырой точке нового слоя: курсор,
   *  прижатый к краю картинки в слое center, не прокручивает провинцию сам. */
  private relayer(): void {
    if (this.fw === SCREEN_W) return; // кадр оригинала: слой не важен (точка как есть)
    const l = this.layoutOf();
    if (l === this.layer) return;
    this.layer = l;
    this.syncPointer();
  }

  /** Событие ввода в логическом кадре (fw × 600). Кадр оригинала — как есть; широкий: слой province — как есть (активен весь
   *  кадр); слой center — сдвиг на центр: движение прижато к краю картинки (как вне canvas), нажатие в заполнителе отброшено
   *  (и его отпускание), отпускание — прижато (начатое на картинке перетаскивание завершается). */
  input(e: InputEvent): void {
    if (this.videoNow() !== null && e.kind !== 'keyup' && e.kind !== 'up') return; // этап 61: ввод во время ролика теряется (отпускания — дальше)
    if (e.kind === 'key' || e.kind === 'keyup') { this.deliver(e); this.relayer(); return; }
    this.raw = { x: e.x, y: e.y };
    if (e.kind === 'up' && this.dropped.delete(e.button)) return;
    if (this.fw === SCREEN_W) { this.deliver(e); return; }
    this.relayer();
    const x = e.x - centerShift(this.fw);
    if (e.kind === 'down') {
      if (this.layer === 'center' && (this.splitRow(e)?.dead ?? (x < 0 || x >= SCREEN_W))) { this.dropped.add(e.button); return; }
      this.dropped.delete(e.button); // отпускание потерялось (вне окна) — новое нажатие на картинке снимает отметку
    }
    this.deliver({ ...e, ...this.toScreen(e) });
    this.relayer();
  }

  /** Этап 78, замечание 49 — модификация веб-режима (stages/78-feedback-16/out/differences-49.md): колесо мыши над списком
   *  построек или людей Province Info (провинция или Realm) — сдвиг списка на px пикс. (у оригинала колеса нет: X-драйвер
   *  libmvos берёт кнопки 1–3); этап 80, замечание 50 — и над людьми каравана Transportation Panel (stages/80-feedback-17/out/
   *  differences.md). Классический режим — ничего. (x, y) — точка логического кадра. true — колесо забрано. */
  wheel(x: number, y: number, px: number): boolean {
    if (this.modeId !== 'web' || !px || this.videoNow() !== null || this.credits || this.gameOver || this.missionWins.modal) return false;
    const p = this.fw === SCREEN_W ? { x, y } : this.toScreen({ x, y });
    if (this.help) { // этап 96: колесо над страницей или ползунком справки — модификация веб-режима (у оригинала колеса нет)
      const n = helpWheel(this.help, p.x, p.y, px, this.res);
      if (n) { this.help = n; this.inputs++; }
      return !!n;
    }
    const c = this.shell.prov, pc = this.panelCtx();
    if (this.shell.screen === 'game' && c?.panels?.info && pc && !this.shell.team) {
      const n = infoWheelInput(c.panels, pc, p.x, p.y, px);
      if (!n) return false;
      this.shell = { ...this.shell, prov: { ...c, panels: n } };
      this.inputs++;
      return true;
    }
    const rp = this.shell.screen === 'realm' ? this.shell.realmPanels : undefined, rc = rp ? this.realmPanelCtx() : null;
    if (!rp || !rc) return false;
    const n = realmInfoWheel(rp, rc, p.x, p.y, px) ?? realmTradeWheel(rp, rc, p.x, p.y, px); // этап 80: люди Transportation Panel
    if (!n) return false;
    this.shell = { ...this.shell, realmPanels: n };
    this.inputs++;
    return true;
  }

  /** Событие ввода в координатах экрана 800×600. Действия, которым нужны файлы (загрузка init.dat), — асинхронно; `settled()` ждёт их. */
  private deliver(e: InputEvent): void {
    this.inputs++; // этап 19: любой ввод — кадр мог измениться
    if (this.help) { this.helpEvent(e); return; } // этап 96: экран справки
    if (this.tutorial) { this.tutorialEvent(e); return; } // этап 97: экран выбора урока
    if (this.credits) { this.creditsInput(e); return; } // этап 30: титры после YOU WIN
    if (this.gameOver) { this.gameOverInput(e); return; }
    if (this.missionWins.modal) { this.missionInput(e); return; } // этап 12: окно миссии модально
    if (this.letterWaiting()) { this.waitInput(e); return; } // этап 90: до показа письма и остатка суток ввод к игре не идёт
    const realmClick = !!this.sound && realmClickSound(this.shell, e, this.shell.screen === 'realm' ? this.realmPanelCtx() : null); // этап 21: button3
    const r = shellInput(this.shell, e, this.lay, this.frames, this.hit());
    // этап 24: сообщение 0x2d (кнопка вида) ставит боковую панель на место без выезда (FUN_080befe0 → FUN_080bf130 / FUN_080bf100)
    const vm = viewMessage(this.shell, r.state, e) && this.shell.prov && r.state.prov ? slideViewMessage(this.shell.prov.panel, r.state.prov) : null;
    if (vm) r.state = { ...r.state, prov: vm.cam };
    if (this.sound) { // этап 21: звуки интерфейса (app/sound.ts)
      const ui: UiSound[] = [...(realmClick ? [{ kind: 'realmClick' } as const] : []), ...soundInput(this.shell, r.state, e), ...soundActions(r.actions, this.game?.state ?? null),
        ...(vm?.sound ?? []).map(act => ({ kind: 'sidePanel', act }) as const)];
      for (const u of ui) this.sound.ui?.(u, this.game?.state ?? null);
    }
    this.shell = this.musicSlider(r.state);
    for (const a of r.actions) this.act(a);
    this.letterTick(); // этап 90: письмо закрыто — следующее
  }

  /** Этап 22: окно Settings (Realm или провинции) — ползунок музыки порта: открылось — показать громкость; тянут — сразу в
   *  проигрыватель (как Soundfx — Notify сразу); хранится по OK (act 'settings', write). */
  setMusicVolume(v: number): void { if (v === this.musicVolume) return; this.musicVolume = v; this.music.volume(musicGain(v)); }

  private musicSlider(s: ShellState): ShellState {
    const fix = (u: SettingsUi | null | undefined): SettingsUi | null | undefined => {
      if (!u) return u;
      if (u.music === undefined) return { ...u, music: this.musicVolume };
      if (u.music !== this.musicVolume) this.setMusicVolume(u.music);
      return u;
    };
    const rs = s.realmPanels?.settings, ws = s.windows?.settings;
    const r2 = fix(rs), w2 = fix(ws);
    if (r2 !== rs) s = { ...s, realmPanels: { ...s.realmPanels!, settings: r2 ?? null } };
    if (w2 !== ws) s = { ...s, windows: { ...s.windows, settings: w2 } };
    return s;
  }

  settled(): Promise<void> { return this.pending; }

  /** Замечание 64: ошибки шагов очереди, которые игрок должен увидеть (запись сохранения и настроек; прочие сбои шагов). Страница
   *  (app/main.ts) показывает их полосой поверх кадра. Очередь после ошибки идёт дальше. */
  readonly stepErrors: StepError[] = [];
  /** Слушатель новых ошибок (страница). */
  onStepError: ((e: StepError) => void) | null = null;
  /** Только ошибки записи сохранения (тесты, крючок страницы). */
  get saveErrors(): StepError[] { return this.stepErrors.filter(e => e.kind === 'save'); }

  /** Шаг в очередь `pending`. Ошибка шага ловится здесь (в список для игрока, кроме kind 'quiet' — «нет файла — без картинки»):
   *  до замечания 64 один отказ (квота IndexedDB, закрытое соединение) отклонял очередь навсегда, и все следующие шаги —
   *  сохранения, загрузки — молча пропускались до перезагрузки вкладки. */
  private enqueue(f: () => unknown, kind: StepKind = 'step', fin?: () => void): void {
    this.pending = this.pending.then(f).finally(() => fin?.()).then(() => undefined, (e: unknown) => {
      if (kind === 'quiet') return;
      const err: StepError = { kind, message: e instanceof Error ? `${e.name !== 'Error' ? e.name + ': ' : ''}${e.message}` : String(e),
        quota: isQuotaError(e) || (e instanceof SaveFailed && isQuotaError(e.cause)), at: Date.now(),
        ...(e instanceof SaveFailed ? { slot: e.slot, name: e.saveName, ...(e.bytes ? { bytes: e.bytes } : {}), ...(e.stage === 'encode' ? { encode: true } : {}) } : {}) };
      this.stepErrors.push(err);
      console.error('page queue step failed:', kind, e);
      this.onStepError?.(err);
    });
  }

  /** Запись с проверкой чтением; сбой (не квота) — один повтор (хранилище переоткроет соединение). */
  private async writeChecked(fs: [string, Uint8Array][]): Promise<void> {
    const once = async () => {
      await this.saves.putMany(fs);
      for (const [p, b] of fs) {
        const r = await this.saves.get(p);
        if (!r || r.length !== b.length || !r.every((x, i) => x === b[i])) throw new Error(`${p} could not be read back after writing`);
      }
    };
    try { await once(); } catch (e) {
      if (isQuotaError(e)) throw e;
      await new Promise(r => setTimeout(r, 200)); // число: мс — пауза перед повтором
      await once();
    }
  }

  /** Байты текущей партии (.tsg) прямо из памяти — «скачать сохранение файлом», когда хранилище не пишет. Нет партии — null. */
  currentSave(name = 'rescue'): Uint8Array | null {
    if (!this.game) return null;
    const g = this.game.state;
    return saveGame({ ...g, save: withTitle(g.save, name) });
  }

  private act(a: Action): void {
    this.log.push(a);
    switch (a.type) {
      case 'startProphecy':
        this.videos.cue(PROPHECY_VIDEO); // этап 61: josda — между щелчком Prophecy и заставкой
        this.enqueue(async () => {
          // старт кампании как у оригинала (FUN_081457e0(2) и далее — core/newgame.ts): init.dat + playerTribe 0 и др.
          const state = newGame(await this.files.read(INIT_DAT), (await this.saves.get(GAMESETTINGS_PATH)) ?? null);
          await this.res.load(TRIBE_DSC_FILES).catch(() => {}); // этап 10: tribe%d.dsc для ответа ИИ в Diplomacy
          const runner = createRunner(state, resolveModules(this.modules, this.gameRegistry), this.params, ev => this.log.push(...ev), this.world(state), this.mode.rules);
          runner.listener = () => soundListenerOf(this.shell); // этап 21: камера вида — звуку
          this.game = { state, runner };
          this.dropPipe();
          this.sliderValue = null; // этап 82: cVOTime заново (FUN_081ae4d0)
          this.tutor = tutorNew(); // этап 24: «Single Player» (cApplication::Start case 1) — DAT_0865a664 = 0, флаги 1
          this.resetWindows();
          this.music.enable(cdTracksOf(state.settings)); // этап 22: CD Tracks из .gamesettings при создании партии (FUN_0817b410) 📖 §4
          // этап 21: кнопка паузы cVOTime при старте партии — нажата дважды за кадр (тот же AO: ch 0, затем ch 1 was=0 ✅ все
          // записи с Prophecy): запирание, отпирание, запирание времени при создании партии и заставке (iScenario 0x8225a50 —
          // FUN_081f93f0) 📖, точная цепочка вызовов ❓
          this.timeButtonStart(['release', 'press', 'release', 'press']);
        });
        break;
      case 'enterProvince':
        this.enterScreen(a.province, true);
        break;
      case 'quitGame':
        this.tutor = tutorOff(); // этап 24: конец «Single Player» — DAT_0865a664 = −1
        this.resetWindows();
        this.enqueue(() => { this.game = null; });
        break;
      case 'leaveProgram': // этап 102 (замечание 67): Exit стартового меню → Yes; нет страницы (лаборатория, тесты) — ничего, как раньше
        this.exitProgram?.();
        break;
      case 'leaveProvince': { // этап 50 (п. 12): трубу не чистить — остаток исполнит первый кадр следующего входа (pipeOnEnter)
        this.transits++;
        const camera = a.camera; // этап 30: камера экрана при выходе — в провинцию (cProvince +0x40dc0…, core command.ts)
        this.enqueue(() => { try { this.game?.runner.send({ type: 'leaveProvince', camera }); } finally { this.transits--; } });
        break;
      }
      case 'togglePause':
        // кнопка Pause (cVOTime::Notify): время заперто — пуск, иначе пауза 📖 (этап 0: «повторный клик — снова пауза» ✅)
        this.afterProvince(() => { if (this.game) this.game.runner.send({ type: timerLocked(this.game.state.timer) ? 'resume' : 'pause' }); });
        break;
      case 'timeScale':
        this.sliderValue = a.value; // этап 82: значение ползунка (cVOTime +0x1f0) — бегунок по нему, пока мс/сутки = ⌊1000/значение⌋
        this.game?.runner.send({ type: 'timeScale', value: a.value });
        break;
      case 'speedKey':
        this.afterProvince(() => this.game?.runner.send({ type: 'speedKey', value: a.value }));
        break;
      case 'settings': // окно Settings Realm: настройки игрока — сразу в состояние; OK — ещё +0x51 и файл .gamesettings
        if (this.game) {
          this.game.state.settings = a.settings;
          this.music.enable(a.settings.unkLast !== 0); // этап 22: флажок CD Tracks — сразу (Notify case 6 → FUN_081a3ae0) 📖 §4
          if (a.write) {
            this.game.state.save.game.settings51 = a.settings.value51;
            const bytes = writeGameSettings(a.settings);
            const music = writeMusicVolume(this.musicVolume); // этап 22: громкость музыки порта — свой файл рядом
            this.enqueue(() => this.writeChecked([[GAMESETTINGS_PATH, bytes], [MUSIC_VOLUME_PATH, music]]), 'settings');
          }
        }
        break;
      case 'command': // кнопка панели: команда-заготовка ядра — исполнит модуль аспекта в такте (заглушка — unhandled)
        // команды панелей → команды экономики (economy-panels.ts, этап 15; на заглушке экономики — как есть)
        // этап 9: кнопка панели заклинаний (cast без заклинателя) — выбор заклинания выделенным, без цели — приказ (magic-orders.ts)
        if (this.game) {
          const i = this.shell.province, spell = magicReal(this.game.runner.modules) && i !== null && a.command.type === 'cast' // этап 68: не cast — null без контекста (окно истории: timeUnlock при входе, карты ещё нет)
            ? panelSpellCommand(a.command, this.orderCtx(i), this.shell.prov?.selectedMen ?? [], this.spellSel) : null;
          // этап 12: «бежать» окна выхода (0x7c0) — сначала MissionList_FailAll (провал активных миссий провинции с текстом провала)
          if (a.command.type === 'provinceEscape' && missionsReal(this.game.runner.modules)) this.game.runner.send({ type: 'missionsFailAll', tribe: a.command.tribe });
          if (this.foreignInfo(a.command)) break; // этап 24: Province Info чужой провинции — предупреждение вместо окна (FUN_0807b7e0)
          this.commandWarning(a.command); // этап 24: предупреждения, которые оригинал даёт до исполнения (cVOBldMIB, FUN_081c0d60)
          const cs = spell ?? panelCommand(a.command, this.game.state, this.game.runner.modules);
          if (piped(a.command, a.pipe === true) && i !== null && this.openProvince() === i) { this.pipe.push(...cs); this.pipeProvince = i; if (a.was && !this.selShown) this.selShown = [...a.was]; } // этап 39, 50: открытая провинция — в «трубу», ядру в начале её кадра
          else for (const c of cs) this.game.runner.send(c);
        }
        break;
      case 'placeRefused': { // этап 24, кусок Г: отказ места в обработке нажатия (FUN_081e0510 case 5) — cWarningMsg по коду DAT_0865a120
        const w = PLACE_WARNING[a.code]?.key; // звук 0xb — soundActions (app/sound.ts)
        if (w) this.msgBar = msgBarPost(this.msgBar, w);
        break;
      }
      case 'placeCancel': this.placeMessage(); break; // правая кнопка в mouseState 5 — сообщение 0x2c
      case 'screenshot': { // этап 69: F8 — scr%04d (DAT_084ca147 +1 всегда); без Shift — снимок кадра платформой (PNG вместо BMP)
        const name = `scr${String(this.screenshots).padStart(4, '0')}.png`; // число: %04d
        this.screenshots++;
        if (!a.shift) this.onScreenshot?.(name);
        break;
      }
      case 'noManType': this.msgBar = msgBarPost(this.msgBar, WARNING_NOMANTYPE); break; // этап 31, Г1: FUN_081de5d0 case 0xe — никого (cWarningMsg)
      case 'openHelp': this.openHelp(); break; // этап 96: Shift+F1
      case 'openCredits': this.menuCredits(); break; // этап 98: пункт Credits меню (app/menu-buttons.ts)
      case 'playVideo': this.videos.cue(a.name); break; // этап 98: пункт Intro меню — ролик (нет ролика — ничего, музыка не тронута)
      case 'openTutorial': this.openTutorial(); break; // этап 97: пункт Tutorials меню
      case 'missionObjectives': { // этап 12: окно целей по первой миссии списка провинции (cVOMissionObjective)
        const g = this.game, i = this.shell.province;
        if (g && i !== null && objectivesEnabled(g.state, g.runner.modules, i)) this.enqueue(() => this.missionWins.openObjectives(this.res, g.state, i));
        break;
      }
      case 'listSlots':
        // сначала дождаться слотов, потом взять оболочку: `{ ...this.shell, slots: await … }` снимает её до await и
        // затирает ввод за время чтения хранилища (указатель, фокус — щелчок по слоту терялся под нагрузкой)
        this.enqueue(async () => { const slots = await this.listSlots(); this.shell = { ...this.shell, slots }; });
        break;
      case 'saveSlot':
        this.enqueue(async () => {
          if (!this.game) return;
          const g = this.game.state;
          // имя позиции — в заголовок (withTitle ядра), остальное — saveGame ядра как есть. Бросил (поле состояния вне формата —
          // замечание 64/65) — слот не трогаем, игроку — «партию не удалось записать» с номером слота (не «места», не «хранилище»)
          let bytes: Uint8Array;
          try { bytes = saveGame({ ...g, save: withTitle(g.save, a.name) }); } catch (e) { throw new SaveFailed(e, a.slot, a.name, null, 'encode'); }
          try { await this.writeChecked([[slotPath(a.slot), bytes]]); } catch (e) { throw new SaveFailed(e, a.slot, a.name, bytes); }
        }, 'save');
        break;
      case 'loadSlot':
        if (this.shell.slotsFrom === 'menu') this.tutor = tutorOff(); // этап 24: загрузка из главного меню (case 4) — счётчик −1; из партии — идёт дальше
        this.enqueue(async () => {
          const b = await this.saves.get(slotPath(a.slot));
          if (b) {
            this.startGame(b, (await this.saves.get(GAMESETTINGS_PATH)) ?? null);
            this.music.enable(cdTracksOf(this.game!.state.settings)); // этап 22: CD Tracks из .gamesettings при загрузке (FUN_0817b410) 📖 §4
            this.timeButtonStart(['release', 'press']); // этап 21: загрузка — одно нажатие паузы cVOTime (запирание) ✅ enter-22, enter-31, work-loops
          }
        });
        break;
    }
  }

  /** Экран провинции: файлы карты, вход (send — команда ядру; false — партия уже вошла сама: вход по требованию миссии, этап 12),
   *  камера, вид и панель — из сохранения провинции. */
  private enterScreen(province: number, send: boolean): void {
    this.pipe = pipeOnEnter(this.pipe, this.pipeProvince, province); // этап 50 (п. 12): остаток трубы — первому кадру входа
    this.selShown = null;
    this.transits++;
    this.enqueue(async () => {
      if (!this.game) return;
      // файлы карты — до команды: вход расставляет людей без места по карте (FUN_081ca040, шов World — этап 7)
      const entered = screenOf(this.game.state, province).province;
      await this.res.load([...screenFiles(entered), ...combatFiles(entered), ...battleStatFiles(), ...pauseFiles(), ...spellFiles()]); // этап 8: все действия каст, снаряды, окно итогов; этап 9: анимации заклинаний
      // экран провинции: камера, вид и панель — из сохранения провинции (кусок В; вход их не меняет — viewX/viewY, panelToggle)
      const sc = screenOf(this.game.state, province);
      await this.res.load([...infoFiles(), ...teamFiles(), ...provincePanelFiles({ state: this.game.state, province, tribe: 0, res: this.res, values: STUB_VALUES,
        ui: { selectedMen: [], selectedBuilding: null, pressed: [], down: null, buildPage: 0 } }, this.panels)]);
      this.lay.provinceBar = provinceBarRegions(this.res);
      const cam: ProvCam = { view: sc.view, viewId: sc.viewId, panel: sc.panel, selectedMen: [], selectedBuilding: null, input: provInputIdle(), panels: panelsIdle(sc.panel), ...this.camFw() };
      // камера сохранения может быть вне карты — в границы до первого кадра, и камера экрана — до команды входа: первый кадр
      // провинции (в stepBy(0)) у звука уже с ней (как у оригинала: фон кадра 1 по камере в границах ✅ enter-31 этапа 21)
      const pctx: ProvinceCtx = { res: this.res, province: sc.province, grid: sceneMap(this.res, sc.province).grid,
        playerTribe: sc.people?.playerTribe ?? 0, speed: this.game.state.save.game.settings51 };
      // свои у точки входа (поход в чужую провинцию) — камера на них, ближний вид (cProvince::vslot1, entryCamera); рамка края
      // станет известна после входа (враги — армия ИИ людьми), до входа — без рамки (бой), после — по GameState.edgeFramed
      const at = send ? playerEntryPoint(this.game.state, province, pctx.playerTribe) : null;
      let prov = at ? entryCamera(cam, sc.viewId, at, { ...pctx, framed: false }) : provBoundCam(cam, pctx);
      if (this.shell.screen === 'game' && this.shell.province === province) this.shell = { ...this.shell, prov };
      this.helpPointer = null; // кусок В: прошлого положения курсора нет — первый кадр ставит подсказку
      this.msgBar = msgBarEmpty(Math.max(this.msgBar.clock, this.realmBar.clock)); // этап 24: cVOProvince при входе — новая полоса (FUN_0818c8f0), часы DAT_08646880 общие (этап 68: и с полосой Realm)
      // этап 21: вход — нажатие кнопки текущего вида (FUN_080befe0 по 0x2d функции вида при входе, cProvince ~0x81c… 📖) —
      // у эталона дважды за кадр входа (тот же AO: ch 0, затем ch 1 was=0 ✅ enter-22, enter-31, views-1); второй вызов ❓
      // этап 40: cProvince::vslot1 0x81c81d0 — функция вида входа (FUN_081d8970 / 8c30 / 8ed0) шлёт 0x2d, только если вид меняется
      // (текущий +0x40b30 ≠ целевому: FUN_081d8970 при виде 0 — return до 0x2d) 📖; затем 0x2c (FUN_081e0460 в конце vslot1 →
      // cVOProvince::Notify 0xc2 → FUN_080befe0) и FUN_080befe0 после vslot1 (0x80bb7a0…) — два нажатия всегда. Вход к своим у точки
      // входа (entryCamera — вид 0) из дальнего вида — третье нажатие ✅ c2, b32 этапа 30 (pf 0: ch 0, ch 1 was=0, ch 0 was=1)
      const presses = 2 + (at && sc.viewId !== prov.viewId ? 1 : 0); // число: два нажатия ✅ записи этапа 21, + смена вида
      for (let k = 0; k < presses; k++) this.sound?.ui?.(viewButtonSound(prov.viewId), this.game.state);
      if (send) {
        this.game.runner.send({ type: 'enterProvince', province });
        const ev0 = this.game.runner.stepBy(0); // вход исполняется сразу (кадр провинции рисуется уже с расставленными людьми)
        // этап 40: бой начался в первом кадре входа (FUN_081d7e40) — сообщение 0x2c, как в afterEvents ✅ c2, b32 этапа 30 (pf 1)
        if (ev0.some(e => e.type === 'battleBegin' && e.province === province) && this.shell.screen === 'game' && this.shell.province === province) this.placeMessage();
        const framed = this.game.state.edgeFramed ?? true;
        if (at && framed && this.shell.screen === 'game' && this.shell.province === province && this.shell.prov) {
          prov = entryCamera(cam, sc.viewId, at, { ...pctx, framed }); // врагов нет — рамка есть: камера в её границах
          this.shell = { ...this.shell, prov: { ...this.shell.prov, view: prov.view, viewId: prov.viewId } };
        }
      }
    }, 'step', () => { this.transits--; });
  }

  /** Этап 21: кнопка паузы Realm при старте партии (её звук; время ядра при старте уже заперто — событий paused нет). */
  private timeButtonStart(acts: readonly ('press' | 'release')[]): void {
    for (const act of acts) this.sound?.ui?.({ kind: 'timeButton', act }, this.game?.state ?? null);
  }

  /** Пуск/пауза Realm зависят от запирания времени: если вход/выход провинции ещё в очереди (вход грузит файлы) —
   *  исполнить после них, иначе resume отвергнется в провинции, а выход снова поставит паузу. */
  private afterProvince(f: () => void): void {
    if (this.transits > 0) this.enqueue(f);
    else f();
  }

  /** Кадр: dt мкс настоящего времени — оболочке (курсор, свиток) и партии (такт ядра); затем музыка (этап 22): каждый кадр
   *  цикла экрана зовёт FUN_081a3a70(режим экрана) после EndRefresh, поток опроса cCDPlayer идёт по времени 📖 §2, §5. */
  tick(dtUs: number): void {
    if (this.videoNow() !== null) { this.videoTick(dtUs); return; } // этап 61: ролик — партия и экран стоят
    this.relayer(); // этап 53: слой сменился без ввода (вход в провинцию догрузил файлы, окно итогов)
    this.tickFrame(dtUs);
    this.music.frame(this.musicScreen());
    this.music.tick(dtUs);
  }

  /** Этап 22: экран для музыки (musicScreenOf, music-code.md §8): окно конца партии и окна FUN_0820f500 — своим циклом без
   *  FUN_081a3a70 (null — музыку не трогают); окно миссии MissionInfo_Show — брифинг (режим 2); окно итогов боя, Load/Save —
   *  null; провинция — бой (hostilesPresent ∨ battleSituation) или мир. */
  musicScreen(): MusicScreen | null {
    const w = this.missionWins;
    if (this.help) return null; // этап 96: цикл FUN_08131400 без FUN_081a3a70 📖 — играет что играло
    if (this.tutorial) return musicScreenOf('menu'); // этап 97: экран выбора — режим 0, как меню (FUN_080663e0 0x80668ff)
    if (this.gameOver || this.credits || this.shell.windows?.battleStat) return null; // этап 30: цикл титров FUN_08145920 музыку не трогает
    if (w.info) return musicScreenOf(this.shell.screen, { window: w.info.text });
    if (this.shell.realmPanels?.letter) return null; // этап 90: цикл письма FUN_08162390 без FUN_081a3a70 📖
    if (w.modal) return null; // окно целей cVOMissionObjective / окно ещё грузится — свой цикл
    // этап 86 (А): Province Info (из провинции, Realm, торговли) — свой цикл FUN_0807b7e0 без FUN_081a3a70 📖
    const rp = this.shell.realmPanels;
    if ((this.shell.screen === 'game' && this.shell.prov?.panels?.info) || (this.shell.screen === 'realm' && rp && (rp.info != null || rp.tradeInfo != null))) return null;
    const i = this.shell.province, g = this.game;
    if (this.shell.screen === 'game' && g && i !== null) {
      const p = g.state.save.game.realm.provinces.items[i];
      return musicScreenOf('game', { hostiles: !!p && hostilesPresent(p, playerTribeOf(g.state)), battle: !!p?.combat?.battle?.situation });
    }
    return musicScreenOf(this.shell.screen);
  }

  /** Этап 38 (строка 20): итог кадра повтора зажатой кнопки — состояние, звуки интерфейса (как у щелчка: выделение и пр.; звука
   *  нажатия нет — кнопка не нажимается заново) и действия (команды ядра — в такт). */
  private repeatActions(r: { state: ShellState; actions: Action[] }): void {
    if (r.state === this.shell && !r.actions.length) return;
    if (this.sound) for (const u of [...soundInput(this.shell, r.state), ...soundActions(r.actions)]) this.sound.ui?.(u, this.game?.state ?? null);
    this.shell = r.state;
    for (const a of r.actions) this.act(a);
  }

  /** Такт(ы) ядра кадра: в Realm с часами бюджета — кусками по границам суток (app/realm-pace.ts), иначе один такт. После
   *  каждого такта — сообщения о его событиях (этап 68: в Realm — командой realmMsgPost, исполнится в начале следующего
   *  такта, т. е. до следующих суток — как при одном такте на сутки). События всех тактов — одним списком. */
  private stepGame(dtUs: number, from: number): GameEvent[] {
    const g = this.game!, st = g.state;
    const going = () => st.screen.kind === 'realm' && this.shell.screen === 'realm' && st.flow === 'playing' && !timerLocked(st.timer);
    this.lastPace = null;
    const held = going() ? this.helpUs : 0; // этап 107: время справки — одним кадром Realm_AdvanceTime (≤ 10 суток), не по суткам
    this.helpUs = 0;
    if (!this.paceClock || !going() || held) {
      const ev = g.runner.stepBy(dtUs + held);
      this.realmMessages(from); // этап 68: сообщения о событиях — в полосу Realm (очередь ядра) или провинции
      return ev;
    }
    const all: GameEvent[] = [];
    let k = from;
    this.lastPace = paceRealm(dtUs, {
      step: d => { const ev = g.runner.stepBy(d); this.realmMessages(k); k = this.log.length; all.push(...ev); return ev; },
      timer: () => ({ elapsedUs: st.timer.elapsedUs, msPerDay: st.save.game.realm.msPerDay }),
      going, now: this.paceClock,
    });
    return all;
  }

  private tickFrame(dtUs: number): void {
    this.realmUs = (this.realmUs + Math.max(0, Math.trunc(dtUs))) % 1000000; // число: мкс в секунде (cDayTime tv_usec)
    this.wallUs += Math.max(0, Math.trunc(dtUs)); // этап 68: время оболочки (интервал сообщений)
    this.shell = shellFrame(this.shell, dtUs, this.lay, this.frames, scrollPeriodUs(this.params.INFO_SCROLL_PIXEL_PER_SEC), this.hit());
    // этап 38, М2: разгон зажатой стрелки ящика; этап 83: кадры — по часам окна (фиксированный период, не кадр браузера)
    const wc = clockFrames(this.windowAccUs, dtUs, REPEAT_CLOCK.windowFrameUs);
    this.windowAccUs = wc.accUs; this.windowFrames += wc.frames;
    this.repeatActions(shellBoxFrame(this.shell, this.lay, this.hit(), wc.frames));
    if (this.help) { this.helpTime(dtUs); this.sound?.tick(dtUs); return; } // этап 96: справка — свой цикл FUN_08131400: партия стоит, часы звука идут
    if (this.tutorial && this.tutorialLay) { this.tutorial = tutorialFrame(this.tutorial, dtUs, this.shell.pointer.x, this.shell.pointer.y, this.tutorialLay, this.res); this.sound?.tick(dtUs); return; } // этап 97
    if (this.credits) return; // этап 30: титры — свой цикл, партия стоит
    if (this.gameOver) { this.gameOver.scroll = scrollTick(this.gameOver.scroll, dtUs, scrollPeriodUs(this.params.INFO_SCROLL_PIXEL_PER_SEC), this.gameOver.layout.scrollEnd); return; }
    // этап 40: окно миссии — свой цикл (партия стоит), часы звука идут: каналы кнопок окна и кнопки паузы освобождаются, как у
    // эталона (микшер — реального времени) ✅ c7 этапа 30
    if (this.missionTick(dtUs)) { this.sound?.tick(dtUs); return; } // этап 12: окно миссии открыто — партия стоит
    if (this.letterTick()) { this.sound?.tick(dtUs); return; } // этап 90: письмо державы — свой цикл, партия стоит
    this.infoBarTick(); // этап 31, кусок Б: кадр экрана Province Info — его полоса
    const from = this.log.length;
    // окно итогов боя — свой цикл (FUN_081d81d0): провинция стоит, пока его не закроют (этап 8)
    if (this.game && (this.shell.screen === 'game' || this.shell.screen === 'realm') && !this.shell.windows?.battleStat && !this.shell.windows?.pause) { // этап 69: окно паузы — свой цикл
      const f0 = provinceFrames(this.game.state), sc = this.game.state.screen;
      // кадр провинции ядра (люди) — в тот же такт кадр прокрутки оболочки (камера): одно решение, этап 18. Камера — ДО кадра
      // ядра: у оригинала прокрутка (FUN_081e76e0, сообщение 0x40) раньше фона и людей кадра — звук видит новую камеру в том же
      // кадре (этап 21: scroll-1 ✅ ev=cam). Кадр ядра будет, если он уже в провинции и пришло время (provinceFrameDue).
      // этап 86 (А): Province Info из провинции — модальный цикл FUN_0807b7e0 без cProvince::Do: кадров провинции нет (такт
      // ядра — без времени: команды окна исполняются, кадр провинции не наступает), камера стоит; часы звука идут
      const still = this.infoStill();
      const due = !still && sc.kind === 'province' && provinceFrameDue(sc.accUs, Math.max(0, Math.trunc(dtUs))).due;
      // этап 52: веб-режим — камера каждый такт (кадр браузера), не в кадр провинции; классика — в shellProvinceFrame ниже
      const smooth = this.mode.smoothScroll;
      if (smooth && !still) this.shell = shellCameraFrame(this.shell, dtUs, this.hit());
      const provFrame = (s: ShellState) => shellProvinceFrame(s, this.frames, this.hit(), smooth); // кадр провинции оболочки: в веб-режиме — без прокрутки
      // этап 39, 50: «труба» — в начале кадра (cProvince::Do: FUN_0817c030 — до людей); только в открытой провинции (выход в
      // очереди — нет: Escape обрывает цикл до Do)
      if (due && this.pipe.length && this.openProvince() !== null) { for (const c of this.pipe) this.game.runner.send(c); this.pipe = []; this.selShown = null; }
      if (due && this.shell.team) this.shell = { ...this.shell, team: teamFrame(this.shell.team) }; // этап 32: окно построений — кадр цикла FUN_08180230 (мигание выделения лидера)
      if (due) { // этап 24: выезд боковой панели (0x40: панель и окно карты) — до прокрутки, звук slider3 — в этом кадре
        const sl = shellSlideFrame(this.shell);
        this.shell = provFrame(sl.state);
        for (const act of sl.sound) this.sound?.ui?.({ kind: 'sidePanel', act }, this.game.state);
      }
      const work = this.workBefore(); // этап 24: назначения до кадра — предупреждения наместника (FUN_081d86d0)
      const ev = this.stepGame(still ? 0 : dtUs, from); // этап 75: в Realm — такты по границам суток; этап 68: сообщения — после каждого
      if (still) this.sound?.tick(dtUs); // этап 86: такт ядра без времени — микшер идёт по настоящему времени (каналы освобождаются)
      // этап 38, М1: повтор зажатой кнопки — кадр провинции (0x40); этап 50 (п. 12): после кадра ядра — его сообщение (команда
      // трубы) выбирает «кого» по состоянию после этого кадра (и после разобранной в его начале трубы), исполнится в следующем
      this.msgFrame(f0, from, work);
      this.battleButton(f0, ev); // этап 69: кнопка боя — урон людям игрока этого такта
      if (due) this.repeatActions(shellRepeatFrame(this.shell, this.lay, this.hit()));
      if (!due && provinceFrames(this.game.state) !== f0) this.shell = provFrame(this.shell); // кадр после входа командой в этом такте
      // этап 10: ответ другой стороны в Diplomacy — событие исполнителя (diplomacyResult) → окно cDipTextBox
      if (this.shell.screen === 'realm' && this.shell.realmPanels) this.shell = { ...this.shell, realmPanels: realmPanelsOnEvents(this.shell.realmPanels, ev, playerTribeOf(this.game.state)) };
      if (!this.game.state.dayRest?.letter) this.realmFrame(); // этап 40, кусок Б: кадр карты Realm — подсветка под курсором; этап 90: под письмом полоса и подсветка — прежние
    }
    else this.sound?.tick(dtUs); // этап 21: такта нет (меню, окно итогов) — часы звука идут (каналы кнопок освобождаются)
    this.afterEvents(from);
    this.missionTick(0); // этап 12: окна событий этого такта
    this.letterTick(); // этап 90: письмо этого такта — после окна миссии тех же суток
    this.loadCombatFiles();
    this.provinceFiles();
  }

  // ---------------------------------------------------------------- этап 8: итоги боя и конец партии
  /** Окно конца партии (cVOMissionInfo, код Realm_CheckGameEnd): поверх всего, партия стоит. */
  gameOver: { code: number; layout: IntroLayout; scroll: ScrollState; pressed: string | null } | null = null;

  // ---------------------------------------------------------------- этап 24, кусок Б: полоса сообщений провинции
  /** Этап 86 (А): открыт Province Info своей провинции (с окном Storage Limit поверх) — модальный цикл FUN_0807b7e0
   *  (`do { BeginRefresh … EndRefresh } while (!выход)`) без cProvince::Do: провинция стоит (📖 _other/08070000-0807ffff.c,
   *  ✅ эталон — stages/86-panel-tails/out/research-a.md). Из Realm окно и так запирает время (этап 14). */
  infoStill(): boolean {
    return !!this.shell.prov?.panels?.info && !this.shell.team && this.openProvince() !== null;
  }
  /** Открытая провинция (экран провинции, ядро в ней) и её номер; иначе null. */
  private openProvince(): number | null {
    const g = this.game, i = this.shell.province, sc = g?.state.screen;
    return g && i !== null && this.shell.screen === 'game' && sc?.kind === 'province' && sc.province === i ? i : null;
  }
  /** Этап 69: кнопка боя (cVOBattleButton) — кадры провинции такта и события урона (app/battle-button.ts). */
  private battleButton(f0: number, ev: readonly GameEvent[]): void {
    const i = this.openProvince(), c = this.shell.prov;
    if (i === null || !c || !this.game) return;
    const st = this.game.state, b = battleButtonStep(c.battle, Math.max(0, provinceFrames(st) - Math.max(0, f0)), ev, st.save.game.realm.provinces.items[i], i, playerTribeOf(st));
    if (b !== c.battle) this.shell = { ...this.shell, prov: { ...c, battle: b } };
  }
  private infoWas = false;
  /** Этап 31, кусок Б: полоса Province Info (FUN_0807b7e0 — своя на время экрана, app/info-help.ts) и курсор прошлого кадра. */
  infoBar: { bar: MsgBar; ptr: { x: number; y: number } | null } | null = null;

  /** Этап 31, кусок Б: Province Info открыт (из провинции или Realm) — контекст окна и фокус у него (окно поверх — нет). */
  infoHelpCtx(): { ctx: PanelCtx; focus: boolean } | null {
    if (this.shell.screen === 'game') {
      const c = this.shell.prov, pc = this.panelCtx();
      return c?.panels?.info && pc ? { ctx: pc, focus: !c.panels.storage } : null;
    }
    const rp = this.shell.screen === 'realm' ? this.shell.realmPanels : undefined, rc = rp ? this.realmPanelCtx() : null;
    if (!rp || !rc) return null;
    const st = realmPanelStack(rp), k = st.map(x => x.panel).lastIndexOf(INFO_PANEL);
    return k < 0 ? null : { ctx: realmPanelCtx(rc, st[k]!.province, null, st[k]!.pressed, st[k]!.trash, st[k]!.infoScroll), focus: k === st.length - 1 };
  }

  /** Этап 31, кусок Б: кадр экрана Province Info — Process полосы и подсказка под курсором; закрыт — полоса снята (часы
   *  сообщений DAT_08646880 общие — провинции остаются). */
  private infoBarTick(): void {
    const ic = this.infoHelpCtx();
    if (!ic) {
      if (this.infoBar) { this.msgBar = { ...this.msgBar, clock: Math.max(this.msgBar.clock, this.infoBar.bar.clock) }; this.infoBar = null; }
      return;
    }
    const ib = this.infoBar ?? { bar: infoBarOpen(this.msgBar.clock), ptr: null }, ptr = this.shell.pointer;
    const moved = !ib.ptr || ib.ptr.x !== ptr.x || ib.ptr.y !== ptr.y;
    this.infoBar = { bar: infoBarFrame(ib.bar, ic.focus ? infoHelpAt(ic.ctx, ptr) : null, moved, ic.focus), ptr: { ...ptr } };
  }
  /** Этап 31, кусок Б: текст полосы Province Info поверх его нижней полосы (fopanel3.raw рисует сам экран). */
  private paintInfoBar(f: Frame): void { if (this.infoBar && this.res.has(LETTER_BUTTON)) paintMsgBar(f, this.res, this.infoBar.bar); }

  /** FUN_0807b7e0 (Province Info) из провинции: провинция не игрока (+0x40aae ≠ playerTribe; gameInfo +0x50 — в Prophecy 0 📖) —
   *  окна нет, «догона» нет, cWarningMsg warning_noprovinfo в полосу провинции (cProvince vtable[0x38] ≠ 0 — в провинции);
   *  DAT_0865a66a = 0 — до проверки. true — команда съедена. В Realm — полоса Realm (DAT_084c9130), её порт не рисует ❓. */
  private foreignInfo(c: Command): boolean {
    const i = this.openProvince(), g = this.game;
    if (c.type !== 'openProvinceInfo' || i === null || !g || (c as Command & { province: number }).province !== i) return false;
    const p = g.state.save.game.realm.provinces.items[i];
    if (!p || p.owner === playerTribeOf(g.state)) return false;
    this.tutor = tutorDone(this.tutor, { kind: 'info' });
    this.msgBar = msgBarPost(this.msgBar, 'warning_noprovinfo');
    const prov = this.shell.prov;
    if (prov?.panels) this.shell = { ...this.shell, prov: { ...prov, panels: { ...prov.panels, info: false } } };
    return true;
  }

  /** Команда игрока в открытой провинции: «+» панели людей постройки без свободного человека касты (warning_noman2assign) и
   *  «в постройку» сверх мест (warning_manytobld) — условия warnings.ts по состоянию до исполнения. */
  private commandWarning(c: Command): void {
    const i = this.openProvince(), g = this.game;
    if (i === null || !g) return;
    const st = g.state, p = st.save.game.realm.provinces.items[i], tribe = playerTribeOf(st);
    const x = c as Command & { province?: number; tribe?: number; building?: number; caste?: number; add?: boolean; men?: number[] };
    if (!p || x.province !== i || x.tribe !== tribe) return;
    if (c.type === 'assignMen' && x.add && noManToAssign(p, tribe, x.caste ?? -1)) this.msgBar = msgBarPost(this.msgBar, 'warning_noman2assign');
    if (c.type === 'manToBuilding') {
      const b = p.buildings.find(y => y.index === x.building), sel = new Set(x.men ?? []);
      const men = (p.men[tribe]?.singles ?? []).filter(m => sel.has(m.index));
      if (b && tooManyToBuilding(p, b, men, this.params)) this.msgBar = msgBarPost(this.msgBar, 'warning_manytobld');
    }
  }

  /** Назначения людей игрока открытой провинции до кадра (AssignMan/UnassignMan — по разнице, warnings.ts). */
  private workBefore(): Map<number, number> | null {
    const i = this.openProvince(), p = i !== null ? this.game!.state.save.game.realm.provinces.items[i] : undefined;
    return p ? workSnapshot(p, playerTribeOf(this.game!.state)) : null;
  }

  /** Кадры провинции этого такта: Process 0x40 полосы, шаг подсказок обучения (начало cProvince::Do), затем предупреждения
   *  событий такта и назначений (наместник), флаги обучения; Province Info открыт — флаг provmsg_3 (FUN_0807b7e0). */
  private msgFrame(f0: number, from: number, work: Map<number, number> | null): void {
    const g = this.game!, st = g.state;
    const info = !!this.shell.prov?.panels?.info || (this.shell.realmPanels?.info ?? null) !== null;
    if (info && !this.infoWas) this.tutor = tutorDone(this.tutor, { kind: 'info' });
    this.infoWas = info;
    for (let k = from; k < this.log.length; k++) if ((this.log[k] as GameEvent).type === 'leftProvince') this.tutor = tutorDone(this.tutor, { kind: 'exit' });
    const i = this.openProvince();
    if (i === null) return;
    const p = st.save.game.realm.provinces.items[i], tribe = playerTribeOf(st), n = Math.max(0, provinceFrames(st) - Math.max(0, f0));
    const help = n > 0 ? this.hoverHelp() : undefined;
    if (n > 0) this.charinfoFrame(p);
    for (let k = 0; k < n; k++) {
      this.msgBar = msgBarTick(this.msgBar);
      // кусок В: FUN_080bb590 — подсказка под курсором; после Process 0x40: между кадрами у эталона +0x7c = 10 (✅ 15 кадров
      // help_frames.py — Process ставит 9 после неё, значит она — позже Process и до рисования ❓)
      if (help !== undefined) {
        const ptr = this.shell.pointer, moved = !this.helpPointer || ptr.x !== this.helpPointer.x || ptr.y !== this.helpPointer.y;
        this.msgBar = msgBarHover(this.msgBar, help, moved);
        this.helpPointer = { ...ptr };
      }
      if (tutorActive(st.save.game.scenarioId, i, hostilesPresent(p, tribe))) {
        const r = tutorStep(this.tutor);
        this.tutor = r.tutor;
        if (r.post) this.msgBar = msgBarPost(this.msgBar, r.post.key, r.post.duration);
      }
    }
    for (let k = from; k < this.log.length; k++) {
      const e = this.log[k] as GameEvent;
      const key = warningOfEvent(e, i, tribe);
      if (key) this.msgBar = msgBarPost(this.msgBar, key);
      const x = e as GameEvent & { province?: number; btype?: number; tribe?: number };
      if (e.type === 'buildingPlaced' && x.province === i && x.tribe === tribe) this.tutor = tutorDone(this.tutor, { kind: 'placed', btype: x.btype ?? -1 });
    }
    if (work && p) {
      for (const c of workChanges(work, p, tribe)) {
        if (c.assigned) this.tutor = tutorDone(this.tutor, { kind: 'assigned', btype: c.building.type });
        const r = governorWarning(this.govWarn, provinceFrames(st), p, c.man, c.building);
        this.govWarn = r.g;
        if (r.key) this.msgBar = msgBarPost(this.msgBar, r.key);
      }
    }
  }

  /** Этап 31, кусок А: кадр cVOManPanel::vslot2 — выделенный один, затем человек под курсором (app/charinfo.ts). */
  private charinfoFrame(p: Province | undefined): void {
    const c = this.shell.prov, i = this.shell.province;
    if (!this.game || !c || !p || i === null || this.shell.screen !== 'game' || this.shell.team) return;
    const men = p.men.flatMap(menOf), one = c.selectedMen.length === 1 ? men.find(m => m.index === c.selectedMen[0]) ?? null : null; // этап 50: кадр — после разбора трубы, выделение исполнено
    const sc = screenOf(this.game.state, i);
    const hovered = manUnderPointer({ province: sc.province, view: c.view, viewId: c.viewId, panel: c.panel, slide: c.slide?.off, fw: this.layerCam(c).fw, people: { ...sc.people, pose: combatPose, sight: this.sightOf(sc) }, mana: sc.top.mana }, this.shell.pointer); // этап 51: +0x40e44 — только видимые
    this.charinfo = charinfoStep(this.charinfo, one, hovered);
  }

  /** Этап 24, кусок В: GetHelpText объекта под курсором экрана провинции (hover-help.ts); undefined — фокуса провинции нет
   *  (модальное окно, Province Info — свой экран): полоса не меняется. */
  hoverHelp(): HelpRef | null | undefined {
    const c = this.shell.prov, i = this.shell.province;
    if (!this.game || !c || i === null || this.shell.screen !== 'game' || c.panels?.info || this.shell.team) return undefined;
    const sc = screenOf(this.game.state, i), pc = this.panelCtx();
    const top = windowsOpen(this.shell.windows) ? windowStack(this.shell.windows).at(-1) : undefined; // кусок В2: модальное окно — его объекты
    const s = { province: sc.province, view: c.view, viewId: c.viewId, panel: c.panel, slide: c.slide?.off, fw: this.layerCam(c).fw, people: { ...sc.people, pose: combatPose, sight: this.sightOf(sc) }, mana: sc.top.mana, mapEdits: sc.mapEdits, battle: battleShown(c.battle) }; // этап 51: sight — GetHelpText берёт +0x40e44; этап 81: кнопка боя в дереве
    return provinceHelp(this.res, s, pc ? { side: (c.panels ?? panelsIdle(c.panel)).side, ctx: pc, panels: this.panels } : null, this.shell.pointer,
      top ? { panel: top, ctx: windowCtx(this.res, null, null, pc) } : null);
  }

  /** События такта: конец боя в открытой провинции — окно итогов; исход партии — окно конца (этап 8). */
  private afterEvents(from: number): void {
    for (let k = from; k < this.log.length; k++) {
      const e = this.log[k] as GameEvent;
      if (e.type === 'battleEnd' && this.game && this.shell.screen === 'game' && e.province === this.shell.province) {
        const d = battleStatOf(this.game.state, e.province);
        if (d) this.shell = { ...this.shell, windows: { ...this.shell.windows, battleStat: d } };
      }
      // этап 40: «Battle situation begin» (FUN_081d7e40 0x81d7f…) — FUN_081e0460(0x2c) в открытой провинции: cVOProvince::Notify 0xc2
      // → кнопки build/sator отпущены, рука пуста, FUN_080befe0 — нажатие кнопки вида (звук) 📖 ✅ c2, b32 этапа 30 (pf 1)
      if (e.type === 'battleBegin' && this.shell.screen === 'game' && e.province === this.shell.province) this.placeMessage();
      // этап 68: FUN_081fa470 после цикла провинции — FUN_0818d5f0(полоса Realm, провинция): её сообщения прочитаны
      if (e.type === 'leftProvince' && this.game) this.game.runner.send({ type: 'realmMsgRead', province: e.province });
      if (e.type === 'leftProvince' && this.shell.screen === 'game') {
        // сама вышла (конец боя): выход снимает выделение (cProvince::vslot2 → FUN_081c0300 — Clear наборов) — этап 24, кусок Е
        if (this.shell.prov?.selectedMen.length && this.game) this.game.runner.send(manSelectOf(playerTribeOf(this.game.state), e.province, []));
        this.shell = shellToRealm(this.shell, this.frames);
      }
      // этап 12: партия сама вошла в провинцию (вход по требованию миссии: Ok брифинга М3 → 28 ✅ С2) — экран провинции
      if (e.type === 'enteredProvince' && this.shell.screen === 'realm') { this.shell = shellToProvince(this.shell, e.province, this.frames); this.enterScreen(e.province, false); }
      // постройка «в руке» поставлена (FUN_081e0510 case 5, успех): mouseState 0 — постройки в руке больше нет, сообщение 0x2c →
      // FUN_080befe0 — нажатие кнопки вида (звук) 📖 ✅ build-1 (этап 21); отказ — постройка остаётся в руке
      if (e.type === 'buildingPlaced' && this.shell.screen === 'game' && e.province === this.shell.province && this.shell.prov?.panels?.placing === e.btype
        && this.game && e.tribe === playerTribeOf(this.game.state)) {
        // этап 31, Г2: каста, выбранная в cVOBuildingSelection (FUN_080fc760 — SetEducatedType ghost'а до постановки): порт ставит
        // её поставленной постройке командой setEducation (экономика: educate) — в следующем такте ❓
        const cs = this.shell.prov.panels.placingCaste;
        if (cs !== null && cs !== undefined) for (const c of panelCommand({ type: 'setEducation', tribe: e.tribe, province: e.province, building: e.building, caste: cs }, this.game.state, this.game.runner.modules)) this.game.runner.send(c);
        this.placeMessage();
      }
      if (e.type === 'outcome') this.outcomeCode = (e as GameEvent & { code?: number }).code ?? (e.result === 'won' ? GAME_WIN : GAME_AZTEC);
    }
    // окно конца партии — после окна итогов (оригинал: итоги в цикле провинции, выход в Realm, там Realm_CheckGameEnd)
    if (this.outcomeCode !== null && !this.shell.windows?.battleStat) { this.openGameOver(this.outcomeCode); this.outcomeCode = null; }
  }
  private outcomeCode: number | null = null;

  /** Сообщение 0x2c провинции (FUN_081e0460 → cVOProvince::Notify 0xc2): постройки «в руке» больше нет (mouseState 0, кнопки
   *  build/sator отпущены), FUN_080befe0 — нажатие кнопки вида (звук) 📖 ✅ build-1 (этап 21) и панель на место (этап 24). */
  private placeMessage(): void {
    const prov = this.shell.prov;
    if (!prov || !this.game) return;
    const vm = slideViewMessage(prov.panel, prov);
    const pn = prov.panels ?? panelsIdle(prov.panel);
    this.shell = { ...this.shell, prov: { ...vm.cam, panels: { ...pn, side: sidePlaced(pn.side), placing: null, choosing: false, placingCaste: null, gridReleased: false } } };
    this.sound?.ui?.(viewButtonSound(prov.viewId), this.game.state);
    for (const act of vm.sound) this.sound?.ui?.({ kind: 'sidePanel', act }, this.game.state);
  }

  /** Открыть окно конца партии (файлы грузятся; до загрузки окно не рисуется). */
  openGameOver(code: number): void {
    this.enqueue(async () => {
      await this.res.load([LOCALE_SDB]);
      await this.res.load(gameOverFiles(this.res, code));
      this.gameOver = { code, layout: gameOverLayout(this.res, code), scroll: scrollStart(), pressed: null };
    });
  }

  /** Ввод окна конца партии: Ok (Return) — в главное меню ❓ (у оригинала после кода 0/1 — не разобрано; код 2 — FUN_08145920,
   *  выход), Pause (0x36), Replay (0x51) — свиток (cVOMissionInfo::Notify). */
  private gameOverInput(e: InputEvent): void {
    const g = this.gameOver!;
    if (e.kind !== 'key' && e.kind !== 'keyup') this.shell = { ...this.shell, pointer: { x: e.x, y: e.y } };
    const at = (x: number, y: number) => g.layout.buttons.find(b => x >= b.rect.x && y >= b.rect.y && x < b.rect.x + b.rect.w && y < b.rect.y + b.rect.h)?.id ?? null;
    let fired: string | null = null;
    if (e.kind === 'down' && e.button === 0) g.pressed = at(e.x, e.y);
    else if (e.kind === 'up') { if (g.pressed && g.pressed === at(e.x, e.y)) fired = g.pressed; g.pressed = null; }
    else if (e.kind === 'key') fired = g.layout.buttons.find(b => b.hotkey === e.code)?.id ?? null;
    if (fired === 'pause') g.scroll = scrollPause(g.scroll);
    else if (fired === 'replay') g.scroll = scrollReplay(g.scroll);
    else if (fired === 'ok') { // ✅ С16, С17: Ok → (YOU WIN: ролик end.mpg не играем, титры FUN_08145920) → главное меню
      const win = g.code === GAME_WIN;
      this.gameOver = null;
      if (win) { this.videos.cue(WIN_VIDEO); this.openCredits(); } // этап 61: end — между Ok и титрами
      else this.toMenu();
    }
  }

  // ---------------------------------------------------------------- этап 97: туториал (app/tutorial.ts, view/tutorial)
  /** Экран выбора урока (FUN_08067640): открыт — ввод ему; null — нет. */
  tutorial: Tutorial | null = null;
  private tutorialLay: TutorialLayout | null = null;
  /** Каких файлов туториала не хватило при последнем открытии (тесты, how-to-run). Нет основы экрана — он не открывается. */
  tutorialMissing: string[] = [];

  private openTutorial(): void {
    this.enqueue(async () => {
      this.tutorialMissing = [];
      await this.res.load([LOCALE_SDB]);
      await Promise.all(tutorialFiles(this.res).map(f => this.res.load([f]).catch(() => { this.tutorialMissing.push(f); })));
      if (this.tutorialMissing.some(f => tutorialBaseFiles().includes(f)) || this.shell.screen !== 'menu' || this.game || this.tutorial) return;
      this.tutorialLay = tutorialLayout(this.res);
      this.shell = { ...this.shell, buttons: { focus: null, armed: null } };
      this.tutorial = tutorialInput(tutorialStart(this.res), { kind: 'move', ...this.shell.pointer }, this.tutorialLay, this.res).t;
    }, 'quiet');
  }

  private tutorialEvent(e: InputEvent): void {
    if (e.kind !== 'key' && e.kind !== 'keyup') this.shell = { ...this.shell, pointer: { x: e.x, y: e.y }, mouseDown: e.kind === 'down' ? true : e.kind === 'up' ? false : this.shell.mouseDown };
    const was = this.tutorial!, r = tutorialInput(was, e, this.tutorialLay!, this.res);
    this.tutorial = r.t;
    const b = tutorialPressed(r.t);
    if (b && b !== tutorialPressed(was)) this.sound?.ui?.({ kind: 'button', id: b }, null); // SetSample DAT_085c0b40, как у прочих кнопок
    if (r.out === 'exit') { this.toMenu(); return; } // FUN_08145710: −1 — меню
    if (r.out === 'start') { // ролик урока; нет — экран выбора заново (у оригинала молча, A11), у порта с подписью (out/differences.md)
      const name = tutorialVideo(r.t.lesson);
      if (this.videos.has?.(name)) this.videos.cue(name);
      else { this.videos.want?.(name); this.tutorial = tutorialBack(this.res, r.t.lesson); }
    }
  }

  // ---------------------------------------------------------------- этап 30: титры после победы (app/credits.ts, view/credits.ts)
  /** Экран титров (cCreditBitmap): открыт — партия стоит, ввод — ему; null — нет. */
  credits: Credits | null = null;

  /** Главное меню: партия освобождена (оригинал — после выхода из vslot4 ✅ С17: «Units Count 0», меню). */
  private toMenu(): void { this.credits = null; this.help = null; this.tutorial = null; this.game = null; this.shell = createShell(this.frames); this.resetWindows(); }

  private openCredits(): void {
    this.credits = creditsStart();
    this.enqueue(() => this.res.load(CREDITS_FILES), 'quiet'); // нет файлов — экран без картинки, листается так же
  }

  /** Этап 98: Credits из меню (case 5 → FUN_08145920) — те же титры с первой картинки; нет картинок data/credits у пользователя —
   *  экран не открывается, меню работает дальше (stages/98-menu-buttons/out/differences.md). */
  private menuCredits(): void {
    this.enqueue(async () => {
      await this.res.load(CREDITS_FILES);
      if (!this.game && !this.help && !this.credits && this.shell.screen === 'menu' && !windowsOpen(this.shell.windows)) this.credits = creditsStart();
    }, 'quiet');
  }

  // ---------------------------------------------------------------- этап 96: экран справки (app/help.ts, view/help)
  /** Экран справки FUN_08131400: открыт — партия стоит, ввод — ему; null — нет. */
  help: Help | null = null;
  /** Каких файлов справки не хватило (последнее открытие / страница) — для отчётов и тестов. */
  helpMissing: string[] = [];
  /** Этап 107: сколько мкс время Realm шло под справкой. Цикл FUN_08131400 (клавиша Realm — cBigMap::vslot2) таймер партии не
   *  запирает и не сбрасывает: первый кадр после неё берёт накопленное — до 10 суток сразу (Realm_AdvanceTime 0x81f97e0)
   *  ✅ эталон help100 (stages/107-alliance-random/out/research.md §7). Отдаётся ядру обычным dt первого такта. */
  private helpUs = 0;
  private helpTime(dtUs: number): void {
    const st = this.game?.state;
    if (st && this.shell.screen === 'realm' && st.screen.kind === 'realm' && st.flow === 'playing' && !timerLocked(st.timer)) this.helpUs += Math.max(0, Math.trunc(dtUs));
  }

  /** Shift+F1 (провинция, Realm) и пункт Help меню (этап 98): базовые файлы справки (data/help) — и экран. Нет файлов — экран не открывается. */
  private openHelp(): void {
    const from = this.shell.screen, province = this.shell.province, game = this.game;
    this.enqueue(async () => {
      this.helpMissing = [];
      await this.res.load([LOCALE_SDB]);
      const files = helpBaseFiles(this.res);
      await Promise.all(files.map(f => this.res.load([f]).catch(() => { this.helpMissing.push(f); })));
      if (this.helpMissing.length || this.help || (!this.game && from !== 'menu') || this.game !== game || this.shell.screen !== from || this.shell.province !== province) return; // этап 98: из меню — без партии
      if (windowsOpen(this.shell.windows) || this.missionWins.modal || this.gameOver || this.letterWaiting()) return; // пока грузилось, открылось окно
      const c = this.shell.prov;
      this.shell = { ...this.shell, buttons: { focus: null, armed: null }, sliderDrag: null, ...(c?.input ? { prov: { ...c, input: { ...c.input, drag: null } } } : {}) };
      this.help = helpInput(helpStart(), { kind: 'move', ...this.shell.pointer }, this.res); // фокус — где курсор уже стоит
      this.relayer(); // веб-режим: точка широкой провинции → точка картинки 800
    }, 'quiet');
  }

  private helpEvent(e: InputEvent): void {
    if (e.kind === 'keyup') { if (this.shell.prov) this.shell = { ...this.shell, prov: provKeyUp(this.shell.prov, e.code) }; } // стрелка, зажатая до справки, отпущена
    else if (e.kind !== 'key') this.shell = { ...this.shell, pointer: { x: e.x, y: e.y }, mouseDown: e.kind === 'down' ? true : e.kind === 'up' ? false : this.shell.mouseDown };
    const was = this.help!, n = helpInput(was, e, this.res);
    this.help = n;
    if (!n) return; // Exit / Escape — экран, откуда пришли (ActivateScreen)
    const b = helpPressed(n);
    if (b && !helpPressed(was)) this.sound?.ui?.({ kind: 'button', id: b }, this.game?.state ?? null); // SetSample DAT_085c0b40, как у прочих
    for (const [path, page] of [[n.sub, false], [n.page, true]] as const) {
      if (path === null || path === (page ? was.page : was.sub)) continue;
      this.enqueue(async () => { this.helpMissing = await loadHelpConfig(this.res, path, page); if (this.help) this.help = helpLoaded(this.help, this.res); }, 'quiet');
    }
  }

  private creditsInput(e: InputEvent): void {
    if (e.kind !== 'key' && e.kind !== 'keyup') this.shell = { ...this.shell, pointer: { x: e.x, y: e.y } };
    const c = creditsInput(this.credits!, e);
    if (c) this.credits = c;
    else { const p = this.shell.pointer; this.toMenu(); this.shell = { ...this.shell, pointer: p }; } // этап 98: курсор меню — где мышь (✅ M08–M10)
  }

  // ---------------------------------------------------------------- этап 12: окна миссий (src/app/missions/windows.ts)
  readonly missionWins = new MissionWindows();

  // ---------------------------------------------------------------- этап 90: письмо державы (FUN_08162390, окно — panels/realm.ts)
  /** Письма, которые ещё не закрыты: первое — открыто или ждёт показа; остальные (больше одного — только командами) — за ним. */
  private letters: PowerLetter[] = [];
  private lettersSeen = 0;
  private letterOpen = false;
  /** Новая партия, выход в меню: окна прошлой партии не показывать. */
  private resetWindows(): void {
    this.missionWins.reset(this.log.length);
    this.letters = []; this.lettersSeen = this.log.length; this.letterOpen = false; this.msgHeld = null;
  }

  /** Новые события → письма; показать, если пора (экран Realm, окна миссии тех же суток закрыты). true — письмо открыто или
   *  ждёт показа на Realm: партия стоит (у оригинала — вложенный цикл посреди суток). Остаток суток ядро досчитает в первом
   *  такте после закрытия (core/step.ts dayRest). */
  private letterTick(): boolean {
    for (; this.lettersSeen < this.log.length; this.lettersSeen++) {
      const e = this.log[this.lettersSeen] as GameEvent;
      if (e.type === 'diplomacyLetter' && letterKey(e)) this.letters.push({ tribe: e.tribe, code: e.code, before: e.before });
    }
    if (this.letterOpen && !this.shell.realmPanels?.letter) { this.letterOpen = false; this.letters.shift(); } // закрыто
    if (this.letterOpen) return true;
    const l = this.letters[0];
    if (!this.game || !l || this.shell.screen !== 'realm') return false;
    if (this.missionWins.modal || this.shell.windows?.battleStat || this.gameOver) return true;
    const b = this.shell.buttons;
    this.shell = { ...this.shell, realmPanels: openLetter(this.shell.realmPanels ?? realmPanelsIdle(), l, b.focus), buttons: { focus: null, armed: null }, sliderDrag: null };
    this.letterOpen = true;
    return true;
  }

  /** Письмо ждёт показа или закрыто, а сутки ещё не досчитаны: у оригинала между ними ввода нет (всё — внутри суток). */
  private letterWaiting(): boolean {
    return this.shell.screen === 'realm' && !this.letterOpen && !!this.game && !this.shell.windows?.battleStat && (this.letters.length > 0 || !!this.game.state.dayRest?.letter);
  }
  private waitInput(e: InputEvent): void {
    if (e.kind === 'key' || e.kind === 'keyup') return;
    this.shell = { ...this.shell, pointer: { x: e.x, y: e.y }, mouseDown: e.kind === 'down' ? true : e.kind === 'up' ? false : this.shell.mouseDown,
      ...(e.kind === 'up' ? { buttons: { ...this.shell.buttons, armed: null }, sliderDrag: null } : {}) };
  }

  // ---------------------------------------------------------------- этап 61: ролики (app/video-cues.ts, video-player.ts)
  /** Ролики оболочки (старт, josda, end); ролики миссий — в очереди окон. Включает страница с роликами (enableVideos):
   *  `has` — есть ли готовый ролик (нет — его и не ставят: ни кадра задержки). */
  readonly videos = new VideoCues();
  enableVideos(has: (name: string) => boolean = () => true, want?: (name: string) => void): void { this.videos.has = has; this.videos.want = want ?? null; this.missionWins.videos = has; }
  /** Этап 97: субтитры ролика урока туториала — полоса экрана ролика, страница рисует её поверх <video> по его времени
   *  (video-player.ts); не урок или нет шрифта — null. Нет файла субтитров — полоса пустая. */
  videoSubtitles(name: string): SubtitleStrip | null {
    const i = lessonOfVideo(name), path = i === null ? '' : subtitleFile(k => this.res.str(k), i);
    if (i === null || !this.res.has(SUBTITLE_FONT)) return null;
    return new SubtitleStrip(this.res.font(SUBTITLE_FONT), this.res.has(path) ? parseSubtitles(this.res.text(path)) : [], createFrame);
  }
  /** Ролик, который должен идти сейчас (null — нет): партия стоит, ввод теряется, страница его играет. */
  videoNow(): string | null { return this.videos.queue[0] ?? this.missionWins.video; }
  /** Страница: ролик найден и пошёл (true) — музыка CD стоп (cCDPlayer::Stop, research.md §1.1 п. 10 ✅). */
  videoStarted(): void { this.videos.playing = true; this.music.setMode(MUSIC_STOP_MODE); }
  /** Страница: ролик кончился, пропущен или не найден — дальше по очереди. */
  videoDone(): void {
    this.videos.playing = false;
    const lesson = lessonOfVideo(this.videos.queue[0] ?? null);
    if (this.videos.queue.length) this.videos.queue.shift(); else this.missionWins.videoDone();
    if (lesson !== null && this.tutorial) this.tutorial = tutorialBack(this.res); // этап 97: после урока — экран выбора заново, урок 1
    this.inputs++; // кадр под роликом мог измениться (заставка, окно)
  }
  /** Кадр во время ролика: партия и экран стоят (цикл ролика блокирует главный, §1.1 п. 8 📖); часы звука и поток опроса CD
   *  идут (микшер и cCDPlayer — свои потоки); FUN_081a3a70 не зовётся (режим 4 держится до следующего экрана). */
  private videoTick(dtUs: number): void {
    this.sound?.tick(dtUs);
    this.music.tick(dtUs);
  }

  /** Новые события → очередь окон; открыто или ждёт — свиток идёт, партия стоит (true). */
  private missionTick(dtUs: number): boolean {
    const w = this.missionWins;
    this.missionTimeButton();
    w.scan(this.log);
    if (!w.modal) return false;
    w.tick(dtUs, scrollPeriodUs(this.params.INFO_SCROLL_PIXEL_PER_SEC));
    if (!w.info && w.queue.length && !w.busy) this.enqueue(() => w.openNext(this.res));
    return true;
  }

  /** Этап 40: окно брифинга открылось / закрылось. MissionInfo_Show 0x820e7f0 в начале — FUN_081f93f0 (запереть время Realm: не
   *  заперто — сообщение «pauser» 0 → cVOTime нажата, звук), при закрытии — FUN_081f9430 (отпереть: сообщение 1 — Release без
   *  звука) 📖 ✅ c7 этапа 30 (button1 кнопки паузы при открытии брифинга миссии 2). Время уже заперто (провинция, пауза) — молчит. */
  private infoShown = false;
  private missionTimeButton(): void {
    const open = !!this.missionWins.info;
    if (open === this.infoShown) return;
    this.infoShown = open;
    // этап 90: в те же сутки пришло письмо — время уже заперто им (звук его замка прозвучал при открытии брифинга); у оригинала
    // брифинг отпирает время, письмо запирает снова: ещё одно нажатие кнопки паузы ✅ queue/sound.log
    if (!open && this.letters.length && this.game?.state.timer.locks === this.letters.length) for (const act of ['release', 'press'] as const) this.sound?.ui?.({ kind: 'timeButton', act }, this.game?.state ?? null);
    if (this.game && !timerLocked(this.game.state.timer)) this.sound?.ui?.({ kind: 'timeButton', act: open ? 'press' : 'release' }, this.game.state);
  }

  /** Ввод окна миссии: курсор — оболочке (кадр указателя), кнопки — окну. */
  private missionInput(e: InputEvent): void {
    if (e.kind !== 'key' && e.kind !== 'keyup') this.shell = { ...this.shell, pointer: { x: e.x, y: e.y }, mouseDown: e.kind === 'down' ? true : e.kind === 'up' ? false : this.shell.mouseDown };
    this.missionTimeButton(); // окно могло открыться (файлы загружены) после прошлого кадра — запирание времени раньше ввода окна
    const was = this.missionWins.pressedButton;
    const cx = this.layer === 'province' ? centerShift(this.fw) : 0, p = this.shell.pointer; // этап 53: окно целей над широкой провинцией — по центру
    this.missionWins.input(cx && e.kind !== 'key' && e.kind !== 'keyup' ? { ...e, x: e.x - cx } : e, { x: p.x - cx, y: p.y }, this.res);
    // этап 40: кнопки окна брифинга (cVOMissionInfo 0x82110e0) и окна целей (cVOMissionObjective) звучат на нажатие, как кнопки
    // оболочки — SetSoundSrv/SetSample в конструкторах 📖 ✅ c7 этапа 30 (два button1 у эталона); горячие клавиши — обычные
    // кнопки (+0xb2 = 0), без звука
    const now = this.missionWins.pressedButton;
    if (was === null && now !== null) this.sound?.ui?.({ kind: 'button', id: `mission-${now}` }, this.game?.state ?? null);
  }

  /** Этап 8: на карте появились касты, чьих анимаций нет (пришли враги, родился человек) — догрузить (кадр без них — пропуск). */
  private loadingCombat = false;
  /** Провинция и набор каст на карте прошлой проверки: файлы боя зависят только от каст (combatFiles: анимации каст и снаряды),
   *  поэтому список (~0,7 мс, Set и регулярки по всем людям) — только при смене набора, а не каждый такт (этап 19 — профиль). */
  private combatChecked = '';
  private loadCombatFiles(): void {
    const i = this.shell.province;
    if (this.loadingCombat || !this.game || i === null || this.shell.screen !== 'game') return;
    const p = this.game.state.save.game.realm.provinces.items[i];
    const castes = new Set<number>();
    if (p) for (const m of menOnMap(p)) castes.add(m.caste);
    const ck = `${i}:${[...castes].sort((a, b) => a - b).join(',')}${p && hasDragon(p) ? ':dragon' : ''}${p && hasPunt(p) ? ':punt' : ''}`; // этап 23: дракон М6 — свои файлы
    if (ck === this.combatChecked) return;
    const miss = p ? combatFiles(p).filter(f => !this.res.has(f)) : [];
    if (!miss.length) { this.combatChecked = ck; return; } // всё есть — до следующего кадра/события не проверять
    this.loadingCombat = true;
    void this.res.load(miss).catch(() => undefined).finally(() => { this.loadingCombat = false; });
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
    const pl = this.shell.prov.panels?.placing ?? null; // этап 24, кусок Г: картинка постройки «в руке» (стадия 0)
    const key = (p ? p.buildings.map(b => `${b.type}.${b.stage}.${b.upgraded ?? 0}`).join(',') : '') + `|${pl ?? ''}`;
    if (key === this.filesKey) return;
    // Экран провинции только что открыт — файлы загрузил вход (enterScreen), но по состоянию ДО команды enterProvince: экономика
    // входа (Emulate, cProvince::vslot1) двигает стройки (стадия 0 → 1 → 2), и картинок новых стадий может не быть. Без них
    // постройка не рисуется, а клетки её следа земля пропускает (0x40) — чёрные ромбы (замечание 59, этап 92). Поэтому
    // пропускаем догрузку только если всё уже есть.
    const entered = this.filesKey === null;
    this.filesKey = key;
    const state = this.game.state, need = [...screenFiles(screenOf(state, i).province), ...(pl !== null ? ghostFiles(pl, ghostStage(pl)) : [])];
    if (entered && need.every(f => this.res.has(f))) return;
    this.enqueue(async () => {
      await this.res.load(need);
      await this.res.load(provincePanelFiles({ state, province: i, tribe: 0, res: this.res, values: STUB_VALUES,
        ui: { selectedMen: [], selectedBuilding: null, pressed: [], down: null, buildPage: 0 } }, this.panels));
    });
  }

  /** Код места постройки «в руке» в клетке открытой провинции — cBuilding::vslot5 0x81b3900 (экономика: placeError; племя —
   *  игрока, как у FUN_081afeb0 / vslot10). Нет карты — 0 (проверит экономика в такте). Этап 24, кусок Г.
   *  Экономика партии — заглушка: 0 (шов: правила места — модуль экономики; заглушка постановку не запрещает, команда build
   *  уходит ядру как есть — событие unhandled). Этап 24, доводка. */
  private placeErrorAt(type: number, cell: { x: number; y: number }): number {
    const i = this.shell.province, g = this.game;
    if (i === null || !g || !economyReal(g.runner.modules)) return 0;
    const st = g.state, p = st.save.game.realm.provinces.items[i];
    const t = p && this.res.has(mapPath(p)) ? provinceTerrain(this.res, p, true) : null;
    if (!p || !t) return 0;
    return placeError(st, p, { type, x: cell.x, y: cell.y, tribe: playerTribeOf(st) }, t, mapFlags(t, p), this.params);
  }

  /** Постройка «в руке» под курсором (cProvince::Paint шаг 7: showPlacing и placingOnMap — указатель в окне карты FUN_081e76a0;
   *  клетка — FUN_081dcb50 по указателю; годность — vslot5). Нет — null. */
  private ghostOf(c: ProvCam): Ghost | null {
    const pn = c.panels, g = this.game;
    if (!pn || pn.placing === null || pn.choosing || pn.info || !g || c.viewId === VIEW_MAP) return null; // этап 31, Г2: выбор касты — mouseState 0, призрака нет ✅ кадры bldsel
    const win = camWindow(this.layerCam(c)), p = this.shell.pointer;
    if (p.x < win.x || p.y < win.y || p.x >= win.x + win.w || p.y >= win.y + win.h) return null;
    const cell = ghostCell(pn.placing, p, c.view, win, c.viewId);
    return { type: pn.placing, tribe: playerTribeOf(g.state), ...cell, ok: this.placeErrorAt(pn.placing, cell) === 0, stage: ghostStage(pn.placing) };
  }

  /** Экран провинции для вида (null — провинция не открыта или её файлы ещё грузятся). */
  provinceScreen(): ProvinceScreen | null {
    const c = this.shell.prov, i = this.shell.province;
    if (!this.game || !c || i === null) return null;
    const sc = screenOf(this.game.state, i);
    const pc = this.panelCtx(), pn = c.panels ?? panelsIdle(c.panel);
    const pressed = new Set<string>(pn.side.child === 'build' && pn.side.open ? ['build'] : []); // кнопка build нажата, пока открыта сетка (FUN_080fd5d0)
    if (placingCamp(pn)) pressed.add('sator'); // этап 20: лагерь «в руке» — кнопка sator нажата (cVOProvince::Notify 0xc5)
    // рамка выделения (этап 14): пока левая кнопка нажата — selRect в экран, отсечение окном карты, цвет SELECTBOX_*
    const win = camWindow(this.layerCam(c));
    const r = this.shell.mouseDown ? selRect(c, this.shell.pointer) : null, P = this.params;
    const over = r && c.viewId !== 2 ? (f: Frame) => paintSelectBox(f, { x: r.x + win.x - c.view.x, y: r.y + win.y - c.view.y, w: r.w, h: r.h }, win, // число: вид 2 — карта (рамки нет: FUN_081e0510)
      [P.SELECTBOX_R, P.SELECTBOX_G, P.SELECTBOX_B]) : undefined;
    const mo = objectivesEnabled(this.game.state, this.game.runner.modules, i); // этап 12: кнопка целей (FUN_0820f1f0)
    return { ...sc, view: c.view, viewId: c.viewId, panel: c.panel, slide: c.slide?.off, ...this.wideOf(c), ...(this.mode.fillBlankTiles ? { fillBlank: true } : {}), ...(this.mode.keyBuildingBackground ? { keyBuildingBg: true } : {}), top: { ...sc.top, view: c.viewId, pressed, battle: battleBlinkOn(c.battle, provinceFrames(this.game.state)), ...(mo ? { disabled: new Set<string>() } : {}) },
      bar: f => paintMsgBar(f, this.res, this.msgBar), // этап 24: полоса сообщений (предупреждения cWarningMsg)
      people: { ...sc.people, selected: new Set(this.shownProv(c).selectedMen), pose: combatPose, sight: this.sightOf(sc), spell: manSpellLooks(sc.province, this.params) }, // этап 71: эффект заклинания на людях
       fog: sc.fog && { ...sc.fog, eyes: fogEyes(sc.province) }, missiles: ufoSprites(sc.province, undefined, this.sightOf(sc), this.params), ghost: this.ghostOf(c), hover: r ? null : this.hoverNow().man, side: pc ? f => paintSide(f, pc, c.slide ? { ...pn.side, open: true } : pn.side, this.panels) : undefined, over }; // этап 24: уезжающая панель едет с ребёнком
  }

  /** Этап 32, кусок Б: окно построений TeamHandler (FUN_08180230 — свой экран): вид и строка полосы под курсором. */
  teamPainter(): ((f: Frame) => void) | null {
    const w = this.shell.team, pc = this.panelCtx();
    if (!w || !pc || !teamFiles().every(p => this.res.has(p))) return null;
    const v0 = teamViewOf(pc.state, pc.province, pc.tribe, w), p = this.shell.pointer;
    const v = { ...v0, help: teamHelpText(pc, v0, p.x, p.y) };
    return f => paintPanel(f, teamPanel(v), { ...pc, ui: { ...pc.ui, pressed: teamPressed(v), focus: this.shell.buttons.focus } });
  }

  /** Province Info открыт — рисовать его вместо провинции (FUN_0807b7e0 — отдельный экран). */
  infoPainter(): ((f: Frame) => void) | null {
    if (this.shell.team) return this.teamPainter();
    const c = this.shell.prov, pc = this.panelCtx();
    if (!c?.panels?.info || !pc) return null;
    const sto = c.panels.storage; // этап 16, В1: Storage Limit поверх (кнопка Limit)
    return f => { // под окном фокус Info застыл на Limit (LIMIT_FOCUS); фокус и нажатая — окну
      if (!sto) { paintPanel(f, INFO_PANEL, pc); this.paintInfoBar(f); return; }
      paintPanel(f, INFO_PANEL, { ...pc, ui: { ...pc.ui, focus: LIMIT_FOCUS, down: null } });
      this.paintInfoBar(f);
      paintPanel(f, storagePanel(sto), { ...pc, ui: { ...pc.ui, focus: this.shell.buttons.focus } });
    };
  }

  // ---------------------------------------------------------------- этап 19: версия кадра
  private inputs = 0;
  private version = 0;
  private lastKey = '';
  private readonly ids = new WeakMap<object, number>();
  private nextId = 1;
  /** Номер объекта (смена партии, окна, набора чисел панелей — новый объект; null — 0). */
  private idOf(o: object | null | undefined): number {
    if (!o) return 0;
    let i = this.ids.get(o);
    if (i === undefined) { i = this.nextId++; this.ids.set(o, i); }
    return i;
  }

  /** Всё, от чего зависит кадр render(), кроме того, что меняется только вместе с этим (см. out/frame-sources.md этапа 19):
   *  ввод (счётчик), загрузки файлов (счётчик), оболочка (shellKey), партия — её смена, экран, кадры провинции, сутки, исход,
   *  запирание и шкала времени, события ядра (длина журнала: команды, вход/выход, бой), окна конца партии и миссий (окно миссии —
   *  по раскладке: объект info пересоздаётся каждый такт свитка), числа панелей. */
  private frameKey(): string {
    const g = this.game, s = g?.state, sc = s?.screen, go = this.gameOver, w = this.missionWins, info = w.info;
    return JSON.stringify([
      this.inputs, (this.res as CountedResources).loads ?? 0, this.log.length, this.idOf(this.panelValues), this.idOf(this.lay.provinceBar),
      this.idOf(g), s ? [sc!.kind, sc!.kind === 'province' ? sc!.frames : -1, s.save.game.realm.day, s.flow, s.timer.locks,
        s.save.game.realm.msPerDay, s.save.game.settings51, this.idOf(s.settings)] : 0,
      go ? [this.idOf(go), go.scroll.scroll, go.scroll.running, go.pressed] : 0, this.credits?.index ?? -1, this.help ? this.idOf(this.help) : 0, this.tutorial ? this.idOf(this.tutorial) : 0,
      this.infoBar && this.res.has(LETTER_BUTTON) ? msgBarVisible(this.res, this.infoBar.bar) : 0, // этап 31, кусок Б: только нарисованное (текст, шрифт, сдвиг)
      realmHoverLit(this.realmHover), this.realmPulseKey(), this.shell.screen === 'realm' && this.res.has(LETTER_BUTTON) ? [msgBarVisible(this.res, this.realmBarNow()), s?.save.game.realm.msgBar.letterButton, s?.save.game.realm.msgBar.lists[0]?.length] : 0, // этап 40, кусок Б: подсветка под курсором, полоса Realm; этап 68: кнопка письма, очередь
      [this.idOf(info?.layout), info?.scroll.scroll, info?.scroll.running, info?.pressed, this.idOf(w.objectives), w.queue.length, w.busy],
    ]) + shellKey(this.shell) + (this.fw === SCREEN_W ? '' : `|${this.fw}|${this.realmFill}|${this.quiltStone ? 1 : 0}`); // этап 53: ширина кадра; этап 57: заполнитель Realm
  }

  /** Версия кадра (этап 19): растёт, когда картинка могла измениться с прошлого вызова. Та же версия — render() даст те же
   *  пиксели, рисовать не нужно (main.ts). Ключ считается здесь, а не в местах изменения: одно место, ничего не забыть. */
  frameVersion(): number {
    const k = this.frameKey();
    if (k !== this.lastKey) { this.lastKey = k; this.version++; }
    return this.version;
  }

  /** Нарисовать текущий кадр: кадр оригинала — this.frame; широкий (этап 53): слой province — провинция прямо в широкий
   *  кадр; слой center — this.frame по центру широкого кадра, по бокам чёрный заполнитель (design.md §4). */
  render(): Frame {
    const wf = this.wide;
    if (!wf) return this.paint(this.frame);
    this.startQuilt();
    this.startRealmBg(wf.width);
    if (this.layoutOf() === 'province') return this.paint(wf);
    const wide = this.wideRealm(wf.width);
    if (wide) return this.renderWide(wf, wide);
    composeCenter(wf, this.paint(this.frame), this.stoneScreen() ? this.sideFillOf(wf.width) : null); // этап 60/62: бока — камень Realm (только Save/Load), иначе чёрные
    return wf;
  }

  /** Этап 62 (замечание 30; stages/62-feedback-12/out/research-30.md): камень по бокам слоя center — только у экранов с родным
   *  камнем Realm, Save и Load (bg.raw — тот же камень, что карта Realm). Экраны со своим фоном (меню, заставка Prophecy,
   *  брифинги и итоги миссий, Province Info, окно построений, итоги боя, конец партии, титры, заглушка игры) — чёрные поля, как
   *  до этапа 60. Широкий Realm — своим путём (wideRealm). */
  stoneScreen(): boolean {
    return (this.shell.screen === 'save' || this.shell.screen === 'load') && !this.help && !this.credits && !this.gameOver && !this.missionWins.info;
  }

  /** Этап 62: фон Save/Load веб-режима (buildSaveBg) — один на камень (от ширины окна не зависит). */
  private saveBg: { stone: QuiltStone; f: Frame } | null = null;
  private saveBgOf(): Frame | null {
    const q = this.quiltStone;
    if (!q || !this.res.has(SAVE_BG) || !this.res.has(REALM_MAP)) return null;
    if (this.saveBg?.stone !== q) this.saveBg = { stone: q, f: buildSaveBg(this.res.image(SAVE_BG), this.res.image(REALM_MAP), q, REALM_FILL.wide, REALM_FILL.save) };
    return this.saveBg.f;
  }

  /** Этап 60: бока экранов слоя center — камень широкого Realm на всю высоту (buildSideFill), один на ширину; null — чёрные
   *  поля (выключатель black, камень ещё не готов). */
  private sideFill: { w: number; stone: QuiltStone; f: Frame | null } | null = null;
  private sideFillOf(w: number): Frame | null {
    const q = this.quiltStone;
    if (this.realmFill !== 'wide' || !q) return null;
    if (this.sideFill?.w !== w || this.sideFill.stone !== q) this.sideFill = { w, stone: q, f: buildSideFill(q, w, this.frame.height) };
    return this.sideFill.f;
  }

  /** Курсор ходит по всему кадру (слой province; широкий Realm — этап 57), иначе — только по картинке 800 (захват). */
  pointerFullWidth(): boolean { return this.layoutOf() === 'province' || this.wideRealm(this.fw) !== null; }

  /** Широкий Realm (realmFill wide) на экране Realm — его фон (собран раз на ширину); иначе null: и пока нет картинок или камня
   *  (тогда Realm — с чёрными полями, без мусора). */
  private wideRealm(w: number): RealmWide | null {
    if (this.realmFill !== 'wide' || w === SCREEN_W || !this.isRealmScreen() || !this.quiltStone) return null;
    const key = `${w}`;
    if (this.realmWideBg?.key === key && this.realmWideBg.wide) return this.realmWideBg.wide;
    // фон обычно собран заранее (startRealmBg); не успел (Realm сразу после смены ширины) — достроить сейчас
    const job = this.realmBgJob?.key === key ? this.realmBgJob : null;
    this.realmBgJob = null;
    const wide = job ? run(job.g) : buildRealmWide(this.res, REALM_FILL.wide, w, this.frame.height, this.quiltStone);
    if (!wide && this.realmWideBg?.key !== key) void this.res.load(realmWideFiles()).catch(() => {}); // догрузка — счётчик загрузок в ключе кадра перерисует
    this.realmWideBg = { key, wide };
    return wide;
  }

  /** Широкий кадр и вид wide: камень боков собирается заранее (с любого экрана — до первого показа Realm), кусками по
   *  REALM_FILL.build.sliceMs между кадрами (setTimeout), тем же ГСЧ — те же пиксели. terkep.raw догружается. */
  private startQuilt(): void {
    if (this.quiltStone || this.quiltJob || this.realmFill !== 'wide') return;
    if (!this.res.has(REALM_MAP) || !this.res.has(REALM_TOPBAR)) { void this.res.load([REALM_MAP, REALM_TOPBAR]).catch(() => {}); return; } // загрузится — следующий кадр начнёт
    this.quiltJob = quiltStoneSteps(this.res, REALM_FILL.wide, stoneRows(this.res, this.frame.height)); // этап 60: на всю высоту кадра
    const t0 = performance.now();
    const slice = (): void => {
      const g = this.quiltJob;
      if (!g) return; // уже достроен сразу (realmReady)
      const s0 = performance.now(), end = s0 + REALM_FILL.build.sliceMs;
      for (;;) {
        const r = g.next();
        if (r.done) { this.quiltDone(r.value); break; }
        if (performance.now() >= end) break;
      }
      const d = performance.now() - s0;
      this.quiltStats.busyMs += d; this.quiltStats.slices++; this.quiltStats.maxSliceMs = Math.max(this.quiltStats.maxSliceMs, d);
      if (this.quiltJob) setTimeout(slice, 0);
      else this.quiltStats.wallMs = performance.now() - t0;
    };
    setTimeout(slice, 0);
  }

  /** Широкий фон Realm для ширины w — заранее, как камень: кусками между кадрами, с любого экрана, как только камень готов
   *  (первый кадр Realm его не ждёт). Новая ширина — сборка заново (прежняя брошена). */
  private startRealmBg(w: number): void {
    if (this.realmFill !== 'wide' || w === SCREEN_W || !this.quiltStone) return;
    const key = `${w}`;
    if ((this.realmWideBg?.key === key && this.realmWideBg.wide) || this.realmBgJob?.key === key) return;
    if (!realmWideFiles().every(p => this.res.has(p))) { void this.res.load(realmWideFiles()).catch(() => {}); return; } // загрузятся — следующий кадр начнёт
    const job = { key, g: buildRealmWideSteps(this.res, REALM_FILL.wide, w, this.frame.height, this.quiltStone) };
    this.realmBgJob = job;
    const slice = (): void => {
      if (this.realmBgJob !== job) return; // брошена (другая ширина) или достроена сразу (wideRealm)
      const end = performance.now() + REALM_FILL.build.sliceMs;
      for (;;) {
        const r = job.g.next();
        if (r.done) { this.realmBgJob = null; this.realmWideBg = { key, wide: r.value }; return; }
        if (performance.now() >= end) break;
      }
      setTimeout(slice, 0);
    };
    setTimeout(slice, 0);
  }

  private quiltDone(q: QuiltStone): void { this.quiltStone = q; this.quiltJob = null; this.realmWideBg = null; this.realmBgJob = null; }

  /** Камень боков готов (тесты; лаборатория): начатая сборка достраивается сразу, не начатая — начинается и достраивается. */
  async realmReady(): Promise<void> {
    if (this.quiltStone || this.realmFill !== 'wide') return;
    if (!this.res.has(REALM_MAP) || !this.res.has(REALM_TOPBAR)) await this.res.load([REALM_MAP, REALM_TOPBAR]);
    if (!this.quiltJob) this.quiltJob = quiltStoneSteps(this.res, REALM_FILL.wide, stoneRows(this.res, this.frame.height));
    const t0 = performance.now();
    this.quiltDone(run(this.quiltJob));
    this.quiltStats.busyMs += performance.now() - t0;
  }

  /** Широкий Realm — кадр 800 без курсора, перенос в широкий фон (wide.ts), курсор — в точке мыши окна. */
  private renderWide(wf: Frame, wide: RealmWide): Frame {
    this.skipPointer = true;
    let f: Frame;
    try { f = this.paint(this.frame); } finally { this.skipPointer = false; }
    composeRealmWide(wf, f, wide);
    const p = this.raw ?? { x: this.shell.pointer.x + wide.cx, y: this.shell.pointer.y };
    const rp = this.shell.realmPanels;
    if (!(rp && paintModePointer(wf, this.res, rp, p.x, p.y))) paintRealmPointer(wf, this.res, p.x, p.y, this.shell.cursor.frame);
    return wf;
  }

  /** Широкий Realm: точка окна в строках полос (верхней, линии и нижней) → точка игры (левая часть — как есть, правая — x − dx);
   *  щель между ними — dead (нажатие отбрасывается, движение — к разрезу: там у полосы ровная выемка). Не широкий Realm / не
   *  полоса — null. */
  private splitRow(p: { x: number; y: number }): { x: number; y: number; dead: boolean } | null {
    if (this.layer !== 'center') return null;
    const wide = this.wideRealm(this.fw);
    const cut = wide && p.y >= 0 && p.y < wide.h ? wide.cuts[p.y] : -1;
    if (cut < 0) return null;
    const dx = this.fw - SCREEN_W;
    if (p.x < cut) return { x: Math.max(0, p.x), y: p.y, dead: false };
    if (p.x >= cut + dx) return { x: Math.min(SCREEN_W - 1, p.x - dx), y: p.y, dead: false };
    return { x: cut, y: p.y, dead: true };
  }

  /** Этап 57: экран Realm и его окна (Storage, Diplomacy, Trade, Settings, приказы, выход) — не титры, не конец партии,
   *  не брифинг миссии поверх. Province Info (и из Realm, и из Transportation Panel) — картинка во весь экран 800×600 со своими
   *  полосами и углами: она, как Province Info из провинции (этап 53), — по центру с чёрными полями.
   *  Этап 66 (замечание 32): итоги боя — тоже. Бой кончился выходом из провинции (shellToRealm): экран уже Realm, а окно
   *  cVOBattleStat (своя картинка 800×600) ещё открыто; широкий Realm резал его строки полос (cuts) и клал камень по бокам. */
  private isRealmScreen(): boolean {
    const rp = this.shell.realmPanels;
    return this.shell.screen === 'realm' && !this.help && !this.credits && !this.gameOver && !this.missionWins.info && rp?.info == null && rp?.tradeInfo == null
      && !this.shell.windows?.battleStat;
  }

  /** Этап 53: окна поверх широкой провинции — «через черновик» (design.md §2): середина 800×600 широкого кадра — в this.frame,
   *  окна рисуются в него (их смешивание видит настоящую провинцию под собой), затем обратно. Кадр оригинала — как есть. */
  private viaCenter(f: Frame, g: (h: Frame) => void): (h: Frame) => void {
    if (f === this.frame) return g;
    const t = this.frame, cx = centerShift(f.width);
    return w => {
      for (let y = 0; y < t.height; y++) t.px.set(w.px.subarray(y * w.width + cx, y * w.width + cx + t.width), y * t.width);
      g(t);
      for (let y = 0; y < t.height; y++) w.px.set(t.px.subarray(y * t.width, (y + 1) * t.width), y * w.width + cx);
    };
  }

  /** Нарисовать текущий кадр в `f` (this.frame или широкий кадр слоя province). */
  private paint(f: Frame): Frame {
    if (this.help) { // этап 96: справка — свой экран 800×600, курсор move.spn (DAT_086456a0)
      paintHelp(f, this.res, helpView(this.help, this.res));
      if (!this.skipPointer) paintRealmPointer(f, this.res, this.shell.pointer.x, this.shell.pointer.y, this.shell.cursor.frame);
      return f;
    }
    if (this.tutorial && this.tutorialLay) { // этап 97: экран выбора урока — свой экран 800×600, курсор move.spn
      paintTutorialSelect(f, this.res, this.tutorialLay, tutorialView(this.tutorial));
      if (!this.skipPointer) paintRealmPointer(f, this.res, this.shell.pointer.x, this.shell.pointer.y, this.shell.cursor.frame);
      return f;
    }
    if (this.credits) { // этап 30: титры — свой экран 800×600, курсор move.spn (cScreen::SetPointer DAT_086456a0)
      paintCredits(f, this.res, this.credits.index);
      paintRealmPointer(f, this.res, this.shell.pointer.x, this.shell.pointer.y, this.shell.cursor.frame);
      return f;
    }
    if (this.gameOver) {
      const g = this.gameOver;
      paintGameOver(f, this.res, g.code, g.layout, g.scroll, g.pressed);
      paintRealmPointer(f, this.res, this.shell.pointer.x, this.shell.pointer.y, this.shell.cursor.frame);
      return f;
    }
    if (this.missionWins.paintFull(f, this.res)) { // этап 12: окно миссии — свой экран 800×600
      paintRealmPointer(f, this.res, this.shell.pointer.x, this.shell.pointer.y, this.shell.cursor.frame);
      return f;
    }
    const date = this.game ? formatDay(this.game.state.save.game.realm.day) : '';
    const ps = this.shell.screen === 'game' ? this.provinceScreen() : null;
    const full = this.shell.screen === 'game' ? this.infoPainter() : null;
    const rp = this.shell.screen === 'realm' ? this.shell.realmPanels : undefined, rc = rp ? this.realmPanelCtx() : null;
    const w = this.shell.windows;
    const overlay = rp && rc ? {
      paint: realmPanelOpen(rp) ? (f: Frame) => paintRealmPanels(f, rp, rc, pressedOf(this.shell.buttons), this.shell.buttons.focus, g => this.paintInfoBar(g)) : undefined,
      pointer: (f: Frame, x: number, y: number) => paintModePointer(f, this.res, rp, x, y),
    } : this.shell.team && full ? { // этап 32: окно построений — тащат человека: указатель cSprMan (DAT_08645c40), иначе move.spn
      pointer: (f: Frame, x: number, y: number) => {
        const pc = this.panelCtx(), m = pc && this.shell.team ? teamDragMan(pc.state, pc.province, this.shell.team) : null;
        if (!m || !pc) return false;
        paintManPointer(f, pc, m, x, y); return true;
      },
    } : windowsOpen(w) || (this.shell.screen === 'game' && ps) ? {
      paint: windowsOpen(w) || this.missionWins.objectives ? this.viaCenter(f, (h: Frame) => {
        if (windowsOpen(w)) paintWindows(h, w, this.res, this.shell.buttons.focus, pressedOf(this.shell.buttons), w?.charPanel ? this.charPanelCtx() : null);
        this.missionWins.paintOver(h, this.res); // этап 12: окно целей
      }) : undefined,
      // указатель провинции по ситуации (move.spn — тот же, что по умолчанию; особые — этап 14)
      pointer: this.shell.screen === 'game' && ps && !full ? (f: Frame, x: number, y: number) => {
        paintProvincePointer(f, this.res, this.shell.provPointer ?? 'move', x, y, this.shell.cursor.frame, this.shell.ptrAnim); return true;
      } : undefined,
    } : null;
    const view = shellView(this.shell, date, this.shell.screen === 'realm' ? this.realmScreenView() : null,
      ps ? { screen: ps, manaGradient: this.params.MANA_GRADIENT, full: full ?? undefined } : null);
    const sh = this.shell;
    const sbg = view.saveLoad && this.fw !== SCREEN_W && this.stoneScreen() && this.sideFillOf(this.fw) ? this.saveBgOf() : null;
    if (view.saveLoad && sbg) view.saveLoad = { ...view.saveLoad, bg: sbg }; // этап 60/62: камень на месте, края сведены с камнем Realm
    if (view.saveLoad && sh.saveName !== null) { // строка ввода имени cVOEditRow (этап 14)
      const row = { text: sh.saveName, ...(sh.nameEdit ?? editRowOf(sh.saveName)) };
      view.saveLoad = { ...view.saveLoad, paintName: (f, r) => paintEditRow(f, this.res, r, row, sh.editPulse ?? 0) };
    }
    renderShell(f, this.res, this.lay, { ...view, overlay: this.skipPointer ? { ...overlay, pointer: () => true } : overlay }); // этап 57: курсор — в широкий кадр
    return f;
  }
}
