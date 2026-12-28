// Этап 106, критерий 9: сайт только на английском — в собранном сайте нет ни одной русской буквы. Общая проверка для build.test.ts
// (файлы с сервера и «принеси свои»), pages-build.test.ts (под подпутём и в корне) и cloudflare-106.test.ts. Двоичная обложка — мимо.
// Буквы, записанные кодами (\u0410), тоже ловятся: ими печатают те же слова.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Намеренно остаются ровно эти слова (кодами, в образцах поиска): русские пометки в хранилище игрока, сделанные до этапа 106
 *  (platform/sets.ts, music-import.ts), — по ним вместо русского показывается английское. */
const codes = (s: string) => [...s].map(c => (c.charCodeAt(0) < 0x80 ? c : `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)).join('');
const OLD_RECORDS = ['файлы', 'прежняя загрузка', 'дорожка данных', 'дорожка', 'образ CD', 'сервер', 'таблица манифеста'].map(codes);
const PIECE = /[^\n"'`<>]{0,40}(?:[\u0400-\u04FF]|\\u04[0-9a-f]{2})[^\n"'`<>]{0,60}/gi; // числа: сколько текста вокруг показать

/** «файл: фрагмент» на каждое место с кириллицей. */
export function cyrillicIn(dir: string): string[] {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile() && !e.name.endsWith('.webp')).map(e => join(e.parentPath, e.name));
  return files.flatMap(f => (OLD_RECORDS.reduce((s, r) => s.replaceAll(r, ''), readFileSync(f, 'utf8')).match(PIECE) ?? []).map(s => `${relative(dir, f)}: ${s.trim()}`));
}
