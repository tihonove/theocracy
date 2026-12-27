// Автомат экранов оболочки: меню → заставка Prophecy → игра (пока заглушка). Чистый код (браузер и node).
//
// Состояние оболочки (ShellState) — сериализуемое (JSON), не часть GameState: текущий экран, курсор и его кадр,
// нажатая/взведённая кнопка, свиток заставки; позже — камера, выделение, открытая панель (куски Б–Г добавят поля).
// Вид (src/view) его только читает (ShellView), ввод (src/input) переводит события мыши/клавиш в «сработавшие кнопки»,
// здесь кнопки превращаются в действия: смену экрана и команды ядра (Action → AppSession, src/app/session.ts).
// Источник переходов — код оригинала:
//   меню FUN_0812e980 → cApplication::Start 0x8144650: id 1 «Single Player» → FUN_081457e0(2) (init.dat) → Realm-цикл
//     → cScenarioCampaign::vslot1 0x82297b0 → заставка MissionInfo_Show 0x820e7f0;
//   заставка: Ok → FUN_081fa470(realm, провинция №25) — сразу в провинцию; Back → флаг «игра идёт» = 0 → в меню;
//     Pause/Replay — свиток (cVOMissionInfo::Notify 0x8211ca0).
//   Остальные пункты меню в порте не работают (туториал, Chronicles, мультиплеер); нижние кнопки (этап 98, app/menu-buttons.ts):
//   Help — справка, Credits — титры, Intro — ролик intro; Load — экран загрузки;
//   Exit — окно cConfirmVO «Are you sure…» (этап 14); Yes в оригинале — выход из программы: здесь — закрыть окно и действие
//   leaveProgram (этап 102: страница игры уходит на лаунчер — AppSession.open exit; без него, в лаборатории и тестах, — ничего).

import { buttonsBoxFrame, buttonsFrame, buttonsIdle, buttonsInput, buttonsRepeatFrame, pressedOf, type ButtonsState, type InputEvent, type Region } from '../input/index.ts';
import {
  cursorInit, cursorProcess, MENU_PROPHECY, SAVE_SLOTS, scrollPause, scrollReplay, scrollStart, scrollTick,
  type CursorAnim, type RealmView, type ScreenId, type ScrollState, type ShellLayouts, type ShellView,
} from '../view/index.ts';
import { MOUSE_PATROL, patrolCommandAt } from './panels/patrol.ts';
import { battleShown, type BattleButton } from './battle-button.ts';
import { camWindow, isArrowKey, KEY_ESCAPE as PROV_ESCAPE, nextScrollType, provInputIdle, provButton, provKey, provKeyUp, provMouseDown, provMouseUpHit, provScrollFrame, provSmoothFrame, type ProvInput, type ProvinceCtx } from './province-input.ts';
import { menOf, type Command, type Province } from '../core/index.ts';
import type { PanelCtx, SidePanels } from '../view/panels/index.ts';
import { infoCommands, infoScrollInput, menSliderInput, menSliderStep, panelRightUp, jobSliderInput, panelCovers, panelFired, panelInputRegions, panelKey, panelsIdle, placeCommand, selectionChanged, topBarFired, type PanelsState } from './panels.ts';
import { barShift, FAR, NEAR, placeCellUnder, VIEW_FAR, VIEW_MAP } from '../view/province/index.ts';
import { SCREEN_W } from '../view/frame.ts';
import { slideFrame, slideToggle, type SideSlide, type SlideSound } from './side-slide.ts';
import { FOOTPRINTS } from '../economy/index.ts';
import { selAlive, selCompact, selPrune, selSlotsOf, type SelSlots } from './selection.ts';
import { keySelect, keySelectOf, provKeyRoute } from './keysel.ts';
import { cycleScroll, cycleStep, enterCell, focusCell, groupKeyOf, recallSlots, relayoutCommands, sameCasteSlots, tabStep, workersSlots } from './keygroups.ts';
import { TEAM_KEY, teamCloseSelection, teamInput, teamOpen, teamViewOf, type TeamWin } from './teamhandler.ts';
import { MAN_BUTTONS, panelRegions, sidePanelOf } from '../view/panels/index.ts';
import { teamPanel } from '../view/panels/windows/index.ts';
import { realmBarFocus, realmPanelOpen, realmPanelRegions, realmPanelsFrame, realmPanelsIdle, realmPanelsInput, realmPanelsRepeat, type RealmPanelCtx, type RealmPanelsState } from './panels/realm.ts';
import type { GameSettings } from '../core/index.ts';
import type { Resources } from '../view/index.ts';
import { charPanelInput, charPanelOpen, windowRegions, windowsFired, windowsOpen, type WindowsState } from './panels/windows.ts';
import { pointerAnimIdle, pointerAnimTick, type PointerAnim, type ProvPointer } from './panels/cursors.ts';
import { PROV_SETTINGS_BUTTON, settingsWindowInput } from './panels/prov-settings.ts';
import { charPanelMan, settingsUiOf } from '../view/panels/index.ts';
import { menuButtonAction, type MenuButtonAction } from './menu-buttons.ts';
import { EDIT_FONT, editRowClick, editRowKey, editRowLayout, editRowOf, pulseNext, type EditRow } from '../view/panels/windows/index.ts';

/** Пункт меню Load (cApplication::Start, id 4 → экран загрузки). */
export const MENU_LOAD = 'load';
/** Пункт меню Exit (id 7): окно cConfirmVO. */
export const MENU_EXIT = 'exit';

/** Провинция, куда ведёт Ok заставки: FUN_082cc6b0(realm+0x1468, 0x19) в cScenarioCampaign::vslot1 — элемент 25 коллекции. */
export const PROPHECY_START_PROVINCE = 0x19; // число: индекс провинции из cScenarioCampaign::vslot1 0x82297b0

export interface ShellState {
  screen: ScreenId;
  pointer: { x: number; y: number };
  mouseDown: boolean;
  cursor: CursorAnim;
  buttons: ButtonsState;
  scroll: ScrollState;
  /** Игра: открыта ли провинция (экран игры — заглушка до кусков Realm/провинции). */
  province: number | null;
  /** Экраны Load/Save (кусок Б): подписи 10 слотов (null — пусто), окно имени (текст или null), откуда пришли. */
  slots: (string | null)[];
  saveSlot: number | null;
  saveName: string | null;
  /** Строка ввода имени cVOEditRow (этап 14): курсор, первый видимый символ, вставка; яркость курсора — общий счётчик. */
  nameEdit?: Omit<EditRow, 'text'>;
  editPulse?: number;
  slotsFrom: 'menu' | 'realm';
  /** Realm: бегунок шкалы времени взят (cVODragBox +0x89) — точка взятия по x (+0x8a, от левого края бегунка); null — не взят
   *  (этап 82, замечание 51). */
  sliderDrag?: number | null;
  /** Экран провинции (кусок В): камера, вид, боковая панель, выделение. Ставит сессия при входе (из сохранения провинции:
   *  viewX/viewY, enterView, panelToggle — как оригинал, «Coord1» ✅); ввод (кусок Г) меняет камеру и выделение. */
  prov: ProvCam | null;
  /** Панели Realm (этап 14, кусок Б): режим карты, окна Settings/Storage/Diplomacy/Info — src/app/realm-panels.ts. */
  realmPanels?: RealmPanelsState;
  /** Окна выхода меню и провинции (этап 14, кусок В) — src/app/panels/windows.ts. */
  windows?: WindowsState;
  /** Указатель провинции по ситуации (этап 14, FUN_081e76e0) — src/app/panels/cursors.ts. */
  provPointer?: ProvPointer;
  /** Анимация указателей cSprABitmap по таймеру cIntuition (кадр при смене указателя не сбрасывается) — cursors.ts. */
  ptrAnim?: PointerAnim;
  /** Окно построений TeamHandler открыто (этап 32, кусок Б: app/teamhandler.ts) — свой экран поверх провинции. */
  team?: TeamWin;
}

/** Камера провинции в оболочке. Выделение оригинал хранит в объектах игры (cMan+0xf8 бит 7, у отряда — его +0xf8;
 *  постройка — поле выделенной постройки провинции); порт держит его здесь (индексы Man.index / Building.index). */
export interface ProvCam {
  view: { x: number; y: number };
  /** 0 ближний, 1 дальний, 2 карта провинции (cProvince+0x40b30). */
  viewId: 0 | 1 | 2; // число: виды 0/1/2 (cProvince+0x40b30)
  panel: boolean;
  /** Выезд боковой панели (этап 24, кусок Д: app/side-slide.ts); нет — панель на месте по `panel`. */
  slide?: SideSlide;
  selectedMen: number[];
  /** Ячейки набора SelectedMen с дырами (этап 24, кусок Е: app/selection.ts) — порядок откликов на приказ. */
  selSlots?: SelSlots;
  selectedBuilding: number | null;
  /** Ввод провинции (кусок Г): скорости прокрутки, стрелки, рамка, режим выбора точки — src/app/province-input.ts. */
  input?: ProvInput;
  /** Панели провинции (этап 14): ребёнок боковой панели, Province Info, выбор постройки — src/app/panels.ts. */
  panels?: PanelsState;
  /** Этап 40: счётчик команд «трубы» со звуком выбора от мыши (province-input.ts provMouseUpHit) — звук по приросту. */
  selCmds?: number;
  /** Счётчик Tab / Ctrl + Tab (cProvince +0x40e40 — FUN_081bfe80 / FUN_081bffc0; этап 32, app/keygroups.ts): нет — −1
   *  (TAB_IDX_NONE: конструктор SelectedMen FUN_081c0100 и каждый SelectedMen.Add FUN_081c03f0 ставят −1 📖 ✅ этап 69). */
  tabIdx?: number;
  /** Этап 53 (веб): ширина кадра провинции (ставит приложение при входе и смене размера окна): окно карты на fw − 800 шире,
   *  боковая панель — у правого края. Нет — кадр оригинала 800 (JSON оболочки классики без нового поля). */
  fw?: number;
  /** Этап 69: кнопка боя cVOBattleButton — счётчик кадров и клетка последнего раненого человека игрока (app/battle-button.ts);
   *  нет — кнопки нет в дереве. */
  battle?: BattleButton;
}

export type Action =
  | { type: 'startProphecy' }   // загрузить data/campaign/init.dat (FUN_081457e0(2))
  | { type: 'enterProvince'; province: number }
  | { type: 'quitGame' }       // Back на заставке: партия выброшена, в меню
  | { type: 'leaveProgram' }   // этап 102: Yes окна «Are you sure…» пункта Exit стартового меню — выход из программы (решает страница)
  // --- Realm, сохранение, загрузка (кусок Б) ---
  | { type: 'togglePause' }     // кнопка Pause cVOTime (BackSpace): пуск/пауза времени Realm — команды ядра pause/resume
  | { type: 'timeScale'; value: number } // ползунок шкалы времени 1..100 — команда ядра timeScale
  | { type: 'speedKey'; value: number }  // клавиши b/n/m в Realm — команда ядра speedKey (FUN_081f9390)
  | { type: 'listSlots' }       // прочитать подписи 10 слотов из хранилища (FUN_0819ea00)
  | { type: 'saveSlot'; slot: number; name: string } // записать партию в слот с именем позиции
  | { type: 'loadSlot'; slot: number }  // загрузить слот → Realm
  | { type: 'leaveProvince'; camera?: { x: number; y: number; view: number; panel: boolean } }  // выход из провинции в Realm (Escape); камера — в провинцию (этап 30)
  // --- панели (этап 14): команда ядра от кнопки панели или клика с выбранной постройкой (исполняет не панель — ядро в такте)
  | { type: 'command'; command: Command; pipe?: true; was?: readonly number[] } // pipe — приказ правой кнопкой и выделение: «труба» до кадра (session.ts, этапы 39, 50); was — выделение до (manSelect)
  // --- Settings Realm (этап 14): настройки игрока — сразу в состояние; write — OK: ещё +0x51 и файл .gamesettings
  | { type: 'settings'; settings: GameSettings; write: boolean }
  // --- миссии (этап 12): кнопка «mo» верхней полосы провинции (0x124, 3; сообщение 0xbf) / клавиша m — окно целей
  | { type: 'missionObjectives' }
  // --- постройка «в руке» (этап 24, кусок Г): FUN_081e0510 case 5 — отказ места (vslot5 ≠ 0: cWarningMsg warning_bldplace_* по
  //     коду DAT_0865a120 и звук 0xb — в обработке нажатия, постройка остаётся в руке); правая кнопка — сообщение 0x2c (снять)
  | { type: 'placeRefused'; code: number }
  | { type: 'placeCancel' }
  // --- выбор людей по касте клавишами (этап 31, кусок Г1): никого не нашлось — cWarningMsg warning_nomantype (FUN_081de5d0 case 0xe)
  | { type: 'noManType' }
  // --- этап 69: F8 в провинции (FUN_081e2330 case 0x2d) — снимок экрана scr%04d (у оригинала .bmp; Shift — дамп карты
  //     FUN_08073520, в порте не сделан); номер — счётчик DAT_084ca147 (+1 и с Shift). Файл пишет платформа (app/main.ts)
  | { type: 'screenshot'; shift: boolean }
  // --- этап 96: Shift+F1 в провинции (FUN_081e2330 case 0x26) и на Realm (cBigMap::vslot2) — экран справки FUN_08131400
  | { type: 'openHelp' }
  | MenuButtonAction // этап 98: нижние кнопки меню (app/menu-buttons.ts)
  // --- этап 97: пункт Tutorials главного меню — экран выбора урока FUN_08067640 (app/tutorial.ts)
  | { type: 'openTutorial' };

export function createShell(cursorFrames: number): ShellState {
  return {
    screen: 'menu', pointer: { x: 0, y: 0 }, mouseDown: false, cursor: cursorInit(false, cursorFrames),
    buttons: buttonsIdle(), scroll: scrollStart(), province: null,
    slots: new Array<string | null>(SAVE_SLOTS).fill(null), saveSlot: null, saveName: null, slotsFrom: 'menu',
    prov: null,
  };
}

/** Этап 53 (веб, design.md §2–3): слой провинции широкого кадра — экран провинции без своих экранов 800×600 поверх (Province
 *  Info, окно построений, итоги боя): провинция во всю ширину кадра, окна над ней — по центру. Иначе слой center (картинка
 *  800×600 по центру — ввод сдвигает приложение). */
export function provinceLayer(s: ShellState): boolean {
  return s.screen === 'game' && !!s.prov && !s.prov.panels?.info && !s.team && !s.windows?.battleStat;
}

/** Этап 53: сдвиги слоя провинции широкого кадра (ширина — ProvCam.fw): dx — к правому краю (боковая панель, правая часть
 *  верхней полосы), cx — к центру (окна поверх провинции). Кадр оригинала или другой слой — нули. */
export function wideShift(s: ShellState): { dx: number; cx: number } {
  const fw = s.prov?.fw;
  if (fw === undefined || !provinceLayer(s)) return { dx: 0, cx: 0 };
  return { dx: fw - SCREEN_W, cx: (fw - SCREEN_W) / 2 }; // число: половина — по центру
}

const shiftRegions = (rs: Region[], d: (x: number) => number): Region[] => rs.map(r => ({ ...r, rect: { ...r.rect, x: r.rect.x + d(r.rect.x) } }));
/** Событие мыши со сдвигом по x (клавиши — как есть). */
const shifted = (e: InputEvent, d: number): InputEvent => (d && e.kind !== 'key' && e.kind !== 'keyup' ? { ...e, x: e.x - d } : e);

/** Кнопки текущего экрана (для ввода). */
export function regionsOf(s: ShellState, lay: ShellLayouts, hit?: ShellHit): Region[] {
  if (windowsOpen(s.windows)) { // модальное окно — только его кнопки (этап 53: в слое провинции — по центру кадра)
    const rs = hit?.res ? windowRegions(s.windows, hit.res, s.windows?.charPanel ? hit.panels?.()?.ctx : null) : [], { cx } = wideShift(s); // этап 85: окну Character Info — партия
    return cx ? shiftRegions(rs, () => cx) : rs;
  }
  if (s.screen === 'realm' && s.realmPanels && realmPanelOpen(s.realmPanels)) { const rc = hit?.realmPanels?.(); return rc ? realmPanelRegions(s.realmPanels, rc) ?? [] : []; }
  if (s.screen === 'realm') {
    const letter = hit?.letter?.() ?? null; // этап 68: кнопка письма — ребёнок полосы, пока видна (клавиша l, +0xbc — допущение этапа 68)
    return [...lay.realm.map(b => ({ id: b.id, rect: b.rect, hotkey: REALM_HOTKEYS[b.id] ?? 0, hotkeyQualifier: 0 })),
      ...(letter ? [{ id: 'letter', rect: letter, hotkey: LETTER_HOTKEY, hotkeyQualifier: 0 }] : [])];
  }
  if (s.screen === 'load' || s.screen === 'save') {
    const sl = lay.saveLoad;
    // окно имени FUN_0819d6e0: у Ok и Cancel клавиш нет (+0xbc = 0); Return — строка ввода (сообщение 0xff); Escape — ничего ✅ этап 89
    if (s.saveName !== null) return [{ id: 'name-ok', rect: sl.nameOk, hotkey: KEY_ENTER }, { id: 'name-cancel', rect: sl.nameCancel }];
    return [...sl.slots.map((r, i) => ({ id: `slot${i}`, rect: r })), { id: 'cancel', rect: sl.cancel, hotkey: KEY_ESCAPE }];
  }
  if (s.screen === 'game' && s.prov && s.team) { // окно построений — свой экран: только его кнопки (этап 32)
    const pc = hit?.panels?.() ?? null;
    return pc ? panelRegions(teamPanel(teamViewOf(pc.ctx.state, pc.ctx.province, pc.ctx.tribe, s.team)), pc.ctx) : [];
  }
  if (s.screen === 'game' && s.prov) {
    const pp = s.prov.panels, pc = hit?.panels?.() ?? null;
    if (pp?.info) return pc ? panelInputRegions(pp, pc.ctx, pc.panels) : []; // Province Info — отдельный экран: только его кнопки
    const { dx } = wideShift(s), bar = lay.provinceBar ?? []; // этап 53: правая часть полосы и боковая панель — к правому краю
    const top = battleShown(s.prov.battle) ? bar : bar.filter(b => b.id !== BATTLE_REGION); // этап 69: кнопки боя нет в дереве — ни щелчка, ни w
    return [...(dx ? shiftRegions(top, x => barShift(x, dx)) : top), ...(pp && pc ? panelInputRegions(pp, pc.ctx, pc.panels, (s.prov.slide?.off ?? 0) + dx, SCREEN_W + dx) : [])];
  }
  const off = lay.menu.disabled?.ids; // этап 60: неактивные пункты меню (веб-режим) — без ввода: ни нажатия, ни звука, ни действия
  const btns = s.screen === 'menu' ? lay.menu.buttons.filter(b => !off?.has(b.id)) : s.screen === 'intro' ? lay.intro.buttons : [];
  return btns.map(b => ({ id: b.id, rect: b.rect, hotkey: b.hotkey, hotkeyQualifier: b.hotkeyQualifier }));
}

// Горячие клавиши Realm — поле +0xbc кнопок (cRealmMenu 0x8190620: +0x610, +0x8e0, +0x7f0, +0x700, +0x9d0, +0xac0;
// cVOTime FUN_081ae4d0: +0x138), eKeyCode по KeyTableConvert: 1 Escape, 0x2a F5, 0x14 i, 0x1b p, 0xf d, 0x1a o, 0x36 BackSpace.
export const REALM_HOTKEYS: Readonly<Record<string, number>> = {
  exit: 1, save: 0x2a, info: 0x14, storage: 0x1b, diplomacy: 0xf, settings: 0x1a, pause: 0x36, // число: eKeyCode кнопок Realm
};
const KEY_ESCAPE = PROV_ESCAPE;
const KEY_PAUSE = 0x36; // число: eKeyCode BackSpace (KeyTableConvert) — пауза провинции (этап 69)
const BATTLE_REGION = 'prov-battle'; // кнопка боя — на нижней полосе (province-input.ts provinceBarRegions, этап 69; место — этап 81)
const KEY_SCROLL_TYPE = 0x2a; // число: eKeyCode F5 (KeyTableConvert) — «Scroll Type» в провинции (этап 69)
const KEY_SCREENSHOT = 0x2d, SHIFT = 1; // число: eKeyCode F8 (KeyTableConvert); бит Shift квалификатора — снимок экрана (этап 69)
/** Клавиши скорости Realm (cBigMap::Notify 0x81a9780, таблица переходов 0x8380060): b (eKeyCode 0xd) → FUN_081f9390(1),
 *  n (0x19) → 50, m (0x18) → 100 — если realm+0x5c0 = 0 (FUN_081fcb40; ❓ флаг сетевой игры — в Prophecy 0). */
export const REALM_SPEED_KEYS: Readonly<Record<number, number>> = { 0xd: 1, 0x19: 0x32, 0x18: 0x64 }; // число: eKeyCode → значение (push 1 / 0x32 / 0x64)
const KEY_HELP = 0x26; // число: eKeyCode F1 (KeyTableConvert); с Shift — справка (этап 96)
const KEY_ENTER = 0x48; // число: eKeyCode Return (KeyTableConvert)
const LETTER_HOTKEY = 0x17; // число: eKeyCode l — кнопка письма (этап 68; view/panels/realm/msghist.ts MSGHIST_HOTKEY)
const RIGHT = 2; // число: правая кнопка мыши (MouseEvent.button)

/** Что оболочке нужно знать о карте Realm (провинция под точкой) — даёт приложение (вид по маске карты). */
export interface ShellHit {
  provinceAt(x: number, y: number): number | null;
  /** Пускает ли правый клик по карте в провинцию (FUN_081a9500, app/realm-enter.ts); нет — пускает (лаборатория, тесты). */
  canEnter?(province: number): boolean;
  /** Шкала времени (этап 82): точка взятия, если точка — в бегунке (cVODragBox IsInFocus), иначе null (дорожка — ничего). */
  sliderGrab?(x: number, y: number): number | null;
  /** Дата партии — имя позиции по умолчанию (✅ кадр save-name). */
  date?: string;
  /** Значение шкалы взятого бегунка при указателе в x (Bound → GetXX → cVOSlider::Notify; y не важен). */
  sliderDragTo?(grab: number, x: number): number;
  /** Значение ползунка сейчас (cVOSlider +0x84 — как бегунок на кадре). */
  sliderValue?(): number;
  /** Мир открытой провинции для ввода (null — провинция не открыта или не загружена). */
  province?(): ProvinceCtx | null;
  /** Панели провинции: контекст (состояние партии, ресурсы) и набор панелей (этап 14). */
  panels?(): { ctx: PanelCtx; panels: SidePanels } | null;
  /** Панели Realm (этап 14): состояние партии, ресурсы, провинция под точкой. */
  realmPanels?(): RealmPanelCtx | null;
  /** Ресурсы (окна выхода: размеры кнопок). */
  res?: Resources;
  /** Открытая провинция: есть ли чужие (hostilesPresent) и выключена ли Emulate — окно выхода или выход сразу. */
  provExit?(): { hostiles: boolean; emulateOff: boolean } | null;
  /** Указатель провинции по ситуации (null — не трогать). */
  provPointer?(s: ShellState): ProvPointer | null;
  /** Приказ выделенным правой кнопкой в точке экрана (этап 8: app/combat-orders.ts) — команды ядра. */
  orders?(prov: ProvCam, x: number, y: number): Command[];
  /** Код места постройки «в руке» в клетке (cBuilding::vslot5 0x81b3900 — DAT_0865a120; 0 — можно; этап 24, кусок Г). Нет —
   *  проверяет только экономика в такте. */
  placeError?(type: number, cell: { x: number; y: number }): number;
  /** Этап 68: кнопка письма полосы Realm (cVOLetterButton) — прямоугольник, если видна; null — нет. */
  letter?(): { x: number; y: number; w: number; h: number } | null;
}

function goto(s: ShellState, screen: ScreenId, cursorFrames: number): ShellState {
  // новый экран — новые кнопки (взвод сброшен), курсор заново (SetPointer → cSprClick::Init)
  // панели Realm (этап 14) — только пока на экране Realm
  return { ...s, screen, buttons: { focus: null, armed: null }, cursor: cursorInit(s.mouseDown, cursorFrames), realmPanels: undefined, windows: undefined, provPointer: undefined, team: undefined };
}

/** Партия сама вошла в провинцию (этап 12: вход по требованию миссии — FUN_081fa470 из Initialize М3/М4/М10): экран провинции. */
export function shellToProvince(s: ShellState, province: number, cursorFrames: number): ShellState {
  return { ...goto(s, 'game', cursorFrames), province, prov: null };
}

/** Клавиша m (eKeyCode 0x18) в провинции — окно целей миссии (кнопка «mo», cVOAButton +0xbc; formulas.md этапа 12 §7.2). */
/** Счётчик Tab «никто» (FUN_081c0100 / FUN_081c03f0: +0x5c = 0xffffffff) — этап 69, ✅ запись x69_oracle.py (cam-0: −1 до Tab). */
export const TAB_IDX_NONE = -1; // число: 0xffffffff
/** SelectedMen.Add был — счётчик Tab снова «никто» (поле убирается, читается как TAB_IDX_NONE). */
const tabReset = (added: boolean): { tabIdx?: undefined } => (added ? { tabIdx: undefined } : {});
export const KEY_MISSION_OBJECTIVES = 0x18; // число: eKeyCode m (KeyTableConvert)

/** Партия сама вышла из провинции (этап 8: конец боя — FUN_081d85d0, флаг +0x40aad): экран Realm; окно итогов остаётся. */
export function shellToRealm(s: ShellState, cursorFrames: number): ShellState {
  return { ...goto(s, 'realm', cursorFrames), province: null, prov: null, windows: s.windows?.battleStat ? { battleStat: s.windows.battleStat } : undefined };
}

const SHIFT_QUALIFIER = 1; // число: бит Shift квалификатора cIntuition +0xb0
const CTRL_QUALIFIER = 4; // число: бит Ctrl квалификатора cIntuition +0xb0 (SetQualifierState 0x8d590)
/** Этап 69: правый щелчок с левым Ctrl — приказ без «forced» (FUN_081e0510, событие 2: байт +0xb «идти» 0x12 / «в здание» 0x1a,
 *  +5 «атаковать» 0x1e = левый Ctrl не нажат — Intuition +0x75) 📖. С левым Shift (+0x73; байт +0xc «идти» 0x12 = Shift не
 *  нажат) — «идти» без рекурсии (manMove.recursion, пачка 2) 📖. Байт Shift у «в здание» / «атаковать» (+0xc / +6) порт не
 *  передаёт; «подобрать» 0x19 — исполнитель читает флаг за концом сообщения ❓ — assumptions.md. */
export function forcedOff(c: Command, e: { qualifier?: number; lctrl?: boolean; lshift?: boolean }): Command {
  const lctrl = e.lctrl ?? !!((e.qualifier ?? 0) & CTRL_QUALIFIER);
  const lshift = e.lshift ?? !!((e.qualifier ?? 0) & SHIFT_QUALIFIER);
  if (lshift && c.type === 'manMove') c = { ...c, recursion: false };
  if (!lctrl || (c.type !== 'manMove' && c.type !== 'manToBuilding' && c.type !== 'manAttack')) return c;
  return { ...c, flag: false } as Command;
}

/** Событие ввода → новое состояние и действия. */
export function shellInput(s: ShellState, e: InputEvent, lay: ShellLayouts, cursorFrames: number, hit?: ShellHit): { state: ShellState; actions: Action[] } {
  let st: ShellState = { ...s };
  if (e.kind !== 'key' && e.kind !== 'keyup') st.pointer = { x: e.x, y: e.y };
  if (e.kind === 'down') st.mouseDown = true;
  if (e.kind === 'up') st.mouseDown = false;
  const r = buttonsInput(s.buttons, e, regionsOf(s, lay, hit));
  st.buttons = r.state;
  const actions: Action[] = [];
  // окно выхода меню/провинции открыто — модально: только его кнопки (провинция под ним живёт — shellFrame)
  if (windowsOpen(s.windows)) {
    if (s.windows!.settings) { // Game Settings провинции (этап 16, В2): модально — ввод только окну (prov-settings.ts)
      const ph = hit?.panels?.() ?? null;
      if (ph) {
        const w = settingsWindowInput(s.windows!.settings, shifted(e, wideShift(s).cx), r.fired, ph.ctx); // этап 53: окно по центру
        st.windows = { ...s.windows, settings: w.ui };
        actions.push(...w.actions);
      }
      return { state: st, actions };
    }
    const pc0 = st.screen === 'game' ? hit?.province?.() ?? null : null;
    const who = pc0 && st.province !== null ? { tribe: pc0.playerTribe, province: st.province } : null;
    const cp = s.windows!.charPanel, wn = s.windows!;
    let base = wn;
    if (cp && !wn.battleStat && !wn.pause && !wn.menuExit && !wn.confirm && !wn.provExit) { // этап 85: слоты окна Character Info (верхнее окно)
      const ph = hit?.panels?.() ?? null;
      const x = charPanelInput(cp, shifted(e, wideShift(s).cx), ph ? charPanelMan(ph.ctx, cp.man) : null, who); // этап 53: окно по центру
      base = { ...wn, charPanel: x.cp };
      for (const c of x.commands) actions.push({ type: 'command', command: c });
    }
    const w = windowsFired(base, r.fired, who);
    st.windows = w.state;
    actions.push(...w.actions);
    return { state: st, actions };
  }
  // Realm: окна и режим карты (этап 14) — раньше карты и кнопок Realm: открытое окно съедает ввод
  const rpc = st.screen === 'realm' ? hit?.realmPanels?.() ?? null : null;
  if (rpc) {
    const rr = realmPanelsInput(st.realmPanels ?? realmPanelsIdle(), e, r.fired, rpc, s.buttons.focus);
    st.realmPanels = rr.state;
    actions.push(...rr.actions);
    if (rr.actions.some(a => a.type === 'quitGame')) st = goto(st, 'menu', cursorFrames); // Yes окна выхода cVOExit
    const ent = rr.actions.find(a => a.type === 'enterProvince'); // этап 68: строка Message History — вход в свою провинцию
    if (ent && ent.type === 'enterProvince') { st = goto(st, 'game', cursorFrames); st.province = ent.province; }
    if (rr.handled) return { state: st, actions };
  }
  // Realm: правый клик по провинции — вход (сценарий play этапа 0 ✅; cBigMap::vslot2 → FUN_081a9500(…, 1)): только в свою без
  // осад или «под атакой», иначе ничего (этап 30, К6 ✅ эталон: чужие 11 и 22 новой партии); клик по ползунку — шкала
  if (st.screen === 'realm' && e.kind === 'down' && hit) {
    if (e.button === RIGHT) {
      const p = hit.provinceAt(e.x, e.y);
      if (p !== null && (hit.canEnter?.(p) ?? true)) { st = goto(st, 'game', cursorFrames); st.province = p; actions.push({ type: 'enterProvince', province: p }); return { state: st, actions }; }
    } else if (e.button === 0) {
      const g = hit.sliderGrab?.(e.x, e.y) ?? null; // этап 82: только бегунок (cVODragBox), дорожка — ничего
      if (g !== null) st.sliderDrag = g;
    }
  }
  // Realm: бегунок взят (cVODragBox::Process) — движение: значение по месту (точка взятия + Bound + GetXX · Notify), команда при
  // смене (cVOSlider::Notify → cVOTime::Notify на каждое движение); левая отпущена — не взят (этап 82, замечание 51)
  if (st.screen === 'realm' && st.sliderDrag != null && hit?.sliderDragTo) {
    if (e.kind === 'move') {
      const v = hit.sliderDragTo(st.sliderDrag, e.x);
      if (v !== hit.sliderValue?.()) actions.push({ type: 'timeScale', value: v });
    }
    if (e.kind === 'up' && e.button === 0) st.sliderDrag = null;
  }
  if (st.screen === 'realm' && e.kind === 'key' && REALM_SPEED_KEYS[e.code] !== undefined) actions.push({ type: 'speedKey', value: REALM_SPEED_KEYS[e.code] });
  if (st.screen === 'realm' && e.kind === 'key' && e.code === KEY_HELP && (e.qualifier & SHIFT)) actions.push({ type: 'openHelp' }); // этап 96
  const leave = () => {
    // выход: cProvince::vslot2 → FUN_081c0300 → FUN_081c0af0 — Clear наборов SelectedMen всех племён 📖 (этап 24, кусок Е)
    const pc0 = st.prov?.selectedMen.length && st.province !== null ? hit?.province?.() ?? null : null;
    if (pc0 && st.province !== null) actions.push({ type: 'command', command: manSelectOf(pc0.playerTribe, st.province, []) });
    const c = st.prov; // этап 30: камера экрана — в провинцию при выходе (core command.ts leaveProvince.camera)
    const camera = c ? { x: c.view.x, y: c.view.y, view: c.viewId, panel: c.panel } : undefined;
    st = goto(st, 'realm', cursorFrames); st.province = null; st.prov = null; actions.push({ type: 'leaveProvince', camera }); return { state: st, actions };
  };
  // выход из провинции (FUN_081e72f0): чужие есть — окно cVOProvExit, нет — сразу в Realm
  const provExit = () => {
    const x = hit?.provExit?.() ?? null;
    if (!x?.hostiles) return leave();
    st.windows = { provExit: { confirm: null, emulateOff: x.emulateOff } };
    return { state: st, actions };
  };
  // окно построений TeamHandler (этап 32, кусок Б): свой цикл FUN_08180230 — ввод только окну; провинция идёт
  if (st.screen === 'game' && st.prov && st.team) {
    const ph = hit?.panels?.() ?? null;
    if (ph) {
      const t = teamInput(ph.ctx, st.team, e, r.fired);
      for (const c of t.commands) actions.push({ type: 'command', command: c });
      if (t.close) { // FUN_081e71e0 после окна: выделение — лидер окна (допущение — app/teamhandler.ts)
        const slots = teamCloseSelection(ph.ctx.state, ph.ctx.province, t.win, st.prov.selSlots ?? st.prov.selectedMen);
        const sel = slots.filter((x): x is number => x !== null);
        st.prov = { ...st.prov, selectedMen: sel, selSlots: slots, ...tabReset(sel.length > 0), panels: selectionChanged(st.prov.panels ?? panelsIdle(st.prov.panel), null, true) };
        st.team = undefined;
        selSync(s.prov, st.prov, hit?.province?.() ?? null, st.province, actions);
      } else st.team = t.win;
    }
    return { state: st, actions };
  }
  if (st.screen === 'game' && e.kind === 'key' && e.code === KEY_ESCAPE && !st.prov?.panels?.info) return provExit();
  // провинция: камера, вид, выделение — состояние оболочки (province-input.ts); кнопка «выход в Realm» — как Escape
  const pc = st.screen === 'game' && st.prov ? hit?.province?.() ?? null : null;
  if (pc && st.prov) {
    if (r.fired.includes('prov-exit')) return provExit();
    const { dx } = wideShift(st); // этап 53: боковая панель широкого кадра — у правого края
    const ph = hit?.panels?.() ?? null;
    let pn = st.prov.panels ?? panelsIdle(st.prov.panel);
    const info = pn.info;
    for (const id of r.fired) {
      if (id === BATTLE_REGION && !info && st.prov.battle) { // этап 69: cVOProvince::Notify 0xc4 → FUN_081e74d0 — камера к месту боя
        const mv = cycleScroll(st.prov.battle, st.prov.view, camWindow(st.prov), st.prov.viewId !== 0, NEAR, FAR);
        if (mv) st.prov = { ...st.prov, input: { ...(st.prov.input ?? provInputIdle()), mv } };
      }
      if (id === 'prov-mo' && !info) actions.push({ type: 'missionObjectives' }); // этап 12: окно целей (доступность — у приложения)
      if (id === 'prov-form' && !info) st.team = teamOpen(pc.province, st.prov.selectedMen); // cVOProvince::Notify 0xc1 → FUN_081e71e0 (этап 32)
      if (id.startsWith('prov-')) { if (!info) { st.prov = provButton(st.prov, id, pc); pn = topBarFired(pn, id); } }
      else if (ph) { const res = panelFired(pn, ph.ctx, ph.panels, id); pn = res.state; for (const c of res.commands) actions.push({ type: 'command', command: c }); if (res.selection) st.prov = { ...st.prov, selectedMen: res.selection }; if (res.confirm) st.windows = { confirm: res.confirm }; if (res.charPanel !== undefined) st.windows = { ...st.windows, charPanel: charPanelOpen(ph.ctx, res.charPanel, { x: st.pointer.x - wideShift(s).cx, y: st.pointer.y }) }; if (res.mouse) st.prov = { ...st.prov, input: { ...(st.prov.input ?? provInputIdle()), mouse: res.mouse } }; }
    }
    if (!info && ph && r.fired.includes(PROV_SETTINGS_BUTTON)) { st.windows = { ...st.windows, settings: settingsUiOf(ph.ctx.state) }; selSync(s.prov, st.prov, pc, st.province, actions); return { state: { ...st, prov: { ...slideToggle(st.prov, pn.side.open), panels: pn } }, actions }; } // cVOProvince::Notify 0xba (этап 16, В2)
    const covered = (x: number, y: number) => !!ph && panelCovers(pn, ph.panels, x, y, (st.prov?.slide?.off ?? 0) + dx); // этап 24: посреди выезда — на своём месте
    // правая кнопка по карте в mouseState 5 (FUN_081e0510 событие 2, case 5): FUN_081e0460(0x2c) — постройка из руки снята, кнопки
    // build/sator отпущены, панель на место (session.ts, действие placeCancel); дальше — как обычно (приказ выделенным в виде < 2)
    if (!info && e.kind === 'down' && e.button === RIGHT && pn.placing !== null && !pn.choosing && !covered(e.x, e.y) && inMapWindow(e, camWindow(st.prov))) {
      pn = { ...pn, placing: null };
      actions.push({ type: 'placeCancel' });
    }
    // этап 38, строка 19: бегунок прокрутки блока значков каст (cVODragBox::Process) — панель людей открыта и на месте
    if (!info && ph && (e.kind === 'down' || e.kind === 'up' || e.kind === 'move')) pn = menSliderInput(pn, ph.ctx, shifted(e, dx), pn.side.open && !st.prov.slide?.off && sidePanelOf(pn.side, ph.panels)?.id === 'men');
    if (info) { // Province Info — карта и клавиши провинции не работают; ползунки работ наместника (этап 15)
      if (ph && (pn.info || pn.infoDrag)) pn = infoScrollInput(pn, ph.ctx, e); // этап 78, замечание 49: бегунки списков построек и людей
      if (ph && (pn.info || pn.jobDrag)) { const js = jobSliderInput(pn, ph.ctx, e); pn = js.state; for (const c of js.commands) actions.push({ type: 'command', command: c }); }
    }
    else if (e.kind === 'key') {
      const ks = keySelectOf(e.code, e.qualifier); // этап 31, кусок Г1: Alt + клавиша — выбор по касте (FUN_081e1aa0 → «труба» 0xe)
      const gk = groupKeyOf(e.code, e.qualifier); // этап 32: группы (Alt/Ctrl + цифра), Alt + i, Alt + пробел, Ctrl + d
      if (gk && st.province !== null && st.province !== undefined) {
        const base = { tribe: pc.playerTribe, province: st.province };
        const cur = selSlotsOf(st.prov);
        let next: SelSlots | null = null;
        if (gk.kind === 'store') actions.push({ type: 'command', command: { type: 'manSetStore', ...base, set: gk.set, men: selCompact(cur) } });
        else if (gk.kind === 'relayout') for (const c of relayoutCommands(pc.province, pc.playerTribe, st.province, cur)) actions.push({ type: 'command', command: c });
        else if (gk.kind === 'kill') { if (selCompact(cur).length) actions.push({ type: 'command', command: { type: 'menKill', ...base, men: selCompact(cur) } }); }
        else if (gk.kind === 'recall') next = recallSlots(pc.province, pc.playerTribe, gk.set, cur);
        else if (gk.kind === 'pick') next = recallSlots(pc.province, pc.playerTribe, gk.set, []); // этап 34: цифра — Clear + набор (FUN_081e2330)
        else if (gk.kind === 'sameCaste') next = sameCasteSlots(pc.province, pc.playerTribe, cur);
        else if (gk.kind === 'workers' && st.prov.selectedBuilding !== null) next = workersSlots(pc.province, pc.playerTribe, st.prov.selectedBuilding, cur, e.rshift === true);
        else if (gk.kind === 'cycle') { // Ctrl + Tab: FUN_081bffc0 → FUN_081e74d0 — скорость прокрутки мышью к очередному выделенному
          const c = cycleStep(pc.province, pc.playerTribe, cur, st.prov.tabIdx ?? TAB_IDX_NONE);
          const mv = c && cycleScroll(c.cell, st.prov.view, camWindow(st.prov), st.prov.viewId !== 0, NEAR, FAR);
          if (c) st.prov = { ...st.prov, tabIdx: c.idx, ...(mv ? { input: { ...(st.prov.input ?? provInputIdle()), mv } } : {}) };
        }
        else if (gk.kind === 'tab' || gk.kind === 'enter' || gk.kind === 'focus') { // этап 69: Tab (FUN_081bfe80), Return (FUN_081bfd00), f (FUN_081c4790) → FUN_081e74d0
          const idx = st.prov.tabIdx ?? TAB_IDX_NONE;
          const t = gk.kind === 'tab' ? tabStep(pc.province, pc.playerTribe, cur, idx) : null;
          const cell = gk.kind === 'tab' ? t?.cell ?? null : gk.kind === 'enter' ? enterCell(pc.province, pc.playerTribe, cur, idx)
            : focusCell(pc.province, pc.playerTribe, cur, st.prov.selectedBuilding);
          const mv = cell && cycleScroll(cell, st.prov.view, camWindow(st.prov), st.prov.viewId !== 0, NEAR, FAR);
          st.prov = { ...st.prov, ...(t ? { tabIdx: t.idx } : {}), ...(mv ? { input: { ...(st.prov.input ?? provInputIdle()), mv } } : {}) };
        }
        else if (gk.kind === 'spread') { // этап 69: x — FUN_081e2330 case 0x23: «труба» 0x13 (FUN_081c2b90) — выделенные рассыпаются
          if (selCompact(cur).length) actions.push({ type: 'command', command: { type: 'menSpread', ...base, men: selCompact(cur) } });
        }
        else if (gk.kind === 'hold') { // этап 69: h — FUN_081e2330 case 0x13: «труба» 0x16 (FUN_081c3640) всем выделенным, без кнопки (и вместе с ней)
          if (selCompact(cur).length) actions.push({ type: 'command', command: { type: 'menOrder', ...base, men: selCompact(cur), order: 'holdpos', code: MAN_BUTTONS.holdpos.code } });
        }
        if (next) {
          // Add (FUN_081c03f0) — счётчик Tab := −1: цифра (Clear + набор) с людьми, иначе — если кто-то добавлен ❓ (повторный Add
          // уже выделенного у оригинала тоже сбрасывает — порт его не видит)
          const added = selCompact(next).some(i => !selCompact(cur).includes(i)) || (gk.kind === 'pick' && selCompact(next).length > 0);
          st.prov = { ...st.prov, selSlots: next, selectedMen: selCompact(next), ...tabReset(added) };
          pn = selectionChanged(pn, null, true);
        }
      } else if (ks) {
        const r = keySelect(pc.province, pc.playerTribe, ks.set, ks.toggle, selSlotsOf(st.prov));
        const before = selCompact(selSlotsOf(st.prov));
        st.prov = { ...st.prov, selSlots: r.slots, selectedMen: selCompact(r.slots), ...tabReset(selCompact(r.slots).some(i => !before.includes(i))) };
        pn = selectionChanged(pn, null, true); // FUN_081e0460(0x2b)
        if (!r.count) actions.push({ type: 'noManType' });
      } else if (provKeyRoute(e.qualifier) === 'plain') {
        if (e.code === KEY_MISSION_OBJECTIVES && !e.qualifier) actions.push({ type: 'missionObjectives' }); // этап 12
        if (e.code === KEY_SCROLL_TYPE) st.prov = { ...st.prov, input: { ...(st.prov.input ?? provInputIdle()), scrollType: nextScrollType(st.prov.input?.scrollType) } }; // этап 69: F5 — case 0x2a
        if (e.code === KEY_SCREENSHOT) actions.push({ type: 'screenshot', shift: (e.qualifier & SHIFT) !== 0 }); // этап 69: F8 — case 0x2d
        if (e.code === KEY_HELP && (e.qualifier & SHIFT)) actions.push({ type: 'openHelp' }); // этап 96: case 0x26 с Shift
        if (e.code === KEY_PAUSE) st.windows = { ...st.windows, pause: true }; // этап 69: FUN_081e2330 case 0x36 (не сетевая) → FUN_080ff010 — окно паузы
        if (e.code === TEAM_KEY) st.team = teamOpen(pc.province, st.prov.selectedMen); // FUN_081e2330 case 0x1f → FUN_081e71e0 (этап 32)
        st.prov = provKey(st.prov, e.code, e.qualifier, st.pointer, pc); pn = panelKey(pn, e.code);
      } else if (isArrowKey(e.code)) st.prov = provKey(st.prov, e.code, e.qualifier, st.pointer, pc); // стрелки — матрица клавиш, не обработчик
    }
    else if (e.kind === 'keyup') st.prov = provKeyUp(st.prov, e.code);
    else if (e.kind === 'down' && e.button === RIGHT && st.prov.input?.mouse === MOUSE_PATROL && ph && !covered(e.x, e.y) && inMapWindow(e, camWindow(st.prov))) { const c = patrolCommandAt(st.prov, e, { tribe: ph.ctx.tribe, province: ph.ctx.province }); if (c) { actions.push({ type: 'command', command: c, pipe: true }); st.prov = { ...st.prov, input: { ...(st.prov.input ?? provInputIdle()), mouse: 0 } }; } } // mouseState := 0 (LAB_081e107a) // этап 16, В1: patrol
    else if (e.kind === 'down' && e.button === RIGHT && st.prov.viewId !== VIEW_MAP && !covered(e.x, e.y)
      && inMapWindow(e, camWindow(st.prov))) { for (const c of hit?.orders?.(st.prov, e.x, e.y) ?? []) actions.push({ type: 'command', command: forcedOff(c, e), pipe: true }); } // этап 8: приказ; этап 24 (кусок Е): и в дальнем виде (FUN_081e0510 событие 2: вид < 2); этап 33: только в окне карты (FUN_081e76a0 — верхняя и нижняя полосы не карта)
    else if (e.kind === 'down' && e.button === 0 && !s.buttons.focus && !covered(e.x, e.y) && ph && pn.placing !== null && !pn.choosing && (st.prov.input?.mouse ?? 0) === 0 // этап 31, Г2: выбор касты — mouseState 0
      && st.prov.viewId !== VIEW_MAP && inMapWindow(e, camWindow(st.prov))) {
      // постройка «в руке» (mouseState 5): щелчок по карте — на нажатие, в ближнем и дальнем виде (FUN_081e0510, событие 0, case 5:
      // view < 2): место годно (vtable+0x1c = cBuilding::vslot5) — поставить (команда build; из руки её снимает событие
      // buildingPlaced — session.ts), рамка не начинается. Негодно — отказ сразу (cWarningMsg + звук 0xb, действие placeRefused),
      // постройка (и палатка лагеря) остаётся в руке, а щелчок идёт дальше как в mouseState 0 (switchD_081e1290_caseD_0: рамка
      // dragX/dragY, сообщение 0x2b). Этап 24, кусок Г.
      const cell = ghostCell(pn.placing, e, st.prov.view, camWindow(st.prov), st.prov.viewId);
      const code = hit?.placeError?.(pn.placing, cell) ?? 0;
      if (code === 0) { const cmd = placeCommand(pn, ph.ctx, cell); if (cmd) actions.push({ type: 'command', command: cmd }); }
      else { actions.push({ type: 'placeRefused', code }); st.prov = provMouseDown(st.prov, e, e.button, pc); }
    }
    else if (e.kind === 'down' && !s.buttons.focus && !covered(e.x, e.y)) st.prov = provMouseDown(st.prov, e, e.button, pc);
    else if (e.kind === 'up' && e.button === RIGHT && ph && covered(e.x, e.y)) { const sel = panelRightUp(pn, ph.ctx, ph.panels, e.x - dx, e.y); if (sel) st.prov = { ...st.prov, selectedMen: sel }; } // этап 16, В1: только каста
    else if (e.kind === 'up' && !r.fired.length && !covered(e.x, e.y) && pn.placing !== null && !pn.choosing) {
      // этап 40: постройка «в руке» (mouseState 5) — отпускание (FUN_081e0510, событие 1) только снимает начало рамки (LAB_081e1943):
      // ни выделения, ни команд «трубы» (их звука) нет 📖 ✅ build-1 pf 214 (после «нельзя» на pf 212 button1 у эталона нет)
      st.prov = { ...st.prov, input: { ...(st.prov.input ?? provInputIdle()), drag: null } };
    }
    else if (e.kind === 'up' && !r.fired.length && !covered(e.x, e.y)) {
      {
        const before = st.prov;
        const up = provMouseUpHit(st.prov, e, e.button, e.qualifier ?? 0, pc);
        st.prov = up.cam;
        // щелчок по своей постройке — сообщение 0x2a боковой панели при каждом щелчке, и по уже выбранной (FUN_081e0510) 📖
        const mChanged = st.prov.selectedMen !== before.selectedMen;
        pn = selectionChanged(pn, up.bldClick ? st.prov.selectedBuilding : null, mChanged);
      }
    }
    if (ph) for (const c of infoCommands(info, pn.info, ph.ctx)) actions.push({ type: 'command', command: c });
    if (ph) pn = menSliderStep(pn, ph.ctx, st.prov.selectedMen); // этап 16, В1 / этап 40: ползунок блока значков — подключён при каст > 3
    st.prov = { ...slideToggle(st.prov, pn.side.open), panels: pn }; // показать/скрыть — выездом (FUN_080bf160, этап 24)
    selSync(s.prov, st.prov, pc, st.province, actions);
  }
  for (const id of r.fired) {
    if (st.screen === 'menu') {
      if (id === MENU_PROPHECY) { st = goto(st, 'intro', cursorFrames); st.scroll = scrollStart(); actions.push({ type: 'startProphecy' }); }
      else if (id === MENU_EXIT) st.windows = { menuExit: true }; // cConfirmVO «Are you sure…» (cApplication.c:4213)
      else if (id === 'tutorial') actions.push({ type: 'openTutorial' }); // этап 97: view/menu.ts, пункт tutorial
      else if (id === MENU_LOAD) { st = goto(st, 'load', cursorFrames); st.slotsFrom = 'menu'; st.saveName = null; actions.push({ type: 'listSlots' }); }
      else { const a = menuButtonAction(id); if (a) actions.push(a); } // этап 98: Help, Credits, Intro (app/menu-buttons.ts)
    } else if (st.screen === 'intro') {
      if (id === 'ok') { st = goto(st, 'game', cursorFrames); st.province = PROPHECY_START_PROVINCE; actions.push({ type: 'enterProvince', province: PROPHECY_START_PROVINCE }); }
      else if (id === 'back') { st = goto(st, 'menu', cursorFrames); actions.push({ type: 'quitGame' }); }
      else if (id === 'pause') st.scroll = scrollPause(st.scroll);
      else if (id === 'replay') st.scroll = scrollReplay(st.scroll);
    } else if (st.screen === 'realm') {
      if (id === 'pause') actions.push({ type: 'togglePause' });
      else if (id === 'save') { st = goto(st, 'save', cursorFrames); st.slotsFrom = 'realm'; st.saveName = null; actions.push({ type: 'listSlots' }); }
      else if (id === 'exit') { st = goto(st, 'menu', cursorFrames); actions.push({ type: 'quitGame' }); }
      // info, storage, diplomacy, settings — панели (вне куска Б): не открываются
    } else if (st.screen === 'load' || st.screen === 'save') {
      const back = () => goto(st, st.slotsFrom === 'realm' ? 'realm' : 'menu', cursorFrames);
      if (id === 'cancel') st = back();
      else if (id.startsWith('slot')) {
        const i = Number(id.slice(4)); // число: длина префикса «slot»
        if (st.screen === 'save') { st.saveSlot = i; st.saveName = hit?.date ?? ''; st.nameEdit = cursorOf(editRowOf(st.saveName)); } // FUN_0819d6e0: operator=(дата), курсор в 0
        else if (st.slots[i] !== null) { st = goto(st, 'realm', cursorFrames); actions.push({ type: 'loadSlot', slot: i }); }
      } else if (id === 'name-ok' && st.saveSlot !== null && st.saveName !== null) {
        actions.push({ type: 'saveSlot', slot: st.saveSlot, name: st.saveName });
        st = { ...back(), saveName: null, saveSlot: null };
      } else if (id === 'name-cancel') { st.saveName = null; st.saveSlot = null; }
    }
  }
  // строка ввода имени cVOEditRow (этап 14): клавиши (Key 0x51190) и клик левой кнопкой — курсор (SetCursorPos 0x513b0)
  if (st.saveName !== null && st.screen === 'save') {
    const row: EditRow = { text: st.saveName, ...(st.nameEdit ?? cursorOf(editRowOf(st.saveName))) };
    let nr = row;
    if (e.kind === 'key' && !r.fired.length) nr = editRowKey(row, e.code, (e.qualifier & 1) !== 0).row; // Return — кнопка name-ok (горячая клавиша)
    else if (e.kind === 'down' && e.button === 0 && hit?.res && inside(lay.saveLoad.nameRow, e.x, e.y))
      nr = editRowClick(row, hit.res.font(EDIT_FONT), e.x - lay.saveLoad.nameRow.x, lay.saveLoad.nameRow.w);
    if (nr !== row) { st.saveName = nr.text; st.nameEdit = cursorOf(nr); }
  }
  return { state: st, actions };
}
const cursorOf = (r: EditRow): Omit<EditRow, 'text'> => ({ pos: r.pos, first: r.first, insert: r.insert });

/** Команда ядра «выделение» (этап 27: combat/orders.ts manSelect — флаг 0x80 у выделенных; охрана колдуна 0x80a4a38). */
export const manSelectOf = (tribe: number, province: number, men: readonly number[]): Command => ({ type: 'manSelect', tribe, province, men: [...men] });

/** Этап 24, кусок Е (критерий 11): выделение сменилось (щелчок, рамка ближнего/дальнего вида, снятие, панели) — команда
 *  manSelect: оригинал меняет набор SelectedMen прямо в обработке ввода (cProvince «труба» 8/0xa/0xb/0xd/0xf, 0x81de7c1…),
 *  а симуляция читает флаг 0x80 (колдун, выделенный один, охраной цель сам не ищет — 0x80a4a38 ✅ этап 27). */
function selSync(before: ProvCam | null, after: ProvCam | null, pc: { playerTribe: number } | null, province: number | null, actions: Action[]): void {
  if (!before || !after || !pc || province === null) return;
  const a = before.selectedMen, b = after.selectedMen;
  if (a === b || (a.length === b.length && a.every((x, i) => x === b[i]))) return;
  actions.push({ type: 'command', command: manSelectOf(pc.playerTribe, province, b), pipe: true, was: a }); // этап 50 (п. 12): выделение — трубой (8/0xa/0xb/0xd/0xf…)
}

const DOING_GHOST = 10; // число: cMan +0x11c = 10 — призрак (cVOCharPanel::Process 0x80cb050 закрывает окно)
/** Этап 85: человек окна Character Info есть в провинции и не призрак (иначе окно закрывается само). */
export function charPanelAlive(p: Province, man: number): boolean {
  const m = p.men.flatMap(menOf).find(x => x.index === man);
  return !!m && m.doing !== DOING_GHOST;
}

/** Кадр провинции: выделенный умер (или пропал из списков провинции) — его ячейка набора пустеет (FUN_081c0570 из смерти человека; флаг 0x80
 *  снимает симуляция сама — combat/fight.ts), команды нет. */
export function selPruneFrame(c: ProvCam, alive: (index: number) => boolean): ProvCam {
  if (!c.selectedMen.length || c.selectedMen.every(alive)) return c;
  const slots = selPrune(selSlotsOf(c), alive);
  return { ...c, selSlots: slots, selectedMen: selCompact(slots) };
}
const inside = (r: { x: number; y: number; w: number; h: number }, x: number, y: number) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

/** Правка имени клавишей с курсором в конце (cVOEditRow::Key, Raw2Char — view/panels/windows/editrow.ts). */
export function editName(name: string, code: number, qualifier: number): string {
  return editRowKey({ text: name, pos: name.length, first: 0, insert: true }, code, (qualifier & 1) !== 0).row.text;
}

const inMapWindow = (p: { x: number; y: number }, w: { x: number; y: number; w: number; h: number }) => p.x >= w.x && p.y >= w.y && p.x < w.x + w.w && p.y < w.y + w.h;
/** Клетка постройки «в руке» под точкой экрана — FUN_081dcb50 (событие 1 карты, mouseState 5) 📖: точка мира вида минус
 *  половина высоты следа (FUN_081b0a10 / FUN_081b0b00: ((+0xa0 + +0xa4)·cellH) >> 1), разбор полуклеток сетки вида (ближний —
 *  cellW1/H1, дальний — cellW2/H2) с диагоналями ромба. Щелчок ставит постройку в эту клетку (событие 0, case 5). */
export function ghostCell(type: number, p: { x: number; y: number }, view: { x: number; y: number }, win: { x: number; y: number; w: number; h: number }, viewId: number): { x: number; y: number } {
  // ближний вид — курсор со сдвигом на полвысоты рамки (placeCellUnder, этап 26 ✅ W0); дальний — как FUN_081dcb50
  const f = FOOTPRINTS[type];
  if (viewId !== VIEW_FAR) return placeCellUnder(p, view, win, f?.w ?? 0, f?.h ?? 0);
  const cw = FAR.cw, ch = FAR.ch, hw = cw >> 1, hh = ch >> 1;
  const h = f ? ((f.w + f.h) * ch) >> 1 : 0;
  const ux = p.x - win.x + view.x, uy = p.y - win.y + view.y - (h >> 1);
  const q = Math.floor(ux / hw), rx = ux - q * hw, r = Math.floor(uy / hh), ry = uy - r * hh;
  let x = q >> 1, y = r;
  if ((q & 1) === 0) {
    if ((r & 1) === 0) { if (rx * ch < ry * cw) y++; }
    else if ((hw - rx) * ch < cw * ry) y++;
  } else if ((r & 1) === 0) { if ((hw - rx) * ch < cw * ry) { x++; y++; } }
  else if (rx * ch < ry * cw) y++;
  else x++;
  return { x, y };
}

/** Кадр экрана: курсор (cSprClick::Process), свиток заставки (cScrollTextVO::vslot2). */
export function shellFrame(s: ShellState, dtUs: number, lay: ShellLayouts, cursorFrames: number, scrollPeriodUs: number, hit?: ShellHit): ShellState {
  const st = { ...s, cursor: cursorProcess(s.cursor, s.mouseDown, cursorFrames), buttons: buttonsFrame(s.buttons, s.pointer.x, s.pointer.y, regionsOf(s, lay, hit)) };
  if (s.screen === 'intro') st.scroll = scrollTick(s.scroll, dtUs, scrollPeriodUs, lay.intro.scrollEnd);
  // строка ввода имени: Paint на кадр — прокрутка (first) и шаг яркости курсора (ShowCursor, общий счётчик libmvos)
  if (s.screen === 'save' && s.saveName !== null) {
    st.editPulse = pulseNext(s.editPulse ?? 0);
    if (hit?.res) {
      const row: EditRow = { text: s.saveName, ...(s.nameEdit ?? cursorOf(editRowOf(s.saveName))) };
      st.nameEdit = { ...cursorOf(row), first: editRowLayout(row, hit.res.font(EDIT_FONT), lay.saveLoad.nameRow.w).first };
    }
  }
  // провинция: кадр прокрутки — не здесь, а в кадр провинции ядра (shellProvinceFrame: тот же такт, что сдвиг людей)
  const pc = s.screen === 'game' && s.prov ? hit?.province?.() ?? null : null;
  if (pc && s.prov) provPointerFrame(st, s, cursorFrames, hit);
  // таймер cIntuition (0x21 мс) — Process текущего указателя: patrol / spellcast идут кадрами (этап 16, В1)
  if (pc && s.prov) st.ptrAnim = pointerAnimTick(s.ptrAnim ?? pointerAnimIdle(), st.provPointer ?? 'move', dtUs);
  return st; // этап 83: разгон поля JewelBox (realmPanelsFrame) — по часам кадров окна, в shellBoxFrame
}

/** Этап 38, М2 (строка 20): кадр экрана ящиков cVOValueBox — разгон зажатой стрелки (cVOValueBox::vslot2 0x8080740 на 0x40;
 *  input/repeat.ts valueBoxFrame). Окна ящиков (Storage Limit, Tharm1, Province Info: Trash, обучение) у оригинала — циклы без
 *  ограничителя кадра (Realm FUN_081a67a0, Province Info) 📖, у порта — часы кадров окна ❓ (до этапа 83 — кадр браузера)
 *  (stages/38-feedback-8/out/assumptions.md). Шаг — тот же путь, что щелчок кнопки, с шагом n: Storage — значение окна,
 *  Trash — окна, обучение — команда train, Tharm1 — команда caravanCargo. Зовёт приложение сразу после shellFrame.
 *  Этап 83 (замечание 53, stages/83-feedback-20/out/research-53.md): кадров за вызов — `frames` по часам кадров окна
 *  (web-mode.ts REPEAT_CLOCK, фиксированный период), а не один на кадр браузера: темп не зависит от частоты монитора и нагрузки. */
export function shellBoxFrame(s: ShellState, lay: ShellLayouts, hit?: ShellHit, frames = 1): { state: ShellState; actions: Action[] } {
  const r = buttonsBoxFrame(s.buttons, regionsOf(s, lay, hit), frames);
  let st: ShellState = r.state === s.buttons ? s : { ...s, buttons: r.state };
  // М3 (поле суммы JewelBox, cViewedSlider::Process; до этапа 83 — в shellFrame раз в кадр оболочки): те же часы кадров окна
  if (st.screen === 'realm' && st.realmPanels) {
    const rc = hit?.realmPanels?.(), down = pressedOf(st.buttons);
    let rp = st.realmPanels;
    for (let k = 0; k < frames; k++) rp = realmPanelsFrame(rp, down, rc);
    if (rp !== st.realmPanels) st = { ...st, realmPanels: rp };
  }
  const actions: Action[] = [];
  if (r.id === null || !r.step) return { state: st, actions };
  if (st.screen === 'realm' && st.realmPanels) {
    const rc = hit?.realmPanels?.() ?? null;
    if (rc) { const rr = realmPanelsRepeat(st.realmPanels, r.id, r.step, rc); st.realmPanels = rr.state; actions.push(...rr.actions); }
  } else if (st.screen === 'game' && st.prov?.panels) {
    const ph = hit?.panels?.() ?? null;
    if (ph) {
      const res = panelFired(st.prov.panels, ph.ctx, ph.panels, r.id, r.step);
      st.prov = { ...st.prov, panels: res.state };
      for (const c of res.commands) actions.push({ type: 'command', command: c });
    }
  }
  return { state: st, actions };
}

/** Этап 38, М1 (строка 20): кадр провинции (0x40 цикла cProvince::Do) — повтор зажатых кнопок cVOAButton боковой панели с
 *  SetRepeatMode («+/−» каст cVOBldMIB, «выгнать» cVOBldMen, «−» касты cVOManIcon; input/repeat.ts abuttonFrame). Сообщение
 *  повтора — тот же путь, что щелчок (panelFired: assignMen / manLeave / снять одного из выделения). Зовёт приложение в тот
 *  такт, где кадр провинции (как shellProvinceFrame). */
export function shellRepeatFrame(s: ShellState, lay: ShellLayouts, hit?: ShellHit): { state: ShellState; actions: Action[] } {
  const r = buttonsRepeatFrame(s.buttons, regionsOf(s, lay, hit));
  const st: ShellState = r.state === s.buttons ? s : { ...s, buttons: r.state };
  const actions: Action[] = [];
  const ph = r.fired.length && st.screen === 'game' && st.prov ? hit?.panels?.() ?? null : null;
  if (!ph || !st.prov) return { state: st, actions };
  let pn = st.prov.panels ?? panelsIdle(st.prov.panel);
  for (const id of r.fired) {
    const res = panelFired(pn, ph.ctx, ph.panels, id);
    pn = res.state;
    for (const c of res.commands) actions.push({ type: 'command', command: c });
    if (res.selection) st.prov = { ...st.prov, selectedMen: res.selection };
  }
  pn = menSliderStep(pn, ph.ctx, st.prov.selectedMen); // ползунок блока значков — как после щелчка (shellInput)
  st.prov = { ...st.prov, panels: pn };
  selSync(s.prov, st.prov, hit?.province?.() ?? null, st.province, actions);
  return { state: st, actions };
}

/** Указатель провинции (FUN_081e76e0; окно поверх — move, FUN_081e72f0): смена — SetPointer → Init анимации нажатия.
 *  Правит st на месте; s — состояние до кадра (прежний указатель, кнопка мыши). */
function provPointerFrame(st: ShellState, s: ShellState, cursorFrames: number, hit?: ShellHit): void {
  if (!hit?.provPointer) return;
  const k = windowsOpen(s.windows) ? 'move' : hit.provPointer(st);
  if (k && k !== (st.provPointer ?? 'move')) { st.provPointer = k; st.cursor = cursorInit(s.mouseDown, cursorFrames); }
}

/** Кадр провинции (сообщение 0x40 кадра cProvince::Do, FUN_081e76e0): прокрутка камеры и указатель под ней. Зовёт
 *  приложение в тот такт, где ядро сделало кадр провинции (provinceFrameDue) — камера и люди сдвигаются вместе, своего
 *  накопителя у оболочки нет (этап 18). */
/** Кадр выезда боковой панели (этап 24, кусок Д: сообщение 0x40 — cVOSidePanel::vslot2 0x080fd1e0 и cVOProvinceMap::vslot2
 *  0x080bfff0) — до кадра прокрутки (окно карты зовёт её после шага). Окно Settings модально — 0x40 до панели не доходит. */
export function shellSlideFrame(s: ShellState): { state: ShellState; sound: SlideSound[] } {
  if (s.screen !== 'game' || !s.prov?.slide || s.windows?.settings) return { state: s, sound: [] };
  const r = slideFrame(s.prov);
  return { state: { ...s, prov: r.cam }, sound: r.sound };
}

export function shellProvinceFrame(s: ShellState, cursorFrames: number, hit?: ShellHit, smooth = false): ShellState {
  const pc = s.screen === 'game' && s.prov ? hit?.province?.() ?? null : null;
  // окно Settings модально (+0x6e): кадр 0x40 до карты не доходит (cVObject::ProcessTree) — прокрутки у края нет ✅ v2-modal
  if (!pc || !s.prov || s.windows?.settings || s.team) return s; // этап 32: окно построений — экран провинции не обрабатывается (своя ActivateScreen)
  // этап 85: окно Character Info модально (+0x6e = 1) — 0x40 до карты не доходит (прокрутки нет, как под Settings); игра идёт, окно
  // закрывается само, если человек стал призраком (doing 10) или пропал (cVOCharPanel::Process 0x80cb050)
  const cp = s.windows?.charPanel;
  // этап 52: веб-режим (smooth) — камеру ведёт shellCameraFrame каждый такт, здесь прокрутки нет
  const st = { ...s, prov: smooth || cp ? s.prov : provScrollFrame(s.prov, s.pointer, pc) };
  if (cp && !charPanelAlive(pc.province, cp.man)) st.windows = { ...st.windows, charPanel: null };
  if (st.prov.selectedMen.length) { // этап 24, кусок Е: умершие — из набора выделенных (дыры tPtrSet)
    const live = new Map(pc.province.men.flatMap(menOf).map(m => [m.index, m])); // в постройке — остаётся (снимает только смерть ❓)
    // этап 32: GROUP (0x29 FUN_081c4f40) — вступивший в отряд снимается с выделения (FUN_081c0570) ✅ team/group; у порта —
    // по состоянию: выделенный подчинённый при выделенном командире (Add такого не даёт — так бывает только после GROUP)
    const lead = new Map<number, number>();
    for (const g of pc.province.men[pc.playerTribe]?.groups ?? []) for (const m of g.members) lead.set(m.index, g.leader.index);
    const sel = new Set(st.prov.selectedMen);
    st.prov = selPruneFrame(st.prov, i => { const m = live.get(i); const l = lead.get(i); return !!m && m.tribe === pc.playerTribe && selAlive(m) && !(l !== undefined && sel.has(l)); });
  }
  provPointerFrame(st, s, cursorFrames, hit);
  return st;
}

/** Этап 52: кадр плавной камеры (веб-режим, web-mode.ts) — каждый такт приложения (dt кадра браузера), там же, где шёл бы
 *  кадр провинции (shellProvinceFrame): окно Settings и окно построений его глушат, как классическую прокрутку. */
export function shellCameraFrame(s: ShellState, dtUs: number, hit?: ShellHit): ShellState {
  const pc = s.screen === 'game' && s.prov ? hit?.province?.() ?? null : null;
  if (!pc || !s.prov || s.windows?.settings || s.windows?.charPanel || s.team) return s; // этап 85: под окном Character Info — тоже
  return { ...s, prov: provSmoothFrame(s.prov, s.pointer, dtUs, pc) };
}

/** Что рисует вид. */
export function shellView(s: ShellState, date: string, realm: RealmView | null = null, province: ShellView['province'] = null): ShellView {
  const pressed = pressedOf(s.buttons);
  return {
    screen: s.screen, pointer: s.pointer, cursor: s.cursor, pressed, scroll: s.scroll,
    game: s.screen === 'game' ? { province: s.province, date } : null,
    realm: s.screen === 'realm' && realm ? { ...realm, pressed, focus: realmBarFocus(s.realmPanels, s.buttons.focus) } : null,
    saveLoad: s.screen === 'load' || s.screen === 'save' ? { mode: s.screen, slots: s.slots, pressed, name: s.saveName } : null,
    province: s.screen === 'game' ? province : null,
  };
}
