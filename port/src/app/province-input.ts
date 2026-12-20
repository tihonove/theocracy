// Ввод на экране провинции → камера, вид, выделение (состояние оболочки ShellState.prov) и команды ядра. Чистый код.
// Источник — theocracy.real 📖 (адреса в комментариях); числа скорости — поле сохранения settings51 (cGameInfo+0x51,
// «скорость прокрутки», из .gamesettings; 80 в эталоне ✅) — констант баланса здесь нет.
//
// Прокрутка — обработчик карты провинции FUN_081e76e0 (сообщения 2 «упор в край» и 0x40 «кадр») + FUN_081e75b0 (клавиши):
//   скорость мыши mv (DAT_084c9fe7/feb) и клавиш kv (DAT_084c9fef/ff3) — пикселей за кадр провинции;
//   кадр: стрелки (матрица клавиш cIntuition +0x6e вверх, +0x6f вправо, +0x70 вниз, +0x71 влево = +0x3c + eKeyCode 0x32…0x35)
//     kv.x ∓= (S·32)/100, kv.y ∓= S/5 (S = settings51); режим прокрутки 1 (ставится при входе в провинцию, RealMode
//     cProvince.c ~18834: DAT_0865a974 = 1): курсор в столбце 0 / 799 → mv.x = ∓S/2, в строке 0 / 599 → mv.y = ∓S/2;
//     камера += kv + mv, границы BoundCoord (FUN_081d90a0 / FUN_081d9190); затем все четыре скорости делятся на 2
//     (деление C — к нулю). Сообщение 2 (упор мыши в край — перебег за край экрана, cIntuition::RefreshPointerPos
//     +0x1c/+0x20) в режиме 1 ставит mv = перебег, если он больше по модулю: в браузере перебега нет ❓ (assumptions.md).
//   Кадр «сообщения 0x40» на экране провинции — кадр её цикла (FUN_080bb590 → cProvince::Do, раз в 83 333 мкс, time.md) —
//     поэтому шаг прокрутки — кадр провинции ядра (provinceFrameDue, PROVINCE_FRAME_US), не кадр браузера: своего
//     накопителя у ввода нет, приложение зовёт provScrollFrame в такт кадра ядра (shell.ts shellProvinceFrame, этап 18).
// Вид (FUN_081e2330 — клавиши провинции; FUN_080bc060 — кнопки верхней полосы, обработчик 0x80c10a6…):
//   F1 (eKeyCode 0x26) — FUN_081d8970(точка курсора): из дальнего — ближний с центром в точке; с Shift — справка (нет);
//   F2 (0x27) — FUN_081d8c30: ближний → дальний; F3 (0x28) — FUN_081d8ed0: карта провинции (вид 2, камера та же);
//   кнопка w1 «ближний»: в дальнем/карте — режим «выбор точки» (mouseState 2), следующий клик по карте — FUN_081d8970(точка);
//   кнопка w2 «дальний»: на карте — режим выбора точки (3), иначе FUN_081d8c30; кнопка w3 — карта; map.raw (0x53) — выход
//   в Realm (0xbb); 5.raw (0xf2) — Province Info (0xb9, этап 14: app/panels.ts).
// Выделение (FUN_081e0510 — кнопки мыши на карте; команды «трубы» cProvince::vslot14/15/18 → обработчик ~0x81de7c1):
//   левая вниз (mouseState 0, не карта) — начало рамки dragX/dragY = точка + камера; режим выбора точки — смена вида;
//   рамка (кадр, FUN_081e76e0): x = min(dragX, курсор), w = max(dragX, курсор) − x; y и h — так же (протяжка в любую
//     сторону ✅ кадр drag-back этапа 14) — точка курсора прижата к окну карты;
//   левая вверх: рамка не меньше 10×10 (ближний) / 4×4 (дальний) — выделить своих в рамке (команда 0xb; с Shift — 0xd,
//     добавить); иначе щелчок: человек под курсором своего племени — выделить только его (0xf + 8; с Shift — 10,
//     переключить), иначе своя постройка в клетке — выделить постройку (FUN_080bb1c0) и снять выделение людей (0xf),
//     иначе — снять выделение (0xf). Выделяются живые: HP > 0, действие ≠ 2 и ≠ 10 (призрак) 📖.
// Escape (eKeyCode 1, FUN_081e72f0): без врагов в провинции (vslot43 = hostilesPresent = 0) — выход в Realm; с врагами
//   оригинал спрашивает (окно cVOProvExit) — этап 14: src/app/panels/windows.ts, решает оболочка (shell.ts).

import { menOf, type GameState, type Man, type Province } from '../core/index.ts';
import type { Region } from '../input/index.ts';
import { combatPose } from './combat-view.ts';
import type { Resources } from '../view/resources.ts';
import { buildingAtMapCell, uvCell } from './combat-orders.ts';
import { selAdd, selAlive, selCompact, selRemove, selSet, selSlotsOf, type SelSlots } from './selection.ts';
import {
  boundView, CELL_H, CELL_W, FAR, farToNear, manAtFar, manAtNear, manToCell, mapWindow, menInSelection, menInSelectionFar, nearToFar, TOP_BUTTONS, BATTLE_BUTTON, VIEW_FAR, VIEW_MAP,
  VIEW_NEAR, worldPx, type Grid, type Pt, type Rect, type ViewId,
} from '../view/province/index.ts';
import { SCREEN_H, SCREEN_W } from '../view/frame.ts';
import { SCROLL, speedScale } from './web-mode.ts';

/** Что вводу провинции нужно знать о мире (даёт приложение). */
export interface ProvinceCtx {
  res: Resources;
  province: Province;
  grid: Grid;
  playerTribe: number;
  /** Скорость прокрутки — cGameInfo+0x51 (save.game.settings51). */
  speed: number;
  /** Видимость человека игроку (Man_IsVisibleToPlayer, fog.ts manSight; 2 — под щелчок не попадает); нет — видны все. */
  sight?: (m: Man) => number;
  /** Рамка края мира открытой провинции (cProvince +edgeMargin = GameState.edgeFramed): с ней BoundCoord (FUN_081d90a0 /
   *  FUN_081d9190) не пускает камеру ближе 16 клеток к краю; в бою (враги и свои при входе) рамки нет — камера до края, где
   *  точки входа. Нет поля — с рамкой. */
  framed?: boolean;
}

/** Состояние ввода провинции (в оболочке; в .tsg не попадает). */
export interface ProvInput {
  /** Скорость прокрутки мышью / клавишами, пикс за кадр (DAT_084c9fe7/feb, DAT_084c9fef/ff3). */
  mv: Pt; kv: Pt;
  /** Стрелки нажаты: вверх, вправо, вниз, влево (матрица клавиш +0x6e…+0x71). */
  arrows: [boolean, boolean, boolean, boolean];
  /** Начало рамки — точка мира текущего вида (dragX/dragY; null = −1). */
  drag: Pt | null;
  /** cProvince.mouseState: 0 обычный, 1 — patrol (кнопка командной панели, этап 16 — app/panels/patrol.ts), 2 — выбрать
   *  точку для ближнего вида, 3 — для дальнего. */
  mouse: 0 | 1 | 2 | 3; // число: mouseState 0…3 (FUN_081e0510)
  /** Этап 52: плавная камера веб-режима (provSmoothFrame); в классическом режиме нет. */
  smooth?: SmoothCam;
  /** Этап 69: режим прокрутки мышью «Scroll Type» DAT_0865a974 (F5 — FUN_081e2330 case 0x2a: 0 → 1 → 2 → 0); нет — 1 (RealMode
   *  ставит 1 при каждом входе в провинцию — у порта ProvCam входа новая). FUN_081e76e0, кадр (0x40): 1 — курсор в столбце 0 /
   *  последнем, строке 0 / 599 — скорость края ∓S/2; 0 — там же скорость мыши удваивается (без перебега за край — остаётся 0);
   *  2 — края нет. Перебег за край (сообщение 2: в 0 и 2 — скорость += перебег·S/400) в браузере не приходит ❓. */
  scrollType?: ScrollType;
}
export type ScrollType = 0 | 1 | 2; // число: значения DAT_0865a974
export const SCROLL_TYPE_EDGE: ScrollType = 1; // число: DAT_0865a974 = 1 (RealMode)
const EDGE_SHIFT = 1; // число: FUN_081e76e0 режим 0 — shl 1 (скорость у края удваивается)
const SCROLL_TYPES = 3; // число: 0…2 по кругу (case 0x2a: > 2 → 0)
/** F5 (case 0x2a): следующий режим прокрутки. */
export const nextScrollType = (t: ScrollType | undefined): ScrollType => (((t ?? SCROLL_TYPE_EDGE) + 1) % SCROLL_TYPES) as ScrollType;

/** Этап 52: состояние плавной камеры (веб-режим) — оболочка, не симуляция и не .tsg. Камера `view` остаётся целой. */
export interface SmoothCam {
  /** Дробный остаток положения, пикс. (|·| < 1). */
  sub: Pt;
  /** Скорость стрелок (разгон к цели) и края (сразу; затухание после ухода), пикс./с. */
  kv: Pt; mv: Pt;
  /** Остаток скольжения Ctrl+Tab, пикс. */
  glide: Pt;
  /** Камера и вид после прошлого шага: не те — камеру переставил прыжок (смена вида, вход, Load): остаток и скольжение сброшены. */
  at: Pt; viewId: ViewId;
}

export const provInputIdle = (): ProvInput => ({ mv: { x: 0, y: 0 }, kv: { x: 0, y: 0 }, arrows: [false, false, false, false], drag: null, mouse: 0 });

/** Камера, вид, выделение экрана провинции (поля ShellState.prov). */
export interface ProvCamLike {
  view: Pt; viewId: ViewId; panel: boolean; selectedMen: number[]; selectedBuilding: number | null; input?: ProvInput;
  /** Ячейки набора SelectedMen с дырами (app/selection.ts); нет или не согласованы с selectedMen — по selectedMen. */
  selSlots?: SelSlots;
  /** Счётчик Tab (cProvince +0x40e40; shell.ts ProvCam.tabIdx): SelectedMen.Add сбрасывает его (поле убирается). */
  tabIdx?: number;
  /** Выезд боковой панели (этап 24): окно карты — 640 + сдвиг. */
  slide?: { off: number };
  /** Этап 53 (веб): ширина кадра провинции — окно карты на fw − 800 шире, край прокрутки — столбец fw − 1. Нет — 800. */
  fw?: number;
  /** Этап 40: счётчик команд «трубы» со звуком выбора (button1 сервера игры, FUN_081de5d0 → FUN_081a3000(9)) от щелчков и рамок
   *  мыши (provMouseUpHit); звук — по приросту (app/sound.ts soundInput). Нет — 0. */
  selCmds?: number;
}

export const KEY_ESCAPE = 1; // число: eKeyCode Escape (KeyTableConvert)
export const KEY_F1 = 0x26, KEY_F2 = 0x27, KEY_F3 = 0x28; // число: eKeyCode F1…F3 (FUN_081e2330, case 0x26…0x28)
const ARROW0 = 0x32, ARROWS = 4; // число: eKeyCode стрелки «вверх»; 0x33 вправо, 0x34 вниз, 0x35 влево (KeyTableConvert)
/** Стрелка (матрица клавиш cIntuition, не обработчик клавиши карты) — работает при любом квалификаторе. */
export const isArrowKey = (code: number): boolean => code >= ARROW0 && code < ARROW0 + ARROWS;
const PATROL = 1, PICK_NEAR = 2, PICK_FAR = 3; // число: cProvince.mouseState «выбор точки» для ближнего / дальнего (0x80c1127, 0x80c11e0)
const SHIFT = 1; // число: бит Shift квалификатора (cIntuition::SetQualifierState)
const LEFT = 0; // число: левая кнопка мыши
const DRAG_MIN_NEAR = 10, DRAG_MIN_FAR = 4; // число: FUN_081e0510 — порог рамки (uVar12 = 10 ближний, 4 дальний)
const KEY_X_MUL = 32, KEY_X_DIV = 100, KEY_Y_DIV = 5; // число: FUN_081e75b0 — (S << 5) / 100 и S / 5

const half = (v: number) => Math.trunc(v / 2); // число: деление C на 2 (к нулю)

/** Прямоугольники кнопок полос провинции (картинки загружены): верхней и кнопки боя на нижней (этап 81 — экранная точка BATTLE_BUTTON). */
export function provinceBarRegions(res: Resources): Region[] {
  return [...TOP_BUTTONS, BATTLE_BUTTON].filter(b => res.has(b.img)).map(b => { const i = res.image(b.img); return { id: `prov-${b.id}`, rect: { x: b.x, y: b.y, w: i.width, h: i.height }, hotkey: b.hotkey }; });
}

/** Окно карты камеры: панель, выезд и ширина кадра (этап 53). */
export const camWindow = (c: Pick<ProvCamLike, 'panel' | 'slide' | 'fw'>): Rect => mapWindow(c.panel, c.slide?.off, c.fw);
const winOf = camWindow;
/** Правый столбец кадра провинции — край прокрутки (этап 53: кадр шириной fw). */
const rightEdge = (c: ProvCamLike): number => (c.fw ?? SCREEN_W) - 1;
const inWin = (p: Pt, w: Rect) => p.x >= w.x && p.y >= w.y && p.x < w.x + w.w && p.y < w.y + w.h;
const bound = (c: ProvCamLike, v: Pt, ctx: ProvinceCtx, viewId = c.viewId): Pt =>
  viewId === VIEW_MAP ? v : boundView(v, winOf(c), worldPx(ctx.grid, viewId === VIEW_FAR), viewId === VIEW_FAR, ctx.framed ?? true);

/** Камера при входе в провинцию — в границах вида сразу (BoundCoord до первого кадра: у эталона камера сохранения вне
 *  карты (495,146) уже в кадре 1 стоит в (1536,960) ✅ ev=cam enter-31 этапа 21). */
export function provBoundCam<T extends ProvCamLike>(c: T, ctx: ProvinceCtx): T {
  const view = bound(c, c.view, ctx);
  return view.x === c.view.x && view.y === c.view.y ? c : { ...c, view };
}

function withInput<T extends ProvCamLike>(c: T, f: (i: ProvInput) => ProvInput): T { return { ...c, input: f(c.input ?? provInputIdle()) }; }

/** Смена вида: FUN_081d8970 (ближний; p — точка окна карты), FUN_081d8c30 (дальний), FUN_081d8ed0 (карта); рамка сброшена. */
export function setView<T extends ProvCamLike>(c: T, to: ViewId, ctx: ProvinceCtx, p?: Pt): T {
  const win = winOf(c);
  let view = c.view;
  if (to === VIEW_NEAR && c.viewId === VIEW_FAR) view = bound(c, farToNear(c.view, p ?? { x: win.w >> 1, y: win.h >> 1 }, win), ctx, VIEW_NEAR);
  else if (to === VIEW_FAR && c.viewId === VIEW_NEAR) view = bound(c, nearToFar(c.view, win), ctx, VIEW_FAR);
  else if (to === c.viewId) return c;
  // с карты (вид 2) ближний/дальний — по точке на пергаменте (радар +0x13c…+0x150, не разобран ❓): камера та же
  return withInput({ ...c, viewId: to, view }, i => ({ ...i, drag: null, mouse: 0 }));
}

const ENTRY_DIV = 3; // число: cProvince::vslot1 — piVar6[3] / 3, piVar6[4] / 3 (клетка людей → клетка карты)

/**
 * Камера входа к своим у точки входа (cProvince::vslot1 0x81c81d0, после FUN_081ca040 и cBattleAI::Init) 📖: на каждую
 * непустую точку входа, где люди игрока (FUN_081c6470 — пуста ли, FUN_081c64a0 — племя её людей), — вид 0 (enterView = 0),
 * камера на точку: x = (ex/3)·CELL_W − w/2, y = ((ey/3)·CELL_H >> 1) − h/2 (ex, ey — клетка людей), BoundCoord1
 * (FUN_081d90a0). Затем конец входа: enterView 0 → FUN_081d8970(точка (0, 0)) от текущего вида провинции (prev): из
 * дальнего — «Change View to 1 from 2» (farToNear от точки (0, 0), BoundCoord1); из ближнего — ничего; с карты (вид 2, по
 * радару — не разобран ❓) — камера та же. ✅ эталон c2 этапа 13: «Set View 1», «Change View to 1 from 2», «Coord1 0;3714»,
 * won.tsg — viewX 0, viewY 3714, enterView 0. `at` — точка входа (последняя по порядку с людьми игрока).
 */
/** Точка входа провинции, на которую оригинал поставит камеру при входе (последняя по порядку непустая точка, первый человек
 *  которой — племени игрока; cProvince::vslot1); нет — null. Читать ДО команды входа: вход переводит людей точек в провинцию. */
export function playerEntryPoint(s: GameState, province: number, player: number): Pt | null {
  let at: Pt | null = null;
  for (const e of s.save.game.realm.provinces.items[province]?.enterPositions ?? []) {
    const first = menOf(e.men)[0];
    if (first && first.tribe === player) at = { x: e.x, y: e.y };
  }
  return at;
}

export function entryCamera<T extends ProvCamLike>(c: T, prev: ViewId, at: Pt, ctx: ProvinceCtx): T {
  const win = winOf(c);
  let view = bound(c, {
    x: Math.trunc(at.x / ENTRY_DIV) * CELL_W - (win.w >> 1),
    y: ((Math.trunc(at.y / ENTRY_DIV) * CELL_H) >>> 1) - (win.h >> 1),
  }, ctx, VIEW_NEAR);
  if (prev === VIEW_FAR) view = bound(c, farToNear(view, { x: 0, y: 0 }, win), ctx, VIEW_NEAR);
  return withInput({ ...c, viewId: VIEW_NEAR, view }, i => ({ ...i, drag: null, mouse: 0 }));
}

/** Клавиша на экране провинции (кроме Escape — его обрабатывает оболочка). */
export function provKey<T extends ProvCamLike>(c: T, code: number, qualifier: number, pointer: Pt, ctx: ProvinceCtx): T {
  if (code >= ARROW0 && code < ARROW0 + ARROWS) return withInput(c, i => { const a = [...i.arrows] as ProvInput['arrows']; a[code - ARROW0] = true; return { ...i, arrows: a }; });
  const win = winOf(c), p = { x: pointer.x - win.x, y: pointer.y - win.y };
  if (code === KEY_F1 && !(qualifier & SHIFT)) return setView(c, VIEW_NEAR, ctx, p);
  if (code === KEY_F2) return setView(c, VIEW_FAR, ctx, p);
  if (code === KEY_F3) return setView(c, VIEW_MAP, ctx);
  return c;
}

export function provKeyUp<T extends ProvCamLike>(c: T, code: number): T {
  if (code < ARROW0 || code >= ARROW0 + ARROWS) return c;
  return withInput(c, i => { const a = [...i.arrows] as ProvInput['arrows']; a[code - ARROW0] = false; return { ...i, arrows: a }; });
}

/** Сработала кнопка верхней полосы (id prov-…): переключатели вида. Выход в Realm — у оболочки. */
export function provButton<T extends ProvCamLike>(c: T, id: string, ctx: ProvinceCtx): T {
  if (id === 'prov-near') return c.viewId === VIEW_NEAR ? c : withInput(c, i => ({ ...i, mouse: PICK_NEAR }));
  if (id === 'prov-far') return c.viewId === VIEW_MAP ? withInput(c, i => ({ ...i, mouse: PICK_FAR })) : setView(c, VIEW_FAR, ctx);
  if (id === 'prov-provmap') return setView(c, VIEW_MAP, ctx);
  return c;
}

/** Нажатие мыши над картой провинции (FUN_081e0510, событие 0). */
export function provMouseDown<T extends ProvCamLike>(c: T, p: Pt, button: number, ctx: ProvinceCtx): T {
  if (button !== LEFT) return c; // правая — приказы людям: оболочка (shell.ts → combat-orders.ts ordersAt, ближний и дальний вид)
  const win = winOf(c);
  if (!inWin(p, win)) return c;
  const i = c.input ?? provInputIdle(), wp = { x: p.x - win.x, y: p.y - win.y };
  if (i.mouse === PATROL) c = withInput(c, x => ({ ...x, mouse: 0 })); // FUN_081e0510, событие 0: mouseState 1 → 0, дальше как обычно
  if (i.mouse === PICK_NEAR) return setView(c, VIEW_NEAR, ctx, wp);
  if (i.mouse === PICK_FAR) return setView(c, VIEW_FAR, ctx, wp);
  if (c.viewId === VIEW_MAP) return c;
  return withInput(c, x => ({ ...x, drag: { x: wp.x + c.view.x, y: wp.y + c.view.y } }));
}

/** Рамка выделения в мире текущего вида по началу и курсору (FUN_081e76e0, mouseState 0). */
export function selRect(c: ProvCamLike, pointer: Pt): Rect | null {
  const d = c.input?.drag;
  if (!d) return null;
  const win = winOf(c);
  const px = Math.min(win.w - 1, Math.max(0, pointer.x - win.x)), py = Math.min(win.h - 1, Math.max(0, pointer.y - win.y));
  const cx = px + c.view.x, cy = py + c.view.y;
  const x = Math.min(d.x, cx), y = Math.min(d.y, cy);
  return { x, y, w: Math.max(d.x, cx) - x, h: Math.max(d.y, cy) - y };
}

/** Мир текущего вида → мир ближнего (FUN_081e0510: x·cellW1/cellW2, y·cellH1/cellH2 — целочисленно). */
function toNear(c: ProvCamLike, p: Pt): Pt {
  return c.viewId === VIEW_FAR ? { x: Math.trunc((p.x * CELL_W) / FAR.cw), y: Math.trunc((p.y * CELL_H) / FAR.ch) } : p;
}


/** Человек под точкой мира ближнего вида — cProvince +0x40e44 (FUN_081dd510: обход 7 × 3 клеток, рамка FUN_080991d0 — hit.ts
 *  manAtNear); его же берут правая кнопка (combat-orders.ts) и курсор (этап 33). */
function manAtWorld(prov: Province, w: Pt, sight?: (m: Man) => number): Man | null {
  return manAtNear(w, prov, { pose: combatPose, sight }); // рамка от точки со сдвигом идущего (FUN_080991d0)
}

/** Отпускание мыши (FUN_081e0510, событие 1): рамка или щелчок → выделение (набор SelectedMen — app/selection.ts). */
export function provMouseUp<T extends ProvCamLike>(c: T, p: Pt, button: number, qualifier: number, ctx: ProvinceCtx): T {
  return provMouseUpHit(c, p, button, qualifier, ctx).cam;
}

/** То же, что provMouseUp, и `bldClick` — щелчок пришёлся на свою постройку (FUN_081e0510, событие 1: FUN_080bb1c0 и
 *  сообщение 0x2a боковой панели — при каждом таком щелчке, даже если постройка уже выбрана 📖; этап 36, строка 15). */
export function provMouseUpHit<T extends ProvCamLike>(c: T, p: Pt, button: number, qualifier: number, ctx: ProvinceCtx): { cam: T; bldClick: boolean } {
  if (button !== LEFT) return { cam: c, bldClick: false };
  const i = c.input ?? provInputIdle();
  if (c.viewId === VIEW_MAP || i.mouse !== 0 || !i.drag) return { cam: withInput(c, x => ({ ...x, drag: null })), bldClick: false };
  const r = selRect(c, p)!, thr = c.viewId === VIEW_FAR ? DRAG_MIN_FAR : DRAG_MIN_NEAR;
  const add = (qualifier & SHIFT) !== 0, far = c.viewId === VIEW_FAR, prov = ctx.province, pose = { pose: combatPose, sight: ctx.sight };
  let slots = selSlotsOf(c), bld = c.selectedBuilding, bldClick = false, added = false; // added — был SelectedMen.Add (FUN_081c03f0: счётчик Tab := −1)
  // этап 40: команды «трубы» со звуком выбора (FUN_081de5d0: 0xb/0xd рамки, 0xf «снять» — всегда; 8/10 — если человек жив) 📖
  let cmds: number;
  if (r.w >= thr && r.h >= thr) {
    cmds = 1; // рамка: vslot 0x44 → команда 0xb (Clear + обход) или 0xd (с Shift) — FUN_081a3000(9) без условий
    // рамка (команда 0xb — Clear, затем обход; с Shift 0xd — без Clear): ближний — FUN_081dde10, дальний — FUN_081de1f0 📖;
    // каждый — Add (FUN_081c03f0) по порядку обхода
    const got = far ? menInSelectionFar(r, prov, ctx.playerTribe, pose) : menInSelection(r, prov, ctx.playerTribe, pose);
    if (!add) slots = [];
    for (const m of got) slots = selAdd(slots, m, prov);
    added = got.length > 0;
  } else {
    // щелчок: человек под курсором (+0x40e44: ближний — рамка касты, дальний — FUN_081dd990) своего племени — команда 8
    // (Clear + Add), с Shift — 10 (снять, если выделен, иначе Add); иначе своя постройка в клетке карты под точкой
    // (FUN_0813bde0 → FUN_081b4770: клетка в маске следа; в ближнем и дальнем виде одинаково, картинка и стадия стройки ни при
    // чём) — выделить её (FUN_080bb1c0) и снять людей; не своя или нет — только снять людей (vslot 0x50), выбор постройки
    // остаётся 📖 ✅ этап 36 (oracle_bld: сетка щелчков, храм → земля → храм)
    const win = winOf(c), wv = { x: p.x - win.x + c.view.x, y: p.y - win.y + c.view.y }, w = toNear(c, wv);
    const m = far ? manAtFar(wv, prov, pose) : manAtWorld(prov, w, ctx.sight);
    if (m && m.tribe === ctx.playerTribe) {
      // cProvince::vslot14 0x81d0f80: без Shift — vslot18 (команда 0xf, звук) и команда 8 (звук, если жив); с Shift — 10 (то же)
      cmds = (add ? 0 : 1) + (selAlive(m) ? 1 : 0);
      if (selAlive(m)) { added = !add || !slots.includes(m.index); slots = add ? (slots.includes(m.index) ? selRemove(slots, m.index) : selAdd(slots, m, prov)) : selSet([m], prov); }
      else if (!add) slots = [];
    } else {
      const bd = buildingAtMapCell(prov, nearClickCell(w));
      cmds = 1; // cProvince::vslot18 0x81d1350: команда 0xf («снять») — звук всегда, и при щелчке по постройке, и по пустому месту
      slots = [];
      if (bd && bd.tribe === ctx.playerTribe) { bld = bd.index; bldClick = true; }
    }
  }
  const men = selCompact(slots);
  const same = men.length === c.selectedMen.length && men.every((x, k) => x === c.selectedMen[k]);
  const cam = { ...c, selectedMen: same ? c.selectedMen : men, selSlots: slots, selectedBuilding: bld, selCmds: (c.selCmds ?? 0) + cmds };
  if (added) delete cam.tabIdx;
  return { cam: withInput(cam, x => ({ ...x, drag: null })), bldClick };
}

/** Клетка карты под точкой мира ближнего вида (FUN_081e0510, начало: клетка людей ⌊(8Y ± 5X)/160⌋, клетка карты — таблица
 *  DAT_0865a420) 📖. */
export function nearClickCell(w: Pt): Pt {
  const mc = uvCell(w.x, w.y);
  return manToCell(mc.x, mc.y);
}

/** Клетка карты под точкой мира дальнего вида (FUN_081e0510: сначала точка → мир ближнего, × cellW1/cellW2) 📖. */
export function farClickCell(w: Pt): Pt {
  return nearClickCell(toNear({ viewId: VIEW_FAR } as ProvCamLike, w));
}

/** Один кадр прокрутки (FUN_081e75b0 + FUN_081e76e0 при сообщении 0x40, режим 1). */
export function provScrollFrame<T extends ProvCamLike>(c: T, pointer: Pt, ctx: ProvinceCtx): T {
  const i = c.input ?? provInputIdle(), S = ctx.speed;
  const kv = { ...i.kv }, mv = { ...i.mv };
  const [up, right, down, left] = i.arrows;
  if (left) kv.x -= Math.trunc((S * KEY_X_MUL) / KEY_X_DIV);
  if (right) kv.x += Math.trunc((S * KEY_X_MUL) / KEY_X_DIV);
  if (up) kv.y -= Math.trunc(S / KEY_Y_DIV);
  if (down) kv.y += Math.trunc(S / KEY_Y_DIV);
  let view = c.view;
  if ((up || right || down || left) && c.viewId !== VIEW_MAP) view = bound(c, view, ctx);
  const st = i.scrollType ?? SCROLL_TYPE_EDGE;
  if (st === SCROLL_TYPE_EDGE) {
    if (pointer.x === 0) mv.x = -half(S);
    if (pointer.y === 0) mv.y = -half(S);
    if (pointer.x === rightEdge(c)) mv.x = half(S);
    if (pointer.y === SCREEN_H - 1) mv.y = half(S);
  } else if (st === 0) { // этап 69: FUN_081e76e0 — режим 0: у края скорость мыши << 1 (каждое условие отдельно)
    if (pointer.x === 0) mv.x <<= EDGE_SHIFT;
    if (pointer.x === rightEdge(c)) mv.x <<= EDGE_SHIFT;
    if (pointer.y === 0) mv.y <<= EDGE_SHIFT;
    if (pointer.y === SCREEN_H - 1) mv.y <<= EDGE_SHIFT;
  }
  if (c.viewId !== VIEW_MAP) view = bound(c, { x: view.x + kv.x + mv.x, y: view.y + kv.y + mv.y }, ctx);
  return { ...c, view, input: { ...i, kv: { x: half(kv.x), y: half(kv.y) }, mv: { x: half(mv.x), y: half(mv.y) } } };
}

// ---------------------------------------------------------------- этап 52: плавная камера (веб-режим)
const halvingSum = (m: number): number => { let t = 0; for (let v = m; v; v = half(v)) t += v; return t; }; // путь mv оригинала: mv, mv/2, … (÷2 к нулю)
const US_PER_SEC = 1e6; // число: мкс в секунде
const ZERO: Pt = { x: 0, y: 0 };
const EPS = 1e-9; // число: погрешность суммы дробей (путь скольжения — целый, сумма частей — почти целая)
/** Целая часть пути к нулю, с допуском на погрешность сложения. */
const whole = (v: number): number => Math.trunc(v + Math.sign(v) * EPS);

/**
 * Кадр плавной камеры (веб-режим, web-mode.ts): зовётся каждый такт приложения (кадр браузера, dt мкс) вместо
 * provScrollFrame в кадр провинции. Непрерывный аналог оригинала (FUN_081e75b0 + FUN_081e76e0) с той же средней скоростью:
 *  - стрелки: скорость догоняет цель ±SCROLL.arrowsPxPerSec·S/80 как e^(−t/τ) (у оригинала — ÷2 за кадр провинции);
 *  - курсор в столбце 0 / 799, строке 0 / 599: скорость края сразу ±SCROLL.edgePxPerSec·S/80; ушёл — затухает с той же τ;
 *  - Ctrl+Tab (cycleScroll кладёт скорость mv оригинала): путь mv + mv/2 + … — скольжение с той же τ;
 *  - путь за такт — точный интеграл скорости (тот же путь при любой частоте кадров), дробная часть — в smooth.sub;
 *  - граница вида (boundView, как у оригинала каждый кадр): упёрлась ось — её скорость, остаток и скольжение в ноль;
 *  - вид 2 (карта) — камера стоит, скорости в ноль.
 * Остановка без отскока: скорость затухает, не меняя знака, и ниже SCROLL.stopPxPerSec — ноль.
 */
export function provSmoothFrame<T extends ProvCamLike>(c: T, pointer: Pt, dtUs: number, ctx: ProvinceCtx): T {
  const i = c.input ?? provInputIdle();
  let sm: SmoothCam = i.smooth ?? { sub: ZERO, kv: ZERO, mv: ZERO, glide: ZERO, at: c.view, viewId: c.viewId };
  if (sm.at.x !== c.view.x || sm.at.y !== c.view.y || sm.viewId !== c.viewId) sm = { ...sm, sub: ZERO, glide: ZERO, at: c.view, viewId: c.viewId }; // прыжок
  const glide0 = { x: sm.glide.x + halvingSum(i.mv.x), y: sm.glide.y + halvingSum(i.mv.y) }; // Ctrl+Tab: скорость оригинала → путь
  if (c.viewId === VIEW_MAP) return { ...c, input: { ...i, mv: ZERO, smooth: { ...sm, kv: ZERO, mv: ZERO, glide: ZERO } } };
  const dt = Math.min(SCROLL.maxDtUs, Math.max(0, dtUs)), sec = dt / US_PER_SEC, tau = SCROLL.tauUs / US_PER_SEC;
  const e = Math.exp(-dt / SCROLL.tauUs), k = speedScale(ctx.speed);
  const [up, right, down, left] = i.arrows;
  const axis = (minus: boolean, plus: boolean, kv0: number, mv0: number, g0: number, arrowV: number, atMin: boolean, atMax: boolean) => {
    const target = ((plus ? 1 : 0) - (minus ? 1 : 0)) * arrowV * k;
    // стрелки: v(t) = цель + (v0 − цель)·e^(−t/τ), путь — интеграл
    let kv = target + (kv0 - target) * e, d = target * sec + (kv0 - target) * tau * (1 - e);
    if (!target && Math.abs(kv) < SCROLL.stopPxPerSec) kv = 0;
    // край: у края — сразу скорость края (весь такт), иначе затухание
    let mv: number;
    const edge = atMin ? -SCROLL.edgePxPerSec * k : atMax ? SCROLL.edgePxPerSec * k : 0;
    if (edge) { mv = edge; d += edge * sec; } else { mv = mv0 * e; d += mv0 * tau * (1 - e); if (Math.abs(mv) < SCROLL.stopPxPerSec) mv = 0; }
    // скольжение Ctrl+Tab: остаток пути ×e^(−t/τ)
    let g = g0 * e;
    if (Math.abs(g) < SCROLL.stopGlidePx) g = 0;
    d += g0 - g;
    return { kv, mv, g, d };
  };
  const edge = (i.scrollType ?? SCROLL_TYPE_EDGE) === SCROLL_TYPE_EDGE; // этап 69: F5 — режимы 0 и 2 без скорости края (перебега нет)
  const ax = axis(left, right, sm.kv.x, sm.mv.x, glide0.x, SCROLL.arrowsPxPerSec.x, edge && pointer.x === 0, edge && pointer.x === rightEdge(c));
  const ay = axis(up, down, sm.kv.y, sm.mv.y, glide0.y, SCROLL.arrowsPxPerSec.y, edge && pointer.y === 0, edge && pointer.y === SCREEN_H - 1);
  const tx = sm.sub.x + ax.d, ty = sm.sub.y + ay.d;
  const want = { x: c.view.x + whole(tx), y: c.view.y + whole(ty) };
  const view = bound(c, want, ctx);
  const hitX = view.x !== want.x, hitY = view.y !== want.y; // упор в границу вида
  const next: SmoothCam = {
    sub: { x: hitX ? 0 : tx - whole(tx), y: hitY ? 0 : ty - whole(ty) },
    kv: { x: hitX ? 0 : ax.kv, y: hitY ? 0 : ay.kv }, mv: { x: hitX ? 0 : ax.mv, y: hitY ? 0 : ay.mv },
    glide: { x: hitX ? 0 : ax.g, y: hitY ? 0 : ay.g }, at: view, viewId: c.viewId,
  };
  // i.mv (Ctrl+Tab) переложен в скольжение; i.kv в веб-режиме не пишется (provScrollFrame не зовётся)
  return { ...c, view, input: { ...i, mv: ZERO, smooth: next } };
}
