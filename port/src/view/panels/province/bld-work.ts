// Подпанели производства, переработки и склада (этап 14, кусок А4), 📖 по коду вида; всё относительно панели постройки.
//
// cVOBldProducer (конструктор 0x80e4570, vslot6 0x80e49f0, vslot1 0x80e4cf0, vslot2 0x80e4df0) — шахта / поле / хижина
//   (vtable+0x7c / +0x80 / +0x9c):
//   vslot1: BLDTEXT_gMonthlyProduction (середина 0x50, 0x13d), BLDTEXT_InProvince (середина 0x50, 0x18c) — PutText с центром.
//   дети: cVOBldMIB (0, 0x95) — касты +0xba; cVOGadgetNumber (0x28, 0x15c; значок ресурса постройки RES_ICONS[vtable+0x18] +
//     kk1) — «Monthly Production» (RatePerPeriod — правило, место 'bld.monthlyProduction'); cVOGadgetNumber (0x3a, 0x1a4;
//     kk1) — запас ресурса в складах провинции (cProvince vslot67 resInStores — поле, считает экономика; место
//     'bld.inStores'; второе число +0x77 = мест не выводится: формат «%d(%d)» берёт +0x7b). База: tkhg, dem.
// cVOBldProcessor (конструктор 0x80e4ec0, vslot6 0x80e5c00, vslot1 0x80e5e90, vslot2 0x80e6610) — ювелирная (vtable+0xa4):
//   дети: cTextBox BLDTEXT_gMonthlyProduction (0, 0x113, 0xa0×0x14) и BLDTEXT_InPStore (0, 0x19f, 0xa0×0x14) — по центру
//     (FUN_0816d6b0(…, 0)); cVOBldMIB (0, 0x9b); числа: (0x36, 300; kk1) выработка — правило 'bld.monthlyProduction';
//     рецепт JewelRecipe (правило): золото (5, 0x159; gold), нефрит (5, 0x180; jade), драгоценности (0x55, 0x16c; jewel) —
//     места 'bld.recipe.gold' / '.jade' / '.jewel'; запас провинции (cProvince vslot68 resTotal — provinceStock ядра):
//     золото (0x2d, 0x1b4; gold), нефрит (0x2d, 0x1d1; jade).
//   vslot1: картинка hweap/w1…w4.raw в (0x4a, 0x165) по рецепту (золото и нефрит — w1; только нефрит — w3; только золото —
//     w2; ничего — w4) — от правила, без источника не рисуется ❓. База: tkhg, dem.
// cVOBldStore (конструктор 0x80e66f0, vslot6 0x80e7e80, vslot1 0x80e7fd0, vslot2 0x80e8440) — склады (vtable+0xa8):
//   vslot1: newc/4all/vonal.raw (0x22, 0x17c); BLDTEXT_gStoreLoc (середина 0x28, 0x91), BLDTEXT_gStore (0x28, 0xa0),
//     BLDTEXT_gStoreMonthly (0x78, 0x91), BLDTEXT_gStoreProduction (0x78, 0xa0), BLDTEXT_gStoreAvail (0x50, 0x19a).
//   дети: 6 чисел со значками (10, 0xbe + 0x1e·r; ресурсы 0…5) = запас постройки stock[r] (+0x1a); 6 чисел (100, 0xbe +
//     0x1e·r; kk1) — Province_RatePerPeriod ресурса (правило, места 'bld.storeMonthly.<r>'); число (0x21, 0x1ae; nk1.raw,
//     формат «%d/%d») — Σ stock[0…6] / мест (+0xae capacity; у стройки — Σ цены). Драгоценности (0x7bc, 0xbe4), (100, 0x186),
//     (0x1b, 0x1c2), (100, 0x1c2) создаются, но в дерево не входят. MIB нет. База: только dem (vslot6).
import { provinceStock, type Building } from '../../../core/index.ts';
import type { Element, PanelCtx } from '../panel.ts';
import type { PanelValueName } from '../values.ts';
import { baseButtons, FONT, gadget, KK1, label, menByIndex, prov, ruleField, STORE_RULE, WORK_RULE } from './bld-common.ts';
import { mibCastes, mibElements } from './palace.ts';
import { paintTextBox } from '../realm/common.ts';
import { BLD_CLASSES, RES_ICONS } from './tables.gen.ts';
import { blit } from '../../frame.ts';

declare module '../values.ts' {
  interface PanelValueMap {
    /** Ювелирная (cVOBldProcessor): рецепт JewelRecipe — сколько золота / нефрита берёт и сколько драгоценностей даёт (этап 7). */
    'bld.recipe.gold': true; 'bld.recipe.jade': true; 'bld.recipe.jewel': true;
    /** Склад (cVOBldStore): выработка за месяц ресурса r (Province_RatePerPeriod) — этап 7. */
    'bld.storeMonthly.0': true; 'bld.storeMonthly.1': true; 'bld.storeMonthly.2': true;
    'bld.storeMonthly.3': true; 'bld.storeMonthly.4': true; 'bld.storeMonthly.5': true;
  }
}

const NO_RESOURCE = 7; // число: vtable+0x18 = 7 — не производит
const GOLD = 4, JADE = 5, JEWEL = 6; // число: ресурсы 4 — золото, 5 — нефрит, 6 — драгоценности
const mib = (c: PanelCtx, b: Building, y: number, help?: string): Element[] => {
  const p = prov(c);
  if (!p) return [];
  const men = menByIndex(p);
  return mibElements(c, b, mibCastes(p, b, men), { x: 0, y }, cs => b.workers.filter(i => men.get(i)?.caste === cs).length, help);
};
// Подсказки (этап 24, кусок В2) — +0x50 детей в конструкторах: cVOBldProducer 0x80e4570 (+0x460 MIB HTLE_ImportantMans,
// +0x50c (0x28, 0x15c) HTLE_Ennyikajavaneghonapra, +0x5a4 (0x3a, 0x1a4) HTLE_Ennyikajavanahazban); cVOBldProcessor 0x80e4ec0
// (+0x460 MIB HTLE_ManinBuilding, +0x50c (0x36, 300) _SJewel, +0x5a4 (5, 0x159) _Gold, +0x63c (5, 0x180) _Jade, +0x6d4
// (0x55, 0x16c) _Jewel, +0x76c (0x2d, 0x1b4) _SGold, +0x804 (0x2d, 0x1d1) _SJade); cVOBldStore 0x80e66f0 (оба столбца ресурса r —
// HTLE_<Corn|Meat|Wood|Stone|Gold|Jade>inBuilding, сумма (0x21, 0x1ae) — HTLE_SumofResources).
const STORE_HELP = ['HTLE_CorninBuilding', 'HTLE_MeatinBuilding', 'HTLE_WoodinBuilding', 'HTLE_StoneinBuilding', 'HTLE_GoldinBuilding', 'HTLE_JadeinBuilding'];

export const isProducer = (b: Building): boolean => { const k = BLD_CLASSES[b.type]; return !!k && (!!k.mine || !!k.farm || !!k.hut); };

export function producerElements(c: PanelCtx, b: Building): Element[] {
  const res = BLD_CLASSES[b.type]?.resource ?? NO_RESOURCE;
  const out: Element[] = [label('BLDTEXT_gMonthlyProduction', 0x50, 0x13d, true), label('BLDTEXT_InProvince', 0x50, 0x18c, true)]; // число: vslot1 (0x50, …) — середина
  out.push(...mib(c, b, 0x95, 'HTLE_ImportantMans')); // число: cVOBldMIB (0, 0x95)
  out.push(...gadget({ x: 0x28, y: 0x15c, bg: KK1, icon: RES_ICONS[res] ?? null, value: 'bld.monthlyProduction', help: 'HTLE_Ennyikajavaneghonapra' })); // число: cVOGadgetNumber (0x28, 0x15c)
  out.push(...gadget({ x: 0x3a, y: 0x1a4, bg: KK1, value: 'bld.inStores', help: 'HTLE_Ennyikajavanahazban' })); // число: cVOGadgetNumber (0x3a, 0x1a4)
  out.push(...baseButtons(c, b, WORK_RULE));
  return out;
}

export const PROC_PICS = ['data/panel/bldstat/hweap/w1.raw', 'data/panel/bldstat/hweap/w2.raw', 'data/panel/bldstat/hweap/w3.raw', 'data/panel/bldstat/hweap/w4.raw'];
const textBox = (key: string, y: number): Element => ({ kind: 'custom', files: () => [FONT], // число: cTextBox (0, y, 0xa0, 0x14), по центру
  paint: (f, c, a) => paintTextBox(f, c.res.font(FONT), c.res.str(key), { x: a.x, y: a.y + y, w: 0xa0, h: 0x14 }, 0) }); // число: cTextBox (0, y, 0xa0, 0x14)

export function processorElements(c: PanelCtx, b: Building): Element[] {
  const p = prov(c);
  const out: Element[] = [];
  // vslot1: картинка рецепта (от правила)
  out.push(ruleField('bld.recipe.gold', x => { const i = x.res.image(PROC_PICS[0]!); return { x: 0x4a, y: 0x165, w: i.width, h: i.height }; }, { kind: 'custom', files: () => PROC_PICS, paint: (f, x, a) => { // число: vslot1 (0x4a, 0x165)
    const g = x.values['bld.recipe.gold']?.(x), j = x.values['bld.recipe.jade']?.(x);
    if (typeof g !== 'number' || typeof j !== 'number') return;
    const img = PROC_PICS[g && j ? 0 : !g && j ? 2 : g && !j ? 1 : 3]!; // число: w1 — оба, w3 — нефрит, w2 — золото, w4 — ничего
    const i = x.res.image(img);
    blit(f, i, a.x + 0x4a, a.y + 0x165, i.pal, 'key'); // число: vslot1 (0x4a, 0x165)
  } }));
  out.push(textBox('BLDTEXT_InPStore', 0x19f), textBox('BLDTEXT_gMonthlyProduction', 0x113)); // число: cTextBox (0, 0x19f) / (0, 0x113)
  out.push(...mib(c, b, 0x9b, 'HTLE_ManinBuilding')); // число: cVOBldMIB (0, 0x9b)
  const stock = p ? provinceStock(p) : [];
  out.push(...gadget({ x: 5, y: 0x159, bg: KK1, icon: RES_ICONS[GOLD], value: 'bld.recipe.gold', help: 'HTLE_GT_Bld_Gold' })); // число: (5, 0x159)
  out.push(...gadget({ x: 0x36, y: 300, bg: KK1, value: 'bld.monthlyProduction', help: 'HTLE_GT_Bld_SJewel' })); // число: (0x36, 300)
  out.push(...gadget({ x: 5, y: 0x180, bg: KK1, icon: RES_ICONS[JADE], value: 'bld.recipe.jade', help: 'HTLE_GT_Bld_Jade' })); // число: (5, 0x180)
  out.push(...gadget({ x: 0x55, y: 0x16c, bg: KK1, icon: RES_ICONS[JEWEL], value: 'bld.recipe.jewel', help: 'HTLE_GT_Bld_Jewel' })); // число: (0x55, 0x16c)
  out.push(...gadget({ x: 0x2d, y: 0x1b4, bg: KK1, icon: RES_ICONS[GOLD], value: () => String(stock[GOLD] ?? 0), help: 'HTLE_GT_Bld_SGold' })); // число: (0x2d, 0x1b4)
  out.push(...gadget({ x: 0x2d, y: 0x1d1, bg: KK1, icon: RES_ICONS[JADE], value: () => String(stock[JADE] ?? 0), help: 'HTLE_GT_Bld_SJade' })); // число: (0x2d, 0x1d1)
  out.push(...baseButtons(c, b, WORK_RULE));
  return out;
}

export const STORE_SUM_BG = 'data/panel/bldstat/newc/4all/nk1.raw', STORE_LINE = 'data/panel/bldstat/newc/4all/vonal.raw';
const STORE_ROWS = 6, STORE_Y0 = 0xbe, STORE_DY = 0x1e; // число: cVOBldStore ctor — ресурсы 0…5, y = 0xbe + 0x1e·r
const STORE_ALL = 7; // число: Σ по 7 ресурсам (vslot2: +0x1a…+0x32)

export function storeElements(c: PanelCtx, b: Building): Element[] {
  const out: Element[] = [];
  out.push({ kind: 'image', x: 0x22, y: 0x17c, img: STORE_LINE, mode: 'key' }); // число: vslot1 (0x22, 0x17c)
  out.push(label('BLDTEXT_gStoreLoc', 0x28, 0x91, true), label('BLDTEXT_gStore', 0x28, 0xa0, true), label('BLDTEXT_gStoreMonthly', 0x78, 0x91, true), // число: vslot1
    label('BLDTEXT_gStoreProduction', 0x78, 0xa0, true), label('BLDTEXT_gStoreAvail', 0x50, 0x19a, true)); // число: vslot1
  for (let r = 0; r < STORE_ROWS; r++) {
    out.push(...gadget({ x: 10, y: STORE_Y0 + STORE_DY * r, bg: KK1, icon: RES_ICONS[r], value: () => String(b.stock[r] ?? 0), help: STORE_HELP[r] })); // число: (10, y)
    out.push(...gadget({ x: 100, y: STORE_Y0 + STORE_DY * r, bg: KK1, value: `bld.storeMonthly.${r}` as PanelValueName, help: STORE_HELP[r] })); // число: (100, y)
  }
  const sum = b.stock.slice(0, STORE_ALL).reduce((s, x) => s + x, 0);
  const cap = b.underConstruction ? 0 : b.capacity; // ❓ у стройки — Σ цены (нет в сохранении; склад-стройка показывает cVOBldConstr)
  out.push(...gadget({ x: 0x21, y: 0x1ae, bg: STORE_SUM_BG, value: () => (sum < 0 ? '----' : `${sum}/${cap}`), help: 'HTLE_SumofResources' })); // число: (0x21, 0x1ae), «%d/%d»
  out.push(...baseButtons(c, b, STORE_RULE));
  return out;
}

export const WORK_FILES: readonly string[] = [FONT, KK1, STORE_SUM_BG, STORE_LINE, ...PROC_PICS, ...RES_ICONS.filter((x): x is string => !!x)];
