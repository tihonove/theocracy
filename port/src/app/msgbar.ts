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
//   затем строка показа (подсказка +0x78, если она есть и +0x7c ≠ 0 или сообщений нет; иначе текст текущего) — та же, что
//   в прошлый раз (+0x80, сравнение указателей), — +0x84 += 1, иначе +0x84 = 0; затем +0x7c −= 1, если ≠ 0.
// Paint (cVOMsgBar::Paint 0x818e4f0): x = полоса + ширина gomb.raw + 0x96 (кнопки письма нет: в провинции писем нет) + сдвиг,
//   y = полоса + 2; отсечение — от того же x0 шириной 0x1e0 − ширина gomb.raw. Сдвиг 5; если строка показывается > 0x14 кадров
//   и не помещается (ширина + 5 > окна), — «маятник»: период = ширина + 0x14 − окно, t = +0x84 − 0x14, m = t mod период,
//   чётный проход — 5 − m, нечётный — 5 − (период − m). Ширина строки — GetTextLength шрифта small_black (DAT_085bfba0).
// Подсказка под курсором (кусок В): +0x78 — строка GetHelpText объекта в фокусе, +0x7c — «показывать поверх сообщения»
//   ещё столько Process. Ставит её цикл экрана провинции FUN_080bb590 (0x80bbb30…0x80bbbb0, каждый кадр экрана после
//   BeginRefresh, до cProvince::Do): если курсор сдвинулся (Intuition +0xa0/+0xa4 ≠ прошлых) или в полосе нет сообщений
//   (+0x90 = 0) и фокус Intuition +0xac есть — +0x78 = фокус->GetHelpText() (0 — нет строки), +0x7c = 10 (msgBarHover).
//   Paint: подсказка рисуется (small_black), если +0x78 ≠ 0 и (+0x7c ≠ 0 или текущего нет) и строка не «NULL»; строка «NULL»
//   (у фонов: HTLE_SidePanel, HTLE_ProvinceMap, HTLE_MenuBar, HTLE_MessageBar …) — рисуется текущее сообщение, если есть;
//   сдвиг «маятника» считается по показываемой строке (+0x78 при «NULL» — короткая, сдвиг 5). Что под курсором — hover-help.ts.

import type { Frame, Resources } from '../view/index.ts';
import { msgBarTextWidth, msgBarWindow, paintMsgBarText } from '../view/province/index.ts';

/** Сообщение полосы: ключ строки .sdb (cLocaleEntry), шрифт, срок по часам полосы; `id` — чтобы отличать одинаковые строки
 *  (оригинал сравнивает указатели строк, у каждого сообщения своя копия). */
export interface BarMsg { id: number; key: string; red: boolean; expire: number;
  /** Этап 68: готовый текст (сообщения о событиях — sprintf строки .sdb с именами); есть — вместо строки по ключу. */
  text?: string }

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
  /** +0x78 подсказка под курсором (текст GetHelpText); null — нет. */
  help?: string | null;
  /** Чья это строка (указатель +0x78 у оригинала: одна запись .sdb — один указатель): Process сравнивает её с +0x80. */
  helpId?: string | null;
  /** +0x7c — сколько Process ещё показывать подсказку поверх сообщения. */
  helpT?: number;
  /** Этап 68: кнопка письма +0xb8 видна (полоса Realm) — текст полосы правее (Paint: + 0xaf вместо + 0x96) и уже. */
  letter?: boolean;
}

/** Длительности сообщений (аргумент конструктора cWarningMsg у вызовов): предупреждения — 1000. */
export const WARNING_DURATION = 1000; // число: cWarningMsg(…, 1000, small_red, 0) у всех warning_* (cProvince.c, cMan.c и др.)
const CLOCK_STEP = 10; // число: FUN_0818c590 — DAT_08646880 += 10
export const SCROLL_DELAY = 0x14; // число: Paint — прокрутка после 0x14 кадров той же строки
export const TEXT_DX = 5; // число: Paint — local_48 = 5

export const msgBarEmpty = (clock = 0): MsgBar => ({ msgs: [], current: -1, clock, last: null, same: 0, nextId: 1 });

/** FUN_0818d720 (+ конструктор cWarningMsg / cMsg): сообщение в конец, оно — текущее. */
export function msgBarPost(b: MsgBar, key: string, duration = WARNING_DURATION, red = true, text?: string): MsgBar {
  const m: BarMsg = { id: b.nextId, key, red, expire: b.clock + duration, ...(text !== undefined ? { text } : {}) };
  return { ...b, msgs: [...b.msgs, m], current: b.msgs.length, nextId: b.nextId + 1 };
}

/** Подсказка под курсором (GetHelpText объекта в фокусе): id — чья строка (сравнение указателей), text — что рисовать. */
export interface HelpRef { id: string; text: string }
/** Строка «нет текста» (cMsg::vslot7, Paint, цикл провинции сравнивают с ней). */
export const NULL_HELP = 'NULL';
const HELP_FRAMES = 10; // число: FUN_080bb590 — +0x7c = 10

/** Подсказка «поверх» (Process и Paint: +0x78 ≠ 0 и (+0x7c ≠ 0 или текущего нет)). */
const helpOn = (b: MsgBar): boolean => !!b.help && ((b.helpT ?? 0) !== 0 || b.current < 0 || !b.msgs[b.current]);

/** Что рисует полоса (Paint 0x818e4f0): подсказка поверх сообщения — пока +0x7c ≠ 0 или сообщения нет, кроме строки «NULL»
 *  (тогда — текущее сообщение, если есть). */
export function msgBarShown(b: MsgBar): { help: string } | { msg: BarMsg } | null {
  const cur = b.current >= 0 ? b.msgs[b.current] ?? null : null;
  if (helpOn(b) && b.help !== NULL_HELP) return { help: b.help! };
  return cur ? { msg: cur } : null;
}

/** Ключ строки показа для Process (+0x80): указатель подсказки (в т. ч. «NULL»), иначе сообщение. */
function shownKey(b: MsgBar): number | string | null {
  if (helpOn(b)) return `help:${b.helpId ?? b.help}`;
  const cur = b.current >= 0 ? b.msgs[b.current] ?? null : null;
  return cur ? cur.id : null;
}

/**
 * Цикл экрана провинции FUN_080bb590 (0x80bbb30…0x80bbbb0), раз в кадр экрана до cProvince::Do: курсор сдвинулся (`moved`)
 * или сообщений нет — подсказка := GetHelpText фокуса (`help`; null — объект без строки, +0x78 = 0), +0x7c := 10.
 * `focus` = false — фокуса нет (Intuition +0xac = 0): полоса не меняется.
 */
export function msgBarHover(b: MsgBar, help: HelpRef | null, moved: boolean, focus = true): MsgBar {
  if (!focus || (!moved && b.msgs.length > 0)) return b;
  return { ...b, help: help?.text ?? null, helpId: help?.id ?? null, helpT: HELP_FRAMES };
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
  const key = shownKey(nb);
  const same = key !== null && key === b.last ? b.same + 1 : 0;
  return { ...nb, last: key, same, ...(b.helpT ? { helpT: b.helpT - 1 } : {}) };
}

/** Сдвиг строки ширины w в окне ширины win (Paint: «маятник» после 0x14 кадров). */
export function msgBarScroll(same: number, w: number, win: number): number {
  if (same <= SCROLL_DELAY || w + TEXT_DX <= win) return TEXT_DX;
  const period = w + SCROLL_DELAY - win, t = same - SCROLL_DELAY, m = t % period;
  return Math.floor(t / period) % 2 === 0 ? TEXT_DX - m : TEXT_DX - (period - m); // число: чётный/нечётный проход
}

/** Нарисовать полосу (Paint 0x818e4f0): показываемое сообщение, сдвиг — только если строка та же, что в прошлый Process
 *  (при подсказке «NULL» сдвиг считается по ней — короткая, 5). */
export function paintMsgBar(f: Frame, res: Resources, b: MsgBar): void {
  const v = msgBarVisible(res, b);
  if (v) paintMsgBarText(f, res, v.text, v.red, v.dx, !!b.letter);
}

/** Что рисует Paint: текст, шрифт и сдвиг (null — ничего). Зависит только от нарисованного — годится в ключ кадра. */
export function msgBarVisible(res: Resources, b: MsgBar): { text: string; red: boolean; dx: number } | null {
  const s = msgBarShown(b);
  if (!s) return null;
  const text = 'help' in s ? s.help : s.msg.text ?? res.str(s.msg.key);
  const measured = helpOn(b) ? b.help! : text, key = shownKey(b);
  const dx = key === b.last ? msgBarScroll(b.same, msgBarTextWidth(res, measured), msgBarWindow(res, !!b.letter).w) : msgBarScroll(0, 0, 0);
  return { text, red: 'help' in s ? false : s.msg.red, dx };
}
