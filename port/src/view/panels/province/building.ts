// Панель выделенной постройки cVOBldPanel (конструктор 0x80f85e0) — ребёнок боковой панели (+0x83ec, (0, 0, 0xa0×0x21c)).
// Показывается щелчком по своей постройке (side.ts, FUN_080fd7a0). Порядок отрисовки (📖): сама панель (vslot1 0x80fa9c0:
// полоса готовности), затем дети: шапка cVOBuildingInfo (+0x70), подпанель по классу постройки (FUN_080f9120:
// cVOBldConstr — стройка, cVOBldProducer, …Processor, …Store, …School, …Palace, …Hosp, …Pyramid, …HWeap, …Weap,
// …Animal, …Men, …Sacrifice, …Scroll, …Monsta) — у всех база FUN_080e3ab0 с кнопками внизу.
//
// Шапка cVOBuildingInfo (0x80c2650; vslot1 0x80c3a00), всё относительно панели:
//   имя постройки (cBuilding::vslot8 0x81be870 — текст ключа BLD_NAME_KEYS) PutText small_black.mft в (6, 5);
//   рамка data/panel/bldstat/eker1.raw (AMask) в (0, 0x15);
//   картинка постройки BLD_ICONS[тип] (PutBitmap_I) в (0x16, 0x1f) — у стройки (+0xb8) своя; не стройка — по типу;
//   значок обучаемой касты WORKER_ICONS (vtable+0xd8: cSchoolBuilding — educatedCaste; cBuilding — 0x2a, нет) в (0x1e, 0x43),
//     AMask, индекс по касте: 0x13→0, 0x14→1, 0xf→2, 0xe→3, 8→4, 0x1a→5, 1→6, 6→7, иначе нет ✅ кадр a4-s6 (School3);
//   счётчики cVOLittleManCounter: mester (0xe, 0x6e), slave (0x2f, 0x6e), szallito (0x50, 0x6e), maxkapacitas (0x71, 0x6e)
//     — видимость FUN_080c2ea0, числа vslot2 0x80c34d0 (counterElements ниже, ✅ кадры bld);
//   полоса готовности: Fill чёрным (0xe, 0x1d, 5×0x4e), поверх цветом племени (DAT_085a1fc0) (0xf, 0x6c − h, 3×h),
//     h = BuildPercent < 0x65 ? round(BuildPercent·0.78) : 0x4e (cBuilding::vslot21 0x81b6c70: у готовой — 100).
// cVOBldPanel::vslot1: Fill чёрным (0xb, 0x15, 3×0x4b), поверх цветом племени (0xb, 0x60 − h, 3×h), h = (BuildPercent·3) >> 2.
// Подпанели классов (FUN_080f9120 — по слотам vtable cBld_<Тип>, BLD_CLASSES; несколько могут стоять вместе): сносимая
//   (+0xb9) — ни одной; стройка (+0xb8) — только cVOBldConstr (bld-constr.ts); иначе по порядку: cVOBldProducer (шахта /
//   поле / хижина), …Processor (+0xa4), …Store (+0xa8), …School (+0xac / +0xb0; bld-school.ts), …Palace (тип 0x26;
//   palace.ts), …Hosp (+0xb4), …Pyramid (+0xb8), …HWeap (+0xc0), …Weap (+0xc4), …Animal (+0xa0), cVOBldSuper (+0xc8 —
//   особые), …Scroll (тип 0x2e), …Monsta (0x2d), …Men (тип 0x34, Tent). База FUN_080e3ab0 и кнопки — bld-common.ts.
//   cVOBldMen (кнопка emp) и …Men палатки — bld-men.ts; cVOBldSacrifice в дерево не вставляется (bld-other.ts) — этап 16.

import type { Building, Province } from '../../../core/index.ts';
import { helpArea, menByIndex, ruleFieldsOf } from './bld-common.ts';
import { BLD_SUB_FILES, subPanelElements } from './bld-classes.ts';
import { bldMenElements } from './bld-men.ts';
export { menByIndex };
import { blit } from '../../frame.ts';
import { putText, textLength } from '../../text.ts';
import type { Element, Panel, PanelCtx } from '../panel.ts';
import { SIDE_RECT } from './side.ts';
import { BLD_CLASSES, BLD_ICONS, BLD_NAME_KEYS, MASTER_BY_RESOURCE, WORKER_ICONS } from './tables.gen.ts';
import { PALACE_ALL_FILES } from './palace.ts';
import type { Params } from '../../../core/index.ts';

const FONT = 'data/fonts/small_black.mft';
export const EKER = 'data/panel/bldstat/eker1.raw';
export const CONSTR_ICON = 'data/panel/bldstat/bldicons/bossu-c1.raw'; // число: DAT_085aa8e0 — картинка улучшенного дворца (vtable+0x70 = upgraded)
export const PIX_FONT = 'data/fonts/small_1pix.mft';
const PIX_PALETTE = 8; // число: cAnimBitmap::GetPalette(small_1pix, 8) — cVOBuildingInfo ctor
const STAGE_DEMOLISHED = 3; // число: vslot2 0x80c34d0 — стройка со стадией 3 показывает Demolished
export const COUNTER_ICONS = [
  'data/panel/bldstat/info/mester.raw', 'data/panel/bldstat/info/slave.raw', 'data/panel/bldstat/info/szallito.raw', 'data/panel/bldstat/info/maxkapacitas.raw',
];
export const COUNTER_X = [0xe, 0x2f, 0x50, 0x71], COUNTER_Y = 0x6e; // число: cVOBuildingInfo ctor — cVOLittleManCounter (x, 0x6e)
/** Цвета племён — таблица DAT_085a1fc0 (по 3 байта RGB; та же у выделенных точек дальнего вида, view/province/people.ts). */
import { FAR_COLORS_SELECTED } from '../../province/people.ts';

const SLAVE = 0x19; // число: каста раба (cVOBuildingInfo::vslot2 0x80c34d0 — +0xb3 == 0x19)
const FULL = 100; // число: cBuilding::vslot21 — готовая постройка 100 %
const INFO_BAR_MAX = 0x4e, INFO_BAR_K = 0.78, INFO_BAR_LIMIT = 0x65; // число: cVOBuildingInfo::vslot1 — h = round(% · 0.78), не больше 0x4e
const PANEL_BAR = { x: 0xb, y: 0x15, w: 3, h: 0x4b, bottom: 0x60 }; // число: cVOBldPanel::vslot1 0x80fa9c0
const INFO_BAR = { x: 0xe, y: 0x1d, w: 5, h: 0x4e, bx: 0xf, bw: 3, bottom: 0x6c }; // число: cVOBuildingInfo::vslot1



/** Все файлы панели постройки (для предзагрузки). */
export const BLD_FILES: readonly string[] = [...PALACE_ALL_FILES, ...BLD_SUB_FILES, FONT, PIX_FONT, EKER, CONSTR_ICON, ...COUNTER_ICONS,
  ...BLD_ICONS.filter((x): x is string => !!x), ...WORKER_ICONS.filter((x): x is string => !!x)];

export function selectedBuilding(c: PanelCtx): Building | null {
  const id = c.ui.selectedBuilding;
  if (id === null) return null;
  const p = c.state.save.game.realm.provinces.items[c.province];
  return p?.buildings.find(b => b.index === id) ?? null;
}

/** Готовность постройки, %: у готовой 100; у стройки — нужна цена (selap *_WOOD…) — место правил 'bld.buildPercent' ❓. */
export function buildPercent(c: PanelCtx, b: Building): number | null {
  // шахта (cMineBuilding::vslot21 0x81bd780): остаток месторождения deposit·100 / max (max — <ШАХТА>_STARTRESOURCE selap), байт
  const mk = MINE_START[b.type];
  if (mk && !b.underConstruction) {
    const max = c.params ? (c.params as unknown as Record<string, number>)[mk] : undefined;
    return typeof max === 'number' && max > 0 ? Math.trunc((Math.min(b.deposit ?? 0, max) * 100) / max) & 0xff : null; // число: проценты, байт
  }
  if (!b.underConstruction) return FULL;
  const v = c.values['bld.buildPercent']?.(c);
  return typeof v === 'number' ? v : null;
}
/** Ключ selap начального запаса шахты (MineBuilding_SetProduction в конструкторе типа). */
const MINE_START: Readonly<Record<number, string>> = { 3: 'QUARRY_STARTRESOURCE', 14: 'JADEMINE_STARTRESOURCE', 15: 'GOLDMINE_STARTRESOURCE' }; // число: типы Quarry, JadeMine, GoldMine

/** Рабов внутри (cVOBuildingInfo::vslot2: люди списка +0x94 с кастой 0x19). */
export function slavesInside(p: Province, b: Building): number {
  const men = menByIndex(p);
  return b.workers.filter(i => men.get(i)?.caste === SLAVE).length;
}


const NO_RESOURCE = 7, BUILDER = 8, SLAVE_WORK = 5; // число: vtable+0x18 = 7 — не производит; assignedMen[8] — строители; vtable+0xcc = 5
/** Типы без счётчика «мест» (FUN_080c2ea0: switch по vtable+0x14). */
const NO_ROOM_COUNTER = new Set([1, 5, 10, 0x10, 0x12, 0x20, 0x21, 0x25, 0x2d, 0x2e, 0x33, 0x38, 0x39]); // число: case-метки FUN_080c2ea0
/** Строки +0x50 счётчиков шапки (cVOBuildingInfo 0x80c2650: +0x2e4, +0x35c, +0x3d4, +0x44c). */
const COUNTER_HELP = ['bldstat_worker', 'bldstat_slave', 'bldstat_transporter', 'bldstat_max'];
const COUNTER_W = 0x21; // число: cVOLittleManCounter 0x21×0xf
const COUNTER_H = 0xf, COUNTER_GAP = 2, MAX_AT_SHORT = 0x67; // число: cVOLittleManCounter (0x21×0xf), текст + 2 за значком; max в (0x67, 0x6e) без szallito
const TENT_TYPE = 0x34, TENT_ROOM = 500; // число: тип Tent; cBld_Tent::cBld_Tent 0x827af40 / 0x827afe0 — cBuilding(this, …, 500)
/** Мест в постройке (+0xaa = <ТИП>_ROOM_FOR_PEOPLE из selap; у палатки — 500 из конструктора). */
export function buildingRoom(params: Partial<Params> | undefined, type: number): number | null {
  if (type === TENT_TYPE) return TENT_ROOM; // палатка: мест — константа конструктора, не selap ✅ кадры a-tent (этап 16)
  const key = BLD_CLASSES[type]?.room;
  const v = key && params ? (params as Record<string, number>)[key] : undefined;
  return typeof v === 'number' ? v : null;
}
/** Счётчики шапки cVOBuildingInfo: видимость — FUN_080c2ea0, числа — vslot2 0x80c34d0; значок AMask по центру высоты 0xf,
 *  число «%d» small_black.mft в (ширина значка + 2, 0) — cVOLittleManCounter::vslot1 0x80c2330. */
export function counterElements(c: PanelCtx, b: Building): Element[] {
  const k = BLD_CLASSES[b.type];
  const p = c.state.save.game.realm.provinces.items[c.province];
  if (!k || !p) return [];
  const demolish = !!b.unkB9, constr = !!b.underConstruction;
  const res = k.resource ?? NO_RESOURCE;
  const slaves = p ? slavesInside(p, b) : 0;
  const room = buildingRoom(c.params, b.type);
  const out: Element[] = [];
  const counter = (i: number, x: number, value: number | null) => {
    const img = COUNTER_ICONS[i];
    out.push(helpArea({ x, y: COUNTER_Y, w: COUNTER_W, h: COUNTER_H }, COUNTER_HELP[i]!)); // этап 24, кусок В2: +0x50 счётчиков (cVOBuildingInfo 0x80c2650)
    out.push({ kind: 'custom', files: () => [img, FONT], paint: (f, x0, a) => {
      const im = x0.res.image(img);
      // (высота − h) / 2 со знаком (cVOLittleManCounter::vslot1 — деление к нулю: значок выше 0xf сдвинут на 1 пикс. ниже) ✅ кадры bld-*
      blit(f, im, a.x + x, a.y + COUNTER_Y + Math.trunc((COUNTER_H - im.height) / 2), im.pal, 'key'); // число: / 2 — середина по высоте
      if (value !== null) putText(f, x0.res.font(FONT), String(value), a.x + x + im.width + COUNTER_GAP, a.y + COUNTER_Y);
    } });
  };
  const workersShown = !((res === NO_RESOURCE && !constr) || demolish);
  if (workersShown) counter(0, COUNTER_X[0], (res === NO_RESOURCE || constr) ? (b.assignedMen[BUILDER] ?? 0) : (b.assignedMen[MASTER_BY_RESOURCE[res]!] ?? 0));
  const slaveShown = !((res === NO_RESOURCE && k.cc === SLAVE_WORK && !constr && !k.slaveWork) || demolish);
  if (slaveShown) counter(1, COUNTER_X[1], slaves);
  if (workersShown) counter(2, COUNTER_X[2], (b.assignedMen[SLAVE] ?? 0) - slaves); // число: перевозчики = назначенные рабы (+0xf0) − рабы внутри ❓ счёт по коду неполон
  const roomShown = !!room && !demolish && (constr || !NO_ROOM_COUNTER.has(b.type)); // FUN_080c2ea0: исключения по типу — только у готовой (+0xb8 = 0) ✅ кадр bld-s1-orders
  if (roomShown) counter(3, workersShown ? COUNTER_X[3] : MAX_AT_SHORT, room); // число: 3 — четвёртый счётчик (maxkapacitas)
  return out;
}

const WORKER_SLOT: Readonly<Record<number, number>> = { 0x13: 0, 0x14: 1, 0xf: 2, 0xe: 3, 8: 4, 0x1a: 5, 1: 6, 6: 7 }; // число: switch cVOBuildingInfo::vslot1 0x80c3a00
/** Значок обучаемой касты в шапке (cVOBuildingInfo::vslot1): по vtable+0xd8 (у школ, дворца, логов, пирамид — educatedCaste). */
export function workerIcon(b: Building): string | null {
  const cs = b.school?.educatedCaste;
  const i = cs === undefined ? undefined : WORKER_SLOT[cs];
  return i === undefined ? null : WORKER_ICONS[i] ?? null;
}

const tribeRgb = (t: number): readonly [number, number, number] => (FAR_COLORS_SELECTED[t] as [number, number, number] | undefined) ?? [0, 0, 0];

/** Шапка cVOBuildingInfo (0x80c2650; vslot1 0x80c3a00) относительно панели: имя, eker1, картинка, надпись стройки, значок касты,
 *  полоса готовности, счётчики. Та же шапка — у панели постройки (+0x70) и блок постройки под курсором в панели людей
 *  (cVOManPanel +0x498 в (0, 0), FUN_080c2ea0 — этап 84, замечание 55 ✅ кадр oracle55 A5). */
export function buildingInfoElements(c: PanelCtx, b: Building, pct: number | null): Element[] {
  const out: Element[] = [];
  // шапка cVOBuildingInfo
  const key = BLD_NAME_KEYS[b.type];
  out.push({ kind: 'text', x: 6, y: 5, font: FONT, text: x => (key ? x.res.str(key) : null) }); // число: cVOBuildingInfo::vslot1 (x + 6, y + 5)
  out.push({ kind: 'image', x: 0, y: 0x15, img: EKER, mode: 'key' }); // число: (x, y + 0x15)
  // картинка: vtable+0x70 (cBld_Bossbld::vslot26 — upgraded; у прочих 0) → bossu-c1, иначе BLD_ICONS[тип] ✅ кадры bld-s1-orders
  const pic = b.type === 38 && b.upgraded ? CONSTR_ICON : BLD_ICONS[b.type]; // число: 38 — Bossbld
  if (pic) out.push({ kind: 'image', x: 0x16, y: 0x1f, img: pic, mode: 'copy' }); // число: (x + 0x16, y + 0x1f)
  // надпись стройки — cTextBox (x + 0x19, y + 0x23) шрифтом small_1pix.mft, палитра 8 (vslot2: стройка → Under_Construction,
  // стройка со стадией 3 → Demolished); выравнивание по умолчанию — x + 1 (paintTextBox)
  if (b.underConstruction) {
    const key = b.stage === STAGE_DEMOLISHED ? 'BLDTEXT_Demolished' : 'BLDTEXT_Under_Construction';
    out.push({ kind: 'custom', files: () => [PIX_FONT], paint: (f, x, a) => { // cTextBox: слова, пробел = высота 'A' / 3 (realm/common.ts)
      const font = x.res.font(PIX_FONT), sp = Math.floor((font.mft.glyphs[0x41]?.height ?? 0) / 3); // число: глиф 'A', пробел — треть его высоты
      let cx = a.x + 0x19 + 1; // число: cTextBox (0x19, 0x23), +1
      for (const w of x.res.str(key).split(' ')) { if (w) putText(f, font, w, cx, a.y + 0x23, undefined, PIX_PALETTE); cx += textLength(font, w) + sp; } // число: (0x19, 0x23)
    } });
  }
  // значок обучаемой касты (vtable+0xd8: у cSchoolBuilding — educatedCaste, у прочих 0x2a — нет), AMask в (0x1e, 0x43)
  const wi = workerIcon(b);
  if (wi) out.push({ kind: 'image', x: 0x1e, y: 0x43, img: wi, mode: 'key' }); // число: cVOBuildingInfo::vslot1 (x + 0x1e, y + 0x43)
  out.push({ kind: 'fill', rect: { x: INFO_BAR.x, y: INFO_BAR.y, w: INFO_BAR.w, h: INFO_BAR.h }, rgb: [0, 0, 0] });
  if (pct !== null) {
    const h = pct < INFO_BAR_LIMIT ? Math.trunc(pct * INFO_BAR_K) : INFO_BAR_MAX;
    if (h) out.push({ kind: 'fill', rect: { x: INFO_BAR.bx, y: INFO_BAR.bottom - h, w: INFO_BAR.bw, h }, rgb: tribeRgb(b.tribe) });
  }
  out.push(...counterElements(c, b));
  return out;
}

export const BLD_PANEL: Panel = {
  id: 'bld',
  rect: { x: SIDE_RECT.x, y: SIDE_RECT.y, w: 0xa0, h: 0x21c }, // число: cVOBldPanel (0, 0, 0xa0, 0x21c) в боковой панели
  source: 'cVOBldPanel 0x80f85e0 (vslot1 0x80fa9c0), cVOBuildingInfo 0x80c2650 (vslot1 0x80c3a00), FUN_080e3ab0, cVOBldProducer 0x80e4570',
  elements: c => {
    const b = selectedBuilding(c);
    if (!b) return [];
    const p = c.state.save.game.realm.provinces.items[c.province];
    const pct = buildPercent(c, b);
    const out: Element[] = [];
    // cVOBldPanel::vslot1 — полоса (сама панель рисуется раньше детей)
    out.push({ kind: 'fill', rect: { x: PANEL_BAR.x, y: PANEL_BAR.y, w: PANEL_BAR.w, h: PANEL_BAR.h }, rgb: [0, 0, 0] });
    if (pct !== null) {
      const h = (pct * 3) >> 2; // число: cVOBldPanel::vslot1 — (% · 3) >> 2
      if (h) out.push({ kind: 'fill', rect: { x: PANEL_BAR.x, y: PANEL_BAR.bottom - h, w: PANEL_BAR.w, h }, rgb: tribeRgb(b.tribe) });
    }
    out.push(...buildingInfoElements(c, b, pct));
    // открыта панель людей cVOBldMen (кнопка emp) — только она (FUN_080f9120: первая проверка +0x7658), этап 16
    const menPage = c.ui.bldMenPage;
    out.push(...(menPage === null || menPage === undefined ? subPanelElements(c, b) : bldMenElements(c, b, menPage)));
    return out;
  },
};

/** Поля расчётных чисел правил выделенной постройки (относительно панели): места gadget/ruleField подпанелей и элементы
 *  `value` (дворец). Для масок сверки с эталоном (у порта — заглушка, поле пустое) и документа. */
export function bldValueRects(c: PanelCtx): { name: string; rect: { x: number; y: number; w: number; h: number } }[] {
  const els = BLD_PANEL.elements(c);
  const VALUE_H = 0xc; // число: высота строки small_black.mft с выносными
  return [...ruleFieldsOf(els, c), ...els.flatMap(e => (e.kind === 'value' ? [{ name: e.name, rect: { x: e.x, y: e.y, w: e.w ?? 0, h: VALUE_H } }] : []))];
}
