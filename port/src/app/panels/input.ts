// Ввод панелей провинции (этап 14): кнопки и горячие клавиши верхней полосы, боковой панели и Province Info →
// состояние интерфейса панелей (ShellState.prov) и команды ядра. Чистый код. Источники — view/panels/province/*.ts.
//
// Верхняя полоса провинции (FUN_080bc060, cVOProvince::Notify 0x80c0460) — что делают кнопки (📖):
//   map.raw (0x53, 3; сообщение 0xbb) — выход в Realm (FUN_081e72f0, как Escape);
//   5.raw (0xf2, 3; 0xb9) — Province Info (FUN_0807b7e0); клавиша i (0x14) — то же (FUN_081e2330);
//   build (0x168, 3; 0xb8; клавиша b = 0xd) — панель построек; sp (0x26f, 0; 0xc0; пробел = 0x51) — боковая панель;
//   sound (0x6c, 3; 0xba; o = 0x1a) — окно настроек, form (0x10b, 3; 0xc1; t) — построения, mo (0x124, 3; 0xbf; m = 0x18) —
//   миссии, sator (0x14f, 3; 0xc5; l = 0x17) — место рождения: окна/режимы не этого куска ❓ (не открываются).
// Кнопка постройки в сетке — выбор постройки для установки (переключатель); клик по карте — команда build (поля —
//   заготовка ядра: tribe, province, building = тип, x, y = клетка; уточнит этап 7). Кнопка dem.raw панели постройки —
//   окно cConfirmVO «BLDTEXT_DemConfirm», Yes — команда demolish. Команды панель не исполняет — их получает ядро в такте (модуль-заглушка отвечает unhandled).

import type { Command } from '../../core/index.ts';
import type { InputEvent, Region } from '../../input/index.ts';
import {
  BUILD_HOTKEY, selectedCastes, jobKnobAt, jobKnobBound, jobSliderPercent, jobSliderWeight, JOB_FILES, JOB_WIN, buildTypeName, selectedMen, INFO_HOTKEY, INFO_PANEL, inPanel, panelAction, panelRegions, sideBuild, sideBuilding, sideMen,
  sidePanelOf, sideToggle, selectedBuilding, bldMenEntries, bldMenNextPage, type PanelCtx, type PanelUi, type SidePanels, type SideState,
} from '../../view/panels/index.ts';
import { jobLockAt, jobLockIdle, type JobLockUi } from './job-lock.ts';
import { MOUSE_PATROL } from './patrol.ts';
import { storageClick, storageCommand, storageHoldStart, storageHoldTick, storagePanel, storageUiOf, STORAGE_HOTKEY, type StorageUi } from '../../view/panels/index.ts';
import type { ConfirmKind } from '../../view/panels/windows/index.ts';

// Province Info при открытии догоняет провинцию (FUN_0807b7e0: Province_Emulate, EatHealBirth, UpdateBirthRate,
// RecountResources, Governor_Run — stages/14-panels/src/notes/realm-info.md 📖), при закрытии с наместником пишет квоты
// обучения — это правила (этап 7), поэтому открытие и закрытие — команды-заготовки ядра (поля уточнит этап 7) ❓ имена.
declare module '../../core/command.ts' {
  interface CommandMap {
    /** Открыт Province Info: догон провинции до текущего дня (FUN_0807b7e0, стр. 2987–2998). */
    openProvinceInfo: { tribe: number; province: number };
    /** Закрыт Province Info: при наместнике — квоты обучения и Governor_Run (стр. 4207–4229). */
    closeProvinceInfo: { tribe: number; province: number };
  }
}

/** Команды открытия/закрытия Province Info по смене флага. */
export function infoCommands(before: boolean, after: boolean, c: { tribe: number; province: number }): Command[] {
  if (before === after) return [];
  return [{ type: after ? 'openProvinceInfo' : 'closeProvinceInfo', tribe: c.tribe, province: c.province }];
}

export const KEY_SPACE = 0x51; // число: eKeyCode пробел — кнопка sp (cVOAButton +0xbc = 0x51, FUN_080bc060)
export { BUILD_HOTKEY, INFO_HOTKEY };

/** Состояние панелей провинции в оболочке (сериализуемое). */
export interface PanelsState {
  side: SideState;
  /** Province Info открыт (экран поверх провинции). */
  info: boolean;
  /** Страница панели построек; выбранная для установки постройка (тип) или null. */
  buildPage: number;
  placing: number | null;
  /** Province Info: взятый бегунок ползунка работы наместника (cVOLittleDragBox +0x89) — работа, точка взятия (+0x8a),
   *  последнее отправленное значение ползунка в процентах (act, cVOLittleSlider +0x118). Нет — не тянут. */
  jobDrag?: { job: number; grab: number; act: number } | null;
  /** Панель людей постройки cVOBldMen открыта (кнопка emp, 0xd9) — страница (+0x3b8); нет / null — закрыта (этап 16).
   *  Закрывают emv (0xea) и tkhg (0xdb); next (0xda) листает по 9 (bld-men.ts). */
  bldMenPage?: number | null;
  /** Province Info: замки ползунков окна работ (вид +0x10c, память +0x94/+0x98 — job-lock.ts; этап 16, В1). */
  jobLock?: JobLockUi | null;
  /** Storage Limit поверх Province Info провинции (кнопка Limit, сообщение 0x801 → FUN_081ac4b0(prov); этап 16, В1). */
  storage?: StorageUi | null;
  /** Ползунок блока значков каст группы (cVOManBar +0x70; этап 16, В1 — menSliderStep): подключён, помечен к снятию (+0xbc),
   *  что показывала панель людей в прошлый раз. Нет — как при входе. */
  menSlider?: MenSlider;
}

export interface MenSlider { attached: boolean; flagged: boolean; kind: 'none' | 'one' | 'group' }
/** При входе: ползунок подключён конструктором и помечен ❓ (FUN_080cd200 с пустым выделением — так объясняются кадры: виден
 *  у первой группы после входа, не виден после консоли). */
const MEN_SLIDER_ENTRY: MenSlider = { attached: true, flagged: true, kind: 'none' };
const SLIDER_CASTES = 3; // число: FUN_080cd200 — каст − 3 < 1: снять

/** Ползунок блока значков (FUN_080cd200 0x80cd200 📖; когда снимается помеченный — по кадрам ✅, механизм RemoveTree libmvos):
 *  панель группы при каст > 3 — подключить; при ≤ 3 — пометить (если подключён); помеченный снимается (1) при модальном окне
 *  (консоль, Province Info — кадры a5 этапа 14) и (2) когда панель группы подключается заново после панели одного (кадры
 *  v1-new ms-a, ms-b; men.ts этапа 14 — «группа после одиночки»). `infoOpened` — Province Info открылся этим событием. */
export function menSliderStep(p: PanelsState, c: PanelCtx, selected: readonly number[], infoOpened: boolean): PanelsState {
  let s = p.menSlider ?? MEN_SLIDER_ENTRY;
  const remove = (x: MenSlider): MenSlider => (x.flagged ? { ...x, attached: false, flagged: false } : x);
  if (infoOpened) s = remove(s);
  const men = selectedMen({ ...c, ui: { ...c.ui, selectedMen: selected } });
  const kind = men.length === 0 ? 'none' : men.length === 1 ? 'one' : 'group';
  if (kind === 'group') {
    const n = selectedCastes(men).length;
    s = n > SLIDER_CASTES ? { ...s, attached: true, flagged: false } : s.attached ? { ...s, flagged: true } : s;
    if (s.kind === 'one') s = remove(s);
  }
  s = { ...s, kind };
  const o = p.menSlider;
  return o && o.attached === s.attached && o.flagged === s.flagged && o.kind === s.kind ? p : { ...p, menSlider: s };
}

export const panelsIdle = (open: boolean): PanelsState => ({ side: { open, child: 'men' }, info: false, buildPage: 0, placing: null });

/** PanelUi для вида из состояния оболочки. */
export function panelUi(p: PanelsState, sel: { selectedMen: readonly number[]; selectedBuilding: number | null }, down: string | null): PanelUi {
  return { selectedMen: sel.selectedMen, selectedBuilding: sel.selectedBuilding, buildPage: p.buildPage, down,
    pressed: p.placing !== null ? [`build-${p.placing}`] : [], ...(p.bldMenPage !== undefined && p.bldMenPage !== null ? { bldMenPage: p.bldMenPage } : {}),
    ...(p.jobLock?.shown.length ? { jobLocked: p.jobLock.shown } : {}), ...(p.menSlider && !p.menSlider.attached ? { menSliderGone: true } : {}) };
}

/** Кнопки панелей для ввода: Province Info (весь экран) или открытый ребёнок боковой панели. */
export function panelInputRegions(p: PanelsState, c: PanelCtx, panels: SidePanels): Region[] {
  if (p.storage) return panelRegions(storagePanel(p.storage), c); // верхнее окно — ему ввод
  if (p.info) return panelRegions(INFO_PANEL, c);
  const sp = sidePanelOf(p.side, panels);
  return sp ? panelRegions(sp, c) : [];
}

/** Точка занята панелью (клик не идёт на карту). */
export function panelCovers(p: PanelsState, panels: SidePanels, x: number, y: number): boolean {
  if (p.info) return true;
  const sp = sidePanelOf(p.side, panels);
  return !!sp && inPanel(sp, x, y);
}

/** selection — новое выделение людей (блок значков каст группы, cVOManBar::Notify 0x80cc880 → труба 0x10 (каста, сколько;
 *  0 — всех), FUN_081c0670 снимает первых в порядке выделения): портрет 0x14 + каста (обычный щелчок, параметр 1) — снять
 *  всю касту ✅ кадры a5-s6-year only-*; «−» 0x45 + каста — снять одного; у порта выделение — состояние оболочки. */
export interface PanelResult { state: PanelsState; commands: Command[]; selection?: number[]; /** cProvince.mouseState (patrol — 1) */ mouse?: 1; confirm?: { kind: ConfirmKind; command: Command } }

/** «Оставить только касту» (этап 16, В1): отпускание правой кнопки (sInput 4/3) на портрете касты блока значков —
 *  cVOManPic::Process 0x80d6910 (IsInFocus) шлёт сообщение 0x14 + каста с параметром 2; cVOManBar::Notify 0x80cc880 при
 *  параметре ≠ 1 снимает из выделения все прочие касты (труба 0x10 (каста, 0) по каждой выделенной касте, кроме этой).
 *  Новое выделение — только люди этой касты; не портрет — null. */
export function panelRightUp(p: PanelsState, c: PanelCtx, panels: SidePanels, x: number, y: number): number[] | null {
  const r = panelInputRegions(p, c, panels).find(g => /^men-caste-\d+$/.test(g.id) && x >= g.rect.x && y >= g.rect.y && x < g.rect.x + g.rect.w && y < g.rect.y + g.rect.h);
  if (!r) return null;
  const caste = Number(r.id.slice('men-caste-'.length));
  return selectedMen(c).filter(m => m.caste === caste).map(m => m.index);
}

/** Сработала кнопка панели (id элемента) → новое состояние и команды ядра. */
export function panelFired(p: PanelsState, c: PanelCtx, panels: SidePanels, id: string): PanelResult {
  const panel = p.storage ? storagePanel(p.storage) : p.info ? INFO_PANEL : sidePanelOf(p.side, panels);
  const a = panel ? panelAction(panel, c, id) : null;
  if (!a) return { state: p, commands: [] };
  let s = p;
  // Storage Limit (cPricesPanel, view/panels/realm/storage.ts): Limit — открыть по провинции; ▲/▼ — ящик; Ok — лимиты и закрыть
  if (a.ui === 'info-limit') return { state: { ...s, storage: storageUiOf(c.state, c.province) }, commands: [] };
  if (a.ui === 'storage-click' && s.storage) return { state: { ...s, storage: storageClick(s.storage, id) ?? s.storage }, commands: [] };
  if (a.ui === 'storage-ok' && s.storage) return { state: { ...s, storage: null }, commands: [storageCommand(s.storage, c.tribe)] };
  if (a.ui === 'info-close') s = { ...s, info: false, jobLock: null }; // окно работ — локальный объект Province Info
  if (a.command?.type === 'setGovernor' && !a.command.on && s.jobLock) s = { ...s, jobLock: { ...s.jobLock, shown: [] } }; // 0x802: FUN_08084130
  else if (a.ui === 'build-page') s = { ...s, buildPage: s.buildPage ? 0 : 1, placing: null };
  else if (a.ui === 'bld-men') s = { ...s, bldMenPage: 0 }; // emp (0xd9): FUN_080fa880 + cVOBldMen
  else if (a.ui === 'bld-men-close') s = { ...s, bldMenPage: null }; // emv (0xea) / tkhg (0xdb): cVOBldMen убрать, FUN_080f9120
  else if (a.ui === 'bld-men-next') { // next (0xda): страница + 9, нет записи — 0
    const b = selectedBuilding(c);
    s = { ...s, bldMenPage: b ? bldMenNextPage(bldMenEntries(c, b), s.bldMenPage ?? 0) : 0 };
  }
  else if (a.ui?.startsWith('place:')) {
    const t = Number(a.ui.slice('place:'.length));
    s = { ...s, placing: s.placing === t ? null : t };
  }
  if (a.ui === 'man-patrol') return { state: s, commands: [], mouse: MOUSE_PATROL }; // cVOCommandPanel::Notify 0x12 (этап 16, В1)
  let selection: number[] | undefined;
  const sel = /^men-(off|dec):(\d+)$/.exec(a.ui ?? '');
  if (sel) {
    const caste = Number(sel[2]), men = selectedMen(c);
    const drop = men.filter(m => m.caste === caste).slice(0, sel[1] === 'dec' ? 1 : undefined).map(m => m.index); // число: «−» — один
    selection = men.filter(m => !drop.includes(m.index)).map(m => m.index);
  }
  // кнопка с подтверждением (ui «confirm:<вид>», dem.raw — cVOBldPanel::Notify 0xc3): команда — после Yes окна cConfirmVO
  // понизить (cVOSelectedMan / cVOSelectedMen::Notify, сообщение 0xe) — так же: окно BLDTEXT_DemoteConfirm(2), Yes — menOrder demote
  const ck = /^confirm:(demolish|demote|demote2)$/.exec(a.ui ?? '');
  if (ck && a.command) return { state: s, commands: [], confirm: { kind: ck[1] as ConfirmKind, command: a.command } };
  return { state: s, commands: a.command ? [a.command] : [], selection };
}

/** Кнопки верхней полосы, относящиеся к панелям (id prov-…). */
export function topBarFired(p: PanelsState, id: string): PanelsState {
  if (id === 'prov-info') return { ...p, info: true };
  if (id === 'prov-build') return { ...p, side: sideBuild(p.side), placing: null };
  if (id === 'prov-sp') return { ...p, side: sideToggle(p.side) };
  return p;
}

/** Клавиша i (FUN_081e2330 case 0x14 → FUN_0807b7e0). Province Info открыт — клавиши провинции молчат ❓. */
export function panelKey(p: PanelsState, code: number): PanelsState {
  if (p.info) return p;
  if (code === INFO_HOTKEY) return { ...p, info: true };
  return p; // b и пробел — горячие клавиши самих кнопок build / sp (cVOAButton +0xbc) → topBarFired
}

/** Выделение изменилось (FUN_081e0510): своя постройка — панель постройки; люди / снято — панель людей. */
export function selectionChanged(p: PanelsState, building: number | null, menChanged: boolean): PanelsState {
  if (building !== null) return { ...p, side: sideBuilding(p.side) };
  if (menChanged) return { ...p, side: sideMen(p.side) };
  return p;
}

/** Клик по карте при выбранной постройке → команда build (клетка под курсором). */
export function placeCommand(p: PanelsState, c: PanelCtx, cell: { x: number; y: number }): Command | null {
  if (p.placing === null) return null;
  return { type: 'build', tribe: c.tribe, province: c.province, building: p.placing, x: cell.x, y: cell.y };
}

export const placingName = (p: PanelsState): string | null => (p.placing === null ? null : buildTypeName(p.placing));

/** Кадр при открытом Storage Limit провинции: автоповтор зажатой стрелки (cVOValueBox vslot2 0x8080740, сообщение 0x40) —
 *  как у окна Realm (app/panels/realm.ts realmPanelsFrame). */
export function infoStorageFrame(p: PanelsState, down: string | null): PanelsState {
  const st = p.storage;
  if (!st) return p;
  const m = down ? /^sto-(up|down)-(\d)$/.exec(down) : null;
  if (!m) return st.hold ? { ...p, storage: { ...st, hold: null } } : p;
  const row = Number(m[2]), dir = m[1] === 'up' ? 1 : -1;
  const h = st.hold;
  return { ...p, storage: !h || h.row !== row || h.dir !== dir ? storageHoldStart(st, row, dir) : storageHoldTick(st) };
}

/** Под окном Storage Limit Province Info не обновляет фокус: кнопка Limit, которой окно открыли, остаётся светлой (Add
 *  8, 8, 8) ✅ кадры v1-new/limit, limit-up (без фокуса — 2075 пикс. кнопки). */
export const LIMIT_FOCUS = 'info-limit';
const STORAGE_CLOSE = [STORAGE_HOTKEY, 1, 0x48]; // число: eKeyCode p, Escape (1), Return (0x48) — cPricesPanel::Process 0x82d86a0
const LEFT = 0, RIGHT = 2; // число: левая и правая кнопки мыши (MouseEvent.button)

/** Ползунок работы окна наместника (Province Info; view/panels/province/info-windows.ts — адреса оригинала): нажатие на
 *  бегунке — взять и послать текущее положение; движение взятого — новое положение, если проценты сменились; отпускание —
 *  отпустить. Команда jobSlider (вес ×100) — у экономики (cJobHandler::SetJobKeepSum); перерисовка — по состоянию.
 *  Нажатие шлёт текущее положение: так ведёт себя оригинал при перетаскивании — ✅ эталон e7-govslide этапа 7 (Э13). */
export function jobSliderInput(p: PanelsState, c: PanelCtx, e: InputEvent): { state: PanelsState; commands: Command[] } {
  const send = (job: number, pct: number): Command => ({ type: 'jobSlider', tribe: c.tribe, province: c.province, job, value: jobSliderWeight(pct) });
  if (!p.info) return { state: p.jobDrag ? { ...p, jobDrag: null } : p, commands: [] };
  if (p.storage) { // Storage Limit поверх: Process 0x82d86a0 — p / Escape / Return = Ok; остальное окну работ не идёт
    if (e.kind === 'key' && STORAGE_CLOSE.includes(e.code)) return { state: { ...p, storage: null }, commands: [storageCommand(p.storage, c.tribe)] };
    return { state: p, commands: [] };
  }
  if (e.kind === 'down' && e.button === RIGHT) { // замок работы (этап 16, В1): sInput 4/2 — job-lock.ts
    const r = jobLockAt(c, p.jobLock ?? jobLockIdle(), e.x, e.y);
    return r ? { state: { ...p, jobLock: r.ui }, commands: [r.command] } : { state: p, commands: [] };
  }
  if (e.kind === 'down' && e.button === LEFT) {
    const k = jobKnobAt(c, e.x, e.y);
    if (!k) return { state: p, commands: [] };
    const pct = jobSliderPercent(k.knobX, c.res.image(JOB_FILES.knob).width);
    return { state: { ...p, jobDrag: { job: k.job, grab: k.grab, act: pct } }, commands: [send(k.job, pct)] };
  }
  const d = p.jobDrag;
  if (!d) return { state: p, commands: [] };
  if (e.kind === 'up' && e.button === LEFT) return { state: { ...p, jobDrag: null }, commands: [] };
  if (e.kind !== 'move') return { state: p, commands: [] };
  const w = c.res.image(JOB_FILES.knob).width;
  const pct = jobSliderPercent(jobKnobBound(e.x - JOB_WIN.x - d.grab, w), w);
  if (pct === d.act) return { state: p, commands: [] };
  return { state: { ...p, jobDrag: { ...d, act: pct } }, commands: [send(d.job, pct)] };
}
