// Этап 68 (замечание 35): окно Message History — cMessageHistory (FUN_0818f030, cMessageHistory.c). Чистый код вида.
// Разбор — stages/68-realm-events/out/research.md §1.5; кадры эталона work/68-realm-events/e68-hist (h1, h3).
//
//   FUN_0818f030: cVOBitmap data/panel/msghist.raw (558×418; +0x74 = 1 — PutBitmapAMask), MoveToCenter → (121, 91) ✅ h1;
//     модальное (+0x6e = 1); время Realm заперто (FUN_081f93f0; деструктор — FUN_081f9430);
//     кнопка cVOExitButton (0xfd, 0x183) id 0xe60d: cVOTextedButton data/provinfo/g1.raw / g1b.raw (DAT_085be340 / 2e0),
//     надпись provinfo_exit («OK», DAT_085a18a4) small_black ✅ h1.
//   Paint 0x82d38a0: заголовок message_history (DAT_08646868) шрифтом big_black (DAT_085bfaa0) — PutText(окно + (0x115, 0xe))
//     (остальные аргументы в декомпиляте искажены: место по кадру — HIST_TITLE); список — сообщения полосы +0x88 с флагом +8, по
//     порядку, в прямоугольнике (окно + 0x32, окно + 0x32, w − 100, h − 100): каждое — FUN_082d41a0 (перенос по словам), шрифт
//     сообщения; следующее — ниже на высоту предыдущего; сообщение, начавшееся не выше нижнего края (y ≥ h − 100), не рисуется,
//     его строки +0x1c / +0x1e = 0xffff (щелчком не выбирается). Прокрутки нет 📖.
//   FUN_082d41a0: строка набирается по символу (ширина пробела — глиф 'n', как PutText), пока ширина < w − 100; разрыв — на
//     последнем пробеле строки (следующая строка начинается с этого пробела); высота строки — наибольшая высота глифа + 5.
//   Process 0x82d3650: клавиши l (0x17), Escape (1), Return (0x48) — закрыть; нажатие мыши (кроме средней) внутри окна: из первых
//     min(n, (h − 0x32) / 0x14) сообщений полосы — то, чьи +0x1c ≤ y ≤ +0x1e (от верха окна), — vslot6 и закрыть.

import { BAR_MSG, type BarMsg, type GameState } from '../../../core/index.ts';
import { putText, type Font } from '../../text.ts';
import type { Frame, Rect } from '../../frame.ts';
import type { Resources } from '../../resources.ts';
import type { Element, Panel } from '../panel.ts';
import { BIG_BLACK, centered, G1, G1B, SMALL_BLACK } from './common.ts';

export const MSGHIST_BG = 'data/panel/msghist.raw';
export const FONT_RED = 'data/fonts/small_red.mft'; // DAT_085bfbc0
/** Размер msghist.raw (558×418) — окно по центру экрана (MoveToCenter). */
export const MSGHIST_SIZE = { w: 558, h: 418 }; // число: data/panel/msghist.raw ✅ h1 (121…678 × 91…508)
export const MSGHIST_AT = centered(MSGHIST_SIZE.w, MSGHIST_SIZE.h);
/** Клавиша окна и кнопки письма (eKeyCode l). */
export const MSGHIST_HOTKEY = 0x17; // число: eKeyCode l (cMessageHistory::Process, cVOLetterButton +0xbc ❓)
const KEY_ESCAPE = 1, KEY_RETURN = 0x48; // число: eKeyCode Escape, Return
export const MSGHIST_KEYS: readonly number[] = [MSGHIST_HOTKEY, KEY_ESCAPE, KEY_RETURN];
const OK_AT = { x: 0xfd, y: 0x183 }; // число: FUN_0818f030 — cVOExitButton(0xfd, 0x183, 0xe60d)
const OK_MSG = 0xe60d; // число: id кнопки (FUN_0818f030)
/** Заголовок: PutText big_black в (окно + 0x115, окно + 0xe); x — середина строки (выравнивание в декомпиляте искажено; ✅ кадр h1 — 0 пикс.). */
export const HIST_TITLE = { x: 0x115, y: 0xe }; // число: cMessageHistory::Paint — param_3 + 0x115, param_3[1] + 0xe
const LIST_PAD = 0x32; // число: Paint — окно + 0x32
const LIST_SHRINK = 100; // число: Paint — w − 100, h − 100
const LINE_GAP = 5; // число: FUN_082d41a0 — высота строки + 5
const ROW_STEP = 0x14; // число: Process — (h − 0x32) / 0x14 сообщений проверяются
const N_GLYPH = 0x6e, SPACE = 0x20; // число: глиф 'n' — ширина пробела (FUN_082d41a0: +0x6e8); код пробела

/** Шрифт сообщения (cMsg +0x18; в .tsg его нет): cProvMsg / cUnitMsg — small_red; cMsg с флагом истории — «караван умер»
 *  (FUN_0806a170 case 0xf, small_red), без флага — отладочное (small_black). У оригинала загруженный cMsg — всегда small_black
 *  (cMsg::cMsg 0x818bc50); порт и после загрузки рисует «караван умер» красным ❓. */
export const msgFont = (m: BarMsg): string => (m.type === BAR_MSG.prov || m.type === BAR_MSG.unit || m.history ? FONT_RED : SMALL_BLACK);

/** FUN_082d41a0: строки переноса (текст и высота каждой) для ширины w. */
export function wrapLines(font: Font, text: string, w: number): { text: string; h: number }[] {
  const out: { text: string; h: number }[] = [];
  const g = (c: number) => font.mft.glyphs[c];
  let start = 0;
  if (!text.length) return out;
  while (start < text.length) {
    let i = start, width = 0, maxH = 0, brk = start;
    do {
      if (i >= text.length) break;
      const c = text.charCodeAt(i) & 0xff; // число: байт символа
      if (c === SPACE) brk = i;
      width += g(c === SPACE ? N_GLYPH : c)?.width ?? 0;
      maxH = Math.max(maxH, g(c)?.height ?? 0);
      i++;
      if (i === text.length) brk = text.length;
    } while (width < w);
    const end = brk > start ? brk : i; // нет пробела в строке — у оригинала зацикливание; здесь — разрыв по ширине ❓
    out.push({ text: text.slice(start, end), h: maxH });
    start = end;
  }
  return out;
}

/** Строка окна: номер в полосе, y-границы от верха окна (+0x1c / +0x1e; null — не нарисована), строки переноса. */
export interface HistRow { index: number; top: number | null; bottom: number | null; lines: { text: string; y: number }[]; font: string }

/** Раскладка списка (Paint 0x82d38a0) по сообщениям полосы. */
export function msgHistRows(res: Resources, msgs: readonly BarMsg[]): HistRow[] {
  const w = MSGHIST_SIZE.w - LIST_SHRINK, h = MSGHIST_SIZE.h - LIST_SHRINK;
  const rows: HistRow[] = [];
  let off = 0;
  msgs.forEach((m, index) => {
    if (!m.history) return;
    const font = msgFont(m);
    if (off >= h) { rows.push({ index, top: null, bottom: null, lines: [], font }); return; }
    const top = LIST_PAD + off, lines: { text: string; y: number }[] = [];
    let dy = 0;
    for (const l of wrapLines(res.font(font), m.text, w)) { lines.push({ text: l.text, y: top + dy }); dy += l.h + LINE_GAP; }
    off += dy;
    rows.push({ index, top, bottom: LIST_PAD + off - LINE_GAP, lines, font });
  });
  return rows;
}

/** Process: строка под точкой (x, y экрана) — номер сообщения в полосе; null — мимо (окно не закрывается). */
export function msgHistRowAt(res: Resources, msgs: readonly BarMsg[], x: number, y: number): number | null {
  const at = MSGHIST_AT;
  if (x < at.x || y < at.y || x >= at.x + MSGHIST_SIZE.w || y >= at.y + MSGHIST_SIZE.h) return null;
  const ry = y - at.y, n = Math.min(msgs.length, Math.trunc((MSGHIST_SIZE.h - LIST_PAD) / ROW_STEP));
  let hit: number | null = null;
  for (const r of msgHistRows(res, msgs)) if (r.index < n && r.top !== null && r.bottom !== null && r.top <= ry && ry <= r.bottom) hit = r.index; // vslot6 у каждой попавшей (последняя — для перехода)
  return hit;
}

/** Сообщения полосы Realm (очередь ядра). */
export const realmBarMsgs = (s: GameState): BarMsg[] => s.save.game.realm.msgBar.lists[0] ?? [];

/** Окно Message History. */
export function msgHistPanel(): Panel {
  const rect: Rect = { ...MSGHIST_AT, ...MSGHIST_SIZE };
  return {
    id: 'msghist', rect, source: 'cMessageHistory (FUN_0818f030; Paint 0x82d38a0, Process 0x82d3650)',
    elements: () => {
      const out: Element[] = [{ kind: 'image', x: 0, y: 0, img: MSGHIST_BG, mode: 'key' }];
      out.push({ kind: 'custom', files: () => [BIG_BLACK], paint: (f, c, a) => paintTitle(f, c.res, a) });
      out.push({ kind: 'custom', files: () => [FONT_RED, SMALL_BLACK], paint: (f, c, a) => paintList(f, c.res, realmBarMsgs(c.state), a) });
      out.push({ kind: 'button', id: 'msghist-ok', x: OK_AT.x, y: OK_AT.y, img: G1, pressedImg: G1B, msg: OK_MSG, ui: 'msghist-close',
        label: { font: SMALL_BLACK, text: c => c.res.str('provinfo_exit') } });
      return out;
    },
  };
}

function paintTitle(f: Frame, res: Resources, at: { x: number; y: number }): void {
  const font = res.font(BIG_BLACK), s = res.str('message_history');
  let w = 0;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i) & 0xff; w += font.mft.glyphs[c === SPACE ? N_GLYPH : c]?.width ?? 0; } // число: байт символа
  putText(f, font, s, at.x + HIST_TITLE.x - (w >> 1), at.y + HIST_TITLE.y);
}

function paintList(f: Frame, res: Resources, msgs: readonly BarMsg[], at: { x: number; y: number }): void {
  const clip = { x: at.x + LIST_PAD, y: at.y + LIST_PAD, w: MSGHIST_SIZE.w - LIST_SHRINK, h: MSGHIST_SIZE.h - LIST_SHRINK };
  for (const r of msgHistRows(res, msgs)) for (const l of r.lines) putText(f, res.font(r.font), l.text, at.x + LIST_PAD, at.y + l.y, clip);
}

export const msgHistFiles = (): string[] => [MSGHIST_BG, BIG_BLACK, SMALL_BLACK, FONT_RED, G1, G1B];
