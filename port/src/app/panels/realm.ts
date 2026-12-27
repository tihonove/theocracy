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
//   Отряды (этап 16, кусок Б; cBigMap::vslot2 0x81a96f0, FUN_081a8f60): левый клик по своему отряду — выделить (режим 3
//   «eUnitCMD»), по выделенному — Transportation Panel; по точке с несколькими отрядами — список cUnitReq; в режиме 3 мимо
//   отрядов — снять выделение (режим 0); правый клик в режиме 3 по провинции — Caravan Command Panel (FUN_081ab710) для
//   первого выделенного, выделение снимается.
// Пока открыто окно, работают только его кнопки и клавиши: окна модальны — построители ставят им +0x6e = 1, и
// cVObject::ProcessTree (libmvos 0x8cb80) дальше такого ребёнка событие не несёт (Settings — cRealmMenu::Notify 0x8191d20,
// Storage — FUN_081ac4b0) ✅ эталон, набор v2-modal этапа 16 (tests/panels-v2-settings.test.ts; разбор — prov-settings.ts).

import type { Command, GameSettings, GameState, Params } from '../../core/index.ts';
import type { InputEvent, Region } from '../../input/index.ts';
import type { Frame, Resources } from '../../view/index.ts';
import { blit, mapOrigin, UNIT_SPRITE } from '../../view/index.ts';
import {
  answerKey, dialogCommand, dialogPanel, diplomacyPressed, relationTo, DIP_HOTKEY, diplomacyClick, diplomacyFiles, diplomacyPanel, diplomacyUiOf, INFO_CLOSE_KEYS, INFO_HOTKEY, INFO_PANEL, infoFiles,
  KEY_ESCAPE, KEY_RETURN, paintPanel, panelAction, panelFiles, panelRegions, panelUiIdle, SETTINGS_HOTKEY, settingsClick, settingsCommit,
  settingsDragValue, settingsKnobAt, settingsPanel, settingsPressed, settingsSlide, settingsUiOf, STORAGE_HOTKEY, storageClick, storageCommand,
  storageFiles, storagePanel, storageUiOf, STUB_VALUES, treasury, jewelTick,
  STORAGE_AT, TRADE_AT, tradeClick, tradeDragTo, tradeFiles, tradeItemPx, tradePanel, tradePressed, tradeThumbAt, tradeUiOf, tradeWheel, tradeWheelAt, type TradeUi,
  inUnitReq, unitReqDragTo, unitReqThumbAt, unitCmdFiles, unitCmdPanel, unitReqFiles, unitReqPanel, unitReqRowAt, UNITCMD_KINDS, type UnitCmdKind, type UnitCmdUi, type UnitReqUi,
  type DiplomacyUi, type Panel, type PanelCtx, type PanelValues, type SettingsUi, type StorageUi, trashCommands, trashStep,
  LETTER_PANEL, letterPanel, type PowerLetter,
  msgHistFiles, msgHistPanel, msgHistRowAt, MSGHIST_KEYS, realmBarMsgs, type InfoScroll,
} from '../../view/panels/index.ts';
import { infoScrollInput, infoWheelInput, jobSliderInput, type PanelsState } from './input.ts';
import type { JobLockUi } from './job-lock.ts';
import { tradeWheelPx } from '../web-mode.ts';
import { BAR_MSG, PROV_EXTRA, UNIT_EXTRA } from '../../core/index.ts';
import { letterFiles } from '../../view/index.ts';
import { exitFiles, realmExitPanel } from '../../view/panels/windows/index.ts';
import { msgBarFiles } from '../../view/province/index.ts';

/** Режим карты cBigMap +0x70 (FUN_081a7ec0): 0 eUSelect, 1 ePricePanel (Storage), 2 eProvInfo, 3 eUnitCMD (отряд выделен). */
export type MapMode = 0 | 1 | 2 | 3; // число: режимы FUN_081a7e70
export const MODE_STORAGE = 1, MODE_INFO = 2, MODE_UNIT = 3; // число: то же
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
  /** Выделенные свои отряды Realm (индексы в realm.realmUnits; cRealmUnit +0x4d, набор DAT_085becd8 — в порядке добавления). */
  sel?: number[];
  /** Список отрядов в точке (cUnitReq, FUN_081aa540). */
  unitReq?: UnitReqUi | null;
  /** Caravan Command Panel (cUnitCMDReq, FUN_081ab710). */
  unitCmd?: UnitCmdUi | null;
  /** Transportation Panel открыта: отряд (индекс) — FUN_08196c70(pos, unit, провинция). */
  trade?: TradeUi | null;
  /** Окна, открытые кнопками Transportation Panel (поверх неё): Province Info (0x2bcc / 0x2bcd — FUN_0807b7e0) и Storage Limit
   *  (0x2f5c / 0x2beb — FUN_081ac4b0). */
  tradeInfo?: number | null;
  tradeStorage?: StorageUi | null;
  /** Окно выхода cVOExit открыто (кнопка Exit / Escape; этап 14, кусок В). */
  exit?: boolean;
  /** Trash открытого Province Info (info / tradeInfo) — значения окна по работам (этап 16, В2; view trashStep). */
  trash?: number[] | null;
  /** Этап 68: окно Message History открыто (кнопка письма / l; FUN_0818f030). */
  msgHist?: boolean;
  /** Этап 78, замечание 49: прокрутка списков открытого Province Info (info / tradeInfo) и взятый бегунок (app/panels/input.ts). */
  infoScroll?: InfoScroll | null;
  infoDrag?: { list: number; grab: number } | null;
  /** Этап 105, замечание 70: окно работ наместника открытого Province Info (info / tradeInfo) — взятый бегунок ползунка и вид
   *  замков (app/panels/input.ts jobSliderInput, job-lock.ts); живут, пока окно открыто. */
  jobDrag?: PanelsState['jobDrag'];
  jobLock?: JobLockUi | null;
  /** Этап 90: письмо державы (cDipTextBox, FUN_08162390) — верхнее окно; открывает и закрывает партию под ним сессия (session.ts). */
  letter?: PowerLetter | null;
}
export const realmPanelsIdle = (): RealmPanelsState => ({ mode: 0, settings: null, diplomacy: null, info: null, storage: null });
export const realmPanelOpen = (r: RealmPanelsState): boolean =>
  !!(r.settings || r.diplomacy || r.info !== null || r.storage || r.trade || r.exit || r.unitReq || r.unitCmd || r.tradeInfo != null || r.tradeStorage || r.msgHist || r.letter);

/** Что панелям нужно от приложения: состояние партии (только чтение), ресурсы, провинция под точкой карты. */
export interface RealmPanelCtx {
  state: GameState;
  res: Resources;
  tribe: number;
  values?: PanelValues;
  /** Параметры selap.txt (торговля: CORNSTRENGTH, MEATSTRENGTH — дни корма; Province Info — места в постройках); нет — 1 ❓ (лаборатория). */
  params?: Params;
  /** Провинция под точкой (null — вне карты или не провинция). */
  provinceAt(x: number, y: number): number | null;
  /** Точка — на карте (cBigMap: между верхней и нижней полосами). */
  onMap(x: number, y: number): boolean;
  /** Доступность кнопки Caravan Command Panel (условия исполнителя Realm — canOrder, FUN_081ab710); нет — все доступны ❓ (заглушка Realm). */
  canOrder?(unit: number, province: number, kind: UnitCmdKind): boolean;
}

export interface RealmPanelsResult { state: RealmPanelsState; actions: RealmAction[]; handled: boolean }
/** Что делает приложение: команда ядра (в такт) или запись настроек (Settings — не правила игры: .gamesettings, Д-20). */
export type RealmAction = { type: 'command'; command: Command } | { type: 'settings'; settings: GameSettings; write: boolean }
  /** Yes окна выхода: флаг «игра идёт» = 0 (bigmap+0x4f4) → главное меню — действие оболочки, не команда правил. */
  | { type: 'quitGame' }
  /** Этап 68: щелчок по строке Message History о своей провинции — cProvMsg::vslot6 → FUN_081fa470 (вход). */
  | { type: 'enterProvince'; province: number };

const cmd = (command: Command): RealmAction => ({ type: 'command', command });
const RIGHT = 2, MIDDLE = 1; // число: кнопки мыши (MouseEvent.button); у cUnitReq средняя (1) не считается (Process: ≠ 1, 3, 5)
/** Subject-провинция отряда сейчас (FUN_0812c490 = +0x24; −1 — на дороге). */
const tradeSubject = (t: TradeUi, c: RealmPanelCtx): number => (c.state.save.game.realm.realmUnits.items[t.unit]?.fields[0] ?? 0) - 1; // число: поле 0 = +0x24 (номер + 1)
const LOCK = cmd({ type: 'timeLock' }), UNLOCK = cmd({ type: 'timeUnlock' });

/** Контекст вида панели (PanelCtx): провинция окна, нажатая кнопка. */
export function realmPanelCtx(c: RealmPanelCtx, province: number, down: string | null, pressed: string[] = [], trash?: number[], infoScroll?: InfoScroll, jobLocked?: number[]): PanelCtx {
  return { state: c.state, province, tribe: c.tribe, res: c.res, values: c.values ?? STUB_VALUES, params: c.params, ui: { ...panelUiIdle(), down, pressed, ...(trash ? { trash } : {}), ...(infoScroll ? { infoScroll } : {}), ...(jobLocked?.length ? { jobLocked } : {}) } }; // params — места построек Province Info (этап 16)
}

/** Окно стопки: панель, провинция и состояние вида (Trash, прокрутка, замки работ — у Province Info). */
export interface RealmPanelEntry { panel: Panel; province: number; pressed: string[]; trash?: number[]; infoScroll?: InfoScroll; jobLocked?: number[] }
/** Окна в порядке отрисовки (последнее — верхнее, ему идёт ввод): Info, Storage, Settings, Diplomacy, диалог Diplomacy. */
export function realmPanelStack(r: RealmPanelsState): RealmPanelEntry[] {
  const out: RealmPanelEntry[] = [];
  const tr = { ...(r.trash ? { trash: r.trash } : {}), ...(r.infoScroll ? { infoScroll: r.infoScroll } : {}), ...(r.jobLock?.shown.length ? { jobLocked: r.jobLock.shown } : {}) }; // этап 78: прокрутка (этап 105: и замки работ) — как Trash, у окна, которому идёт ввод
  if (r.info !== null) out.push({ panel: INFO_PANEL, province: r.info, pressed: [], ...(r.tradeInfo == null ? tr : {}) });
  if (r.storage) out.push({ panel: storagePanel(r.storage), province: r.storage.province, pressed: [] });
  if (r.settings) out.push({ panel: settingsPanel(r.settings), province: 0, pressed: settingsPressed(r.settings) });
  if (r.diplomacy) {
    out.push({ panel: diplomacyPanel(r.diplomacy), province: 0, pressed: diplomacyPressed(r.diplomacy) });
    const d = dialogPanel(r.diplomacy);
    if (d) out.push({ panel: d, province: 0, pressed: [] });
  }
  if (r.unitReq) out.push({ panel: unitReqPanel(r.unitReq), province: 0, pressed: [] });
  if (r.trade) out.push({ panel: tradePanel(r.trade), province: 0, pressed: tradePressed(r.trade) });
  if (r.tradeInfo != null) out.push({ panel: INFO_PANEL, province: r.tradeInfo, pressed: [], ...tr });
  if (r.tradeStorage) out.push({ panel: storagePanel(r.tradeStorage, { x: TRADE_AT.x + STORAGE_AT.x, y: TRADE_AT.y + STORAGE_AT.y }), province: r.tradeStorage.province, pressed: [] }); // FUN_081ac4b0: ребёнок окна торговли
  if (r.unitCmd) out.push({ panel: unitCmdPanel(r.unitCmd), province: 0, pressed: [] });
  if (r.msgHist) out.push({ panel: msgHistPanel(), province: 0, pressed: [] }); // этап 68
  if (r.exit) out.push({ panel: realmExitPanel(), province: 0, pressed: [] });
  if (r.letter) out.push({ panel: letterPanel(r.letter), province: 0, pressed: [] }); // этап 90
  return out;
}

/** Кнопки для ввода: только верхнего окна (null — окон нет: работают кнопки Realm). */
export function realmPanelRegions(r: RealmPanelsState, c: RealmPanelCtx): Region[] | null {
  const top = realmPanelStack(r).at(-1);
  if (!top) return null;
  return panelRegions(top.panel, realmPanelCtx(c, top.province, null, top.pressed));
}

/** Нарисовать окна поверх Realm: верхнему — живой фокус, нижним — застывший. */
export function paintRealmPanels(f: Frame, r: RealmPanelsState, c: RealmPanelCtx, down: string | null, focus: string | null = null,
  afterInfo?: (f: Frame) => void): void {
  const st = realmPanelStack(r);
  st.forEach((p, i) => {
    const pc = realmPanelCtx(c, p.province, down, p.pressed, p.trash, p.infoScroll, p.jobLocked);
    paintPanel(f, p.panel, { ...pc, ui: { ...pc.ui, focus: i === st.length - 1 ? focus : r.frozen?.[p.panel.id] ?? null } });
    if (p.panel === INFO_PANEL) afterInfo?.(f); // этап 31, кусок Б: полоса Province Info (своя на время экрана) — на его нижней полосе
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

/** Этап 90: письмо державы пришло посреди суток — окно поверх, фокус под ним застывает (кнопка Pause остаётся подсвеченной ✅
 *  war/letter.png). */
export const openLetter = (r: RealmPanelsState, letter: PowerLetter, focus: string | null): RealmPanelsState => freeze(r, { ...r, letter }, focus);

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
  return [...new Set([...exitFiles(), ...storageFiles(), ...diplomacyFiles(), ...tradeFiles(), ...infoFiles(), ...unitCmdFiles(), ...unitReqFiles(), ...Object.values(MODE_POINTER),
    'data/realm/panel/options.raw', 'data/realm/trade/csik.raw', 'data/panel/opt/gomboc.raw', 'data/realm/panel/gombpi.raw',
    'data/realm/panel/gomb6b.raw', 'data/realm/panel/gomb6k.raw', ...msgBarFiles(), ...msgHistFiles(), ...letterFiles()])]; // этап 31, кусок Б: полоса Province Info; этап 68: окно истории, кнопка письма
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
    case 'letter': // этап 68: cVOLetterButton → FUN_0818f030 — окно Message History, timeLock (FUN_081f93f0); режим карты не трогает
      return { state: { ...r, msgHist: true }, actions: [LOCK], handled: true };
  }
  return r;
}
const HOTKEY_BUTTON: Readonly<Record<number, string>> = { [SETTINGS_HOTKEY]: 'settings', [DIP_HOTKEY]: 'diplomacy', [STORAGE_HOTKEY]: 'storage', [INFO_HOTKEY]: 'info' };

/** Свои отряды под точкой (FUN_081a8f60): точка отряда (+0x52, +0x56) = поля 10, 11 записи + начало карты; попадание —
 *  x ∈ [x − 10, x − 10 + w + 10), y ∈ [y − 20, y − 20 + h + 12), w × h — кадр спрайта отряда (nepeseg.spn) 📖; племя (+0x20,
 *  поле 4) = игрок. По порядку коллекции. */
export function unitsAt(c: RealmPanelCtx, x: number, y: number): number[] {
  const o = mapOrigin(c.res), fr = c.res.sprite(UNIT_SPRITE).sprite.frames[0];
  const w = fr?.width ?? 0, h = fr?.height ?? 0;
  const out: number[] = [];
  c.state.save.game.realm.realmUnits.items.forEach((u, i) => {
    const f = u.fields;
    if (f[UNIT_F.tribe] !== c.tribe) return;
    const ux = o.x + f[UNIT_F.x], uy = o.y + f[UNIT_F.y];
    if (x >= ux - HIT.x && x < ux - HIT.x + w + HIT.x && y >= uy - HIT.y && y < uy - HIT.y + h + HIT.h) out.push(i);
  });
  return out;
}
/** Последний из своих отрядов под точкой (null — нет). */
export const unitAt = (c: RealmPanelCtx, x: number, y: number): number | null => unitsAt(c, x, y).at(-1) ?? null;
const NO_PARAMS = { CORNSTRENGTH: 1, MEATSTRENGTH: 1 }; // ❓ лаборатория без параметров
const UNIT_F = { tribe: 4, x: 10, y: 11 }; // число: номера полей записи cRealmUnit (view/realm/realm.ts: UNIT_TRIBE, UNIT_X, UNIT_Y)
const HIT = { x: 10, y: 20, h: 12 }; // число: прямоугольник попадания по отряду (FUN_081a8f60: x − 10, y − 0x14, w + 10, h + 0xc)

/** Окно Transportation Panel отряда (FUN_08196c70(pos, unit, province)): timeLock. */
const openTrade = (r: RealmPanelsState, unit: number, c: RealmPanelCtx, province = -1): RealmPanelsResult =>
  ({ state: { ...r, trade: tradeUiOf(c.state, unit, c.params ?? NO_PARAMS, province) }, actions: [LOCK], handled: true });

/** Левый клик по карте в режиме 0 / 3 (FUN_081a8f60(…, 0)): один свой отряд — не выделен: выделить только его, режим 3;
 *  выделен — Transportation Panel; несколько — снять выделение, список cUnitReq (timeLock), режим 3. Мимо — null. */
function unitClick(r: RealmPanelsState, hits: number[], c: RealmPanelCtx): RealmPanelsResult | null {
  if (!hits.length) return null;
  if (hits.length > 1) return { state: { ...r, sel: [], mode: MODE_UNIT, unitReq: { units: hits, scroll: 0 } }, actions: [LOCK], handled: true };
  const i = hits[0];
  if (r.sel?.includes(i)) return openTrade(r, i, c);
  return { state: { ...r, sel: [i], mode: MODE_UNIT }, actions: [], handled: true };
}

/** Caravan Command Panel для первого выделенного отряда и провинции (FUN_081ab710): кнопки по условиям исполнителя; timeLock. */
function openUnitCmd(r: RealmPanelsState, p: number, c: RealmPanelCtx): RealmPanelsResult {
  const unit = r.sel![0];
  const enabled = Object.fromEntries(UNITCMD_KINDS.map(k => [k, c.canOrder ? c.canOrder(unit, p, k) : true])) as Record<UnitCmdKind, boolean>;
  return { state: { ...r, sel: [], mode: 0, unitCmd: { unit, province: p, enabled } }, actions: [LOCK], handled: true };
}

/** Клик по карте в режиме 1/2 (cBigMap::vslot2, FUN_081a9500). */
function mapClick(r: RealmPanelsState, e: InputEvent & { kind: 'down' }, c: RealmPanelCtx): RealmPanelsResult {
  if (e.button !== 0) return { state: { ...r, mode: 0 }, actions: [], handled: true }; // правая — отмена режима
  const p = c.provinceAt(e.x, e.y), mode = r.mode;
  const s = { ...r, mode: (r.sel?.length ? MODE_UNIT : 0) as MapMode }; // после клика: есть выделенные — режим 3, иначе 0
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
    if ((r.mode === MODE_STORAGE || r.mode === MODE_INFO) && e.kind === 'down' && c.onMap(e.x, e.y)) return mapClick(r, e, c);
    if (e.kind === 'down' && c.onMap(e.x, e.y)) {
      if (e.button === 0) {
        const u = unitClick(r, unitsAt(c, e.x, e.y), c);
        if (u) return u;
        if (r.mode === MODE_UNIT) return { state: { ...r, sel: [], mode: 0 }, actions: [], handled: true }; // мимо — снять, режим 0
      } else if (e.button === RIGHT && r.mode === MODE_UNIT) { // FUN_081a9500(…, 0): режим 3 — окно приказа; затем снять, режим 0
        const p = c.provinceAt(e.x, e.y);
        if (p !== null && r.sel?.length) return openUnitCmd(r, p, c);
        return { state: { ...r, sel: [], mode: 0 }, actions: [], handled: true };
      }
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
    if (a.command?.type === 'setGovernor' && !a.command.on && s.jobLock) s = { ...s, jobLock: { ...s.jobLock, shown: [] } }; // этап 105: 0x802 — FUN_08084130, как в провинции
    s = firedUi(s, a.ui, id, c, actions);
  }
  if (e.kind === 'key' && !fired.length) s = panelKey(s, e.code, c, actions);
  if (top.panel.id === 'unitreq' && s.unitReq) s = unitReqSlide(s, e); // этап 40: бегунок ползунка списка (cVODragBox)
  if (top.panel === INFO_PANEL) s = realmInfoScroll(s, realmPanelCtx(c, top.province, null, top.pressed), e); // этап 78: бегунки списков Province Info
  if (top.panel === INFO_PANEL) s = realmJobSlider(s, realmPanelCtx(c, top.province, null, top.pressed, undefined, undefined, top.jobLocked), e, actions); // этап 105: ползунки работ наместника
  if (top.panel.id === 'trade' && s.trade) s = tradeSlide(s, pc, e); // этап 80, замечание 50: бегунок людей Transportation Panel
  if (top.panel.id === 'unitreq' && s.unitReq && e.kind === 'down') s = unitReqDown(s, e, c, actions);
  if (top.panel.id === 'msghist' && e.kind === 'down' && !fired.length) s = msgHistDown(s, e, c, actions); // этап 68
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
/** Окно Storage Limit / Province Info, которому идёт ввод: открытое кнопкой Transportation Panel (поверх неё) — первым. */
const storageKey = (s: RealmPanelsState): 'tradeStorage' | 'storage' => (s.tradeStorage ? 'tradeStorage' : 'storage');
const infoKey = (s: RealmPanelsState): 'tradeInfo' | 'info' => (s.tradeInfo != null ? 'tradeInfo' : 'info');
function closeStorage(s: RealmPanelsState, c: RealmPanelCtx, actions: RealmAction[], write: boolean): RealmPanelsState {
  const k = storageKey(s), st = s[k];
  if (!st) return s;
  if (write) actions.push(cmd(storageCommand(st, c.tribe)));
  actions.push(UNLOCK); // ~cPricesPanel 0x82d8590
  return { ...s, [k]: null };
}
function closeInfo(s: RealmPanelsState, c: RealmPanelCtx, actions: RealmAction[]): RealmPanelsState {
  const k = infoKey(s), p = s[k];
  if (p === null || p === undefined) return s;
  for (const t of trashCommands(realmPanelCtx(c, p, null), s.trash)) actions.push(cmd(t)); // Trash — FUN_080853f0 до квот наместника
  actions.push(cmd({ type: 'closeProvinceInfo', tribe: c.tribe, province: p })); // timeUnlock нет (📖)
  return { ...s, [k]: null, trash: null, infoScroll: null, infoDrag: null, jobDrag: null, jobLock: null };
}
/** Province Info провинции (построитель FUN_0807b7e0): timeLock и догон провинции. */
function openInfo(s: RealmPanelsState, key: 'info' | 'tradeInfo', p: number, c: RealmPanelCtx, actions: RealmAction[]): RealmPanelsState {
  actions.push(LOCK, cmd({ type: 'openProvinceInfo', tribe: c.tribe, province: p }));
  return { ...s, [key]: p, infoScroll: null, infoDrag: null, jobDrag: null, jobLock: null };
}

/** Этап 78: Province Info в Realm — те же бегунки списков, что в провинции (app/panels/input.ts infoScrollInput); состояние —
 *  в RealmPanelsState (окно, которому идёт ввод). */
const asInfo = (s: RealmPanelsState): PanelsState => ({ side: { open: false, child: 'men' }, info: true, buildPage: 0, placing: null,
  infoScroll: s.infoScroll ?? null, infoDrag: s.infoDrag ?? null, jobDrag: s.jobDrag ?? null, jobLock: s.jobLock ?? null });
function realmInfoScroll(s: RealmPanelsState, pc: PanelCtx, e: InputEvent): RealmPanelsState {
  const before = asInfo(s), n = infoScrollInput(before, pc, e);
  return n === before ? s : { ...s, infoScroll: n.infoScroll ?? null, infoDrag: n.infoDrag ?? null };
}
/** Этап 105, замечание 70: ползунки работ наместника Province Info, открытого с Realm (карта или Transportation Panel) — тот же
 *  ввод, что в провинции (jobSliderInput: левая — взять и вести, правая — замок): у оригинала окно одно, построитель
 *  FUN_0807b7e0 с cVOJobWindow общий. Окно закрыто этим же событием — ничего. */
function realmJobSlider(s: RealmPanelsState, pc: PanelCtx, e: InputEvent, actions: RealmAction[]): RealmPanelsState {
  if (s[infoKey(s)] == null) return s;
  const before = asInfo(s), n = jobSliderInput(before, pc, e);
  actions.push(...n.commands.map(cmd));
  return n.state === before ? s : { ...s, jobDrag: n.state.jobDrag ?? null, jobLock: n.state.jobLock ?? null };
}
/** Этап 78, веб-режим: колесо над списком Province Info в Realm (окно сверху) — null, если не забрано. */
export function realmInfoWheel(s: RealmPanelsState, c: RealmPanelCtx, x: number, y: number, px: number): RealmPanelsState | null {
  const top = realmPanelStack(s).at(-1);
  if (!top || top.panel !== INFO_PANEL) return null;
  const n = infoWheelInput(asInfo(s), realmPanelCtx(c, top.province, null, top.pressed), x, y, px);
  return n ? { ...s, infoScroll: n.infoScroll ?? null } : null;
}

/** Этап 80, замечание 50: бегунок ползунка людей Transportation Panel (cVODragBox::Process — view trade.ts tradeDragTo): левая
 *  нажата в бегунке — взят; движение взятого — бегунок и прокрутка (cClient +0x74); отпущена — не взят. Дорожка, клавиши — ничего. */
function tradeSlide(s: RealmPanelsState, pc: PanelCtx, e: InputEvent): RealmPanelsState {
  const t = s.trade!;
  if (e.kind === 'down' && e.button === 0) { const g = tradeThumbAt(pc, t, e.x, e.y); return g === null ? s : { ...s, trade: { ...t, grab: g } }; }
  if (t.grab === undefined || t.grab === null) return s;
  if (e.kind === 'up' && e.button === 0) return { ...s, trade: { ...t, grab: null } };
  if (e.kind !== 'move') return s;
  const n = tradeDragTo(pc, t, t.grab, e.x);
  return n.scroll === t.scroll && n.thumb === t.thumb ? s : { ...s, trade: { ...t, ...n } };
}
/** Этап 80, веб-режим (модификация; stages/80-feedback-17/out/differences.md): колесо над людьми или ползунком Transportation
 *  Panel (окно сверху, бегунок не взят) — сдвиг на tradeNotchItems портретов за щелчок; px — сдвиг wheelPx. null — не забрано. */
export function realmTradeWheel(s: RealmPanelsState, c: RealmPanelCtx, x: number, y: number, px: number): RealmPanelsState | null {
  const top = realmPanelStack(s).at(-1), t = s.trade;
  if (!top || top.panel.id !== 'trade' || !t || (t.grab !== undefined && t.grab !== null) || !tradeWheelAt(x, y)) return null;
  const pc = realmPanelCtx(c, top.province, null, top.pressed);
  return { ...s, trade: { ...t, ...tradeWheel(pc, t, tradeWheelPx(px, tradeItemPx(c.res))) } };
}

/** Бегунок ползунка списка отрядов (этап 40; cVODragBox::Process — view unitreq.ts): левая нажата в бегунке — взят; движение
 *  взятого — прокрутка и бегунок (unitReqDragTo); левая отпущена — не взят. */
function unitReqSlide(s: RealmPanelsState, e: InputEvent): RealmPanelsState {
  const u = s.unitReq!;
  if (e.kind === 'down' && e.button === 0) { const g = unitReqThumbAt(u, e.x, e.y); return g === null ? s : { ...s, unitReq: { ...u, drag: g } }; }
  if (u.drag === undefined || u.drag === null) return s;
  if (e.kind === 'up' && e.button === 0) return { ...s, unitReq: { ...u, drag: null } };
  if (e.kind === 'move') { const n = unitReqDragTo(u, e.y); return n.scroll === u.scroll && n.thumb === u.thumb ? s : { ...s, unitReq: n }; }
  return s;
}

/** Нажатие в окне списка отрядов (cUnitReq::Process 0x82d9480): по строке — левая: выделение отряда переключить и закрыть
 *  окно (~cUnitReq: timeUnlock); правая: Transportation Panel отряда поверх списка (FUN_08196c70(…, 0)). */
function unitReqDown(s: RealmPanelsState, e: InputEvent & { kind: 'down' }, c: RealmPanelCtx, actions: RealmAction[]): RealmPanelsState {
  const u = s.unitReq!;
  if (e.button === MIDDLE || !inUnitReq(e.x, e.y)) return s;
  const k = unitReqRowAt(u, e.x, e.y);
  if (k === null) return s;
  const unit = u.units[k];
  if (e.button !== 0) { const t = openTrade(s, unit, c); actions.push(...t.actions); return t.state; }
  const sel = s.sel ?? [];
  actions.push(UNLOCK);
  return { ...s, unitReq: null, sel: sel.includes(unit) ? sel.filter(x => x !== unit) : [...sel, unit] };
}

/** Этап 68: нажатие мыши в окне Message History (cMessageHistory::Process 0x82d3650, событие 4, кроме средней кнопки): строка
 *  под курсором — vslot6 сообщения и закрыть (~cMessageHistory: timeUnlock). cProvMsg своей провинции — вход в неё (FUN_081fa470;
 *  режим и x/y здания порт не передаёт — допущение этапа 68, его out/assumptions.md), чужой — ничего; cUnitMsg — выделить отряд (FUN_0812de40 + FUN_0812ddd0);
 *  cMsg — ничего. Мимо строк — окно остаётся. */
function msgHistDown(s: RealmPanelsState, e: InputEvent & { kind: 'down' }, c: RealmPanelCtx, actions: RealmAction[]): RealmPanelsState {
  if (e.button === MIDDLE) return s;
  const msgs = realmBarMsgs(c.state), k = msgHistRowAt(c.res, msgs, e.x, e.y);
  if (k === null) return s;
  const m = msgs[k]!;
  actions.push(UNLOCK);
  const closed = { ...s, msgHist: false };
  if (m.type === BAR_MSG.prov) {
    const p = m.extra[PROV_EXTRA.province] ?? -1;
    if (c.state.save.game.realm.provinces.items[p]?.owner === c.tribe) actions.push({ type: 'enterProvince', province: p });
    return closed;
  }
  if (m.type === BAR_MSG.unit) {
    const u = m.extra[UNIT_EXTRA.unit] ?? -1;
    if (c.state.save.game.realm.realmUnits.items[u]) return { ...closed, sel: [u], mode: MODE_UNIT }; // режим 3 — как выделение щелчком (допущение этапа 68)
  }
  return closed;
}

/** Действие оболочки кнопки окна (ui из элемента панели). */
function firedUi(s: RealmPanelsState, ui: string | null, id: string, c: RealmPanelCtx, actions: RealmAction[], n = 1): RealmPanelsState {
  const ip = s[infoKey(s)];
  const t = ip != null ? trashStep(realmPanelCtx(c, ip, null), ui, s.trash, n) : null; // Trash ± Province Info — только окно (n — шаг разгона, этап 38)
  if (t) return { ...s, trash: t };
  switch (ui) {
    case 'settings-ok': return closeSettings(s, actions);
    case 'settings-click': {
      const n = s.settings ? settingsClick(s.settings, id) : null;
      if (!n) return s;
      actions.push({ type: 'settings', settings: n.settings, write: false }); // флажки и скорости — сразу (Notify 0x816a990)
      return { ...s, settings: n };
    }
    case 'storage-click': { const k = storageKey(s), st = s[k], u = st ? storageClick(st, id, n) : null; return u ? { ...s, [k]: u } : s; }
    case 'storage-ok': return closeStorage(s, c, actions, true);
    case 'info-close': return closeInfo(s, c, actions);
    case 'info-limit': { // кнопка Limit (0x801): FUN_081ac4b0(&{200,200}, shownProvince, 0) — timeLock
      const p = s[infoKey(s)];
      if (p === null || p === undefined) return s;
      actions.push(LOCK);
      return { ...s, [s.tradeInfo != null ? 'tradeStorage' : 'storage']: storageUiOf(c.state, p) };
    }
    case 'dip-click': { const n = s.diplomacy ? diplomacyClick(s.diplomacy, id) : null; return n ? { ...s, diplomacy: n } : s; }
    case 'dip-close': return { ...s, diplomacy: null };
    // cVOExit::Notify 0x823b400: Yes — флаг «игра идёт» = 0 (в меню), обе — timeUnlock и закрыть
    case 'exit-yes': actions.push(UNLOCK, { type: 'quitGame' }); return { ...s, exit: false };
    case 'exit-no': actions.push(UNLOCK); return { ...s, exit: false };
    case 'msghist-close': actions.push(UNLOCK); return { ...s, msgHist: false }; // этап 68: Exit окна истории (Notify → +0x4c = 1)
    case 'trade-click': { const n = s.trade ? tradeClick(s.trade, id) : null; return n ? { ...s, trade: n } : s; }
    case 'trade-exit': // Exit (сообщение 1, cTradeVOCore::Notify 0x82d4a80); команда маршрута — у кнопки; ~cTradeVOCore — timeUnlock
      if (!s.trade) return s;
      actions.push(UNLOCK);
      return { ...s, trade: null };
    // кнопки Tharm (Notify Tharm1 0x82d61e0 / Tharm2 0x82d6cd0): Province Info subject (0x2bcc) / destination (0x2bcd) —
    // FUN_0807b7e0; Storage Limit subject (0x2f5c) / destination (0x2beb) — FUN_081ac4b0 (timeLock)
    case 'trade-pinfo': return s.trade && s.trade.subject >= 0 ? openInfo(s, 'tradeInfo', tradeSubject(s.trade, c), c, actions) : s;
    case 'trade-pinfo2': return s.trade && s.trade.province >= 0 ? openInfo(s, 'tradeInfo', s.trade.province, c, actions) : s;
    case 'trade-price1': case 'trade-price2': {
      if (!s.trade) return s;
      const p = ui === 'trade-price1' ? tradeSubject(s.trade, c) : s.trade.province;
      if (p < 0) return s;
      actions.push(LOCK);
      return { ...s, tradeStorage: storageUiOf(c.state, p) };
    }
    // Caravan Command Panel (cUnitCMDReq::Notify 0x82d8d00): любое сообщение закрывает окно (~: timeUnlock); 1, 2, 4 — команда
    // у кнопки (unitGo / unitTent / unitEnter); 3 — Transportation Panel (отряд, провинция) поверх (timeLock)
    case 'unitcmd-go': case 'unitcmd-tent': case 'unitcmd-enter': case 'unitcmd-cancel':
      if (!s.unitCmd) return s;
      actions.push(UNLOCK);
      return { ...s, unitCmd: null };
    case 'unitcmd-trade': {
      if (!s.unitCmd) return s;
      const t = openTrade({ ...s, unitCmd: null }, s.unitCmd.unit, c, s.unitCmd.province);
      actions.push(...t.actions, UNLOCK);
      return t.state;
    }
    case 'dip-ok': {
      if (!s.diplomacy) return s;
      const k = dialogCommand(s.diplomacy, c.tribe);
      if (k) actions.push(cmd(k));
      // ответ без согласия другой стороны — сразу (cDipTextBox); отношение — ДО исполнения команды
      const ans = s.diplomacy.dialog ? answerKey(s.diplomacy.dialog.action, relationTo(c.state, c.tribe, s.diplomacy.sel), s.diplomacy.sel) : null;
      return { ...s, diplomacy: { ...s.diplomacy, dialog: null, answer: ans } };
    }
    case `${LETTER_PANEL}-ok`: return { ...s, letter: null }; // этап 90: замок времени письма не снимается (FUN_08162390) 📖 ✅
    case 'dip-answer-ok': return s.diplomacy ? { ...s, diplomacy: { ...s.diplomacy, answer: null } } : s;
    case 'dip-cancel': return s.diplomacy ? { ...s, diplomacy: { ...s.diplomacy, dialog: null } } : s;
  }
  return s;
}

/** Клавиши открытого окна (Process окон): Settings — o / Escape / Return = OK; Storage — p / Escape / Return = Ok;
 *  Diplomacy — d = Close (Process 0x815d750), и с диалогом поверх; Info — кнопка OK с клавишами (province/info.ts); Transportation Panel и Caravan
 *  Command Panel — Escape у кнопок Exit и Cancel (этап 89: view/panels/realm/trade.ts, unitcmd.ts — путь щелчка: те же команды). */
function panelKey(s: RealmPanelsState, code: number, c: RealmPanelCtx, actions: RealmAction[]): RealmPanelsState {
  const wins = realmPanelStack(s), top = wins.at(-1)?.panel.id;
  if (top === LETTER_PANEL) return s; // этап 90: только Return — клавиша кнопки OK; Escape и прочие — ничего ✅ war/key-*.png
  // этап 89 ✅ (work/89-escape-exit/frames/{info,dip}): родитель получает клавишу раньше модального ребёнка (ProcessTree 0x8cb80).
  // Province Info под Storage Limit (кнопка Limit) — свой экран, его цикл FUN_0807b7e0 закрывает окно по Return / i / Escape
  // вместе со Storage: Escape и Return — с записью лимитов, i — без неё и без timeUnlock (~cPricesPanel не вызывается 📖)
  if (top === 'storage' && wins.at(-2)?.panel === INFO_PANEL && INFO_CLOSE_KEYS.includes(code)) { // число: −2 — окно под верхним
    const t = code === INFO_HOTKEY ? { ...s, [storageKey(s)]: null } : closeStorage(s, c, actions, true);
    return closeInfo(t, c, actions);
  }
  if (s.diplomacy && code === DIP_HOTKEY) return { ...s, diplomacy: null }; // cVODiplomacy::Process 0x815d750 — и под диалогом
  if (top === 'settings' && (code === SETTINGS_HOTKEY || code === KEY_ESCAPE || code === KEY_RETURN)) return closeSettings(s, actions);
  if (top === 'storage' && (code === STORAGE_HOTKEY || code === KEY_ESCAPE || code === KEY_RETURN)) return closeStorage(s, c, actions, true);
  if (top === 'unitreq' && code === KEY_ESCAPE) { actions.push(UNLOCK); return { ...s, unitReq: null }; } // cUnitReq::Process: событие 8, код 1
  if (top === 'msghist' && MSGHIST_KEYS.includes(code)) { actions.push(UNLOCK); return { ...s, msgHist: false }; } // этап 68: l, Escape, Return
  return s;
}

/** Горячие клавиши верхней полосы — id кнопки (ввод Realm берёт их из REALM_HOTKEYS; здесь — для лаборатории и тестов). */
export const hotkeyButton = (code: number): string | null => HOTKEY_BUTTON[code] ?? null;

/** Кадр (сообщение 0x40): поле суммы JewelBox (cViewedSlider::Process) — казна из состояния (c). Разгон зажатых стрелок ящиков
 *  cVOValueBox (Storage, Tharm1, Province Info) — общий (этап 38: app/shell.ts shellBoxFrame → realmPanelsRepeat). */
export function realmPanelsFrame(r: RealmPanelsState, down: string | null, c?: RealmPanelCtx | null): RealmPanelsState {
  if (r.diplomacy?.dialog && c) r = { ...r, diplomacy: jewelTick(r.diplomacy, down === 'dip-j-up', down === 'dip-j-down', treasury(c.state, c.tribe)) };
  return r;
}

/** Этап 38, М2: шаг разгона зажатой стрелки ящика верхнего окна (кнопка id, шаг n кадра cVOValueBox::vslot2) — тот же путь,
 *  что щелчок (команда кнопки и действие оболочки), с шагом n вместо 1. */
export function realmPanelsRepeat(r: RealmPanelsState, id: string, n: number, c: RealmPanelCtx): { state: RealmPanelsState; actions: RealmAction[] } {
  const top = realmPanelStack(r).at(-1);
  if (!top) return { state: r, actions: [] };
  const a = panelAction(top.panel, realmPanelCtx(c, top.province, null, top.pressed), id, n);
  if (!a) return { state: r, actions: [] };
  const actions: RealmAction[] = a.command ? [cmd(a.command)] : [];
  return { state: firedUi(r, a.ui, id, c, actions, n), actions };
}
