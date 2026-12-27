// Ввод панелей провинции (этап 14): кнопки и горячие клавиши верхней полосы, боковой панели и Province Info →
// состояние интерфейса панелей (ShellState.prov) и команды ядра. Чистый код. Источники — view/panels/province/*.ts.
//
// Верхняя полоса провинции (FUN_080bc060, cVOProvince::Notify 0x80c0460) — что делают кнопки (📖):
//   map.raw (0x53, 3; сообщение 0xbb) — выход в Realm (FUN_081e72f0, как Escape);
//   5.raw (0xf2, 3; 0xb9) — Province Info (FUN_0807b7e0); клавиша i (0x14) — то же (FUN_081e2330);
//   build (0x168, 3; 0xb8; клавиша b = 0xd) — панель построек; sp (0x26f, 0; 0xc0; пробел = 0x51) — боковая панель;
//   sound (0x6c, 3; 0xba; o = 0x1a) — окно настроек, form (0x10b, 3; 0xc1; t) — построения, mo (0x124, 3; 0xbf; m = 0x18) —
//   миссии; sator (0x14f, 3; 0xc5; l = 0x17) — лагерь Caravan Camp (этап 20, ниже TENT).
// Кнопка постройки в сетке — выбор постройки для установки (переключатель); клик по карте — команда build (поля —
//   заготовка ядра: tribe, province, building = тип, x, y = клетка; уточнит этап 7). Кнопка dem.raw панели постройки —
//   окно cConfirmVO «BLDTEXT_DemConfirm», Yes — команда demolish. Команды панель не исполняет — их получает ядро в такте (модуль-заглушка отвечает unhandled).

import { BUILDING_TYPES, type Command } from '../../core/index.ts';
import type { InputEvent, Region } from '../../input/index.ts';
import { SCREEN_W } from '../../view/frame.ts';
import {
  BUILD_HOTKEY, infoDragTo, infoListAt, infoThumbAt, infoWheel, INFO_SCROLL_IDLE, type InfoScroll, jobKnobAt, jobKnobBound, jobSliderAct, jobSliderPercent, jobSliderWeight, JOB_FILES, JOB_WIN, buildTypeName, selectedMen, INFO_HOTKEY, INFO_PANEL, inPanel, panelAction, panelRegions, sideBuild, sideBuilding, sideMen,
  sidePanelOf, sideToggle, selectedBuilding, bldMenEntries, bldMenNextPage, trashCommands, trashStep, type PanelCtx, type PanelUi, type SidePanels, type SideState,
} from '../../view/panels/index.ts';
import { jobLockAt, type JobLockUi } from './job-lock.ts';
import type { MenSlider } from './men-slider.ts';
import { MOUSE_PATROL } from './patrol.ts';
import { BLDSEL_TYPES, CHARINFO_UI, bldselLayout, storageClick, storageCommand, storagePanel, storageUiOf, INFO_CLOSE_KEYS, STORAGE_HOTKEY, type StorageUi } from '../../view/panels/index.ts';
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
  /** Этап 31, Г2: постройка «в руке», но каста ещё не выбрана — панель выбора cVOBuildingSelection, mouseState 0 (FUN_080fd6c0):
   *  щелчок по карте не ставит. */
  choosing?: boolean;
  /** Этап 31, Г2: каста, выбранная для постройки «в руке» (FUN_080fc760: SetEducatedType ghost'а) — после постановки — команда setEducation. */
  placingCaste?: number | null;
  /** Этап 31, Г2: сетка после выбора касты — кнопки сетки заново, нажатой нет (FUN_080fd5d0 → FUN_080dcf10) ✅ кадры bldsel. */
  gridReleased?: boolean;
  /** Province Info: взятый бегунок ползунка работы наместника (cVOLittleDragBox +0x89) — работа, точка взятия (+0x8a),
   *  последнее отправленное значение ползунка в процентах (act, cVOLittleSlider +0x118) и вес работы, при котором оно
   *  отправлено (act — null: ещё не слали). Нет — не тянут. */
  jobDrag?: { job: number; grab: number; act: number | null; at: number } | null;
  /** Панель людей постройки cVOBldMen открыта (кнопка emp, 0xd9) — страница (+0x3b8); нет / null — закрыта (этап 16).
   *  Закрывают emv (0xea) и tkhg (0xdb); next (0xda) листает по 9 (bld-men.ts). */
  bldMenPage?: number | null;
  /** Province Info: замки ползунков окна работ (вид +0x10c, память +0x94/+0x98 — job-lock.ts; этап 16, В1). */
  jobLock?: JobLockUi | null;
  /** Storage Limit поверх Province Info провинции (кнопка Limit, сообщение 0x801 → FUN_081ac4b0(prov); этап 16, В1). */
  storage?: StorageUi | null;
  /** Ползунок блока значков каст группы (cVOManBar +0x70; этап 16, В1; этап 40 — menSliderStep): подключён, прокрутка, бегунок,
   *  что показывала панель людей в прошлый раз. Нет — как при входе. */
  menSlider?: MenSlider;
  /** Province Info: значения Trash по работам (cVOValueBox окон строк; этап 16, В2) — живут, пока окно открыто. */
  trash?: number[] | null;
  /** Province Info: прокрутка списков построек и людей (этап 78, замечание 49; view info.ts) — живёт, пока окно открыто
   *  (FUN_0807b7e0 строит списки заново: значение 0, бегунок вверху). */
  infoScroll?: InfoScroll | null;
  /** Province Info: взятый бегунок списка (cVODragBox +0x89) — список и точка взятия (+0x8e). Нет — не тянут. */
  infoDrag?: { list: number; grab: number } | null;
}

export { menSliderInput, menSliderStep, type MenSlider } from './men-slider.ts';
import { MEN_ENTRY_VALUE } from './men-slider.ts';

export const panelsIdle = (open: boolean): PanelsState => ({ side: { open, child: 'men' }, info: false, buildPage: 0, placing: null });

/** PanelUi для вида из состояния оболочки. */
export function panelUi(p: PanelsState, sel: { selectedMen: readonly number[]; selectedBuilding: number | null }, down: string | null): PanelUi {
  return { selectedMen: sel.selectedMen, selectedBuilding: sel.selectedBuilding, buildPage: p.buildPage, down, placing: p.placing,
    pressed: p.placing !== null && !p.gridReleased ? [`build-${p.placing}`] : [], ...(p.bldMenPage !== undefined && p.bldMenPage !== null ? { bldMenPage: p.bldMenPage } : {}),
    ...(p.jobLock?.shown.length ? { jobLocked: p.jobLock.shown } : {}),
    menScroll: { value: p.menSlider?.value ?? MEN_ENTRY_VALUE, thumb: p.menSlider?.thumb ?? 0 }, // этап 38: прокрутка блока значков
    ...(p.trash ? { trash: p.trash } : {}), ...(p.infoScroll ? { infoScroll: p.infoScroll } : {}) };
}

/** Кнопки панелей для ввода: Province Info (весь экран) или открытый ребёнок боковой панели. `off` — сдвиг боковой панели
 *  посреди выезда (этап 24: дети едут с ней — cVObject::CalcAbsCoordTree в vslot2 0x080fd1e0); ушедшие за край экрана — нет.
 *  Этап 53: `fw` — ширина кадра (широкая провинция: `off` включает сдвиг панели к правому краю fw − 800). */
export function panelInputRegions(p: PanelsState, c: PanelCtx, panels: SidePanels, off = 0, fw = SCREEN_W): Region[] {
  if (p.storage) return panelRegions(storagePanel(p.storage), c); // верхнее окно — ему ввод
  if (p.info) return panelRegions(INFO_PANEL, c);
  const rs = panelRegions(panels[p.side.child], c);
  // этап 69: скрытая (или уехавшая за край) панель — только горячие клавиши её кнопок, без места на экране. Клавишу кнопке
  // отдаёт cVObject::ProcessTree (libmvos 0x8cb80) по маске событий +0x54, без проверки видимости; cVOAButton::Process
  // (0x472f0, событие 8) смотрит только код +0xbc, модификатор +0xc0 и блокировку +0xb5; скрытие панели (FUN_080bf160) —
  // флаги выезда, из дерева панель не снимается (cVOSidePanel::vslot2 0x80fd1e0) 📖
  const keysOnly = (r: Region): Region => ({ ...r, rect: { x: r.rect.x, y: r.rect.y, w: 0, h: 0 } });
  if (!p.side.open) return rs.filter(r => r.hotkey).map(keysOnly);
  return off ? rs.map(r => ({ ...r, rect: { ...r.rect, x: r.rect.x + off } })).flatMap(r => (r.rect.x < fw ? [r] : r.hotkey ? [keysOnly(r)] : [])) : rs;
}

/** Точка занята панелью (клик не идёт на карту). */
export function panelCovers(p: PanelsState, panels: SidePanels, x: number, y: number, off = 0): boolean {
  if (p.info) return true;
  const sp = sidePanelOf(p.side, panels);
  return !!sp && inPanel(sp, x - off, y);
}

/** selection — новое выделение людей (блок значков каст группы, cVOManBar::Notify 0x80cc880 → труба 0x10 (каста, сколько;
 *  0 — всех), FUN_081c0670 снимает первых в порядке выделения): портрет 0x14 + каста (обычный щелчок, параметр 1) — снять
 *  всю касту ✅ кадры a5-s6-year only-*; «−» 0x45 + каста — снять одного; у порта выделение — состояние оболочки. */
export interface PanelResult { state: PanelsState; commands: Command[]; selection?: number[]; /** cProvince.mouseState (patrol — 1) */ mouse?: 1; confirm?: { kind: ConfirmKind; command: Command };
  /** Этап 85: портрет панели одного (или клавиша c) — окно Character Info этого человека (Man.index). */
  charPanel?: number }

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

/** Сработала кнопка панели (id элемента) → новое состояние и команды ядра. n — шаг ящика cVOValueBox за кадр разгона
 *  зажатой стрелки (этап 38, М2: app/shell.ts shellBoxFrame); щелчок — 1. */
export function panelFired(p: PanelsState, c: PanelCtx, panels: SidePanels, id: string, n = 1): PanelResult {
  const panel = p.storage ? storagePanel(p.storage) : p.info ? INFO_PANEL : panels[p.side.child]; // этап 69: и скрытой панели — по горячей клавише
  const a = panel ? panelAction(panel, c, id, n) : null;
  if (!a) return { state: p, commands: [] };
  let s = p;
  // Storage Limit (cPricesPanel, view/panels/realm/storage.ts): Limit — открыть по провинции; ▲/▼ — ящик; Ok — лимиты и закрыть
  if (a.ui === 'info-limit') return { state: { ...s, storage: storageUiOf(c.state, c.province) }, commands: [] };
  if (a.ui === 'storage-click' && s.storage) return { state: { ...s, storage: storageClick(s.storage, id, n) ?? s.storage }, commands: [] };
  if (a.ui === 'storage-ok' && s.storage) return { state: { ...s, storage: null }, commands: [storageCommand(s.storage, c.tribe)] };
  const t = trashStep(c, a.ui, s.trash, n); // Trash ± — только окно (cVOValueBox::Notify; разгон — шаг n)
  if (t) return { state: { ...s, trash: t }, commands: [] };
  if (a.ui === 'info-close') { // окно работ — локальный объект Province Info; Trash — при закрытии (FUN_080853f0)
    s = { ...s, info: false, jobLock: null, trash: null, infoScroll: null, infoDrag: null };
    return { state: s, commands: [...trashCommands(c, p.trash), ...(a.command ? [a.command] : [])] };
  }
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
    // cVOBuildings::Notify: в руку (повторный щелчок у порта — снять); типы BLDSEL_TYPES — 0xed: панель выбора касты (FUN_080fd6c0)
    const clear = { choosing: false, placingCaste: null, gridReleased: false };
    s = s.placing === t && !s.gridReleased && !BLDSEL_TYPES.has(t) ? { ...s, ...clear, placing: null }
      : BLDSEL_TYPES.has(t) ? { ...s, ...clear, placing: t, choosing: true, side: { ...s.side, child: 'bldsel' } }
      : { ...s, ...clear, placing: t };
  }
  else if (a.ui?.startsWith('bldsel:') && s.placing !== null) { // FUN_080fc760: каста постройке «в руке» (у типов с раскладкой), FUN_080fd5d0 — сетка, mouseState 5
    const cs = Number(a.ui.slice('bldsel:'.length));
    s = { ...s, choosing: false, gridReleased: true, placingCaste: bldselLayout(s.placing).set ? cs : null, side: { ...s.side, child: 'build' } };
  }
  if (a.ui === 'man-patrol') return { state: s, commands: [], mouse: MOUSE_PATROL }; // cVOCommandPanel::Notify 0x12 (этап 16, В1)
  if (a.ui?.startsWith(CHARINFO_UI)) return { state: s, commands: [], charPanel: Number(a.ui.slice(CHARINFO_UI.length)) }; // этап 85: cVOManInfo::Notify 0x80c6c00 (id 0x14) — окно cVOCharPanel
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
  if (id === 'prov-info') return { ...p, info: true, infoScroll: null, infoDrag: null };
  if (id === 'prov-build') return { ...p, side: sideBuild(p.side), placing: null, choosing: false, placingCaste: null, gridReleased: false };
  if (id === 'prov-sator') return { ...p, placing: p.placing === TENT ? null : TENT }; // лагерь (этап 20): 0xc5 — переключатель
  if (id === 'prov-sp') return { ...p, side: sideToggle(p.side) };
  return p;
}

/** Клавиша i (FUN_081e2330 case 0x14 → FUN_0807b7e0). Province Info открыт — клавиши провинции молчат ❓. */
export function panelKey(p: PanelsState, code: number): PanelsState {
  if (p.info) return p;
  if (code === INFO_HOTKEY) return { ...p, info: true, infoScroll: null, infoDrag: null };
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

/** Лагерь Caravan Camp (cBld_Tent, тип 0x34): кнопка sator (0x14f, 3) / клавиша l — cVOProvince::Notify 0xc5 (параметр ≠ 0 —
 *  палатка «в руке», mouseState 5; 0 — убрать); щелчок по карте — постановка тем же путём, что у стройки (команда build),
 *  после неё кнопка отпущена и рука пуста (cProvince 0x81e1290 case 5: Release DAT_085a7640, mouseState 0) 📖. */
export const TENT = BUILDING_TYPES.indexOf('Tent');
export const placingCamp = (p: PanelsState): boolean => p.placing === TENT;
/** Стадия картинки постройки «в руке» (+0xa8): кнопки стройки — 2 (cVOBuildings, после cProvince vslot10 `+0xa8 := 2`),
 *  лагерь (cVOProvince 0xc5) — 0 из конструктора cBuilding 📖, ✅ кадры k_ghost.py (этап 51, кр. 14) и tent_frames.py. */
export const ghostStage = (type: number): number => type === TENT ? 0 : 2; // число: стадия +0xa8

export const placingName = (p: PanelsState): string | null => (p.placing === null ? null : buildTypeName(p.placing));

/** Под окном Storage Limit Province Info не обновляет фокус: кнопка Limit, которой окно открыли, остаётся светлой (Add
 *  8, 8, 8) ✅ кадры v1-new/limit, limit-up (без фокуса — 2075 пикс. кнопки). */
export const LIMIT_FOCUS = 'info-limit';
const STORAGE_CLOSE = [STORAGE_HOTKEY, 1, 0x48]; // число: eKeyCode p, Escape (1), Return (0x48) — cPricesPanel::Process 0x82d86a0
const INFO_OK = 'info-ok'; // кнопка OK Province Info (view/panels/province/info.ts)
const LEFT = 0, RIGHT = 2; // число: левая и правая кнопки мыши (MouseEvent.button)

/** Ползунок работы окна наместника (Province Info; view/panels/province/info-windows.ts — адреса оригинала): нажатие на
 *  бегунке — только взять; движение взятого — новое положение, если проценты не равны act; отпускание — отпустить. Команда jobSlider (вес ×100) — у экономики (cJobHandler::SetJobKeepSum); перерисовка — по состоянию.
 *  Нажатие без движения веса не меняет ✅ эталон e105-sliders (p10-press; этап 105 — раньше порт слал текущее положение).
 *  act каждый кадр ставится по весу работы (FUN_08084180): команда исполнена — act = вес / 100, ещё нет — посланное. */
export function jobSliderInput(p: PanelsState, c: PanelCtx, e: InputEvent): { state: PanelsState; commands: Command[] } {
  const send = (job: number, pct: number): Command => ({ type: 'jobSlider', tribe: c.tribe, province: c.province, job, value: jobSliderWeight(pct) });
  if (!p.info) return { state: p.jobDrag ? { ...p, jobDrag: null } : p, commands: [] };
  // Storage Limit поверх: Process 0x82d86a0 — p / Escape / Return = Ok; остальное окну работ не идёт. Клавишу получает и цикл
  // Province Info (FUN_0807b7e0; родитель — раньше модального ребёнка, ProcessTree 0x8cb80): Escape и Return закрывают оба окна
  // с записью лимитов, i — оба без записи, p — только Storage ✅ этап 89 (work/89-escape-exit/frames/pinfo)
  if (p.storage) {
    if (e.kind !== 'key') return { state: p, commands: [] };
    const st = { ...p, storage: null }, limits = STORAGE_CLOSE.includes(e.code) ? [storageCommand(p.storage, c.tribe)] : [];
    if (INFO_CLOSE_KEYS.includes(e.code)) { const r = panelFired(st, c, {} as SidePanels, INFO_OK); return { state: r.state, commands: [...limits, ...r.commands] }; }
    if (limits.length) return { state: st, commands: limits };
    return { state: p, commands: [] };
  }
  if (e.kind === 'down' && e.button === RIGHT) { // замок работы (этап 16, В1): sInput 4/2 — job-lock.ts
    const r = jobLockAt(c, p.jobLock ?? null, e.x, e.y);
    return r ? { state: { ...p, jobLock: r.ui }, commands: [r.command] } : { state: p, commands: [] };
  }
  if (e.kind === 'down' && e.button === LEFT) {
    const k = jobKnobAt(c, e.x, e.y);
    if (!k) return { state: p, commands: [] };
    return { state: { ...p, jobDrag: { job: k.job, grab: k.grab, act: null, at: 0 } }, commands: [] };
  }
  const d = p.jobDrag;
  if (!d) return { state: p, commands: [] };
  if (e.kind === 'up' && e.button === LEFT) return { state: { ...p, jobDrag: null }, commands: [] };
  if (e.kind !== 'move') return { state: p, commands: [] };
  const w = c.res.image(JOB_FILES.knob).width;
  const pct = jobSliderPercent(jobKnobBound(e.x - JOB_WIN.x - d.grab, w), w);
  const value = c.state.save.game.realm.provinces.items[c.province]?.jobs.find(j => j.type === d.job)?.value ?? 0;
  if (pct === (d.act !== null && d.at === value ? d.act : jobSliderAct(value))) return { state: p, commands: [] };
  return { state: { ...p, jobDrag: { ...d, act: pct, at: value } }, commands: [send(d.job, pct)] };
}

/** Этап 78, замечание 49: бегунки списков построек и людей Province Info (cVODragBox::Process libmvos 0x97ed0 — view info.ts):
 *  левая нажата в бегунке — взят; движение взятого — бегунок и значение (область списка в y = −значение); левая отпущена — не
 *  взят. Щелчок по дорожке и клавиши — ничего (у оригинала так же). Под окном Storage Limit — ничего. */
export function infoScrollInput(p: PanelsState, c: PanelCtx, e: InputEvent): PanelsState {
  if (!p.info || p.storage) return p.infoDrag ? { ...p, infoDrag: null } : p;
  const sc = p.infoScroll ?? INFO_SCROLL_IDLE;
  if (e.kind === 'down' && e.button === LEFT) { const g = infoThumbAt(c, sc, e.x, e.y); return g ? { ...p, infoDrag: g } : p; }
  const d = p.infoDrag;
  if (!d) return p;
  if (e.kind === 'up' && e.button === LEFT) return { ...p, infoDrag: null };
  if (e.kind !== 'move') return p;
  const n = infoDragTo(c, d.list, d.grab, e.y), was = sc[d.list]!;
  if (n.value === was.value && n.thumb === was.thumb) return p;
  return { ...p, infoScroll: d.list === 0 ? [n, sc[1]] : [sc[0], n] };
}

/** Этап 78, веб-режим (модификация; stages/78-feedback-16/out/differences-49.md): колесо над списком Province Info — сдвиг на
 *  px пикс. (view infoWheel). Не над списком, окно закрыто, Storage Limit поверх, бегунок взят — null (колесо не забрано). */
export function infoWheelInput(p: PanelsState, c: PanelCtx, x: number, y: number, px: number): PanelsState | null {
  if (!p.info || p.storage || p.infoDrag) return null;
  const i = infoListAt(c, x, y);
  if (i === null) return null;
  const sc = p.infoScroll ?? INFO_SCROLL_IDLE, n = infoWheel(c, sc[i]!, i, px);
  return { ...p, infoScroll: i === 0 ? [n, sc[1]] : [sc[0], n] };
}
