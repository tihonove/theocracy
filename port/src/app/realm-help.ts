// Экран Realm (этап 40, кусок Б): подсветка провинции под курсором и полоса подсказок Realm. Чистый код.
//
// 1) Подсветка «под курсором» (FUN_081d6300 состояние 3, флаг cProvince +0x40aac). cBigMap::vslot2 0x81a96f0, сообщение 0x40
//    (раз в кадр цикла Realm, ProcessTree): курсор в прямоугольнике карты — провинция под ним FUN_081f8f40 (cProvMap realm+0x14a4,
//    0xff — не провинция) → FUN_081f9300(realm+0x1428, p); курсор вне карты — FUN_081f9300(…, 0xff) (objdump 0x81aa138).
//    FUN_081f9300: p = прошлой (+0x28 = realm+0x1450, конструктор Realm FUN_081fc4b0 — 0xff) → флаг p := 1 (если p ≠ 0xff);
//    иначе — флаг прошлой := 0, прошлая := p. Значит, провинция загорается на втором кадре подряд под курсором и гаснет, как
//    только курсор ушёл. Окна Realm модальны (+0x6e = 1: ProcessTree дальше окна событие не несёт) — пока окно открыто, 0x40
//    до карты не доходит, подсветка застывает (✅ кадр c1/cmd.png этапа 13: 32 горит под окном команды, курсор над окном).
//    cBigMap::vslot1 0x81a8000 рисует подсветку (FUN_081d6140, Add) всем провинциям с FUN_081d6300 ≠ 0 — та же, что «осада».
// 2) Полоса Realm — сам объект cRealm (FUN_081fc4b0: cVOProvMsgBar в (0, 0x240), vtable cVOProvMsgBar — Paint 0x818e4f0, как у
//    полосы провинции). Цикл Realm FUN_081a67a0 (cApplication.c стр. 5590…5610): курсор сдвинулся или сообщений нет (+0x90 = 0) —
//    cIntuition::RefreshFocus, фокус есть → +0x78 = GetHelpText фокуса, +0x7c = 10 (то же правило, что FUN_080bb590 провинции —
//    msgBarHover). Что под курсором — realmHelpAt (ниже).

import type { Resources } from '../view/index.ts';
import { MANA_JUG, PAUSE_BUTTON, REALM_BOTTOM, REALM_BUTTONS, REALM_TOPBAR, SLIDER, TIME_AT } from '../view/index.ts';
import { NULL_HELP, type HelpRef } from './msgbar.ts';
import { JUG_KEYS, panelHelpAt } from './hover-help.ts';
import { tradeHelpTree, type Panel, type PanelCtx, type TradeHelpNode, type TradeUi } from '../view/panels/index.ts';

const NONE = 0xff; // число: «не провинция» FUN_081f8f40 / начальное realm+0x1450

/** Подсветка под курсором: прошлая провинция (realm+0x1450; null — 0xff) и горит ли её флаг +0x40aac. */
export interface RealmHover { last: number | null; lit: boolean }
export const realmHoverIdle = (): RealmHover => ({ last: null, lit: false });

/** FUN_081f9300(realm+0x1428, p): кадр карты с провинцией p под курсором (null — вне карты или не провинция). */
export function realmHoverStep(h: RealmHover, p: number | null): RealmHover {
  const q = p ?? NONE, last = h.last ?? NONE;
  if (q === last) return q === NONE ? h : h.lit ? h : { last: p, lit: true };
  return { last: p, lit: false };
}

/** Провинция с флагом +0x40aac (горит) или null. */
export const realmHoverLit = (h: RealmHover): number | null => (h.lit ? h.last : null);

// ---------------------------------------------------------------- дерево объектов экрана Realm (FUN_081a67a0)
/** Объект: прямоугольник (относительно родителя), строка (null — своей нет: строка родителя), дети — верхний первым. */
export interface RealmHelpNode { id: string; rect: Rect; help: HelpRef | null; kids?: RealmHelpNode[] }
interface Rect { x: number; y: number; w: number; h: number }

/** Строки +0x50 кнопок cRealmMenu (конструктор 0x8190620: объект +0x554 …, строка — его +0x50). */
export const REALM_BUTTON_HELP: Readonly<Record<string, string>> = {
  exit: 'HTLE_ExitGame', // +0x554 → +0x5a4
  save: 'HTLE_Savegame', // +0x824 → +0x874
  settings: 'HTLE_Options', // +0xa04 → +0xa54
  info: 'HTLE_ProvinceInfo', // +0x734 → +0x784
  storage: 'HTLE_PricePanel', // +0x644 → +0x694
  diplomacy: 'HTLE_Diplomacy', // +0x914 → +0x964
};
const TIME_W = 0xe6; // число: cVOTime (0x10a, 0, 0xe6, высота ff.raw) — FUN_081fc4b0
const JUG = { w: 0x19, h: 0x18 }; // число: cVOManaJug(…, 0x19, 0x18, сфера) — cRealmMenu 0x8190620
const JEWEL = { x: 0x208, y: 0, w: 0x5a, h: 0x1d }; // число: cVOJewelAmount (0x208, 0), +0x30 = 0x5a, +0x34 = 0x1d
const SPHERES = 5; // число: кувшинов 5 (сферы 0…4)

const ref = (res: Resources, key: string): HelpRef => ({ id: key, text: res.str(key) });
const nullRef = (key: string): HelpRef => ({ id: key, text: NULL_HELP });
const imgRect = (res: Resources, img: string, x: number, y: number): Rect => {
  if (!res.has(img)) return { x, y, w: 0, h: 0 };
  const i = res.image(img);
  return { x, y, w: i.width, h: i.height };
};

/** Что знает подсказка Realm (только чтение): мана сфер игрока, имя провинции по номеру. */
export interface RealmHelpCtx {
  res: Resources;
  mana: readonly number[];
  /** Провинция под точкой карты (FUN_081f8f40; null — 0xff). */
  provinceAt(x: number, y: number): number | null;
  /** Строка карты +0x50 застыла (окно Realm открыто): провинция, что была под курсором в последнем сообщении 1 карте (null —
   *  HTLE_RealmMap); undefined — живая (окна нет). */
  frozenMap?: number | null;
}

/** Строка карты cBigMap +0x50 (vslot2 0x81a96f0, сообщение 1 — событие указателя над картой): провинция под курсором — её имя
 *  FUN_081d4ee0 → FUN_081fcb70 (provincename_<номер>), иначе HTLE_RealmMap. Пока открыто окно (модально: ProcessTree событие до
 *  карты не несёт), строка застывает, а фокус (RefreshFocus) по-прежнему находит карту — в полосе прежнее имя ✅ сетка c1-t0. */
export function realmMapHelp(c: RealmHelpCtx, x: number, y: number): HelpRef {
  const p = c.frozenMap !== undefined ? c.frozenMap : c.provinceAt(x, y);
  return p === null ? ref(c.res, 'HTLE_RealmMap') : ref(c.res, `provincename_${p}`);
}

/** Дерево экрана Realm без окон: верхняя полоса cRealmMenu (её дети), карта cBigMap, полоса cRealm. */
export function realmHelpTree(c: RealmHelpCtx, x: number, y: number): RealmHelpNode {
  const res = c.res, top = imgRect(res, REALM_TOPBAR, 0, 0);
  const bottomH = res.has(REALM_BOTTOM) ? res.image(REALM_BOTTOM).height : 0;
  const SCREEN = { x: 0, y: 0, w: 800, h: 600 }; // число: экран
  const time: RealmHelpNode = { id: 'time', rect: { x: TIME_AT.x, y: TIME_AT.y, w: TIME_W, h: top.h }, help: ref(res, 'HTLE_TimeScale'), kids: [
    { id: 'pause', rect: imgRect(res, PAUSE_BUTTON.img, PAUSE_BUTTON.x - TIME_AT.x, PAUSE_BUTTON.y - TIME_AT.y), help: ref(res, 'HTLE_TimeScalePause') },
    { id: 'slider', rect: imgRect(res, SLIDER.img, SLIDER.x - TIME_AT.x, SLIDER.y - TIME_AT.y), help: ref(res, 'HTLE_TimeScale') },
  ] };
  const jugs: RealmHelpNode[] = Array.from({ length: SPHERES }, (_, k) => ({ id: `jug${k}`, rect: { x: MANA_JUG.x + MANA_JUG.step * k, y: MANA_JUG.y, ...JUG },
    // cVOManaJug::GetHelpText 0x81a12c0: +0xd8 = 0 — sprintf(manajug_*, мана сферы племени игрока FUN_0815a080); буфер кувшина
    help: { id: `manajug:${k}`, text: res.str(JUG_KEYS[k]!).replace('%d', String(Math.trunc(c.mana[k] ?? 0))) } }));
  const menu: RealmHelpNode = { id: 'menu', rect: top, help: nullRef('HTLE_MenuBar'), kids: [
    ...jugs, { id: 'jewel', rect: JEWEL, help: ref(res, 'HTLE_JewelDisplay') },
    ...REALM_BUTTONS.map(b => ({ id: b.id, rect: imgRect(res, b.img, b.x, b.y), help: ref(res, REALM_BUTTON_HELP[b.id]!) })),
    time,
  ] };
  const mapH = SCREEN.h - top.h - bottomH;
  return { id: 'screen', rect: SCREEN, help: null, kids: [
    menu,
    { id: 'map', rect: { x: 0, y: top.h, w: SCREEN.w, h: mapH }, help: realmMapHelp(c, x, y) },
    { id: 'bar', rect: { x: 0, y: SCREEN.h - bottomH, w: SCREEN.w, h: bottomH }, help: nullRef('HTLE_MessageBar') },
  ] };
}

const inRect = (x: number, y: number, r: Rect): boolean => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
/** Фокус: путь от корня до самого глубокого объекта под точкой (верхний ребёнок первым), как infoFocusPath. */
export function realmFocusPath(tree: RealmHelpNode, x: number, y: number): RealmHelpNode[] {
  const path: RealmHelpNode[] = [];
  if (!inRect(x, y, tree.rect)) return path;
  let node: RealmHelpNode | undefined = tree, org = { x: tree.rect.x, y: tree.rect.y };
  while (node) {
    path.push(node);
    let next: RealmHelpNode | undefined;
    for (const k of node.kids ?? []) {
      const o = { x: org.x + k.rect.x, y: org.y + k.rect.y };
      if (inRect(x, y, { ...o, w: k.rect.w, h: k.rect.h })) { next = k; org = o; break; }
    }
    node = next;
  }
  return path;
}
/** GetHelpText фокуса (libmvos 0x8fb60: своя строка, иначе родителя). */
export function helpOfPath(path: readonly RealmHelpNode[]): HelpRef | null {
  for (let i = path.length - 1; i >= 0; i--) if (path[i]!.help) return path[i]!.help;
  return null;
}

/** Подсказка экрана Realm под точкой (без окон). */
export function realmHelpAt(c: RealmHelpCtx, x: number, y: number): HelpRef | null {
  return helpOfPath(realmFocusPath(realmHelpTree(c, x, y), x, y));
}

// ---------------------------------------------------------------- окна Realm (модальные: фокус — только их объекты)
/** Подсказка окна торговли (дерево tradeHelpTree): ключ фокуса или его родителя. */
export function tradeHelpAt(c: PanelCtx, u: TradeUi, x: number, y: number): HelpRef | null {
  let node: TradeHelpNode | undefined = tradeHelpTree(c, u), org = { x: 0, y: 0 }, key: string | null = null;
  if (!inRect(x, y, node.rect)) return null;
  while (node) {
    if (node.key) key = node.key;
    org = { x: org.x + node.rect.x, y: org.y + node.rect.y };
    const kids: TradeHelpNode[] = node.kids ?? [];
    node = kids.find(k => inRect(x - org.x, y - org.y, k.rect));
  }
  return key ? ref(c.res, key) : null;
}

/**
 * Подсказка верхнего окна Realm под точкой; undefined — точка вне окна: фокус (cIntuition::RefreshFocus) находит объекты под
 * окном — полосу, кнопки, карту (её строка застыла) ✅ сетка c1-t0. Окно торговли — дерево tradeHelpAt; прочие окна — строки
 * кнопок (`button.help`), иначе строки нет.
 */
export function realmWindowHelpAt(top: { panel: Panel; ctx: PanelCtx; trade?: TradeUi | null }, x: number, y: number): HelpRef | null | undefined {
  const r = top.panel.rect;
  if (!inRect(x, y, r)) return undefined;
  if (top.trade && top.panel.id === 'trade') return tradeHelpAt(top.ctx, top.trade, x, y);
  const h = panelHelpAt({ x, y }, { side: { open: true, child: 'men' }, ctx: top.ctx, panels: { men: top.panel, build: top.panel, bld: top.panel, bldsel: top.panel } }, 0);
  return h ?? null;
}
