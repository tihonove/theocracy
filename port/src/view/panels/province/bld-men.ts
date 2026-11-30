// Панель людей постройки cVOBldMen (этап 16) — ребёнок cVOBldPanel (+0x764c), 📖 по коду вида, ✅ кадры эталона
// (stages/16-panels-rest/out/scenarios.md, раздел А). Открывается кнопкой emp пирамиды (сообщение 0xd9, cVOBldPanel::Notify
// 0x80fab50: FUN_080fa880 убирает подпанели, вставляет cVOBldMen); у палатки (тип 0x34, Tent) — сама (FUN_080f9120, последняя
// ветка). Пока она открыта, FUN_080f9120 других подпанелей не ставит (первая проверка +0x7658).
//   Конструктор FUN_080f5020: кнопки tkhg (7, 0x1f5; 0xdb), next (0x2f, 0x1f5; 0xda), emv (0x57, 0x1f5; 0xea); порядок каст
//     +0x70 (42 байта, BLD_MEN_ORDER); 9 мест 3×3: кнопка epm.raw (0xf + 0x19 + 0x2c·столбец, 0x9b + 0x5a + 0x55·ряд;
//     сообщение 0xc6 + место, повтор при удержании) и cVOGadgetNumber без фона (0xf + 5 + 0x2c·столбец, тот же y; шрифт
//     small_black, 3 цифры).
//   FUN_080f6200 (обновление): emv — если постройка не палатка; счёт людей внутри (список +0x94) по касте (+0xb3) и записи
//     (число, каста, племя игрока) подряд в порядке +0x70 — только касты с людьми.
//   FUN_080f5ef0: место с числом 0 — без кнопки и числа; next — если есть запись страница + 9 или страница ≠ 0.
//   vslot1 0x80f57f0 (рисует до детей): bembk.raw (AMask) в (0, 0x9b); на каждом из 9 мест (страница + место ≤ 0x29): в
//     начале ряда — фон ряда sz<племя> (PutBitmap_I) в (0xf, 0xb4 + 0x55·ряд); место с людьми — значок касты CASTE_ICONS
//     (AMask) в (0xf + 0x2c·столбец, 0xb4 + 0x55·ряд).
//   Notify 0x80f64d0: 0xc6 + место — первый человек внутри с кастой места: труба 8 (выделить) и 0x1b (выйти, FUN_080a8b60
//     с флагом 1), затем 3/0xf → команда manLeave модуля боя. cVOBldPanel::Notify: 0xda — страница + 9 (нет записи — 0),
//     0xea — закрыть (FUN_080f9120 ставит подпанели класса), 0xdb — все выходят (как tkhg подпанелей) и закрыть.
import type { Building, Man } from '../../../core/index.ts';
import { blit } from '../../frame.ts';
import { putText, textLength } from '../../text.ts';
import type { Element, PanelCtx } from '../panel.ts';
import { BASE, FONT, menByIndex, prov } from './bld-common.ts';
import { CASTE_ICONS } from './tables.gen.ts';

/** Порядок каст cVOBldMen (+0x70…+0x99, конструктор FUN_080f5020). */
export const BLD_MEN_ORDER: readonly number[] = [7, 0x21, 0x22, 0x23, 0x20, 0x1e, 0, 10, 0x16, 0x1d, 0x18, 0x17, 0x15, 0x1f, 0x1a, 1, 6, 2, 0x1c, 0xe, 0x13, 0xf, 0x14, 0x19, 8, 0x12, 0xd, 0x1b, 0x10, 0x11, 3, 4, 5, 9, 0xb, 0xc, 0x24, 0x25, 0x26, 0x27, 0x28, 0x29]; // число: FUN_080f5020 +0x70…+0x99
/** Фон ряда по племени (DAT_085a7740 + племя·0x4c: sz1, szf, szk, szl, szp, szs ×3). */
export const BLD_MEN_ROW_BG: readonly string[] = ['sz1', 'szf', 'szk', 'szl', 'szp', 'szs', 'szs', 'szs'].map(n => `data/panel/bldstat/4all/${n}.raw`);
export const BLD_MEN_FILES = {
  bg: 'data/panel/bldstat/4all/bembk.raw', // DAT_085a8940
  epm: 'data/panel/epm.raw', epmB: 'data/panel/epmb.raw', // DAT_085af8c0 / DAT_085af860
  next: 'data/panel/bldstat/4all/next.raw', nextB: 'data/panel/bldstat/4all/nextb.raw', // DAT_085a8820 / DAT_085a87c0
  emv: 'data/panel/bldstat/4all/emv.raw', emvB: 'data/panel/bldstat/4all/emvb.raw', // DAT_085a8760 / DAT_085a8700
} as const;
export const TENT = 0x34; // число: тип Tent (FUN_080f9120 / FUN_080f6200: vtable+0x14 == 0x34)
const SLOTS = 9, COLS = 3, LAST = 0x29; // число: 9 мест 3×3; запись страница + место ≤ 0x29 (42 касты)
const G = { x0: 0xf, dx: 0x2c, rowY: 0xb4, dy: 0x55, btnDx: 0x19, btnY: 0x9b + 0x5a, numDx: 5, digits: 3, margin: 8, bgY: 0x9b }; // число: FUN_080f5020 / vslot1 0x80f57f0 / cVOGadgetNumber (0x8170080: ширина 3 цифры, +0x83 = 8)

export interface MenEntry { caste: number; count: number }

/** Записи панели (FUN_080f6200): касты людей внутри (+0x94) в порядке BLD_MEN_ORDER, только с людьми. */
export function bldMenEntries(c: PanelCtx, b: Building): MenEntry[] {
  const p = prov(c), men = p ? menByIndex(p) : new Map<number, Man>();
  const n = new Map<number, number>();
  for (const i of b.workers) { const m = men.get(i); if (m) n.set(m.caste, (n.get(m.caste) ?? 0) + 1); }
  return BLD_MEN_ORDER.filter(cs => n.get(cs)).map(cs => ({ caste: cs, count: n.get(cs)! }));
}

/** Кнопка next (0xda): страница + 9, если там есть запись, иначе 0. */
export function bldMenNextPage(entries: readonly MenEntry[], page: number): number {
  return entries[page + SLOTS] ? page + SLOTS : 0;
}

/** Первый человек внутри с кастой (Notify 0xc6 + место: обход списка +0x94 по порядку). */
export function firstInside(c: PanelCtx, b: Building, caste: number): number | null {
  const p = prov(c), men = p ? menByIndex(p) : new Map<number, Man>();
  return b.workers.find(i => men.get(i)?.caste === caste) ?? null;
}

const slotAt = (i: number) => ({ col: i % COLS, row: Math.trunc(i / COLS) });

/** Элементы cVOBldMen (вместо подпанелей класса). page — +0x3b8. */
export function bldMenElements(c: PanelCtx, b: Building, page: number): Element[] {
  const entries = bldMenEntries(c, b);
  const at = (k: number): MenEntry | undefined => entries[k];
  const out: Element[] = [];
  const rowBg = BLD_MEN_ROW_BG[Math.min(c.tribe, BLD_MEN_ROW_BG.length - 1)]!;
  // vslot1: фон, фоны рядов, значки каст
  out.push({ kind: 'custom', files: () => [BLD_MEN_FILES.bg, rowBg, ...entries.map(e => CASTE_ICONS[e.caste]).filter((x): x is string => !!x)], paint: (f, x, a) => {
    const bg = x.res.image(BLD_MEN_FILES.bg);
    blit(f, bg, a.x, a.y + G.bgY, bg.pal, 'key');
    for (let i = 0; i < SLOTS && page + i <= LAST; i++) {
      const { col, row } = slotAt(i), y = a.y + G.rowY + G.dy * row;
      if (col === 0) { const r = x.res.image(rowBg); blit(f, r, a.x + G.x0, y, r.pal, 'copy'); }
      const e = at(page + i), ic = e ? CASTE_ICONS[e.caste] : null;
      if (ic) { const im = x.res.image(ic); blit(f, im, a.x + G.x0 + G.dx * col, y, im.pal, 'key'); }
    }
  } });
  // дети: tkhg (конструктор), emv (не палатка), места с людьми (кнопка + число), next
  out.push({ kind: 'button', ...BASE.tkhg, help: x => x.res.str('HTLE_GT_Bld_Leave'), ui: 'bld-men-close', /* этап 24, кусок В2: FUN_080f5020 +0xf0 */ command: x => ({ type: 'leaveBuilding', tribe: x.tribe, province: x.province, building: b.index }) });
  if (b.type !== TENT) out.push({ kind: 'button', id: 'bld-men-back', x: 0x57, y: 0x1f5, img: BLD_MEN_FILES.emv, pressedImg: BLD_MEN_FILES.emvB, msg: 0xea, ui: 'bld-men-close', help: x => x.res.str('HTLE_GT_Bld_Back') }); // число: FUN_080f5020 (0x57, 0x1f5), 0xea
  for (let i = 0; i < SLOTS && page + i <= LAST; i++) {
    const e = at(page + i);
    if (!e) continue;
    const { col, row } = slotAt(i);
    const man = firstInside(c, b, e.caste);
    out.push({ kind: 'button', id: `bld-men-out-${i}`, x: G.x0 + G.btnDx + G.dx * col, y: G.btnY + G.dy * row, img: BLD_MEN_FILES.epm, pressedImg: BLD_MEN_FILES.epmB, msg: 0xc6 + i, repeat: 'bld', // число: сообщение 0xc6 + место; повтор — SetRepeatValues(5, 750, 40, 3000) FUN_080f5020 (этап 38)
      command: x => (man === null ? null : { type: 'manLeave', tribe: x.tribe, province: x.province, men: [man], flag: true }) });
    const gx = G.x0 + G.numDx + G.dx * col, gy = G.btnY + G.dy * row;
    out.push({ kind: 'custom', files: () => [FONT], paint: (f, x, a) => {
      const font = x.res.font(FONT), s = String(e.count), w0 = font.mft.glyphs[0x30]?.width ?? 0; // число: глиф '0' — ширина цифры (FUN_081707c0)
      putText(f, font, s, a.x + gx + G.digits * w0 - (textLength(font, s) + G.margin), a.y + gy);
    } });
  }
  if (at(page + SLOTS) || page !== 0) out.push({ kind: 'button', id: 'bld-men-next', x: 0x2f, y: 0x1f5, img: BLD_MEN_FILES.next, pressedImg: BLD_MEN_FILES.nextB, msg: 0xda, ui: 'bld-men-next', help: x => x.res.str('HTLE_GT_Bld_Next') }); // этап 24, кусок В2: cVOBldMen 0x80f5ef0 +0x1e0 // число: FUN_080f5020 (0x2f, 0x1f5), 0xda
  return out;
}

export const BLD_MEN_ALL_FILES: readonly string[] = [...Object.values(BLD_MEN_FILES), ...BLD_MEN_ROW_BG];
