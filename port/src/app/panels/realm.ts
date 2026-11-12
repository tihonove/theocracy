// Ввод панелей Realm (этап 14, кусок Б): кнопки верхней полосы и горячие клавиши → окна Settings, Storage Limit,
// Diplomacy, Province Info (режим выбора провинции); кнопки окон → состояние окна и команды ядра. Чистый код.
// Источники — view/panels/realm/*.ts и stages/14-panels/src/notes/realm-*.md.
//
//   Settings (3.raw, o):  открыть — timeLock; OK / o / Escape / Return — записать настройки (действие settings) и timeUnlock.
//   Storage (4.raw, p):   режим карты 1 (курсор data/8/priceinf.raw) → левый клик по СВОЕЙ провинции → окно, timeLock;
//                         Ok / p / Escape / Return — команда setStoreLimit и timeUnlock; Cancel недостижим (за краем окна ❓).
//   Info (5.raw, i):      режим карты 2 (курсор data/8/provinf.raw) → левый клик по провинции: timeLock (и по чужой — 📖);
//                         своя — Province Info (тот же построитель FUN_0807b7e0, что в провинции) и openProvinceInfo;
//                         OK / Enter / Escape / i — closeProvinceInfo; timeUnlock нет (📖 — Realm остаётся запертым).
//                         Limit — Storage Limit поверх Info.
//   Diplomacy (1.raw, d): открыть — timeLock (отпирания в коде нет 📖); Close / d — закрыть.
//   Правый клик в режиме карты — режим 0; любой левый клик по карте — режим 0 (cBigMap::vslot2 0x81a96f0).
// Пока открыто окно, работают только его кнопки и клавиши (❓ в оригинале Settings и Storage не модальны —
// stages/14-panels/out/parts/assumptions-realm.md).

import type { Command, GameSettings, GameState } from '../../core/index.ts';
import type { InputEvent, Region } from '../../input/index.ts';
import type { Frame, Resources } from '../../view/index.ts';
import { blit, mapOrigin, UNIT_SPRITE } from '../../view/index.ts';
import {
  answerKey, dialogCommand, dialogPanel, diplomacyPressed, relationTo, DIP_HOTKEY, diplomacyClick, diplomacyFiles, diplomacyPanel, diplomacyUiOf, INFO_HOTKEY, INFO_PANEL, infoFiles,
  KEY_ESCAPE, KEY_RETURN, paintPanel, panelAction, panelFiles, panelRegions, panelUiIdle, SETTINGS_HOTKEY, settingsClick, settingsCommit,
  settingsDragValue, settingsKnobAt, settingsPanel, settingsPressed, settingsSlide, settingsUiOf, STORAGE_HOTKEY, storageClick, storageCommand,
  storageFiles, storageHoldStart, storageHoldTick, storagePanel, storageUiOf, STUB_VALUES, treasury, jewelTick,
  tradeClick, tradeFiles, tradePanel, tradePressed, tradeUiOf, type TradeUi,
  type DiplomacyUi, type Panel, type PanelCtx, type PanelValues, type SettingsUi, type StorageUi,
} from '../../view/panels/index.ts';
import { exitFiles, realmExitPanel } from '../../view/panels/windows/index.ts';

/** Режим карты cBigMap +0x70 (FUN_081a7ec0): 0 eUSelect, 1 ePricePanel (Storage), 2 eProvInfo. */
export type MapMode = 0 | 1 | 2; // число: режимы FUN_081a7e70
export const MODE_STORAGE = 1, MODE_INFO = 2; // число: то же
/** Курсор режима — таблица 0x84c9d90: [1] data/8/priceinf.raw, [2] data/8/provinf.raw (cSprBitmap, привязка (0, 0)) ✅ кадры. */
export const MODE_POINTER: Readonly<Record<number, string>> = { 1: 'data/8/priceinf.raw', 2: 'data/8/provinf.raw' }; // число: индексы таблицы

/** Состояние панелей Realm в оболочке (сериализуемое; в .tsg не попадает). */
export interface RealmPanelsState {
  mode: MapMode;
  settings: SettingsUi | null;
  diplomacy: DiplomacyUi | null;
  /** Province Info: показанная провинция. */
  info: number | null;
  storage: StorageUi | null;
  /** Фокус, застывший под окном (окно сверху забирает ввод — кнопка под ним остаётся в фокусе и подсвечена ✅ кадры
   *  settings, dip-sure): id окна ('realm' — верхняя полоса) → кнопка в фокусе в момент, когда поверх открылось окно. */
  frozen?: Record<string, string | null>;
  /** Выделенный свой отряд Realm (индекс в realm.realmUnits; cRealmUnit +0x4d, набор DAT_085becd8 — один отряд ❓). */
  unit?: number | null;
  /** Transportation Panel открыта: отряд (индекс) — FUN_08196c70(pos, unit, 0). */
  trade?: TradeUi | null;
  /** Окно выхода cVOExit открыто (кнопка Exit / Escape; этап 14, кусок В). */
  exit?: boolean;
}
export const realmPanelsIdle = (): RealmPanelsState => ({ mode: 0, settings: null, diplomacy: null, info: null, storage: null });
export const realmPanelOpen = (r: RealmPanelsState): boolean => !!(r.settings || r.diplomacy || r.info !== null || r.storage || r.trade || r.exit);

/** Что панелям нужно от приложения: состояние партии (только чтение), ресурсы, провинция под точкой карты. */
export interface RealmPanelCtx {
  state: GameState;
  res: Resources;
  tribe: number;
  values?: PanelValues;
  /** Параметры selap.txt, нужные окнам (торговля: CORNSTRENGTH, MEATSTRENGTH — дни корма); нет — 1 ❓ (лаборатория). */
  params?: { CORNSTRENGTH: number; MEATSTRENGTH: number };
  /** Провинция под точкой (null — вне карты или не провинция). */
  provinceAt(x: number, y: number): number | null;
  /** Точка — на карте (cBigMap: между верхней и нижней полосами). */
  onMap(x: number, y: number): boolean;
}

export interface RealmPanelsResult { state: RealmPanelsState; actions: RealmAction[]; handled: boolean }
/** Что делает приложение: команда ядра (в такт) или запись настроек (Settings — не правила игры: .gamesettings, Д-20). */
export type RealmAction = { type: 'command'; command: Command } | { type: 'settings'; settings: GameSettings; write: boolean }
  /** Yes окна выхода: флаг «игра идёт» = 0 (bigmap+0x4f4) → главное меню — действие оболочки, не команда правил. */
  | { type: 'quitGame' };

const cmd = (command: Command): RealmAction => ({ type: 'command', command });
const LOCK = cmd({ type: 'timeLock' }), UNLOCK = cmd({ type: 'timeUnlock' });

/** Контекст вида панели (PanelCtx): провинция окна, нажатая кнопка. */
export function realmPanelCtx(c: RealmPanelCtx, province: number, down: string | null, pressed: string[] = []): PanelCtx {
  return { state: c.state, province, tribe: c.tribe, res: c.res, values: c.values ?? STUB_VALUES, ui: { ...panelUiIdle(), down, pressed } };
}

/** Окна в порядке отрисовки (последнее — верхнее, ему идёт ввод): Info, Storage, Settings, Diplomacy, диалог Diplomacy. */
export function realmPanelStack(r: RealmPanelsState): { panel: Panel; province: number; pressed: string[] }[] {
  const out: { panel: Panel; province: number; pressed: string[] }[] = [];
  if (r.info !== null) out.push({ panel: INFO_PANEL, province: r.info, pressed: [] });
  if (r.storage) out.push({ panel: storagePanel(r.storage), province: r.storage.province, pressed: [] });
  if (r.settings) out.push({ panel: settingsPanel(r.settings), province: 0, pressed: settingsPressed(r.settings) });
  if (r.diplomacy) {
    out.push({ panel: diplomacyPanel(r.diplomacy), province: 0, pressed: diplomacyPressed(r.diplomacy) });
    const d = dialogPanel(r.diplomacy);
    if (d) out.push({ panel: d, province: 0, pressed: [] });
  }
  if (r.trade) out.push({ panel: tradePanel(r.trade), province: 0, pressed: tradePressed(r.trade) });
  if (r.exit) out.push({ panel: realmExitPanel(), province: 0, pressed: [] });
  return out;
}

/** Кнопки для ввода: только верхнего окна (null — окон нет: работают кнопки Realm). */
export function realmPanelRegions(r: RealmPanelsState, c: RealmPanelCtx): Region[] | null {
  const top = realmPanelStack(r).at(-1);
  if (!top) return null;
  return panelRegions(top.panel, realmPanelCtx(c, top.province, null, top.pressed));
}

/** Нарисовать окна поверх Realm: верхнему — живой фокус, нижним — застывший. */
export function paintRealmPanels(f: Frame, r: RealmPanelsState, c: RealmPanelCtx, down: string | null, focus: string | null = null): void {
  const st = realmPanelStack(r);
  st.forEach((p, i) => {
    const pc = realmPanelCtx(c, p.province, down, p.pressed);
    paintPanel(f, p.panel, { ...pc, ui: { ...pc.ui, focus: i === st.length - 1 ? focus : r.frozen?.[p.panel.id] ?? null } });
  });
}
/** Фокус кнопок верхней полосы Realm: окно открыто — застывший при открытии, иначе живой. */
export const realmBarFocus = (r: RealmPanelsState | undefined, focus: string | null): string | null =>
  r && realmPanelOpen(r) ? r.frozen?.realm ?? null : focus;

/** Окно открылось поверх: запомнить фокус под ним. */
function freeze(before: RealmPanelsState, after: RealmPanelsState, focus: string | null): RealmPanelsState {
  const a = realmPanelStack(before), b = realmPanelStack(after);
  const ids = new Set(b.map(x => x.panel.id));
  const frozen: Record<string, string | null> = Object.fromEntries(Object.entries(before.frozen ?? {}).filter(([k]) => k === 'realm' ? b.length > 0 : ids.has(k)));
  if (b.length > a.length) frozen[a.at(-1)?.panel.id ?? 'realm'] = focus;
  return { ...after, frozen };
}

/** Курсор режима карты (null — обычный move.spn): привязка (0, 0). */
export function paintModePointer(f: Frame, res: Resources, r: RealmPanelsState, x: number, y: number): boolean {
  const img = !realmPanelOpen(r) ? MODE_POINTER[r.mode] : undefined;
  if (!img) return false;
  const i = res.image(img);
  blit(f, i, x, y, i.pal, 'key');
  return true;
}

/** Все файлы панелей Realm (предзагрузка при старте). */
export function realmPanelFiles(): string[] {
  return [...new Set([...exitFiles(), ...storageFiles(), ...diplomacyFiles(), ...tradeFiles(), ...infoFiles(), ...Object.values(MODE_POINTER),
    'data/realm/panel/options.raw', 'data/realm/trade/csik.raw', 'data/panel/opt/gomboc.raw', 'data/realm/panel/gombpi.raw',
    'data/realm/panel/gomb6b.raw', 'data/realm/panel/gomb6k.raw'])];
}
/** Файлы конкретного окна по состоянию (проверка полноты realmPanelFiles в тестах). */
export const realmStackFiles = (r: RealmPanelsState, c: RealmPanelCtx): string[] =>
  realmPanelStack(r).flatMap(p => panelFiles(p.panel, realmPanelCtx(c, p.province, null, p.pressed)));

// ---------------------------------------------------------------- открытие окон кнопками верхней полосы
/** Кнопка верхней полосы Realm (id из REALM_BUTTONS) — окна и режимы; остальные кнопки — не наши (handled = false). */
export function realmTopButton(r: RealmPanelsState, id: string, c: RealmPanelCtx): RealmPanelsState | RealmPanelsResult {
  switch (id) {
    case 'settings': // cRealmMenu::Notify case 0xb: режим 0, окно, timeLock
      return { state: { ...r, mode: 0, settings: settingsUiOf(c.state) }, actions: [LOCK], handled: true };
    case 'diplomacy': // FUN_08162220: окно, timeLock (без пары)
      return { state: { ...r, mode: 0, diplomacy: diplomacyUiOf(c.state, c.tribe) }, actions: [LOCK], handled: true };
    case 'storage': return { state: { ...r, mode: MODE_STORAGE }, actions: [], handled: true }; // cBigMap::Notify 0xa5b4
    case 'info': return { state: { ...r, mode: MODE_INFO }, actions: [], handled: true }; // cBigMap::Notify 0xa43a
    case 'exit': // cRealmMenu::Notify 0x458: FUN_081a7ec0(bigmap, 0) — режим 0; cVOExit — timeLock (конструктор)
      return { state: { ...r, mode: 0, exit: true }, actions: [LOCK], handled: true };
  }
  return r;
}
const HOTKEY_BUTTON: Readonly<Record<number, string>> = { [SETTINGS_HOTKEY]: 'settings', [DIP_HOTKEY]: 'diplomacy', [STORAGE_HOTKEY]: 'storage', [INFO_HOTKEY]: 'info' };

/** Свой отряд под точкой (cBigMap 0x1143…): точка отряда (+0x52, +0x56) = поля 10, 11 записи + начало карты; попадание —
 *  x ∈ [x − 10, x − 10 + w + 10), y ∈ [y − 20, y − 20 + h + 12), w × h — кадр спрайта отряда (nepeseg.spn) 📖; племя (+0x20,
 *  поле 4) = игрок. Последний в списке — сверху ❓. */
export function unitAt(c: RealmPanelCtx, x: number, y: number): number | null {
  const o = mapOrigin(c.res), fr = c.res.sprite(UNIT_SPRITE).sprite.frames[0];
  const w = fr?.width ?? 0, h = fr?.height ?? 0;
  const us = c.state.save.game.realm.realmUnits.items;
  for (let i = us.length - 1; i >= 0; i--) {
    const f = us[i].fields;
    if (f[UNIT_F.tribe] !== c.tribe) continue;
    const ux = o.x + f[UNIT_F.x], uy = o.y + f[UNIT_F.y];
    if (x >= ux - HIT.x && x < ux - HIT.x + w + HIT.x && y >= uy - HIT.y && y < uy - HIT.y + h + HIT.h) return i;
  }
  return null;
}
const NO_PARAMS = { CORNSTRENGTH: 1, MEATSTRENGTH: 1 }; // ❓ лаборатория без параметров
const UNIT_F = { tribe: 4, x: 10, y: 11 }; // число: номера полей записи cRealmUnit (view/realm/realm.ts: UNIT_TRIBE, UNIT_X, UNIT_Y)
const HIT = { x: 10, y: 20, h: 12 }; // число: прямоугольник попадания по отряду (cBigMap, notes/realm-trade.md)

/** Левый клик по своему отряду (окон нет, режим 0): первый — выделить, по выделенному — Transportation Panel (timeLock). */
function unitClick(r: RealmPanelsState, i: number, c: RealmPanelCtx): RealmPanelsResult {
  if (r.unit === i) return { state: { ...r, trade: tradeUiOf(c.state, i, c.params ?? NO_PARAMS) }, actions: [LOCK], handled: true };
  return { state: { ...r, unit: i }, actions: [], handled: true };
}

/** Клик по карте в режиме 1/2 (cBigMap::vslot2, FUN_081a9500). */
function mapClick(r: RealmPanelsState, e: InputEvent & { kind: 'down' }, c: RealmPanelCtx): RealmPanelsResult {
  if (e.button !== 0) return { state: { ...r, mode: 0 }, actions: [], handled: true }; // правая — отмена режима
  const p = c.provinceAt(e.x, e.y), mode = r.mode;
  const s = { ...r, mode: 0 as MapMode };
  if (p === null) return { state: s, actions: [], handled: true };
  const own = c.state.save.game.realm.provinces.items[p]?.owner === c.tribe;
  if (mode === MODE_STORAGE) {
    if (!own) return { state: s, actions: [], handled: true }; // чужая — ничего (FUN_081a9500, режим 1)
    return { state: { ...s, storage: storageUiOf(c.state, p) }, actions: [LOCK], handled: true };
  }
  // режим 2: построитель FUN_0807b7e0 — timeLock до проверки владельца; чужая — «No information…» в полосу (❓ не рисуем)
  if (!own) return { state: s, actions: [LOCK], handled: true };
  return { state: { ...s, info: p }, actions: [LOCK, cmd({ type: 'openProvinceInfo', tribe: c.tribe, province: p })], handled: true };
}

// ---------------------------------------------------------------- ввод
/**
 * Событие ввода в Realm (fired — сработавшие кнопки текущих регионов). handled — событие съедено панелями (Realm его не видит).
 * Нажатая кнопка мыши (down) для перетаскивания бегунка и автоповтора — из события.
 */
export function realmPanelsInput(r: RealmPanelsState, e: InputEvent, fired: readonly string[], c: RealmPanelCtx, focus: string | null = null): RealmPanelsResult {
  const res = panelsInput(r, e, fired, c);
  return { ...res, state: freeze(r, res.state, focus) };
}

function panelsInput(r: RealmPanelsState, e: InputEvent, fired: readonly string[], c: RealmPanelCtx): RealmPanelsResult {
  const top = realmPanelStack(r).at(-1);
  if (!top) {
    // окон нет: кнопки верхней полосы / горячие клавиши (fired — id кнопок Realm), режим карты
    for (const id of fired) {
      const o = realmTopButton(r, id, c);
      if ('handled' in o) return o;
    }
    if (r.mode !== 0 && e.kind === 'down' && c.onMap(e.x, e.y)) return mapClick(r, e, c);
    if (e.kind === 'down' && c.onMap(e.x, e.y)) {
      const u = e.button === 0 ? unitAt(c, e.x, e.y) : null;
      if (u !== null) return unitClick(r, u, c);
      // клик мимо отряда при выделенном: в оригинале — Caravan Command Panel по провинции (FUN_081ab710) ❓ не сделано; снять выделение
      if (r.unit != null) return { state: { ...r, unit: null }, actions: [], handled: e.button === 0 };
    }
    return { state: r, actions: [], handled: false };
  }
  const actions: RealmAction[] = [];
  let s = r;
  const pc = realmPanelCtx(c, top.province, null, top.pressed);
  for (const id of fired) {
    const a = panelAction(top.panel, pc, id);
    if (!a) continue;
    if (a.command) actions.push(cmd(a.command));
    s = firedUi(s, a.ui, id, c, actions);
  }
  if (e.kind === 'key' && !fired.length) s = panelKey(s, e.code, c, actions);
  // Settings: перетаскивание бегунка (cVODragBox)
  if (s.settings && top.panel.id === 'settings') {
    const st = s.settings;
    if (e.kind === 'down' && e.button === 0) { const k = settingsKnobAt(pc, st, e.x, e.y); if (k) s = { ...s, settings: { ...st, drag: k } }; }
    else if ((e.kind === 'move' || e.kind === 'up') && st.drag) {
      const v = settingsDragValue(pc, st.drag, e.x);
      let ns = settingsSlide(st, st.drag.slider, v);
      if (e.kind === 'up') ns = { ...ns, drag: null };
      if (ns.settings !== st.settings) actions.push({ type: 'settings', settings: ns.settings, write: false });
      s = { ...s, settings: ns };
    }
  }
  return { state: s, actions, handled: true };
}

function closeSettings(s: RealmPanelsState, actions: RealmAction[]): RealmPanelsState {
  if (!s.settings) return s;
  actions.push({ type: 'settings', settings: settingsCommit(s.settings), write: true }, UNLOCK); // OK: gameInfo+0x51, FUN_0817b230; деструктор — timeUnlock
  return { ...s, settings: null };
}
function closeStorage(s: RealmPanelsState, c: RealmPanelCtx, actions: RealmAction[], write: boolean): RealmPanelsState {
  if (!s.storage) return s;
  if (write) actions.push(cmd(storageCommand(s.storage, c.tribe)));
  actions.push(UNLOCK); // ~cPricesPanel 0x82d8590
  return { ...s, storage: null };
}
function closeInfo(s: RealmPanelsState, c: RealmPanelCtx, actions: RealmAction[]): RealmPanelsState {
  if (s.info === null) return s;
  actions.push(cmd({ type: 'closeProvinceInfo', tribe: c.tribe, province: s.info })); // timeUnlock нет (📖)
  return { ...s, info: null };
}

/** Действие оболочки кнопки окна (ui из элемента панели). */
function firedUi(s: RealmPanelsState, ui: string | null, id: string, c: RealmPanelCtx, actions: RealmAction[]): RealmPanelsState {
  switch (ui) {
    case 'settings-ok': return closeSettings(s, actions);
    case 'settings-click': {
      const n = s.settings ? settingsClick(s.settings, id) : null;
      if (!n) return s;
      actions.push({ type: 'settings', settings: n.settings, write: false }); // флажки и скорости — сразу (Notify 0x816a990)
      return { ...s, settings: n };
    }
    case 'storage-click': { const n = s.storage ? storageClick(s.storage, id) : null; return n ? { ...s, storage: n } : s; }
    case 'storage-ok': return closeStorage(s, c, actions, true);
    case 'info-close': return closeInfo(s, c, actions);
    case 'info-limit': // кнопка Limit (0x801): FUN_081ac4b0(&{200,200}, shownProvince, 0) — timeLock
      if (s.info === null) return s;
      actions.push(LOCK);
      return { ...s, storage: storageUiOf(c.state, s.info) };
    case 'dip-click': { const n = s.diplomacy ? diplomacyClick(s.diplomacy, id) : null; return n ? { ...s, diplomacy: n } : s; }
    case 'dip-close': return { ...s, diplomacy: null };
    // cVOExit::Notify 0x823b400: Yes — флаг «игра идёт» = 0 (в меню), обе — timeUnlock и закрыть
    case 'exit-yes': actions.push(UNLOCK, { type: 'quitGame' }); return { ...s, exit: false };
    case 'exit-no': actions.push(UNLOCK); return { ...s, exit: false };
    case 'trade-click': { const n = s.trade ? tradeClick(s.trade, id) : null; return n ? { ...s, trade: n } : s; }
    case 'trade-exit': // Exit (сообщение 1, cTradeVOCore::Notify 0x82d4a80); команда маршрута — у кнопки; ~cTradeVOCore — timeUnlock
      if (!s.trade) return s;
      actions.push(UNLOCK);
      return { ...s, trade: null, unit: null };
    case 'dip-ok': {
      if (!s.diplomacy) return s;
      const k = dialogCommand(s.diplomacy, c.tribe);
      if (k) actions.push(cmd(k));
      // ответ без согласия другой стороны — сразу (cDipTextBox); отношение — ДО исполнения команды
      const ans = s.diplomacy.dialog ? answerKey(s.diplomacy.dialog.action, relationTo(c.state, c.tribe, s.diplomacy.sel), s.diplomacy.sel) : null;
      return { ...s, diplomacy: { ...s.diplomacy, dialog: null, answer: ans } };
    }
    case 'dip-answer-ok': return s.diplomacy ? { ...s, diplomacy: { ...s.diplomacy, answer: null } } : s;
    case 'dip-cancel': return s.diplomacy ? { ...s, diplomacy: { ...s.diplomacy, dialog: null } } : s;
  }
  return s;
}

/** Клавиши открытого окна (Process окон): Settings — o / Escape / Return = OK; Storage — p / Escape / Return = Ok;
 *  Diplomacy — d = Close (Process 0x815d750); Info — кнопка OK с клавишами (province/info.ts). */
function panelKey(s: RealmPanelsState, code: number, c: RealmPanelCtx, actions: RealmAction[]): RealmPanelsState {
  const top = realmPanelStack(s).at(-1)?.panel.id;
  if (top === 'settings' && (code === SETTINGS_HOTKEY || code === KEY_ESCAPE || code === KEY_RETURN)) return closeSettings(s, actions);
  if (top === 'storage' && (code === STORAGE_HOTKEY || code === KEY_ESCAPE || code === KEY_RETURN)) return closeStorage(s, c, actions, true);
  if (top === 'diplomacy' && code === DIP_HOTKEY) return { ...s, diplomacy: null };
  return s;
}

/** Горячие клавиши верхней полосы — id кнопки (ввод Realm берёт их из REALM_HOTKEYS; здесь — для лаборатории и тестов). */
export const hotkeyButton = (code: number): string | null => HOTKEY_BUTTON[code] ?? null;

/** Кадр (сообщение 0x40): автоповтор зажатой стрелки Storage (cVOValueBox vslot2 0x8080740); поле суммы JewelBox
 *  (cViewedSlider::Process) — казна из состояния (c). */
export function realmPanelsFrame(r: RealmPanelsState, down: string | null, c?: RealmPanelCtx | null): RealmPanelsState {
  if (r.diplomacy?.dialog && c) r = { ...r, diplomacy: jewelTick(r.diplomacy, down === 'dip-j-up', down === 'dip-j-down', treasury(c.state, c.tribe)) };
  if (!r.storage) return r;
  const m = down ? /^sto-(up|down)-(\d)$/.exec(down) : null;
  if (!m) return r.storage.hold ? { ...r, storage: { ...r.storage, hold: null } } : r;
  const row = Number(m[2]), dir = m[1] === 'up' ? 1 : -1;
  const h = r.storage.hold;
  if (!h || h.row !== row || h.dir !== dir) return { ...r, storage: storageHoldStart(r.storage, row, dir) };
  return { ...r, storage: storageHoldTick(r.storage) };
}
