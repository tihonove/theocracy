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
//   значок касты работников WORKER_ICONS (cBuilding::vslot52) в (0x1e, 0x43) — у базового класса каст нет (0x2a) ❓;
//   счётчики cVOLittleManCounter: mester (0xe, 0x6e), slave (0x2f, 0x6e), szallito (0x50, 0x6e), maxkapacitas (0x71, 0x6e)
//     — видимость FUN_080c2ea0, числа vslot2 0x80c34d0 (counterElements ниже, ✅ кадры bld);
//   полоса готовности: Fill чёрным (0xe, 0x1d, 5×0x4e), поверх цветом племени (DAT_085a1fc0) (0xf, 0x6c − h, 3×h),
//     h = BuildPercent < 0x65 ? round(BuildPercent·0.78) : 0x4e (cBuilding::vslot21 0x81b6c70: у готовой — 100).
// cVOBldPanel::vslot1: Fill чёрным (0xb, 0x15, 3×0x4b), поверх цветом племени (0xb, 0x60 − h, 3×h), h = (BuildPercent·3) >> 2.
// База подпанели FUN_080e3ab0: кнопки tkhg.raw (7, 0x1f5; сообщение 0xdb), dem.raw (0x2f, 0x1f5; 0xc3),
//   emp.raw (0x57, 0x1f5; 0xd9) — какие видны, решает подпанель (vslot6): у дворца — palace.ts ✅; у остальных классов
//   рисуются tkhg и dem ❓ (vslot6 прочих подпанелей не разобраны).
// Подпанель производства cVOBldProducer (0x80e4570): надписи BLDTEXT_gMonthlyProduction (центр 0x50, 0x13d) и
//   BLDTEXT_InProvince (центр 0x50, 0x18c); числа — места 'bld.monthlyProduction', 'bld.inStores' (правила этапа 7).
// Подпанель выбирается по классу (BLD_CLASSES — слоты vtable cBld_<Тип>): производство (шахта / поле / хижина) — надписи
//   и места чисел cVOBldProducer; дворец (тип 0x26) — palace.ts (cVOBldPalace + cVOBldMIB, обучение).
// Не сделано (❓, out/assumptions.md): подпанели cVOBldConstr, …Processor, …Store, …School, …Hosp, …Pyramid, …HWeap, …Weap,
//   …Animal, …Scroll/Monsta/Mission (cVOBldSuper); у производства — cVOBldMIB.

import { menOf, type Building, type Man, type Province } from '../../../core/index.ts';
import { blit } from '../../frame.ts';
import { putText } from '../../text.ts';
import type { Element, Panel, PanelCtx } from '../panel.ts';
import { SIDE_RECT } from './side.ts';
import { BLD_CLASSES, BLD_ICONS, BLD_NAME_KEYS, MASTER_BY_RESOURCE } from './tables.gen.ts';
import { BOSSBLD, hasGovernor, mibCastes, PALACE_ALL_FILES, palaceElements } from './palace.ts';
import type { Params } from '../../../core/index.ts';

const FONT = 'data/fonts/small_black.mft';
export const EKER = 'data/panel/bldstat/eker1.raw';
export const CONSTR_ICON = 'data/panel/bldstat/bldicons/bossu-c1.raw'; // число: DAT_085aa8e0 — картинка стройки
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

export const BASE_BUTTONS = [
  { id: 'bld-tkhg', x: 7, y: 0x1f5, img: 'data/panel/bldstat/4all/tkhg.raw', pressedImg: 'data/panel/bldstat/4all/tkhgb.raw', msg: 0xdb }, // число: FUN_080e3ab0 (7, 0x1f5)
  { id: 'bld-demolish', x: 0x2f, y: 0x1f5, img: 'data/panel/bldstat/4all/dem.raw', pressedImg: 'data/panel/bldstat/4all/demb.raw', msg: 0xc3 }, // число: FUN_080e3ab0 (0x2f, 0x1f5)
] as const;

export const PRODUCER_TEXT = [{ key: 'BLDTEXT_gMonthlyProduction', y: 0x13d }, { key: 'BLDTEXT_InProvince', y: 0x18c }]; // число: cVOBldProducer::vslot1 0x80e4cf0 (x + 0x50, y + …)
export const PRODUCER_BOX = 'data/panel/bldstat/newc/4all/kk1.raw';
export const PRODUCER_NUMBERS = [{ name: 'bld.monthlyProduction' as const, x: 0x28, y: 0x15c }, { name: 'bld.inStores' as const, x: 0x3a, y: 0x1a4 }]; // число: cVOBldProducer ctor — cVOGadgetNumber (0x28, 0x15c), (0x3a, 0x1a4)
const CENTER = 0x50; // число: середина панели 0xa0

/** Все файлы панели постройки (для предзагрузки). */
export const BLD_FILES: readonly string[] = [...PALACE_ALL_FILES, FONT, EKER, CONSTR_ICON, PRODUCER_BOX, ...COUNTER_ICONS, ...BASE_BUTTONS.flatMap(b => [b.img, b.pressedImg]),
  ...BLD_ICONS.filter((x): x is string => !!x)];

export function selectedBuilding(c: PanelCtx): Building | null {
  const id = c.ui.selectedBuilding;
  if (id === null) return null;
  const p = c.state.save.game.realm.provinces.items[c.province];
  return p?.buildings.find(b => b.index === id) ?? null;
}

/** Люди провинции по Man.index (менеджер manByIndex оригинала). */
export function menByIndex(p: Province): Map<number, Man> {
  const m = new Map<number, Man>();
  for (const l of p.men) for (const x of menOf(l)) m.set(x.index, x);
  return m;
}

/** Готовность постройки, %: у готовой 100; у стройки — нужна цена (selap *_WOOD…) — место правил 'bld.buildPercent' ❓. */
export function buildPercent(c: PanelCtx, b: Building): number | null {
  if (!b.underConstruction) return FULL;
  const v = c.values['bld.buildPercent']?.(c);
  return typeof v === 'number' ? v : null;
}

/** Рабов внутри (cVOBuildingInfo::vslot2: люди списка +0x94 с кастой 0x19). */
export function slavesInside(p: Province, b: Building): number {
  const men = menByIndex(p);
  return b.workers.filter(i => men.get(i)?.caste === SLAVE).length;
}

const baseButton = (d: typeof BASE_BUTTONS[number], b: Building): Element => ({ kind: 'button', id: d.id, x: d.x, y: d.y, img: d.img, pressedImg: d.pressedImg, msg: d.msg,
  command: d.id === 'bld-demolish' ? x => ({ type: 'demolish', tribe: x.tribe, province: x.province, building: b.index }) : undefined });

const NO_RESOURCE = 7, BUILDER = 8, SLAVE_WORK = 5; // число: vtable+0x18 = 7 — не производит; assignedMen[8] — строители; vtable+0xcc = 5
/** Типы без счётчика «мест» (FUN_080c2ea0: switch по vtable+0x14). */
const NO_ROOM_COUNTER = new Set([1, 5, 10, 0x10, 0x12, 0x20, 0x21, 0x25, 0x2d, 0x2e, 0x33, 0x38, 0x39]); // число: case-метки FUN_080c2ea0
const COUNTER_H = 0xf, COUNTER_GAP = 2, MAX_AT_SHORT = 0x67; // число: cVOLittleManCounter (0x21×0xf), текст + 2 за значком; max в (0x67, 0x6e) без szallito
/** Мест в постройке (+0xaa = <ТИП>_ROOM_FOR_PEOPLE из selap). */
export function buildingRoom(params: Partial<Params> | undefined, type: number): number | null {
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
    out.push({ kind: 'custom', files: () => [img, FONT], paint: (f, x0, a) => {
      const im = x0.res.image(img);
      blit(f, im, a.x + x, a.y + COUNTER_Y + ((COUNTER_H - im.height) >> 1), im.pal, 'key');
      if (value !== null) putText(f, x0.res.font(FONT), String(value), a.x + x + im.width + COUNTER_GAP, a.y + COUNTER_Y);
    } });
  };
  const workersShown = !((res === NO_RESOURCE && !constr) || demolish);
  if (workersShown) counter(0, COUNTER_X[0], (res === NO_RESOURCE || constr) ? (b.assignedMen[BUILDER] ?? 0) : (b.assignedMen[MASTER_BY_RESOURCE[res]!] ?? 0));
  const slaveShown = !((res === NO_RESOURCE && k.cc === SLAVE_WORK && !constr && !k.slaveWork) || demolish);
  if (slaveShown) counter(1, COUNTER_X[1], slaves);
  if (workersShown) counter(2, COUNTER_X[2], (b.assignedMen[SLAVE] ?? 0) - slaves); // число: перевозчики = назначенные рабы (+0xf0) − рабы внутри ❓ счёт по коду неполон
  const roomShown = !!room && !demolish && !constr && !NO_ROOM_COUNTER.has(b.type);
  if (roomShown) counter(3, workersShown ? COUNTER_X[3] : MAX_AT_SHORT, room); // число: 3 — четвёртый счётчик (maxkapacitas)
  return out;
}

const tribeRgb = (t: number): readonly [number, number, number] => (FAR_COLORS_SELECTED[t] as [number, number, number] | undefined) ?? [0, 0, 0];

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
    // шапка cVOBuildingInfo
    const key = BLD_NAME_KEYS[b.type];
    out.push({ kind: 'text', x: 6, y: 5, font: FONT, text: x => (key ? x.res.str(key) : null) }); // число: cVOBuildingInfo::vslot1 (x + 6, y + 5)
    out.push({ kind: 'image', x: 0, y: 0x15, img: EKER, mode: 'key' }); // число: (x, y + 0x15)
    const pic = b.underConstruction ? CONSTR_ICON : BLD_ICONS[b.type];
    if (pic) out.push({ kind: 'image', x: 0x16, y: 0x1f, img: pic, mode: 'copy' }); // число: (x + 0x16, y + 0x1f)
    out.push({ kind: 'fill', rect: { x: INFO_BAR.x, y: INFO_BAR.y, w: INFO_BAR.w, h: INFO_BAR.h }, rgb: [0, 0, 0] });
    if (pct !== null) {
      const h = pct < INFO_BAR_LIMIT ? Math.round(pct * INFO_BAR_K) : INFO_BAR_MAX;
      if (h) out.push({ kind: 'fill', rect: { x: INFO_BAR.bx, y: INFO_BAR.bottom - h, w: INFO_BAR.bw, h }, rgb: tribeRgb(b.tribe) });
    }
    out.push(...counterElements(c, b));
    // подпанель класса (cVOBldPanel FUN_080f9120): стройка / производство / дворец; прочие классы ❓ (база + производство)
    const k = BLD_CLASSES[b.type];
    const producer = !!k && (!!k.mine || !!k.farm || !!k.hut);
    if (!b.underConstruction && b.type === BOSSBLD && p) {
      const men = menByIndex(p);
      const castes = mibCastes(p, b, men)!;
      const inside = (cs: number) => b.workers.filter(i => men.get(i)?.caste === cs).length;
      const jv = c.values['province.jewels']?.(c);
      out.push(...palaceElements(c, b, { castes, inside, governor: hasGovernor(p, b.tribe, men.values()), jewels: typeof jv === 'number' ? jv : null,
        params: { governor: c.params?.EGY_DB_GOVERNOR_ARA ?? Infinity, ecenter: c.params?.JEWEL_TO_ECENTER ?? Infinity } }));
      // база (cVOBldPalace::vslot6): tkhg — если внутри есть люди; dem — не шахта и не +0xc8 (провинция +0xb4 ❓ — нет)
      for (const d of BASE_BUTTONS) {
        if (d.id === 'bld-tkhg' && b.workers.length === 0) continue;
        out.push(baseButton(d, b));
      }
      return out;
    }
    for (const d of BASE_BUTTONS) out.push(baseButton(d, b)); // ❓ видимость по классу не разобрана (кроме дворца)
    if (!b.underConstruction && p && producer) {
      for (const t of PRODUCER_TEXT) out.push({ kind: 'text', x: CENTER, y: t.y, align: 'mid', font: FONT, text: x => x.res.str(t.key) });
      for (const n of PRODUCER_NUMBERS) {
        out.push({ kind: 'image', x: n.x, y: n.y, img: PRODUCER_BOX, mode: 'key' });
        out.push({ kind: 'value', name: n.name, x: n.x, y: n.y, font: FONT });
      }
    }
    return out;
  },
};
