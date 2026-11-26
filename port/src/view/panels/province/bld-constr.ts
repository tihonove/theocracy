// Подпанель стройки cVOBldConstr (конструктор FUN_080e8af0, vslot6 0x80ea390, vslot2 0x80ead70, vslot1 0x80eb170) —
// постройка со стройкой (+0xb8); FUN_080f9120 больше ничего не показывает. 📖
//   vslot1: BLDTEXT_gResources (0xf, 0x118), BLDTEXT_gRequired (0x24, 0x12a), BLDTEXT_Built_in (99, 0x12a),
//     BLDTEXT_Finish_in_ (0xd, 0x1a8), BLDTEXT_gdays (0x4b, 0x1c6) — PutText small_black.mft.
//   дети: cVOBldMIB (0, 0x9b) — [строитель, —, раб]; cVOGadgetNumber (0x16, 0x1c1; kk1) — «Finish in»: Building_FinishInDays
//     (правило, место 'bld.finishIn'). Строки ресурсов дерево / камень / драгоценности (cost[2], [3], [6] — цена стройки
//     selap, BLD_CLASSES.cost) — только если цена ≠ 0 (vslot6): значок resicon (cVOBitmap) в (10, 0x141 / 0x15e / 0x17b),
//     полоса cVOBldConstrLine (data/panel/constrline.raw) в (0x23, 0x144 / 0x161 / 0x17e), число cVOGadgetNumber (0x62,
//     0x13f / 0x15c / 0x179; kk1) = needLeft[k] (FUN_081be530: не больше цены). Числа со значками (10, 0x13f…) создаются,
//     но в дерево не входят.
//   cVOBldConstrLine::Paint 0x80e8650: картинка AMask (+0x74 = 1 — в коде у третьей; первые две — ✅ кадр; код конструктора
//     частично выброшен декомпилятором), затем, если доля ≠ 0, cGD::Frame (x + 3, y + 7, round(доля · 51) × 1) цветом 0xff
//     (байты ff 00 00); доля = (цена − needLeft) / цена в [0, 1] (vslot2).
//   База (vslot6): tkhg — если внутри кто-то есть; dem — по правилу базы. vslot2 не обновляет числа у сносимой (+0xb9).
import type { Building } from '../../../core/index.ts';
import { fill, rgb565 } from '../../frame.ts';
import type { Element, PanelCtx } from '../panel.ts';
import { baseButtons, FONT, gadget, helpArea, KK1, label, menByIndex, prov, WORK_RULE } from './bld-common.ts';
import { mibCastes, mibElements } from './palace.ts';
import { BLD_CLASSES, RES_ICONS } from './tables.gen.ts';
import { blit } from '../../frame.ts';

export const CONSTR_LINE = 'data/panel/constrline.raw';
/** Строки ресурсов: [ресурс, y значка, y полосы, y числа, AMask полосы]. */
export const CONSTR_ROWS: readonly (readonly [number, number, number, number, boolean])[] = [
  [2, 0x141, 0x144, 0x13f, true], [3, 0x15e, 0x161, 0x15c, true], [6, 0x17b, 0x17e, 0x179, true], // число: FUN_080e8af0 — (10, y), (0x23, y), (0x62, y); AMask (+0x74 = 1: у третьей в коде, у первых двух — по кадру ✅)
];
const ICON_X = 10, LINE_X = 0x23, NUM_X = 0x62; // число: FUN_080e8af0
const LINE_DX = 3, LINE_DY = 7, LINE_W = 51, LINE_RGB = [0xff, 0, 0] as const; // число: cVOBldConstrLine::Paint — (x + 3, y + 7), доля · 51, цвет 0xff

/** Цена стройки ресурса k (selap BLD_CLASSES.cost[k]); нет параметров — 0. */
export function constrCost(c: PanelCtx, type: number, k: number): number {
  const key = BLD_CLASSES[type]?.cost[k];
  const v = key && c.params ? (c.params as unknown as Record<string, number>)[key] : undefined;
  return typeof v === 'number' ? v : 0;
}
/** Доля полосы (vslot2): (цена − needLeft) / цена, needLeft не больше цены (FUN_081be530), в [0, 1]. */
export function constrRatio(cost: number, needLeft: number): number {
  if (!cost) return 0;
  const left = Math.min(needLeft, cost);
  return Math.min(1, Math.max(0, (cost - left) / cost));
}

export function constrElements(c: PanelCtx, b: Building): Element[] {
  const p = prov(c);
  if (!p) return [];
  const out: Element[] = [];
  out.push(label('BLDTEXT_gResources', 0xf, 0x118), label('BLDTEXT_gRequired', 0x24, 0x12a), label('BLDTEXT_Built_in', 99, 0x12a), // число: vslot1
    label('BLDTEXT_Finish_in_', 0xd, 0x1a8), label('BLDTEXT_gdays', 0x4b, 0x1c6)); // число: vslot1
  const men = menByIndex(p);
  out.push(...mibElements(c, b, mibCastes(p, b, men), { x: 0, y: 0x9b }, cs => b.workers.filter(i => men.get(i)?.caste === cs).length)); // число: cVOBldMIB (0, 0x9b)
  out.push(...gadget({ x: 0x16, y: 0x1c1, bg: KK1, value: 'bld.finishIn', help: 'HTLE_GT_Bld_Finish' })); // число: cVOGadgetNumber (0x16, 0x1c1)
  // этап 24, кусок В2 — +0x50 детей FUN_080e8af0: значки-числа (10, y) +0x50c/+0x5a4/+0x63c — HTLE_GT_Bld_Wood/_Stone/_ReqJewel,
  // полосы (0x23, y) +0x83c/+0x8bc/+0x93c — _WoodLine/_StoneLine/_JewelLine, числа (0x62, y) +0x9bc/+0xa54/+0xaec — _NWood/_NStone/_NJewel
  const HELP: Readonly<Record<number, readonly [string, string, string]>> = { 2: ['HTLE_GT_Bld_Wood', 'HTLE_GT_Bld_WoodLine', 'HTLE_GT_Bld_NWood'], // число: ресурс 2 — дерево
    3: ['HTLE_GT_Bld_Stone', 'HTLE_GT_Bld_StoneLine', 'HTLE_GT_Bld_NStone'], 6: ['HTLE_GT_Bld_ReqJewel', 'HTLE_GT_Bld_JewelLine', 'HTLE_GT_Bld_NJewel'] }; // число: 3 — камень, 6 — драгоценности
  const imgAt = (img: string, x: number, y: number) => (cc: PanelCtx) => { const i = cc.res.has(img) ? cc.res.image(img) : { width: 0, height: 0 }; return { x, y, w: i.width, h: i.height }; };
  for (const [k, iy, ly, ny, amask] of CONSTR_ROWS) {
    const cost = constrCost(c, b.type, k);
    if (!cost) continue;
    const left = Math.min(b.needLeft[k] ?? 0, cost);
    const ratio = constrRatio(cost, b.needLeft[k] ?? 0);
    out.push({ kind: 'custom', files: () => [CONSTR_LINE], paint: (f, x, a) => {
      const i = x.res.image(CONSTR_LINE);
      blit(f, i, a.x + LINE_X, a.y + ly, i.pal, amask ? 'key' : 'copy');
      const w = Math.trunc(ratio * LINE_W);
      if (w) fill(f, rgb565(...LINE_RGB), { x: a.x + LINE_X + LINE_DX, y: a.y + ly + LINE_DY, w, h: 1 });
    } });
    out.push({ kind: 'image', x: ICON_X, y: iy, img: RES_ICONS[k]!, mode: 'key' });
    const h = HELP[k];
    if (h) out.push(helpArea(imgAt(RES_ICONS[k]!, ICON_X, ny), h[0]), helpArea(imgAt(CONSTR_LINE, LINE_X, ly), h[1])); // размер объектов — по картинкам ❓
    out.push(...gadget({ x: NUM_X, y: ny, bg: KK1, value: () => String(left), help: h?.[2] })); // число: [2] — ключ числа строки
  }
  out.push(...baseButtons(c, b, WORK_RULE));
  return out;
}

export const CONSTR_FILES: readonly string[] = [CONSTR_LINE, KK1, FONT, ...CONSTR_ROWS.map(r => RES_ICONS[r[0]]!)];
