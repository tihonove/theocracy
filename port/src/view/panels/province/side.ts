// Боковая панель провинции cVOSidePanel (конструктор 0x80fcbb0; место (0x280, 0x1e, 0xa0×0x222) — FUN_080bc060): фон
// data/panel/fopanel2.raw (cVOSidePanel::vslot1 0x80c02d0, PutBitmap_I) и ровно один ребёнок (📖):
//   +0x70   cVOManPanel (0, 0, 0xa0×0x21c) — выделенные люди (по умолчанию; vslot2 0x80fd1e0 ставит его, если детей нет);
//   +0x5480 панель построек BuildPanel_Create (6, 6) — FUN_080fd5d0 (кнопка build / клавиша b);
//   +0x7eb8 cVOBuildingSelection — выбор каст работников для ставящейся постройки (сообщение 0xed, FUN_080fd6c0);
//   +0x83ec cVOBldPanel — выделенная постройка (FUN_080fd7a0).
// Переходы (📖; кадры эталона — out/scenarios.md):
//   кнопка build (0xb8) — FUN_080fd5d0 / FUN_080fd4f0 (открыть сетку / вернуть панель людей); боковая панель скрыта —
//     открыть (FUN_080bf160);
//   кнопка sp (0x26f, 0; сообщение 0xc0, клавиша пробел — eKeyCode 0x51) — FUN_080bf160: показать/скрыть боковую панель
//     (Province.panelToggle);
//   щелчок по своей постройке (FUN_081e0510): «sidepanel» 1 — скрытая панель открывается (FUN_080bf1b0), затем
//     сообщение 0x2a (FUN_081e0460 → cVOProvince::Notify 0xc2) — показать cVOBldPanel, если сейчас панель людей или
//     постройки (FUN_080fd7a0);
//   выделение людей (cProvince::vslot48 0x81d1540): «sidepanel» 0x2a — не панель людей → панель людей (FUN_080fd4f0).
// Выезд панели (FUN_080fd0e0 / FUN_080fcfd0, vslot2: по 0xf пикс. за кадр) порт не рисует — сразу конечное место ❓.

import type { Rect } from '../../frame.ts';

export const SIDE_RECT: Rect = { x: 0x280, y: 0x1e, w: 0xa0, h: 0x222 }; // число: cVOSidePanel (0x280, 0x1e, 0xa0, 0x222) — FUN_080bc060

/** Ребёнок боковой панели. */
export type SideChild = 'men' | 'build' | 'bld' | 'bldsel'; // bldsel — cVOBuildingSelection +0x7eb8 (этап 31, Г2: bld-select.ts)

export interface SideState {
  /** Видна ли боковая панель (Province.panelToggle; cVOProvince +0x12205 = !видна). */
  open: boolean;
  child: SideChild;
}

export const sideIdle = (open: boolean): SideState => ({ open, child: 'men' });

/** Кнопка build / клавиша b (cVOProvince::Notify 0xb8): сетка ↔ панель людей; скрытая панель открывается. */
export function sideBuild(s: SideState): SideState {
  if (s.child === 'build' || s.child === 'bldsel') return { ...s, child: 'men' }; // 0xb8: +0x1039e = 1 и при панели выбора касты (FUN_080fd6c0 его не трогает) — FUN_080fd4f0
  return { open: true, child: 'build' };
}

/** Кнопка sp / пробел (0xc0, FUN_080bf160). */
export const sideToggle = (s: SideState): SideState => ({ ...s, open: !s.open });

/** Щелчок по своей постройке: панель открывается; панель людей/постройки → панель постройки (FUN_080fd7a0); сетка построек и
 *  выбор касты остаются (cVOProvince::Notify 0xc2, сообщение 0x2a: только при ребёнке +0x70 или +0x83ec) 📖. */
export function sideBuilding(s: SideState): SideState {
  return { open: true, child: s.child === 'men' || s.child === 'bld' ? 'bld' : s.child };
}

/** Постройки «в руке» больше нет — поставлена или снята (сообщение 0x2c, cVOProvince::Notify 0xc2): если показана сетка
 *  построек (ребёнок +0x5480) — панель людей (FUN_080fd4f0) 📖; этап 36, строка 15 — до этого сетка оставалась, и щелчок по
 *  только что поставленной стройке не показывал её панель. */
export const sidePlaced = (s: SideState): SideState => (s.child === 'build' ? { ...s, child: 'men' } : s);

/** Выделены люди (или выделение снято): не панель людей → панель людей (FUN_080fd4f0 по «sidepanel» 0x2a). */
export const sideMen = (s: SideState): SideState => (s.child === 'men' ? s : { ...s, child: 'men' });
