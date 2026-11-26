// Полоса сообщений провинции cVOProvMsgBar (cVOMsgBar, cVOMsgBar.c) — часть «сообщения» (этап 24, кусок Б). Чистый код.
//
// Предупреждения игры (cWarningMsg) — не окна: это сообщения (cMsg) в этой полосе. Конструктор cWarningMsg 0x818c210 =
// cMsg(текст, срок, шрифт, палитра) с шрифтом DAT_085bfbc0 = data/fonts/small_red.mft (0x8140000…: cData_Font) и сроком 1000
// (подсказки обучения provmsg_* — 6000…24000); FUN_0818d720(полоса, сообщение) — в конец коллекции +0x88 и сделать текущим
// (+0xb0 = номер). Полоса провинции — DAT_084c9134 (cVOProvince при входе создаёт новую: FUN_0818c8f0 — пусто, текущее −1;
// при выходе FUN_0818d640 чистит, cVOProvince.c обнуляет указатель).
// Часы сообщений DAT_08646880 — общие: cMsg хранит срок = часы + длительность (cMsg::cMsg 0x818bfb0).
// Process (сообщение 0x40, раз в кадр провинции ❓ — тот же 0x40, что прокрутка FUN_081e76e0): FUN_0818c590 — часы += 10,
//   из коллекции убираются истёкшие (cMsg::vslot5 0x818c0a0: срок < часы); убранное с номером ≤ текущего — текущее − 1;
//   затем строка показа (подсказка +0x78 — кусок В; иначе текст текущего) — та же, что в прошлый раз (+0x80), — +0x84 += 1,
//   иначе +0x84 = 0.
// Paint (cVOMsgBar::Paint 0x818e4f0): x = полоса + ширина gomb.raw + 0x96 (кнопки письма нет: в провинции писем нет) + сдвиг,
//   y = полоса + 2; отсечение — от того же x0 шириной 0x1e0 − ширина gomb.raw. Сдвиг 5; если строка показывается > 0x14 кадров
//   и не помещается (ширина + 5 > окна), — «маятник»: период = ширина + 0x14 − окно, t = +0x84 − 0x14, m = t mod период,
//   чётный проход — 5 − m, нечётный — 5 − (период − m). Ширина строки — GetTextLength шрифта small_black (DAT_085bfba0).
// Подсказку под курсором (+0x78, +0x7c, GetHelpText) рисует кусок В — здесь для неё оставлено поле `help` (тот же Paint).

import type { Frame, Resources } from '../view/index.ts';
import { msgBarTextWidth, msgBarWindow, paintMsgBarText } from '../view/province/index.ts';

/** Сообщение полосы: ключ строки .sdb (cLocaleEntry), шрифт, срок по часам полосы; `id` — чтобы отличать одинаковые строки
 *  (оригинал сравнивает указатели строк, у каждого сообщения своя копия). */
export interface BarMsg { id: number; key: string; red: boolean; expire: number }

export interface MsgBar {
  msgs: BarMsg[];
  /** +0xb0: номер текущего, −1 — нет. */
  current: number;
  /** DAT_08646880 — часы сообщений. */
  clock: number;
  /** +0x80: что показывалось в прошлый Process (id сообщения, строка подсказки или null). */
  last: number | string | null;
  /** +0x84: сколько Process подряд показывается та же строка. */
  same: number;
  nextId: number;
  /** +0x78 подсказка под курсором (кусок В); null — нет. */
  help?: string | null;
  /** +0x7c — счётчик показа подсказки поверх сообщения (кусок В). */
  helpT?: number;
}

/** Длительности сообщений (аргумент конструктора cWarningMsg у вызовов): предупреждения — 1000. */
export const WARNING_DURATION = 1000; // число: cWarningMsg(…, 1000, small_red, 0) у всех warning_* (cProvince.c, cMan.c и др.)
const CLOCK_STEP = 10; // число: FUN_0818c590 — DAT_08646880 += 10
export const SCROLL_DELAY = 0x14; // число: Paint — прокрутка после 0x14 кадров той же строки
export const TEXT_DX = 5; // число: Paint — local_48 = 5

export const msgBarEmpty = (clock = 0): MsgBar => ({ msgs: [], current: -1, clock, last: null, same: 0, nextId: 1 });

/** FUN_0818d720 (+ конструктор cWarningMsg / cMsg): сообщение в конец, оно — текущее. */
export function msgBarPost(b: MsgBar, key: string, duration = WARNING_DURATION, red = true): MsgBar {
  const m: BarMsg = { id: b.nextId, key, red, expire: b.clock + duration };
  return { ...b, msgs: [...b.msgs, m], current: b.msgs.length, nextId: b.nextId + 1 };
}

/** Что показывает полоса: подсказка (кусок В) поверх сообщения — пока +0x7c ≠ 0 или сообщения нет (Paint). */
export function msgBarShown(b: MsgBar): { help: string } | { msg: BarMsg } | null {
  const cur = b.current >= 0 ? b.msgs[b.current] ?? null : null;
  if (b.help && ((b.helpT ?? 0) !== 0 || !cur)) return { help: b.help };
  return cur ? { msg: cur } : null;
}

/** cVOMsgBar::Process, сообщение 0x40: часы, истёкшие, счётчик «та же строка». */
export function msgBarTick(b: MsgBar): MsgBar {
  const clock = b.clock + CLOCK_STEP;
  let current = b.current;
  const msgs = [...b.msgs];
  for (let i = 0; i < msgs.length;) { // обход FUN_0818c590: убранное — номер не растёт
    if (msgs[i].expire < clock) { if (i <= current) current--; msgs.splice(i, 1); } else i++;
  }
  const nb: MsgBar = { ...b, msgs, current, clock };
  const s = msgBarShown(nb);
  const key = s ? ('help' in s ? s.help : s.msg.id) : null;
  const same = key !== null && key === b.last ? b.same + 1 : 0;
  return { ...nb, last: key, same, ...(b.helpT ? { helpT: b.helpT - 1 } : {}) };
}

/** Сдвиг строки ширины w в окне ширины win (Paint: «маятник» после 0x14 кадров). */
export function msgBarScroll(same: number, w: number, win: number): number {
  if (same <= SCROLL_DELAY || w + TEXT_DX <= win) return TEXT_DX;
  const period = w + SCROLL_DELAY - win, t = same - SCROLL_DELAY, m = t % period;
  return Math.floor(t / period) % 2 === 0 ? TEXT_DX - m : TEXT_DX - (period - m); // число: чётный/нечётный проход
}

/** Нарисовать полосу (Paint 0x818e4f0): показываемое сообщение, сдвиг — только если строка та же, что в прошлый Process. */
export function paintMsgBar(f: Frame, res: Resources, b: MsgBar): void {
  const s = msgBarShown(b);
  if (!s) return;
  const text = 'help' in s ? s.help : res.str(s.msg.key), key = 'help' in s ? s.help : s.msg.id;
  const dx = key === b.last ? msgBarScroll(b.same, msgBarTextWidth(res, text), msgBarWindow(res).w) : msgBarScroll(0, 0, 0);
  paintMsgBarText(f, res, text, 'help' in s ? false : s.msg.red, dx);
}
