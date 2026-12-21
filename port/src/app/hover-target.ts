// Этап 84, замечание 55 (stages/84-feedback-21/out/research.md): кто под курсором экрана провинции — человек (cProvince
// +0x40e44) и, если его нет, постройка (+0x40e48). Обработчик кадра провинции FUN_081e76e0 📖:
//   точка вне окна карты (FUN_081e76a0) или вид 2 — оба поля 0;
//   иначе постройка — FUN_0813bde0 по клетке карты под точкой (ближний мир; в дальнем виде точка × cellW1/cellW2 — к ближнему),
//   человек — FUN_081dd510 (ближний) / FUN_081dd990 (дальний): hover-help.ts manUnderPointer (этапы 31, 51).
// Над боковой панелью — никого ✅ (кадры oracle55 U-open-*: окно карты порта — без панели, mapWindow). Блок сведений (панель
// людей) — по обоим полям; рамка (вид провинции) — только человек и только пока не тянут рамку выделения (решает сеанс).
// Только чтение: наведение состояние игры не меняет.
import type { Building, Man } from '../core/index.ts';
import { CELL_H, CELL_W, FAR, mapWindow, screenToWorld, VIEW_FAR, VIEW_NEAR, type Pt } from '../view/province/index.ts';
import { helpCellAt, manUnderPointer, type HelpScreen } from './hover-help.ts';
import { buildingAtMapCell } from './combat-orders.ts';

export interface HoverTarget { man: Man | null; building: Building | null }
export const HOVER_NONE: HoverTarget = { man: null, building: null };

const inRect = (p: Pt, r: { x: number; y: number; w: number; h: number }) => p.x >= r.x && p.y >= r.y && p.x < r.x + r.w && p.y < r.y + r.h;

/** Кто под точкой экрана `p` (человек; его нет — постройка в клетке карты под точкой). */
export function hoverTarget(s: HelpScreen, p: Pt): HoverTarget {
  if (s.viewId !== VIEW_NEAR && s.viewId !== VIEW_FAR) return HOVER_NONE;
  const win = mapWindow(s.panel, s.slide, s.fw);
  if (!inRect(p, win)) return HOVER_NONE;
  const man = manUnderPointer(s, p);
  if (man) return { man, building: null };
  let w = screenToWorld(p, s.view, win);
  if (s.viewId === VIEW_FAR) w = { x: Math.trunc((w.x * CELL_W) / FAR.cw), y: Math.trunc((w.y * CELL_H) / FAR.ch) }; // FUN_081e76e0: × cellW1/cellW2
  const cell = helpCellAt(w);
  return { man: null, building: cell ? buildingAtMapCell(s.province, cell) : null };
}

/** Поле PanelUi.hover (номера). */
export const hoverUi = (h: HoverTarget): { man: number | null; building: number | null } => ({ man: h.man?.index ?? null, building: h.building?.index ?? null });
