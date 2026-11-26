// Этап 31, кусок А: подсказка портрета выделенного человека — общий буфер FUN_080c6810 (cVOManInfo.c).
//
// FUN_080c6810(info, man): sprintf(DAT_085a5c60, manpanel_charinfo «%s - Click here…», man->vslot44()) и +0x37c портрета =
// DAT_085a5c60. Буфер один на все cVOManInfo, поэтому строка портрета — имя ПОСЛЕДНЕГО человека, с которым функция вызвана.
// Зовут её (каждый кадр, Process 0x40 cVOManPanel::vslot2 0x80c18a0):
//   1) выделен ровно один и он сменился (+0x42d0; при 0 или ≥ 2 выделенных +0x42d0 = 0) — cVOSelectedMan::vslot6 0x80c9050;
//   2) затем (LAB_080c1ff3) человек под курсором (DAT_085c1120[cProvince +0x40e44]) сменился (+0x90c) и он есть — инфо
//      наведённого (FUN_080c6810 на +0x70 панели).
// Отсюда у эталона портрет Comm1 после подбора предмета — «Axe of Flame - Click here…» (курсор последним стоял на предмете —
// cMitemObj::vslot44 — имя предмета) ✅ память (help-panels, a5-new-items).
// Состояние — сеанс (не сохранение): после загрузки — пусто (имя выделенного) — допущение, stages/31-ui-tails-2/out/assumptions.md.

import type { Man } from '../core/index.ts';
import { manClass } from '../view/panels/index.ts';

export interface Charinfo {
  /** Ключ .sdb имени последнего вызова FUN_080c6810 (null — не было). */
  name: string | null;
  /** +0x42d0 — выделенный один (номер), null — 0 или ≥ 2. */
  sel: number | null;
  /** +0x90c — человек под курсором (номер), null — нет. */
  hover: number | null;
}

export const charinfoIdle = (): Charinfo => ({ name: null, sel: null, hover: null });

/** Один кадр cVOManPanel::vslot2: `selected` — выделенный, если он ровно один; `hovered` — человек под курсором. */
export function charinfoStep(c: Charinfo, selected: Man | null, hovered: Man | null): Charinfo {
  let name = c.name;
  const sel = selected ? selected.index : null;
  if (selected && sel !== c.sel) name = manClass(selected).name ?? name;
  const hover = hovered ? hovered.index : null;
  if (hovered && hover !== c.hover) name = manClass(hovered).name ?? name;
  return { name, sel, hover };
}
