// Общее у подпанелей классов постройки (cVOBldSuper и наследники) — этап 14, кусок А4. Всё относительно панели постройки
// (подпанели cVOBldPanel — в (0, 0, 0xa0×0x21c)), 📖 по коду вида; кадры — out/scenarios.md (bld-*).
//
// База FUN_080e3ab0 (конструктор, общий у всех подпанелей): кнопки dem.raw (0x2f, 0x1f5; 0xc3) +0x78, emp.raw (0x57, 0x1f5;
//   0xd9) +0x168, tkhg.raw (7, 0x1f5; 0xdb) +0x258 — в дерево не входят; какие показать, решает vslot6 подпанели:
//   cVOBldSuper::vslot6 0x80e41e0 (у особых построек — Mhut, Oracle, Ring, Vampire, Monsta, Scroll): tkhg — если внутри кто-то
//   есть (непустые слоты +0x94); emp — если внутри кто-то есть и постройка — пирамида (vtable+0xb8); dem — если не шахта
//   (vtable+0x7c), не особая (+0xc8) и в провинции нет чужих (cProvince vtable+0xb4 = hostilesPresent).
//   Наследники повторяют это в своём vslot6 (School, Producer, Processor, Constr — tkhg + dem; Store — только dem).
// Число cVOGadgetNumber (vslot1 0x81708b0; конструкторы 0x8170080 — фон, 0x81703f0 — значок + фон): значок в
//   (x, y + (H >> 1) − (h значка >> 1)), фон в (x + ширина значка, y + (H >> 1) − (h фона >> 1)), H = большая из высот;
//   текст справа: x + ширина значка + ширина фона − (ширина текста + 8), y + (H >> 1) − (10 >> 1); формат — gadgetText.
// Сообщения кнопок (cVOBldPanel::Notify 0x80fab50): 0xc3 dem — окно cConfirmVO, затем снос (vtable+0xf8); 0xdb tkhg —
//   каждому человеку внутри труба 8 и 0x1b (выйти), затем 3/0xf; 0xd9 emp / 0xea — панель людей cVOBldMen (bld-men.ts, этап 16).
import { menOf, type Building, type Man, type Province } from '../../../core/index.ts';
import { blit, type Frame, type Rect } from '../../frame.ts';
import { putText, textLength } from '../../text.ts';
import type { Element, PanelCtx } from '../panel.ts';
import type { PanelValueName } from '../values.ts';
import { hostilesPresent } from './hostiles.ts';
import { BLD_CLASSES, CASTE_ICON_BG, CASTE_ICONS } from './tables.gen.ts';
import { gadgetText } from './palace.ts';
import { helpArea, helpText } from './help.ts';
import { insideCountOf } from '../../../core/index.ts';

declare module '../../../core/command.ts' {
  interface CommandMap {
    /** Панель постройки: все люди выходят (tkhg.raw, сообщение 0xdb: труба 8 + 0x1b по каждому, затем 3/0xf). Исполняет модуль
     *  боя (combat/orders.ts, этап 37: до него исполнителя не было — кнопка не работала, замечание 18). */
    leaveBuilding: { tribe: number; province: number; building: number };
  }
}

export const FONT = 'data/fonts/small_black.mft';
export const KK1 = 'data/panel/bldstat/newc/4all/kk1.raw';
const GADGET_MARGIN = 8, GADGET_FONT_H = 10; // число: cVOGadgetNumber +0x83 = 8, +0x81 = 10

export const BASE = {
  dem: { id: 'bld-demolish', x: 0x2f, y: 0x1f5, img: 'data/panel/bldstat/4all/dem.raw', pressedImg: 'data/panel/bldstat/4all/demb.raw', msg: 0xc3 }, // число: FUN_080e3ab0 (0x2f, 0x1f5)
  emp: { id: 'bld-men', x: 0x57, y: 0x1f5, img: 'data/panel/bldstat/4all/emp.raw', pressedImg: 'data/panel/bldstat/4all/empb.raw', msg: 0xd9 }, // число: FUN_080e3ab0 (0x57, 0x1f5)
  tkhg: { id: 'bld-tkhg', x: 7, y: 0x1f5, img: 'data/panel/bldstat/4all/tkhg.raw', pressedImg: 'data/panel/bldstat/4all/tkhgb.raw', msg: 0xdb }, // число: FUN_080e3ab0 (7, 0x1f5)
} as const;

export const prov = (c: PanelCtx): Province | undefined => c.state.save.game.realm.provinces.items[c.province];
/** Люди провинции по Man.index (менеджер manByIndex оригинала). */
export function menByIndex(p: Province): Map<number, Man> {
  const m = new Map<number, Man>();
  for (const l of p.men) for (const x of menOf(l)) m.set(x.index, x);
  return m;
}
/** Сколько людей внутри (непустые слоты +0x94; в сохранении — индексы людей). */
export const insideCount = (b: Building): number => insideCountOf(b);

/** Кнопки базы по правилу vslot6 подпанели: какие из tkhg / emp / dem видны. */
export interface BaseRule { tkhg: boolean; emp: boolean; dem: boolean }
export const SUPER_RULE: BaseRule = { tkhg: true, emp: true, dem: true }; // cVOBldSuper::vslot6
export const WORK_RULE: BaseRule = { tkhg: true, emp: false, dem: true }; // School / Producer / Processor / Constr / Palace
export const STORE_RULE: BaseRule = { tkhg: false, emp: false, dem: true }; // cVOBldStore::vslot6 0x80e7e80

/** Снос доступен: не шахта (vtable+0x7c), не особая постройка (+0xc8), в провинции нет чужих (vtable+0xb4). */
export function demolishShown(c: PanelCtx, b: Building): boolean {
  const k = BLD_CLASSES[b.type], p = prov(c);
  return !k?.mine && !k?.super && !(p && hostilesPresent(p, c.tribe));
}

export function baseButtons(c: PanelCtx, b: Building, rule: BaseRule): Element[] {
  const out: Element[] = [];
  const n = insideCount(b);
  // этап 24, кусок В2: +0x50 кнопок базы ставит vslot6 подпанели (cVOBldSuper::vslot6 0x80e41e0 и наследники): tkhg (+0x2a8) —
  // HTLE_GT_Bld_Leave, emp (+0x1b8) — HTLE_MeninBuilding, dem (+0xc8) — HTLE_GT_Bld_DemB
  if (rule.tkhg && n > 0) out.push({ kind: 'button', ...BASE.tkhg, help: helpText('HTLE_GT_Bld_Leave'), command: x => ({ type: 'leaveBuilding', tribe: x.tribe, province: x.province, building: b.index }) });
  if (rule.emp && n > 0 && BLD_CLASSES[b.type]?.pyramid) out.push({ kind: 'button', ...BASE.emp, help: helpText('HTLE_MeninBuilding'), ui: 'bld-men' });
  if (rule.dem && demolishShown(c, b)) out.push({ kind: 'button', ...BASE.dem, help: helpText('HTLE_GT_Bld_DemB'), ui: 'confirm:demolish', command: x => ({ type: 'demolish', tribe: x.tribe, province: x.province, building: b.index }) }); // команда — после Yes окна cConfirmVO (app/panels/windows.ts)
  return out;
}

export { helpArea, helpText } from './help.ts';

/** Число cVOGadgetNumber: значок (необязательно), фон, текст. value — из состояния (функция) или место правил (имя);
 *  help — ключ +0x50 объекта (конструктор подпанели; этап 24, кусок В2), прямоугольник — значок + фон × большая высота. */
export interface GadgetDef { x: number; y: number; bg: string; icon?: string | null; value: ((c: PanelCtx) => string | null) | PanelValueName; help?: string }
export function gadget(d: GadgetDef): Element[] {
  const out: Element[] = [];
  if (d.help) out.push(helpArea(c => gadgetObjRect(c, d), d.help));
  const dims = (c: PanelCtx) => {
    const bg = c.res.has(d.bg) ? c.res.image(d.bg) : { width: 0, height: 0 };
    const ic = d.icon && c.res.has(d.icon) ? c.res.image(d.icon) : { width: 0, height: 0 };
    return { bg, ic, H: Math.max(bg.height, ic.height) };
  };
  out.push({ kind: 'custom', files: () => [d.bg, ...(d.icon ? [d.icon] : [])], paint: (f: Frame, c, a) => {
    const { H } = dims(c);
    let x = a.x + d.x;
    if (d.icon) { const i = c.res.image(d.icon); blit(f, i, x, a.y + d.y + (H >> 1) - (i.height >> 1), i.pal, 'key'); x += i.width; }
    const g = c.res.image(d.bg);
    blit(f, g, x, a.y + d.y + (H >> 1) - (g.height >> 1), g.pal, 'key');
  } });
  if (typeof d.value === 'function') {
    const v = d.value;
    out.push({ kind: 'custom', files: () => [FONT], paint: (f, c, a) => {
      const s = v(c);
      if (s === null) return;
      const { bg, ic, H } = dims(c), font = c.res.font(FONT);
      putText(f, font, s, a.x + d.x + ic.width + bg.width - (textLength(font, s) + GADGET_MARGIN), a.y + d.y + (H >> 1) - (GADGET_FONT_H >> 1));
    } });
  } else {
    const name = d.value;
    out.push(ruleField(name, c => gadgetRect(c, d), { kind: 'custom', files: () => [FONT], paint: (f, c, a) => {
      const src = c.values[name], v = src ? src(c) : null;
      if (v === null || v === undefined) return;
      const s = typeof v === 'number' ? gadgetText(v, 0) : v;
      const { bg, ic, H } = dims(c), font = c.res.font(FONT);
      putText(f, font, s, a.x + d.x + ic.width + bg.width - (textLength(font, s) + GADGET_MARGIN), a.y + d.y + (H >> 1) - (GADGET_FONT_H >> 1));
    } }));
  }
  return out;
}

/** Поля расчётных чисел правил на панели постройки (места PanelValueMap): элемент → прямоугольник поля (относительно
 *  панели). Для масок сверки с эталоном и документа — bldValueRects. */
const RULE_FIELDS = new WeakMap<Element, { name: string; rect: (c: PanelCtx) => Rect }>();
export function ruleField(name: string, rect: (c: PanelCtx) => Rect, e: Element): Element {
  RULE_FIELDS.set(e, { name, rect });
  return e;
}
export function ruleFieldsOf(els: readonly Element[], c: PanelCtx): { name: string; rect: Rect }[] {
  return els.flatMap(e => { const r = RULE_FIELDS.get(e); return r ? [{ name: r.name, rect: r.rect(c) }] : []; });
}
/** Прямоугольник объекта cVOGadgetNumber: (x, y), ширина значка + фона, высота — большая из двух ❓ (размер объекта
 *  считает конструктор 0x81703f0 — не разобран; ✅ точки памяти эталона help_panels.py). */
export function gadgetObjRect(c: PanelCtx, d: Pick<GadgetDef, 'x' | 'y' | 'bg' | 'icon'>): Rect {
  const bg = c.res.has(d.bg) ? c.res.image(d.bg) : { width: 0, height: 0 }, ic = d.icon && c.res.has(d.icon) ? c.res.image(d.icon) : { width: 0, height: 0 };
  return { x: d.x, y: d.y, w: bg.width + ic.width, h: Math.max(bg.height, ic.height) };
}
/** Поле текста числа gadget (для масок сверки и документа): от x до правого края фона, высота шрифта. */
export function gadgetRect(c: PanelCtx, d: Pick<GadgetDef, 'x' | 'y' | 'bg' | 'icon'>): Rect {
  const bg = c.res.image(d.bg), ic = d.icon ? c.res.image(d.icon) : { width: 0, height: 0 }, H = Math.max(bg.height, ic.height);
  return { x: d.x + ic.width, y: d.y + (H >> 1) - (GADGET_FONT_H >> 1), w: bg.width - GADGET_MARGIN, h: GADGET_FONT_H + 2 }; // число: + 2 — нижние выносные элементы шрифта
}

const CASTE_MAX = 0x29; // число: cVOBldManPic::vslot1 — каста > 0x29 не рисуется
/** Портрет касты cVOBldManPic (vslot1 0x80e0740): фон CASTE_ICON_BG[каста % 3] и CASTE_ICONS[каста] (AMask). */
export function manPic(x: number, y: number, caste: number, help?: string): Element[] {
  const bg0 = CASTE_ICON_BG[0]!;
  const area = help ? [helpArea(c => { const i = c.res.has(bg0) ? c.res.image(bg0) : { width: 0, height: 0 }; return { x, y, w: i.width, h: i.height }; }, help)] : []; // размер — фон портрета ❓
  if (caste > CASTE_MAX) return area;
  const files = [CASTE_ICON_BG[caste % 3], CASTE_ICONS[caste]].filter((s): s is string => !!s); // число: % 3 — три фона 00bg1…3
  return [...area, { kind: 'custom', files: () => files, paint: (f, c, a) => {
    for (const img of files) { const i = c.res.image(img); blit(f, i, a.x + x, a.y + y, i.pal, 'key'); }
  } }];
}

/** Текст из словаря (PutText small_black.mft в (x, y)); mid — середина строки в x (PutText с выравниванием). */
export const label = (key: string, x: number, y: number, mid = false): Element =>
  ({ kind: 'text', x, y, font: FONT, align: mid ? 'mid' : undefined, text: c => c.res.str(key) });

export const COMMON_FILES: readonly string[] = [FONT, KK1, ...Object.values(BASE).flatMap(b => [b.img, b.pressedImg])];
