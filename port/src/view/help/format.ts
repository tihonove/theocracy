// Экран справки (этап 96): файлы data/help — разбор 📖 (stages/96-help-screen/out/research.md §2). Расшифровка RSA4096 — в загрузчике
// ресурсов (resources.ts: `.cfg` и `.txt` → text), здесь — только содержимое. Чистый код.
//   help.txt (FUN_08133b70): строка «ключ:текст», `#` в начале — комментарий, без «:» с текстом — Fatal;
//   меню (pmenu.cfg — FUN_08134240, <раздел>.cfg — FUN_0813a0b0): sscanf «%s %s» = 2 — «ключ help.txt, файл config»;
//   страница (FUN_08137af0): strtok « \t»: text/textb/btext/btextb, bitmap, space, label, link; прочее — Fatal.
// Fatal оригинала (игра падает) порт заменяет: строка пропускается — differences.md.

import type { Resources } from '../resources.ts';

export const HELP_DIR = 'data/help/';
export const HELP_CONFIG = `${HELP_DIR}config/`;
export const HELP_BITMAPS = `${HELP_DIR}bitmaps/`;
export const HELP_PMENU = `${HELP_CONFIG}pmenu.cfg`;

/** Все строки, как их видит «CountLines + 1 раз ReadLine» справки: файл кончается '\n' — ещё две пустые, нет — последняя видна. */
export function helpLines(data: Uint8Array): string[] {
  let s = '';
  for (const b of data) if (b !== 0x0d) s += String.fromCharCode(b); // число: '\r' выбрасывает cTextFile::ReadLine
  const out = s.split('\n');
  if (data.length && data[data.length - 1] === 0x0a) out.push(''); // число: '\n' — CountLines на строку больше (loaders gameLines)
  return out;
}

const words = (l: string): string[] => l.split(/[ \t]+/).filter(Boolean);

/** help.txt → ключ → текст (первый одноимённый побеждает: список с конца не ищется — FUN_08133eb0 идёт с начала). */
export function parseHelpTexts(lines: readonly string[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const l of lines) {
    if (l.startsWith('#')) continue;
    const s = l.replace(/^:+/, ''), i = s.indexOf(':'); // strtok(":") пропускает ведущие разделители
    if (i <= 0 || i === s.length - 1) continue;
    const k = s.slice(0, i);
    if (!m.has(k)) m.set(k, s.slice(i + 1));
  }
  return m;
}

export interface HelpMenuItem { label: string; text: string; file: string }

export function parseHelpMenu(lines: readonly string[], texts: ReadonlyMap<string, string>): HelpMenuItem[] {
  const out: HelpMenuItem[] = [];
  for (const l of lines) {
    const [label, file] = l.split(/\s+/).filter(Boolean); // sscanf «%s %s»: лишнее в строке не читается
    if (label && file) out.push({ label, text: texts.get(label) ?? '', file });
  }
  return out;
}

export type HelpAlign = 'left' | 'right' | 'center' | 'justify';
export type HelpCommand =
  | { type: 'text'; file: string; big: boolean; beside: boolean; align: HelpAlign; color: number }
  | { type: 'bitmap'; file: string; at: 'left' | 'right' | 'center' | number }
  | { type: 'space'; h: number }
  | { type: 'label'; name: string }
  | { type: 'link'; label: string; menu: number; sub: number; file: string; to: string | null };

/** Цвет «по умолчанию» — чёрный шрифт small_black / big_black (FUN_081372c0, 9). */
export const HELP_COLOR_DEFAULT = 9; // число: local_565 = 9 (FUN_08137af0)
const COLORS: Readonly<Record<string, number>> = { black: 6, grey: 7, gray: 7, blue: 0, purple: 1, yellow: 2, green: 3, red: 4, cyan: 5, white: 8 }; // число: палитры small_1pix.mft (FUN_08137af0)
const ALIGNS: readonly string[] = ['left', 'right', 'center', 'justify'];

/** Команды страницы; строки, на которых оригинал делает Fatal, — в errors (номер строки с 1). */
export function parseHelpPage(lines: readonly string[]): { commands: HelpCommand[]; errors: string[] } {
  const commands: HelpCommand[] = [], errors: string[] = [];
  lines.forEach((l, i) => {
    const [cmd, ...a] = words(l);
    if (!cmd) return;
    const bad = (why: string) => { errors.push(`строка ${i + 1}: ${cmd}: ${why}`); };
    switch (cmd) {
      case 'text': case 'textb': case 'btext': case 'btextb': {
        const [file, ...opts] = a;
        if (!file) return bad('нет имени файла');
        let align: HelpAlign = 'left', color = HELP_COLOR_DEFAULT;
        for (const o of opts) {
          if (ALIGNS.includes(o)) align = o as HelpAlign;
          else if (COLORS[o] !== undefined) color = COLORS[o]!;
          else return bad(`неизвестный параметр ${o}`);
        }
        commands.push({ type: 'text', file, big: cmd.startsWith('b'), beside: cmd.endsWith('b'), align, color });
        return;
      }
      case 'bitmap': {
        const [file, at] = a;
        if (!file) return bad('нет имени файла');
        if (at === undefined || at === 'left' || at === 'right' || at === 'center') { commands.push({ type: 'bitmap', file, at: at ?? 'left' }); return; }
        const m = /^[+-]?\d+/.exec(at);
        if (!m) return bad(`неизвестный параметр ${at}`);
        commands.push({ type: 'bitmap', file, at: Number(m[0]) });
        return;
      }
      case 'space': {
        const n = Number(/^[+-]?\d+/.exec(a[0] ?? '')?.[0] ?? 0);
        if (n <= 0) return bad('нужно число больше 0');
        commands.push({ type: 'space', h: n });
        return;
      }
      case 'label': if (!a[0]) return bad('нет имени'); commands.push({ type: 'label', name: a[0] }); return;
      case 'link': {
        const [label, menu, sub, file, to, extra] = a;
        if (!label || !menu || !sub || !file || extra) return bad('параметры');
        const n = (s: string) => Number(/^[+-]?\d+/.exec(s)?.[0] ?? -1);
        commands.push({ type: 'link', label, menu: n(menu), sub: n(sub), file, to: to ?? null });
        return;
      }
      default: bad('неизвестная команда');
    }
  });
  return { commands, errors };
}

/** Каталог текстов языка — строка `help_text_base_dir` .sdb (english: data/help/texts/english/). */
export const helpTextDir = (res: Resources): string => res.str('help_text_base_dir');
/** Файлы, на которые ссылается страница. */
export function helpPageFiles(commands: readonly HelpCommand[], textDir: string): string[] {
  const out = new Set<string>();
  for (const c of commands) if (c.type === 'text') out.add(textDir + c.file); else if (c.type === 'bitmap') out.add(HELP_BITMAPS + c.file);
  return [...out];
}
