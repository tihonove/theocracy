// Экран справки (этап 96): раскладка 📖 — FUN_08131400 (панель), cVOMainFrame 0x8132dd0, cVOPrimaryMenu::FUN_08134460 (два ряда),
// cVOTopicFrame FUN_08138760, cVOText 0x81349xx (перенос слов), FUN_081372c0 / FUN_081377f0 / FUN_08136910 (элементы страницы).
// Координаты — экран 800×600. Чистый код: ни рисования, ни ввода.

import type { Rect } from '../frame.ts';
import { glyphHeight, type Font } from '../text.ts';
import type { Resources } from '../resources.ts';
import { HELP_BITMAPS, HELP_CONFIG, HELP_COLOR_DEFAULT, HELP_PMENU, helpLines, helpPageFiles, helpTextDir, parseHelpMenu, parseHelpPage, parseHelpTexts,
  type HelpAlign, type HelpCommand, type HelpMenuItem } from './format.ts';

const GFX = 'data/help/menugfx/';
export const HELP_GFX = { main: `${GFX}main.raw`, button: `${GFX}butt0.raw`, pressed: `${GFX}butt1.raw`, bg: `${GFX}textbg.raw`, track: `${GFX}slider.raw`,
  knob: `${GFX}bogyo.raw`, link: `${GFX}link.raw` } as const;
export const HELP_FONTS = { small: 'data/fonts/small_black.mft', big: 'data/fonts/big_black.mft', bigWhite: 'data/fonts/big_white.mft', color: 'data/fonts/small_1pix.mft' } as const;

export const HELP_MAIN = { x: 66, y: 35 }; // число: main.raw — FUN_08131400 (0x42, 0x23)
/** Заголовок cTextBox (34, 12) 600×30 в main.raw. */
export const HELP_HEADER: Rect = { x: HELP_MAIN.x + 34, y: HELP_MAIN.y + 12, w: 600, h: 30 }; // число: FUN_08131400
/** Кнопки cVOTextedButtonHelp: место в main.raw, eKeyCode, строка .sdb. */
export const HELP_BUTTONS = [
  { id: 'help-back', x: HELP_MAIN.x + 99, y: HELP_MAIN.y + 448, key: 0x35, text: 'help_back' }, // число: FUN_08131400, стрелка влево
  { id: 'help-forward', x: HELP_MAIN.x + 235, y: HELP_MAIN.y + 448, key: 0x33, text: 'help_forward' }, // число: то же, стрелка вправо
  { id: 'help-exit', x: HELP_MAIN.x + 451, y: HELP_MAIN.y + 448, key: 1, text: 'help_exit' }, // число: то же, Escape
] as const;
export const HELP_BUTTON_TEXT_DY = 7; // число: cVOTextedButtonHelp — cTextBox с y = 7
export const HELP_MENU: Rect = { x: HELP_MAIN.x + 35 + 45, y: HELP_MAIN.y + 40 + 10, w: 510, h: 50 }; // число: cVOMainFrame (35, 40), cVOPrimaryMenu (45, 10) 510×50
const MENU_ROW2 = 25; // число: FUN_08134460 — y второго ряда 0x19
const TOPIC = { x: HELP_MAIN.x + 35, y: HELP_MAIN.y + 40 + 60 }; // число: cVOTopicFrame (0, 60) в cVOMainFrame
const SUB = { x: 15, y: 25, step: 25 }; // число: FUN_0813a0b0 — x 0xf, y 0x19·i + 0x19
/** cVOTextField: ширина — textbg.raw, высота 0x14b. */
export const HELP_FIELD = { x: TOPIC.x + 171, y: TOPIC.y + 13, h: 331 }; // число: cVOTextField (0xab, 0xd), 0x14b
export const HELP_SLIDER = { x: TOPIC.x + 579, y: TOPIC.y + 12 }; // число: FUN_08138760 (0x243, 0xc)

const MARGIN = 10; // число: FUN_081372c0 — отступ текста 10, ширина − 0x14
const LINK_W = 1000, LINK_TEXT_DX = 20; // число: cVOLink — ширина 1000, текст x + 0x14
const GLYPH_A = 0x41, GLYPH_a = 0x61; // число: 'A' — высота строки, 'a' — пробел (cVOText: глифы +0x41c, +0x618)

const glyphW = (f: Font, s: string): number => { let n = 0; for (let i = 0; i < s.length; i++) n += f.mft.glyphs[s.charCodeAt(i) & 0xff]?.width ?? 0; return n; }; // число: байт символа

/** Пункт меню cVOHighLightTextSwitch: прямоугольник — сумма ширин глифов (пробел — его глиф, в шрифте пуст) × высота (FUN_081338e0). */
export interface HelpSwitch extends HelpMenuItem { rect: Rect }
const switchSize = (f: Font, s: string): { w: number; h: number } => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = Math.max(h, f.mft.glyphs[s.charCodeAt(i) & 0xff]?.height ?? 0); // число: байт символа
  return { w: glyphW(f, s), h };
};

/** Главное меню: первый ряд набирается, пока ширина приближается к половине суммы; промежутки — остаток / (n − 1) (FUN_08134460). */
export function helpPrimaryMenu(items: readonly HelpMenuItem[], font: Font): HelpSwitch[] {
  const sz = items.map(i => switchSize(font, i.text));
  const half = Math.trunc(sz.reduce((a, s) => a + s.w, 0) / 2); // число: сумма / 2 (к нулю)
  let n = 0, sum = 0, best = Infinity;
  for (; n < items.length; n++) {
    const d = Math.abs(half - (sum + sz[n]!.w));
    if (best < d) break;
    best = d; sum += sz[n]!.w;
  }
  const out: HelpSwitch[] = [];
  const row = (from: number, to: number, y: number) => {
    const w = sz.slice(from, to).reduce((a, s) => a + s.w, 0), k = to - from;
    let x = k < 2 ? (HELP_MENU.w - w) >> 1 : 0; // число: один пункт — по центру
    for (let i = from; i < to; i++) {
      out.push({ ...items[i]!, rect: { x: HELP_MENU.x + x, y: HELP_MENU.y + y, ...sz[i]! } });
      if (k >= 2) x += Math.trunc((HELP_MENU.w - w) / (k - 1)) + sz[i]!.w; // число: ряд из двух и больше
    }
  };
  row(0, n, 0);
  row(n, items.length, MENU_ROW2);
  return out;
}

export function helpSubMenu(items: readonly HelpMenuItem[], font: Font): HelpSwitch[] {
  return items.map((it, i) => ({ ...it, rect: { x: TOPIC.x + SUB.x, y: TOPIC.y + SUB.y + SUB.step * i, ...switchSize(font, it.text) } }));
}

// ---------------------------------------------------------------- текст страницы (cVOText)
export interface HelpLine { x: number; gap: number; words: { s: string; w: number }[] }

/** Перенос слов cVOText: пробел — ширина 'a', слово не влезло — новая строка; последняя строка абзаца justify — влево. */
export function helpWrap(s: string, w: number, align: HelpAlign, font: Font): HelpLine[] {
  const gap = glyphW(font, String.fromCharCode(GLYPH_a)), out: HelpLine[] = [];
  let line: HelpLine['words'] = [], sum = 0, i = 0;
  const place = (last: boolean) => {
    const total = sum + Math.max(0, line.length - 1) * gap;
    let x = 0, g = gap;
    if (align === 'right') x = w - total;
    else if (align === 'center') x = (w - total) >>> 1; // беззнаково
    else if (align === 'justify' && !last) {
      if (line.length < 2) x = (w - sum) >>> 1; // число: одно слово — по центру
      else g = Math.trunc((w - sum) / (line.length - 1));
    }
    out.push({ x, gap: g, words: line });
    line = []; sum = 0;
  };
  while (i < s.length) {
    for (;;) {
      while (s[i] === ' ' || s[i] === '\t') i++;
      if (i >= s.length || s[i] === '\n') { place(true); i++; break; }
      const st = i;
      while (i < s.length && s[i] !== ' ' && s[i] !== '\t' && s[i] !== '\n') i++;
      const word = s.slice(st, i), ww = glyphW(font, word);
      if (line.length * gap + sum + ww > w) place(false);
      line.push({ s: word, w: ww }); sum += ww;
    }
  }
  return out;
}

export type HelpElement = { x: number; y: number; w: number; h: number } & (
  | { kind: 'text'; font: string; palette: number; lines: HelpLine[]; lineH: number }
  | { kind: 'bitmap'; file: string }
  | { kind: 'space' }
  | { kind: 'label'; name: string }
  | { kind: 'link'; text: string; link: Extract<HelpCommand, { type: 'link' }> });

export interface HelpPage { elements: HelpElement[]; h: number; errors: string[] }

/** Шрифт и палитра текста (FUN_081372c0): 9 — чёрный, 8 — белый, прочие — палитры small_1pix. */
function textFont(big: boolean, color: number): { font: string; palette: number } {
  if (color === HELP_COLOR_DEFAULT) return { font: big ? HELP_FONTS.big : HELP_FONTS.small, palette: 0 };
  if (big && color === 8) return { font: HELP_FONTS.bigWhite, palette: 0 }; // число: белый (FUN_081372c0, param_5 == 8)
  return { font: HELP_FONTS.color, palette: color };
}

/** Страница: элементы сверху вниз (y — низ предыдущих, FUN_08136910), высота — не меньше поля. Файл не загружен — элемента нет. */
export function helpPageLayout(res: Resources, commands: readonly HelpCommand[], texts: ReadonlyMap<string, string>, errors: string[] = []): HelpPage {
  const W = res.image(HELP_GFX.bg).width, dir = helpTextDir(res), el: HelpElement[] = [];
  let h: number = HELP_FIELD.h;
  const add = (e: HelpElement, y: number | null) => {
    const low = el.reduce((m, p) => Math.max(m, p.y + p.h), 0);
    e.y = y ?? low;
    h = Math.max(h, e.y + e.h, low);
    el.push(e);
  };
  const errs = [...errors];
  for (const c of commands) switch (c.type) {
    case 'text': {
      const path = dir + c.file;
      if (!res.has(path)) { errs.push(`нет файла ${path}`); break; }
      const src = helpLines(res.text(path));
      if (!src.some(l => l.length)) break;
      const { font, palette } = textFont(c.big, c.color), f = res.font(font);
      const last = c.beside ? el[el.length - 1] : undefined;
      let x = MARGIN, w = W - MARGIN * 2, y: number | null = null; // число: поля с двух сторон
      if (last) {
        y = last.y;
        if (((W - last.x - last.w) >>> 0) < last.x) w = last.x - MARGIN * 2; // число: поля с двух сторон; >>> — беззнаково
        else { x = last.x + last.w + MARGIN; w = W - last.x - last.h - MARGIN * 2; } // число: ошибка оригинала — вычитается высота, не ширина
      }
      const lines = helpWrap(src.join('\n'), w, c.align, f), lineH = glyphHeight(f, GLYPH_A);
      add({ kind: 'text', x, y: 0, w, h: lines.length * lineH, font, palette, lines, lineH }, y);
      break;
    }
    case 'bitmap': {
      const path = HELP_BITMAPS + c.file;
      if (!res.has(path)) { errs.push(`нет файла ${path}`); break; }
      const i = res.image(path);
      const x = c.at === 'left' ? 0 : c.at === 'right' ? W - i.width : c.at === 'center' ? (W - i.width) >> 1 : c.at; // число: середина
      add({ kind: 'bitmap', x, y: 0, w: i.width, h: i.height, file: path }, null);
      break;
    }
    case 'space': add({ kind: 'space', x: 0, y: 0, w: 1, h: c.h }, null); break;
    case 'label': add({ kind: 'label', x: 0, y: 0, w: 0, h: 0, name: c.name }, null); break;
    case 'link': add({ kind: 'link', x: MARGIN, y: 0, w: LINK_W, h: glyphHeight(res.font(HELP_FONTS.small), GLYPH_A), text: texts.get(c.label) ?? '', link: c }, null); break;
  }
  return { elements: el, h, errors: errs };
}
export { LINK_TEXT_DX as HELP_LINK_TEXT_DX };

// ---------------------------------------------------------------- содержимое (файлы загружены)
export const helpTextsFile = (res: Resources): string => `${helpTextDir(res)}help.txt`;
/** Файлы первого показа (после LOCALE_SDB). */
export const helpBaseFiles = (res: Resources): string[] => [...Object.values(HELP_GFX), ...Object.values(HELP_FONTS), HELP_PMENU, helpTextsFile(res)];

const cache = new WeakMap<Resources, Map<string, unknown>>();
function memo<T>(res: Resources, key: string, make: () => T): T {
  let m = cache.get(res);
  if (!m) cache.set(res, m = new Map());
  if (!m.has(key)) m.set(key, make());
  return m.get(key) as T;
}
export const helpTexts = (res: Resources): Map<string, string> => memo(res, '#', () => parseHelpTexts(helpLines(res.text(helpTextsFile(res)))));
export const helpMenu = (res: Resources): HelpSwitch[] =>
  memo(res, HELP_PMENU, () => helpPrimaryMenu(parseHelpMenu(helpLines(res.text(HELP_PMENU)), helpTexts(res)), res.font(HELP_FONTS.big)));
/** Подменю раздела (путь .cfg); не загружено — пусто. */
export const helpSub = (res: Resources, path: string | null): HelpSwitch[] => (path === null || !res.has(path) ? [] :
  memo(res, `sub ${path}`, () => helpSubMenu(parseHelpMenu(helpLines(res.text(path)), helpTexts(res)), res.font(HELP_FONTS.big))));
const pageCommands = (res: Resources, path: string) => memo(res, `cmd ${path}`, () => parseHelpPage(helpLines(res.text(path))));
/** Страница (путь .cfg) или null — не выбрана либо ещё грузится. Раскладка кэшируется, когда загружены все её файлы. */
export function helpPage(res: Resources, path: string | null): HelpPage | null {
  if (path === null || !res.has(path)) return null;
  const { commands, errors } = pageCommands(res, path);
  const files = helpPageFiles(commands, helpTextDir(res)), missing = files.filter(f => !res.has(f)).length;
  return memo(res, `page ${path} ${missing}`, () => helpPageLayout(res, commands, helpTexts(res), errors));
}

/** Загрузить раздел или страницу целиком. Нет файла — его элемент не показывается; возвращает недостающие. */
export async function loadHelpConfig(res: Resources, path: string, page: boolean): Promise<string[]> {
  const missing: string[] = [];
  const get = (p: string) => res.load([p]).catch(() => { missing.push(p); });
  await get(path);
  if (page && res.has(path)) await Promise.all(helpPageFiles(pageCommands(res, path).commands, helpTextDir(res)).map(get));
  return missing;
}
export const helpConfigPath = (file: string): string => HELP_CONFIG + file;
