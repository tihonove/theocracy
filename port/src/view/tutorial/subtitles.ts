// Этап 97: субтитры урока туториала — файл data/tutorial/scripting/<язык>/tutorialN.txt (stages/97-tutorial/out/research.md §4, §5).
// Чистый код. Разбор — как cAnimTextReader (libmvos.so.0.9):
//   cTextFile::Read(buf, 0x1ffe) (External_PlayAnim 0x90f10) — читается не больше 0x1ffe байт (открытый текст);
//   Process_Text 0x4b930: хвостовые '\n' и '\r' отрезаются; Process_Text_Preprocess 0x4b9b0 считает записи «заголовок до '\n' —
//     текст до '#' — остаток строки до '\n'», ставя NUL на место '\n' заголовка и '#'; 0 записей → одна запись 0 0 «Error in text file»;
//   Process_Text_ObjectBuilder 0x4ba00: на каждую запись sscanf("%d %d") с текущего места; удалось — текст = строка после NUL
//     заголовка, место — за NUL текста; не удалось — запись не заполнена (память vec_new) и место не двигается;
//   GetText 0x4b840 (каждый кадр ролика): u = ROUND((сейчас − создание) · 24) (x87, к чётному); указатель записи только растёт:
//     пока u > конца текущей — следующая; начало ≤ u — её текст, иначе пусто; записи кончились — пусто.
// Вывод (External_PlayAnim): каждый кадр — прямоугольник (0, 420, 640, 60) экрана ролика 640×480 залит чёрным (vslot +0x48), текст —
// PutText(small_1pix, текст, x = 320, y = верх прямоугольника, отсечение — прямоугольник, выравнивание 0 — середина, палитра 8)
// (PutText 0x58b40: strtok "\n" — каждая непустая строка по центру x, шаг строки — высота глифа 'n').

import type { Font } from '../text.ts';
import { glyphHeight, putText, textLength } from '../text.ts';
import { fill, type Frame, type Rect } from '../frame.ts';

/** Предел чтения файла субтитров: cTextFile::Read(…, 0x1ffe). */
export const SUBTITLE_MAX_BYTES = 0x1ffe; // число: External_PlayAnim 0x90f10
/** Единиц времени субтитров в секунде (GetText: · 24.0). */
export const SUBTITLE_UNITS_PER_SEC = 24; // число: cAnimTextReader::GetText 0x4b840
/** Текст записи-заглушки при пустом разборе (Process_Text). */
export const SUBTITLE_ERROR = 'Error in text file';
/** Шрифт субтитров (External_PlayAnim: cData_Font "data/fonts/small_1pix.mft"). */
export const SUBTITLE_FONT = 'data/fonts/small_1pix.mft';
/** Палитра шрифта (GetPalette(шрифт, 8)). */
export const SUBTITLE_PALETTE = 8; // число: External_PlayAnim — палитра 8
/** Экран ролика оригинала (OpenDisplay 640×480) и полоса субтитров в нём — FUN_08145710 передаёт нули, FUN_0817bbe0 ставит
 *  прямоугольник по умолчанию (research.md §5 ✅ B1-025, B1-080). */
export const MOVIE_W = 640, MOVIE_H = 480; // число: экран ролика 640×480 (libmvos OpenDisplay)
export const SUBTITLE_RECT: Rect = { x: 0, y: 420, w: 640, h: 60 }; // число: FUN_0817bbe0 — прямоугольник субтитров по умолчанию
/** Середина строки по x (PutText(…, 0x140, …)). */
export const SUBTITLE_X = 0x140; // число: External_PlayAnim

/** Запись: с какого по какой момент (единицы 1/24 с, как uint оригинала) и текст (null — запись не заполнена). */
export interface Subtitle { start: number; end: number; text: string | null }

const LF = 0x0a, CR = 0x0d, HASH = 0x23, NUL = 0; // число: коды '\n', '\r', '#', NUL

/** Process_Text_Preprocess: число записей; правит буфер (NUL на место '\n' заголовка и '#'). Выход за буфер — конец (у
 *  оригинала там память за прочитанным; ❓ в файлах игры не встречается). */
function preprocess(b: Uint8Array, len: number): number {
  let p = 0, n = len, count = 0;
  const at = (i: number) => (i < b.length ? b[i]! : NUL);
  for (;;) {
    while (at(p) !== LF) { n--; if (n === 0 || p >= b.length) return count; p++; }
    b[p] = NUL; n--;
    if (n === 0) return 0; // так у оригинала: заголовок в самом конце — ни одной записи
    while (at(p + 1) !== HASH) { n--; p++; if (n === 0 || p >= b.length) return count; }
    b[p + 1] = NUL; count++; p += 2; // число: за '#' — следующий байт
    let prev: number, c: number;
    do { prev = n; n = prev - 1; if (n === 0 || p >= b.length) return count; c = at(p); p++; } while (c !== LF);
    n = prev - 2; // число: Process_Text_Preprocess — после '\n' остаток на 2 меньше
    if (n === 0) return count;
  }
}

const isSpace = (c: number) => c === 0x20 || (c >= 0x09 && c <= CR); // число: isspace — пробел, \t \n \v \f \r

/** sscanf(s, "%d %d") на C-строке с места p: число удачных преобразований и значения (как uint). */
function scan2(b: Uint8Array, p: number): { n: number; a: number; z: number } {
  const vals: number[] = [];
  let i = p;
  const at = (k: number) => (k < b.length ? b[k]! : NUL);
  while (vals.length < 2) { // число: два %d
    while (isSpace(at(i))) i++; // %d и пробел формата пропускают пробелы
    let sign = 1;
    if (at(i) === 0x2d || at(i) === 0x2b) { if (at(i) === 0x2d) sign = -1; i++; } // число: '-' и '+'
    const d0 = i;
    let v = 0;
    while (at(i) >= 0x30 && at(i) <= 0x39) { v = (v * 10 + at(i) - 0x30) | 0; i++; } // число: цифры '0'…'9', основание 10
    if (i === d0) break;
    vals.push((sign * v) >>> 0);
  }
  return { n: vals.length, a: vals[0] ?? 0, z: vals[1] ?? 0 };
}

const cstr = (b: Uint8Array, p: number): { s: string; next: number } => {
  let e = p;
  while (e < b.length && b[e] !== NUL) e++;
  let s = '';
  for (let i = p; i < e; i++) s += String.fromCharCode(b[i]!);
  return { s, next: e + 1 };
};

/** Разбор файла субтитров (открытый текст) — как cAnimTextReader. */
export function parseSubtitles(data: Uint8Array): Subtitle[] {
  const b = data.slice(0, SUBTITLE_MAX_BYTES);
  let len = b.length;
  while (len > 0 && (b[len - 1] === LF || b[len - 1] === CR)) len--;
  const count = len > 0 ? preprocess(b, len) : 0; // пустой файл: у оригинала Preprocess(…, 0) читает за буфером ❓ — у порта 0 записей
  if (!count) return [{ start: 0, end: 0, text: SUBTITLE_ERROR }];
  const out: Subtitle[] = [];
  let p = 0;
  for (let k = 0; k < count; k++) {
    const r = scan2(b, p);
    if (r.n !== 2) { out.push({ start: 0, end: 0, text: null }); continue; } // число: sscanf вернул не 2; запись не заполнена ❓ (vec_new без обнуления)
    const head = cstr(b, p), text = cstr(b, head.next);
    out.push({ start: r.a, end: r.z, text: text.s });
    p = text.next;
  }
  return out;
}

/** ROUND x87 (fistp, округление к чётному). */
export function roundEven(x: number): number {
  const r = Math.round(x);
  return Math.abs(x - Math.trunc(x)) === 0.5 ? 2 * Math.round(x / 2) : r; // число: половина — к чётному
}

/** Момент субтитров по секундам с начала (GetText): ROUND(t · 24), как uint. */
export const subtitleUnits = (seconds: number): number => roundEven(Math.max(0, seconds) * SUBTITLE_UNITS_PER_SEC) >>> 0;

/** Читатель (cAnimTextReader): записи и указатель (+0x18), который только растёт. */
export interface SubtitleReader { readonly items: readonly Subtitle[]; idx: number }
export const subtitleReader = (items: readonly Subtitle[]): SubtitleReader => ({ items, idx: 0 });

/** GetText в момент u: текст (null — пусто); указатель читателя сдвигается. */
export function subtitleAt(r: SubtitleReader, u: number): string | null {
  for (;;) {
    const e = r.items[r.idx];
    if (!e) return null;
    if (u <= e.end) return e.start <= u ? e.text : null;
    r.idx++;
  }
}

/** PutText 0x58b40 с выравниванием 0: строки (strtok "\n" — пустые пропускаются) по центру x, шаг — высота глифа 'n'. */
export function putTextCentered(f: Frame, font: Font, s: string, x: number, y: number, clip: Rect, palette: number): void {
  let cy = y;
  for (const line of s.split('\n')) {
    if (!line) continue;
    putText(f, font, line, x - Math.trunc(textLength(font, line) / 2), cy, clip, palette); // число: середина — длина/2 (idiv)
    cy += glyphHeight(font, 0x6e); // число: глиф 'n' (+0x6e8 в PutText 0x58b40)
  }
}

/** Кадр полосы субтитров: прямоугольник залит чёрным, текст (null — пусто) по центру. `f` — экран ролика 640×480 или
 *  его часть со сдвигом (dx, dy) — место экрана ролика в кадре. */
export function paintSubtitle(f: Frame, font: Font, text: string | null, dx = 0, dy = 0): void {
  const r = { x: SUBTITLE_RECT.x + dx, y: SUBTITLE_RECT.y + dy, w: SUBTITLE_RECT.w, h: SUBTITLE_RECT.h };
  fill(f, 0, r);
  if (text) putTextCentered(f, font, text, SUBTITLE_X + dx, r.y, r, SUBTITLE_PALETTE);
}

/** Файл субтитров урока i (0…6): FUN_08145710 — sprintf("%s/tutorial%d.txt", строка tutorial_scripting_prefix, i + 1). */
export const subtitleFile = (str: (key: string) => string, i: number): string => `${str('tutorial_scripting_prefix')}/tutorial${i + 1}.txt`;

/** Субтитры ролика по его времени: полоса 640×60 (место — SUBTITLE_RECT экрана ролика) перерисовывается, только когда сменился
 *  текст. Время — секунды от начала ролика (у порта — currentTime элемента <video>, out/differences.md). */
export class SubtitleStrip {
  readonly frame: Frame;
  private readonly r: SubtitleReader;
  private readonly font: Font;
  private shown: string | null | undefined = undefined;
  constructor(font: Font, items: readonly Subtitle[], make: (w: number, h: number) => Frame) {
    this.font = font;
    this.r = subtitleReader(items);
    this.frame = make(SUBTITLE_RECT.w, SUBTITLE_RECT.h);
  }
  /** Кадр ролика на `seconds`: true — полоса изменилась (её надо вывести заново). */
  at(seconds: number): boolean {
    const t = subtitleAt(this.r, subtitleUnits(seconds));
    if (t === this.shown) return false;
    this.shown = t;
    paintSubtitle(this.frame, this.font, t, -SUBTITLE_RECT.x, -SUBTITLE_RECT.y);
    return true;
  }
  /** Текст на экране сейчас (тесты, лаборатория). */
  get text(): string | null { return this.shown ?? null; }
}
