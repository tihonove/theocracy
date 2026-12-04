// Режим patrol провинции (этап 16, кусок В1). Чистый код. Источник 📖 (readable/theocracy.real):
//   кнопка patrol0/1.raw командной панели (cVOCommandPanel::Notify 0x80c76f0, сообщение 0x12; клавиша 0x1b) —
//     cProvince.mouseState := 1 (не команда трубы);
//   обработчик мыши карты FUN_081e0510 (cProvince.c ~33540…34030):
//     нажатие левой (событие 0) при mouseState 1 — mouseState := 0, дальше как обычно (рамка/выделение);
//     нажатие правой (событие 2), mouseState 1, вид ≠ 2 (карта), точка в окне карты (FUN_081e76a0) — труба 0x18 (клетка
//       людей MM(x, y) под точкой: экран + камера, в дальнем виде ×cellW1/cellW2, (8Y ± 5X)/160 — как у приказа «идти»),
//       затем LAB_081e107a: mouseState := 0 ✅ кадр v1-new/cur-patrol3 (после приказа — указатель move);
//   указатель при mouseState 1 — patrol.spn (в виде карты — move2): app/panels/cursors.ts.
// Исполнитель — модуль боя (этап 17, src/combat/patrol.ts: FUN_081c3910 → userCmd 0x11 → Man_StartPatrol, mode 8).

import type { Command } from '../../core/index.ts';
import { CELL_H, CELL_W, FAR, mapWindow, manCellUnder, VIEW_FAR, VIEW_MAP, type Pt } from '../../view/province/index.ts';

declare module '../../core/command.ts' {
  interface CommandMap {
    /** Патруль выделенным (FUN_081e0510, mouseState 1, правая кнопка: труба 0x18 с клеткой людей). Заготовка — исполнитель
     *  этап 17; `men` — выделенные (у оригинала труба берёт выделение провинции). */
    manPatrol: { tribe: number; province: number; men: number[]; x: number; y: number };
  }
}

export const MOUSE_PATROL = 1; // число: cProvince.mouseState 1 (cVOCommandPanel::Notify 0x12)

/** Камера экрана провинции (поля ShellState.prov). */
export interface PatrolCam { view: Pt; viewId: number; panel: boolean; slide?: { off: number }; selectedMen: readonly number[]; /** этап 53: ширина кадра */ fw?: number }

/** Клетка людей под точкой экрана (FUN_081e0510: экран + камера; дальний вид — в мир ближнего, x·cellW1/cellW2). */
export function patrolCell(c: PatrolCam, p: Pt): Pt {
  const win = mapWindow(c.panel, c.slide?.off, c.fw);
  if (c.viewId !== VIEW_FAR) return manCellUnder(p, c.view, win);
  const wx = p.x - win.x + c.view.x, wy = p.y - win.y + c.view.y;
  return manCellUnder({ x: Math.trunc((wx * CELL_W) / FAR.cw), y: Math.trunc((wy * CELL_H) / FAR.ch) }, { x: 0, y: 0 }, { x: 0, y: 0, w: Infinity, h: Infinity });
}

/** Правая кнопка при mouseState 1: команда патруля (null — вид карты или точка вне окна карты). */
export function patrolCommandAt(c: PatrolCam, p: Pt, who: { tribe: number; province: number }): Command | null {
  const win = mapWindow(c.panel, c.slide?.off, c.fw);
  if (c.viewId === VIEW_MAP || p.x < win.x || p.y < win.y || p.x >= win.x + win.w || p.y >= win.y + win.h) return null;
  const cell = patrolCell(c, p);
  return { type: 'manPatrol', ...who, men: [...c.selectedMen], x: cell.x, y: cell.y };
}
