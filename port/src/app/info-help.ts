// Полоса подсказок экрана Province Info (этап 31, кусок Б). Чистый код.
// FUN_0807b7e0 на время экрана создаёт свою полосу (FUN_0818c8f0(…, (0, 0x240), fopanel3.raw) — та же cVOProvMsgBar, что у
// провинции: строка +0x50 HTLE_MessageBar, Paint 0x818e4f0) и подменяет ею DAT_084c9134 (при выходе — прежняя полоса).
// Цикл экрана (стр. 4180…4205 _other/08070000-0807ffff.c): после RefreshTree — курсор сдвинулся (Intuition +0xa0/+0xa4 ≠
// прошлых) или в полосе нет сообщений (+0x90 = 0) и фокус есть (Intuition +0xac) — +0x78 = фокус->GetHelpText(),
// +0x7c = 10: то же правило, что FUN_080bb590 провинции (msgBarHover). Process полосы (0x40) — раз в кадр экрана ❓.
// Что под курсором — дерево объектов построителя (view/panels/province/info-help.ts).

import type { PanelCtx } from '../view/panels/index.ts';
import { infoHelpKeyAt } from '../view/panels/province/info-help.ts';
import { msgBarEmpty, msgBarHover, msgBarTick, type HelpRef, type MsgBar } from './msgbar.ts';

/** GetHelpText объекта экрана Province Info под точкой: указатель строки = запись .sdb (id — ключ). null — строки нет. */
export function infoHelpAt(c: PanelCtx, p: { x: number; y: number }): HelpRef | null {
  const key = infoHelpKeyAt(c, p.x, p.y);
  return key ? { id: key, text: c.res.str(key) } : null;
}

/** Полоса Province Info при открытии: пустая (FUN_0818c8f0), часы сообщений DAT_08646880 — общие. */
export const infoBarOpen = (clock: number): MsgBar => msgBarEmpty(clock);

/** Кадр экрана Province Info: Process 0x40 полосы, затем подсказка под курсором (focus = false — фокус у окна поверх Info:
 *  полоса не меняется). */
export function infoBarFrame(b: MsgBar, help: HelpRef | null, moved: boolean, focus = true): MsgBar {
  return msgBarHover(msgBarTick(b), help, moved, focus);
}
