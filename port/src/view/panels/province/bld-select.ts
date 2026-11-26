// Выбор касты для ставящейся постройки — cVOBuildingSelection (этап 31, кусок Г2). Ребёнок боковой панели +0x7eb8
// (0, 0, 0xa0×0x21c — конструктор cVOSidePanel 0x80fcbb0). 📖 cVOBuildingSelection.c, cVOSidePanel.c, cVOBuildings.c:
//   Когда: щелчок по кнопке сетки постройки (cVOBuildings::Notify 0x80da9e0): постройка «в руке» (+0x40998), mouseState 5;
//     у типов 9, 0x1f, 0x1c, 0x14, 0x13, 0x17, 0x19, 0x1a — сообщение 0xed боковой панели → FUN_080fd6c0: mouseState 0 (щелчок по
//     карте не ставит), FUN_080fbb70 (раскладка по типу), панель вместо сетки; подсказка панели (+0x50) — HTLE_GT_Building_Selection.
//   Конструктор 0x80fb1e0: 5 кнопок cVOManPic (cVOAButton): A (0xb, 0x93) каста 0x13 сообщение 0xee, B (0x3e, 0x93) 0x14 0xef,
//     C (0x6f, 0x93) 0xf 0xf0, D (0xb, 0xd4) 0xe 0xf1, E (0x6f, 0xd4) 8 0xf2; в дерево — A, B, C; подсказки A…C — SelectManPic1…3.
//   FUN_080fbb70 (по типу «в руке», vtable+0x14 = тип): 0x13 School1 — A, B, C = 0x13, 0x14, 0xf (SelectManPic1…3), D, E сняты;
//     9 Barrack1 / 0x1f Barracka2 — A, B, C = лучник 6, мечник 0x1a, копейщик 1 (SelectManPic6 / 7 / 8), D, E сняты; лучник
//     недоступен (+0xb5, CreateDPal; подсказка SelectManPic6_Not), если в провинции нет готовой кузницы (FUN_081ecad0(·, 5, 1));
//     0x17 School2 — A…E = 0x13, 0x14, 0xf, 0xe, 8 (SelectManPic1…5); прочие (0x1c, 0x14, 0x19, 0x1a — в сетке Prophecy их нет) —
//     без перестройки: что осталось с прошлого раза ❓ (порт — как после конструктора).
//   vslot1 0x80fb6d0 (сама панель, раньше детей): BLDTEXT_Train small_black в (0x50, 0x6a); у 0x13, 9, 0x1f — choose/v1.raw,
//     у 0x17 — choose/v2.raw в (7, 0x8e), PutBitmapAMask_I.
//   cVOManPic::Paint 0x80d6450: фон MAN_BG / MAN_BG_DOWN (нажата) по племени (PutBitmap_I), значок касты CASTE_ICONS —
//     PutBitmapAMask_I, у недоступной (+0xb5) — Alfa (+0x20).
//   Кнопка (cVOSidePanel::Notify 0xee…0xf2 → FUN_080fc760): постройке «в руке» — SetEducatedType (vtable+0xdc) и +0xba = каста
//     (только у 0x13/0x17: A…C → 0x13/0x14/0xf, D/E → 0xe/8; у 9/0x1f: A → 6, B → 0x1a, C → 1), затем FUN_080fd5d0 — сетка,
//     mouseState 5. Что делает выбор — оболочка (app/panels/input.ts, session.ts), вид только рисует.
import type { Element, Panel, PanelCtx } from '../panel.ts';
import { blit } from '../../frame.ts';
import { helpArea, helpText } from './help.ts';
import { hasBlacksmith } from './bld-school.ts';
import { CASTE_ICONS, MAN_BG, MAN_BG_DOWN } from './tables.gen.ts';
import { PANEL_FONT } from './build.ts';

const BARRACK1 = 9, SCHOOL1 = 0x13, SCHOOL2 = 0x17, BARRACKA2 = 0x1f; // число: типы построек (vtable+0x14) FUN_080fbb70 / FUN_080fc760
/** Типы, по которым cVOBuildings::Notify шлёт 0xed (панель выбора вместо сетки). */
export const BLDSEL_TYPES: ReadonlySet<number> = new Set([9, 0x1f, 0x1c, 0x14, 0x13, 0x17, 0x19, 0x1a]); // число: типы (cVOBuildings::Notify)
const SLOTS = [{ x: 0xb, y: 0x93, msg: 0xee }, { x: 0x3e, y: 0x93, msg: 0xef }, { x: 0x6f, y: 0x93, msg: 0xf0 }, // число: cVOBuildingSelection ctor
  { x: 0xb, y: 0xd4, msg: 0xf1 }, { x: 0x6f, y: 0xd4, msg: 0xf2 }] as const; // число: то же (D, E)
const ARCHER = 6; // число: каста лучника (кнопка A у казарм)
/** Раскладка по типу: касты кнопок A… и ключи подсказок; null — каста не ставится (FUN_080fc760 ничего не делает). */
interface Layout { castes: readonly number[]; help: readonly string[]; set: boolean; img: string | null }
const PIC = (n: number | string) => `HTLE_GT_Bld_SelectManPic${n}`;
const V1 = 'data/panel/bldstat/choose/v1.raw', V2 = 'data/panel/bldstat/choose/v2.raw';
const CTOR: Layout = { castes: [0x13, 0x14, 0xf], help: [PIC(1), PIC(2), PIC(3)], set: false, img: null }; // число: касты конструктора
export function bldselLayout(type: number): Layout {
  if (type === SCHOOL1) return { castes: [0x13, 0x14, 0xf], help: [PIC(1), PIC(2), PIC(3)], set: true, img: V1 }; // число: касты FUN_080fbb70
  if (type === BARRACK1 || type === BARRACKA2) return { castes: [ARCHER, 0x1a, 1], help: [PIC(6), PIC(7), PIC(8)], set: true, img: V1 }; // число: касты
  if (type === SCHOOL2) return { castes: [0x13, 0x14, 0xf, 0xe, 8], help: [PIC(1), PIC(2), PIC(3), PIC(4), PIC(5)], set: true, img: V2 }; // число: касты
  return CTOR;
}
/** Лучник казармы недоступен (нет готовой кузницы). */
export const bldselDisabled = (c: PanelCtx, type: number, caste: number): boolean =>
  (type === BARRACK1 || type === BARRACKA2) && caste === ARCHER && !hasBlacksmith(c);
export const bldselButtonId = (caste: number) => `bldsel-${caste}`;
const TRAIN_AT = { x: 0x50, y: 0x6a }, IMG_AT = { x: 7, y: 0x8e }; // число: vslot1 0x80fb6d0

export const BLDSEL_PANEL: Panel = {
  id: 'bldsel',
  rect: { x: 0x280, y: 0x1e, w: 0xa0, h: 0x21c }, // число: cVOBuildingSelection (0, 0, 0xa0, 0x21c) в боковой панели (0x280, 0x1e)
  source: 'cVOBuildingSelection 0x80fb1e0, vslot1 0x80fb6d0, FUN_080fbb70, cVOManPic::Paint 0x80d6450',
  elements: c => {
    const type = c.ui.placing ?? -1, lay = bldselLayout(type);
    const tribe = Math.min(c.tribe, MAN_BG.length - 1);
    const out: Element[] = [helpArea({ x: 0, y: 0, w: 0xa0, h: 0x21c }, 'HTLE_GT_Building_Selection')]; // число: прямоугольник панели
    out.push({ kind: 'text', x: TRAIN_AT.x, y: TRAIN_AT.y, align: 'mid', font: PANEL_FONT, text: x => x.res.str('BLDTEXT_Train') }); // середина строки в x ✅ кадры
    if (lay.img) out.push({ kind: 'image', x: IMG_AT.x, y: IMG_AT.y, img: lay.img, mode: 'key' });
    lay.castes.forEach((cs, i) => {
      const s = SLOTS[i]!, bg = MAN_BG[tribe]!, icon = CASTE_ICONS[cs];
      const off = bldselDisabled(c, type, cs);
      const help = off ? PIC('6_Not') : lay.help[i]!;
      if (off) { // недоступная: фон как есть, значок — Alfa; щелчка нет
        out.push({ kind: 'custom', files: () => [bg, ...(icon ? [icon] : [])], paint: (f, x, a) => {
          const b = x.res.image(bg); blit(f, b, a.x + s.x, a.y + s.y, b.pal, 'copy');
          if (icon) { const ic = x.res.image(icon); blit(f, ic, a.x + s.x, a.y + s.y, ic.pal, 'alfa'); }
        } });
        out.push(helpArea(x => { const b = x.res.image(bg); return { x: s.x, y: s.y, w: b.width, h: b.height }; }, help));
        return;
      }
      out.push({ kind: 'button', id: bldselButtonId(cs), x: s.x, y: s.y, img: bg, pressedImg: MAN_BG_DOWN[tribe]!, msg: s.msg, ui: `bldsel:${cs}`, help: helpText(help) });
      if (icon) out.push({ kind: 'image', x: s.x, y: s.y, img: icon, mode: 'key' });
    });
    return out;
  },
};

export const BLDSEL_FILES: readonly string[] = [V1, V2, PANEL_FONT];
