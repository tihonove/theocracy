// Подсказка под курсором в полосе сообщений провинции (этап 24, кусок В): что вернёт GetHelpText объекта в фокусе.
// Чистый код (вид и состояние — только чтение). Когда подсказка попадает в полосу — app/msgbar.ts (msgBarHover, FUN_080bb590).
//
// cVObject::GetHelpText (libmvos 0x8fb60): своя строка +0x50, иначе — строка родителя (по дереву вверх), нет родителя — 0.
// Фокус (Intuition +0xac) — самый глубокий объект под курсором. Дерево экрана провинции (конструктор cVOProvince FUN_080bc060,
// _other/080b0000 стр. 3660…4150) и строки +0x50, которые он ставит (english.sdb):
//   боковая панель cVOSidePanel (+0x4d8) — HTLE_SidePanel «NULL»; окно карты cVOProvinceMap (+0x12210) — HTLE_ProvinceMap «NULL»
//   (но у карты свой GetHelpText, ниже); верхняя полоса (+0x12478) — HTLE_MenuBar «NULL»; полоса сообщений (+0x12b8c) —
//   HTLE_MessageBar «NULL», её ребёнок — кнопка боя (пока в дереве; этап 81) — battle_button; кнопки верхней полосы — TOP_HELP; дата cVODate (0x80bebf0) — HTLE_DateDisplay; драгоценности
//   cVOJewel (0x80be950, 0x50×0x14) — HTLE_JewelDisplay; кувшины маны cVOManaJug::GetHelpText 0x81a12c0 — «%d mana of … sphere».
//   Панели боковой панели (cVOBldPanel HTLE_GT_BldPanel, cVOManPanel HTLE_GT_ManPanel — «NULL») — кнопки с подсказкой у порта
//   несут её в `button.help` (view/panels); прочие элементы панелей подсказки у порта не несут ❓ (out/assumptions.md, кусок В).
// cVOProvinceMap::GetHelpText 0x80bf450:
//   1) человек под курсором (DAT_085c1120[cProvince +0x40e44] — его ставят FUN_081dd510 ближний / FUN_081dd990 дальний вид при
//      движении мыши) — его vslot44 (+0xb8): имя касты (manname_*; верховный жрец, герой — свои; MAN_CLASSES.name);
//   2) иначе в ближнем виде (cProvince::vslot51 = вид 0) — клетка карты под курсором: тайл 0x2aa / 0x299 — HTLE_BirthPoint,
//      0x3e4…0x3e7 — HTLE_CircleOfMagic;
//   3) иначе — строка карты (HTLE_ProvinceMap «NULL»).

import type { Man, MapCellEdit, Province } from '../core/index.ts';
import type { Resources } from '../view/index.ts';
import { SCREEN_W } from '../view/frame.ts';
import {
  barShift, BATTLE_BUTTON, BOTTOM_AT, DATE_BOX, JUG_DX, JUG_X0, JUG_Y, manAtFar, manAtNear, mapWindow, sceneMap, screenToWorld, SIDE_AT, TOP_BAR, TOP_BUTTONS, VIEW_FAR, VIEW_NEAR,
  type PeopleOptions, type Pt, type Rect, type ViewId,
} from '../view/province/index.ts';
import { manClass, sidePanelOf, type ButtonElement, type Panel, type PanelCtx, type SidePanels, type SideState } from '../view/panels/index.ts';
import { NULL_HELP, type HelpRef } from './msgbar.ts';
import { uvCell } from './combat-orders.ts';

/** Строки +0x50 кнопок верхней полосы (FUN_080bc060: IsFileName(&запись) → +0x50 объекта = запись +0x10). */
export const TOP_HELP: Readonly<Record<string, string>> = {
  exit: 'HTLE_BacktotheRealm', // +0x1281c (кнопка +0x127cc)
  sound: 'HTLE_SoundOptions', // +0x1272c (+0x126dc; клавиша +0x12798 = 0x1a)
  near: 'HTLE_NormalView', // +0x1290c (cVOSwitch +0x128bc)
  far: 'HTLE_BirdView', // +0x129fc (+0x129ac)
  provmap: 'HTLE_StrategicView', // +0x12aec (+0x12a9c)
  info: 'HTLE_ProvinceInfo', // +0x1263c (+0x125ec)
  form: 'HTLE_Formation', // +0x12da0 (+0x12d50)
  mo: 'HTLE_MissionObjectives', // +0x12f94 (+0x12f44; клавиша +0x13000 = 0x18)
  sator: 'HTLE_PlaceTent', // DAT_085a7690 (кнопка DAT_085a7640)
  build: 'HTLE_BuildBuilding', // DAT_085a7590 (кнопка DAT_085a7540)
  sp: 'HTLE_SidePanelSwitch', // +0x13084 (+0x13034; клавиша +0x130f0 = 0x51)
};
/** Строка +0x50 кнопки боя: FUN_080c1690 — запись DAT_085b249c «battle_button» (cLocaleEntry, конструктор строк, decomp.c стр. 104694). */
export const BATTLE_HELP = 'battle_button';
const JEWEL_BOX: Rect = { x: 0x20d, y: 5, w: 0x50, h: 0x14 }; // число: cVOJewel (0x20d, 5), +0x30 = 0x50, +0x34 = 0x14 (0x80be950)
const JUG_W = 25, JUG_H = 24, SPHERES = 5; // число: cVOManaJug 25×24, 5 сфер
export const JUG_KEYS = ['manajug_sun', 'manajug_moon', 'manajug_stars', 'manajug_nature', 'manajug_soul']; // DAT_08648160 + 0x18·сфера (cVOManaJug.c)
const TILE_BIRTH = 0x2aa, TILE_BIRTH_ALT = 0x299, MAGIC_LO = 0x3e4, MAGIC_HI = 1000; // число: 0x80bf450 — тайлы (0x3e3 < t < 1000)
const SIDE_W = 0xa0, SIDE_H = 0x222; // число: cVOSidePanel 0xa0×0x222 (FUN_080bc060)
const BAR_H = 24; // число: fopanel3.raw 800×24 (cVOProvMsgBar (0, 0x240))

/** Клетка людей → клетка карты (DAT_0865a420: x/3 + dx, (y/6)·2 + dy по [x % 3 + (y % 6)·4]; та же таблица — core/placemen.ts). */
const MAN_TO_CELL: readonly (readonly [number, number])[] = [ // число: таблица DAT_0865a420
  [0, 0], [0, 0], [0, 0], [0, 0], [0, 1], [0, 0], [0, 0], [0, 0], [0, 1], [0, 0], [1, 1], [0, 0], // число: DAT_0865a420
  [0, 1], [0, 1], [1, 1], [0, 0], [0, 1], [0, 2], [1, 1], [0, 0], [0, 1], [0, 2], [0, 2], [0, 0], // число: DAT_0865a420
];
const MAN_X = 3, MAN_ROWS = 6, ROW4 = 4, ROW_PAIR = 2; // число: 3 клетки людей по x, 6 строк людей = 2 строки карты, шаг таблицы 4

/** Клетка карты под точкой мира ближнего вида — разбор 0x80bf450: клетка людей ⌊(8y ± 5x)/160⌋ (uvCell), затем DAT_0865a420
 *  (деление C — к нулю). null — отрицательная клетка людей (таблица читалась бы вне границ). */
export function helpCellAt(w: Pt): Pt | null {
  const u = uvCell(w.x, w.y);
  if (u.x < 0 || u.y < 0) return null;
  const d = MAN_TO_CELL[(u.x % MAN_X) + (u.y % MAN_ROWS) * ROW4];
  return { x: Math.trunc(u.x / MAN_X) + d[0], y: Math.trunc(u.y / MAN_ROWS) * ROW_PAIR + d[1] };
}

/** Тайл клетки → строка подсказки карты (0x80bf450), null — нет. */
export function tileHelpKey(tile: number): string | null {
  if (tile === TILE_BIRTH || tile === TILE_BIRTH_ALT) return 'HTLE_BirthPoint';
  if (tile >= MAGIC_LO && tile < MAGIC_HI) return 'HTLE_CircleOfMagic';
  return null;
}

/** Что знает подсказка об экране провинции (только чтение). */
export interface HelpScreen {
  province: Province;
  view: Pt; viewId: ViewId; panel: boolean; slide?: number;
  people?: PeopleOptions;
  /** Мана сфер игрока (кувшины) — племя игрока +0x34 + сфера·4 (FUN_0815a080). */
  mana: readonly number[];
  /** Правки карты открытой провинции (стена М11; ProvinceScreen.mapEdits, этап 41). */
  mapEdits?: readonly MapCellEdit[];
  /** Этап 53 (веб): ширина кадра провинции (ProvCam.fw); нет — 800. */
  fw?: number;
  /** Этап 81: кнопка боя в дереве (ребёнок полосы сообщений) — её строка +0x50 battle_button (FUN_080c1690). */
  battle?: boolean;
}
export interface HelpPanels { side: SideState; ctx: PanelCtx; panels: SidePanels }

const inRect = (p: Pt, r: Rect): boolean => p.x >= r.x && p.y >= r.y && p.x < r.x + r.w && p.y < r.y + r.h;
const entry = (res: Resources, key: string): HelpRef => ({ id: key, text: res.str(key) });
const nullOf = (key: string): HelpRef => ({ id: key, text: NULL_HELP });

/** Объект панели под точкой: кнопки (видимые `when`, в т. ч. недоступные — у оригинала серая кнопка тоже в фокусе: ✅ кадр
 *  этапа 16 pyr-empty-hint) — сверху; иначе область подсказки (`kind: 'help'`) — последняя по списку элементов (порядок
 *  вставки в дерево: у логова число лам лежит под блоком MIB — ✅ память эталона Lamal). Кнопка без `help` — строка её родителя: область, накрывающая её, или фон панели. */
export function panelHelpAt(p: Pt, side: HelpPanels, off: number): HelpRef | null | undefined {
  const sp = sidePanelOf(side.side, side.panels);
  if (!sp) return undefined;
  const c = side.ctx, X = sp.rect.x + off, Y = sp.rect.y;
  let btn: ButtonElement | null = null, area: { r: Rect; text: string | null; n: number } | null = null, k = 0;
  for (const e of sp.elements(c)) {
    k++;
    if (e.when && !e.when(c)) continue;
    if (e.kind === 'button') {
      if (!c.res.has(e.img)) continue;
      const i = c.res.image(e.img);
      if (inRect(p, { x: X + e.x, y: Y + e.y, w: i.width, h: i.height })) btn = e;
    } else if (e.kind === 'help') {
      const r = typeof e.rect === 'function' ? e.rect(c) : e.rect;
      if (inRect(p, { x: X + r.x, y: Y + r.y, w: r.w, h: r.h })) area = { r, text: e.text(c), n: k }; // позже в списке — выше в дереве
    }
  }
  const t = btn?.help?.(c);
  if (t) return { id: `btn:${btn!.id}:${t}`, text: t };
  if (area) return area.text === null ? null : { id: `help:${area.r.x},${area.r.y}:${area.text}`, text: area.text };
  return undefined;
}

/** Имя человека (vslot44): ключ .sdb по касте (MAN_CLASSES.name), null — у класса нет строки. */
export function manHelp(res: Resources, m: Man): HelpRef | null {
  const k = manClass(m).name;
  return k && res.sdb().entries.some(e => e.key === k) ? entry(res, k) : null;
}

/** Человек под точкой окна карты (cProvince +0x40e44: FUN_081dd510 ближний / FUN_081dd990 дальний вид); вне окна — null (допущение этапа 31, assumptions.md)
 *  (у оригинала поле ставится при движении мыши над картой; сбрасывается ли вне карты — не разобрано). */
export function manUnderPointer(s: HelpScreen, p: Pt): Man | null {
  const win = mapWindow(s.panel, s.slide, s.fw);
  if (!inRect(p, win)) return null;
  const w = screenToWorld(p, s.view, win);
  // этап 51 (кусок Т): ближний — тот же обход FUN_081dd510, что выбор (manAtNear: живые, Man_IsVisibleToPlayer ≠ 2 — `people.sight`);
  // до этапа — manAt (любой нарисованный, без видимости): подсказка и charinfo показывали людей в тумане
  return s.viewId === VIEW_NEAR ? manAtNear(w, s.province, s.people ?? {}) : s.viewId === VIEW_FAR ? manAtFar(w, s.province, s.people ?? {}) : null;
}

/** Строка карты под точкой окна (cVOProvinceMap::GetHelpText 0x80bf450). */
export function mapHelp(res: Resources, s: HelpScreen, p: Pt): HelpRef {
  const win = mapWindow(s.panel, s.slide, s.fw), w = screenToWorld(p, s.view, win);
  const man = manUnderPointer(s, p); // cVOProvinceMap::GetHelpText 0x80bf450: manByIndex[cProvince +0x40e44] (этап 51)
  if (man) { const h = manHelp(res, man); if (h) return h; }
  if (s.viewId === VIEW_NEAR) {
    const c = helpCellAt(w), pm = sceneMap(res, s.province, s.mapEdits);
    if (c && c.x < pm.grid.w && c.y < pm.grid.h) { // число: 0x80bf450 — x < W (+0x10011), y < H (+0x10012)
      const key = tileHelpKey(pm.tiles[pm.grid.w * c.y + c.x + (c.y >> 1)]);
      if (key) return entry(res, key);
    }
  }
  return nullOf('HTLE_ProvinceMap');
}

/**
 * Подсказка объекта под курсором экрана провинции: кнопки и поля верхней полосы, боковая панель (кнопки детей — `button.help`,
 * со сдвигом выезда), полоса сообщений, карта. Строка «NULL» — фон (рисуется сообщение); кнопка панели без `help` — как фон
 * панели ❓. null — вне всех объектов (не бывает внутри 800×600).
 */
export function provinceHelp(res: Resources, s: HelpScreen, side: HelpPanels | null, p: Pt, modal?: { panel: Panel; ctx: PanelCtx } | null): HelpRef | null {
  // модальное окно (cVOProvExit, cConfirmVO …): фокус — его объекты; строка есть только у выключенной Emulate (exitvo_mission),
  // у прочих GetHelpText = 0 ❓ (родитель — окно без строки)
  // этап 53: широкий кадр — правая часть полосы и панель к правому краю (dx), окна по центру (cx)
  const dx = (s.fw ?? SCREEN_W) - SCREEN_W, cx = dx / 2; // число: половина — по центру
  if (modal) { const h = panelHelpAt({ x: p.x - cx, y: p.y }, { side: { open: true, child: 'men' }, ctx: modal.ctx, panels: { men: modal.panel, build: modal.panel, bld: modal.panel, bldsel: modal.panel } }, 0); return h ?? null; }
  // верхняя полоса
  for (const b of TOP_BUTTONS) {
    if (!res.has(b.img)) continue;
    const i = res.image(b.img);
    if (inRect(p, { x: b.x + barShift(b.x, dx), y: b.y, w: i.width, h: i.height })) { const k = TOP_HELP[b.id]; return k ? entry(res, k) : null; }
  }
  for (let k = 0; k < SPHERES; k++) {
    if (!inRect(p, { x: JUG_X0 + JUG_DX * k + dx, y: JUG_Y, w: JUG_W, h: JUG_H })) continue;
    // 0x81a12c0: +0xd8 = 0 (не сетевое окно) — sprintf(manajug_*, мана); строка — буфер кувшина +0x74 (один указатель на кувшин)
    return { id: `manajug:${k}`, text: res.str(JUG_KEYS[k]).replace('%d', String(Math.trunc(s.mana[k] ?? 0))) };
  }
  if (inRect(p, { ...DATE_BOX, x: DATE_BOX.x + dx })) return entry(res, 'HTLE_DateDisplay');
  if (inRect(p, { ...JEWEL_BOX, x: JEWEL_BOX.x + dx })) return entry(res, 'HTLE_JewelDisplay');
  const top = res.has(TOP_BAR) ? res.image(TOP_BAR).height : SIDE_AT.y;
  if (p.y < top) return nullOf('HTLE_MenuBar');
  if (s.battle && res.has(BATTLE_BUTTON.img)) { // этап 81: кнопка боя — ребёнок полосы, фокус глубже её (+0x50 = battle_button)
    const i = res.image(BATTLE_BUTTON.img);
    if (inRect(p, { x: BATTLE_BUTTON.x + barShift(BATTLE_BUTTON.x, dx), y: BATTLE_BUTTON.y, w: i.width, h: i.height })) return entry(res, BATTLE_HELP);
  }
  if (p.y >= BOTTOM_AT.y && p.y < BOTTOM_AT.y + BAR_H) return nullOf('HTLE_MessageBar');
  // боковая панель (на месте или посреди выезда) и карта
  const win = mapWindow(s.panel, s.slide, s.fw), off = win.x + win.w - SIDE_AT.x;
  if (inRect(p, win)) return mapHelp(res, s, p);
  if (inRect(p, { x: SIDE_AT.x + off, y: SIDE_AT.y, w: SIDE_W, h: SIDE_H })) {
    const h = side ? panelHelpAt(p, side, off) : undefined;
    return h === undefined ? nullOf('HTLE_SidePanel') : h; // нет объекта со строкой — фон панели («NULL»)
  }
  return null;
}
