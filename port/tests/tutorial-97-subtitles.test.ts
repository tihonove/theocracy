// Этап 97: разбор субтитров урока (cAnimTextReader) и выбор записи по времени — все ветви (src/view/tutorial/subtitles.ts;
// stages/97-tutorial/out/research.md §4). Файлов игры не нужно: тексты — свои (тексты уроков не цитируем).
import { describe, expect, it } from 'vitest';
import {
  paintSubtitle, parseSubtitles, putTextCentered, roundEven, SUBTITLE_ERROR, SUBTITLE_MAX_BYTES, SUBTITLE_RECT, subtitleAt, subtitleReader, subtitleUnits,
} from '../src/view/tutorial/subtitles.ts';
import { createFrame } from '../src/view/frame.ts';
import { fakeFont } from './lib/help96.ts';

const enc = (s: string) => new Uint8Array([...s].map(c => c.charCodeAt(0)));

describe('субтитры: разбор файла (cAnimTextReader::Process_Text)', () => {
  it('записи «начало конец» + текст до #, многострочный текст, остаток строки после #', () => {
    const r = parseSubtitles(enc('10 120\nAaa bbb.#\n130 270\nCcc\nddd#\n300 400\nEee# хвост\n'));
    expect(r).toEqual([{ start: 10, end: 120, text: 'Aaa bbb.' }, { start: 130, end: 270, text: 'Ccc\nddd' }, { start: 300, end: 400, text: 'Eee' }]);
  });
  it('хвостовые \\n и \\r отрезаются; строки \\r\\n (не английские файлы) — \\r остаётся в тексте', () => {
    expect(parseSubtitles(enc('1 2\r\nAa\r\nBb#\r\n3 4\r\nCc#\r\n\r\n'))).toEqual([{ start: 1, end: 2, text: 'Aa\r\nBb' }, { start: 3, end: 4, text: 'Cc' }]);
  });
  it('0 записей → одна запись «Error in text file» (пустой файл, нет #, нет \\n)', () => {
    const err = [{ start: 0, end: 0, text: SUBTITLE_ERROR }];
    expect(parseSubtitles(new Uint8Array())).toEqual(err);
    expect(parseSubtitles(enc('\n\r\n'))).toEqual(err);
    expect(parseSubtitles(enc('10 20 без перевода строки'))).toEqual(err);
    expect(parseSubtitles(enc('10 20\nтекст без решётки'))).toEqual(err);
  });
  it('за последней записью — заголовок без текста: запись не считается', () => {
    // ветвь «'\n' заголовка — последний байт → 0 записей» после обрезки хвоста недостижима (n = длина − место; '\n' в конце срезан)
    expect(parseSubtitles(enc('1 2\nA#\n3 4\nx'))).toEqual([{ start: 1, end: 2, text: 'A' }]);
    expect(parseSubtitles(enc('5\nx'))[0]!.text).toBe(SUBTITLE_ERROR);
  });
  it('последняя запись без перевода строки после # — считается', () => {
    expect(parseSubtitles(enc('1 2\nA#\n3 4\nB#'))).toEqual([{ start: 1, end: 2, text: 'A' }, { start: 3, end: 4, text: 'B' }]);
  });
  it('sscanf не прочёл два числа — запись пустая, место не двигается (все следующие — тоже пустые)', () => {
    const r = parseSubtitles(enc('x y\nA#\n1 2\nB#\n'));
    expect(r).toEqual([{ start: 0, end: 0, text: null }, { start: 0, end: 0, text: null }]);
    const r2 = parseSubtitles(enc('7\nA#\n'));
    expect(r2).toEqual([{ start: 0, end: 0, text: null }]);
  });
  it('знак и пробелы в заголовке; отрицательное — как uint', () => {
    const r = parseSubtitles(enc('  +5\t-1\nA#\n'));
    expect(r).toEqual([{ start: 5, end: 0xffffffff, text: 'A' }]);
  });
  it('читается не больше 0x1ffe байт', () => {
    const head = '1 2\nA#\n', pad = 'z'.repeat(SUBTITLE_MAX_BYTES - head.length - 4);
    const r = parseSubtitles(enc(`${head}${pad}\n3 4\nB#\n`));
    expect(r).toEqual([{ start: 1, end: 2, text: 'A' }]);
  });
});

describe('субтитры: выбор по времени (cAnimTextReader::GetText)', () => {
  const items = parseSubtitles(enc('10 120\nA#\n130 270\nB#\n200 300\nC#\n400 500\nD#\n'));
  it('24 единицы в секунду, ROUND к чётному', () => {
    expect(subtitleUnits(0)).toBe(0);
    expect(subtitleUnits(5.37)).toBe(129);
    expect(subtitleUnits(1 / 48)).toBe(0); // 0.5 → 0
    expect(subtitleUnits(3 / 48)).toBe(2); // 1.5 → 2
    expect(subtitleUnits(-1)).toBe(0);
    expect(roundEven(2.5)).toBe(2); expect(roundEven(3.5)).toBe(4); expect(roundEven(2.4)).toBe(2); expect(roundEven(-2.5)).toBe(-2);
  });
  it('до начала — пусто; внутри — текст; пауза между записями — пусто', () => {
    const r = subtitleReader(items);
    expect(subtitleAt(r, 5)).toBeNull();
    expect(subtitleAt(r, 10)).toBe('A');
    expect(subtitleAt(r, 120)).toBe('A');
    expect(subtitleAt(r, 125)).toBeNull();
    expect(r.idx).toBe(1);
  });
  it('перекрытие — в пользу ранней записи; указатель только растёт', () => {
    const r = subtitleReader(items);
    expect(subtitleAt(r, 250)).toBe('B'); // и B, и C — B
    expect(subtitleAt(r, 280)).toBe('C');
    expect(subtitleAt(r, 135)).toBeNull(); // назад не идёт: C ещё не началась
    expect(r.idx).toBe(2);
  });
  it('записи кончились — пусто навсегда', () => {
    const r = subtitleReader(items);
    expect(subtitleAt(r, 600)).toBeNull();
    expect(r.idx).toBe(items.length);
    expect(subtitleAt(r, 450)).toBeNull();
  });
  it('пустая запись (не заполнена) — текста нет', () => {
    expect(subtitleAt(subtitleReader([{ start: 0, end: 10, text: null }]), 5)).toBeNull();
  });
});

describe('субтитры: вывод', () => {
  const font = fakeFont({ A: 4, B: 6 });
  it('полоса залита чёрным, строки по центру x = 320, шаг строки — высота глифа n', () => {
    const f = createFrame(640, 480);
    f.px.fill(0x1234);
    paintSubtitle(f, font, 'AA\n\nBBB');
    const row = (y: number) => [...f.px.subarray(y * 640, (y + 1) * 640)];
    expect(row(SUBTITLE_RECT.y - 1).every(v => v === 0x1234)).toBe(true);
    expect(row(479).every(v => v === 0 || v === 0xffff)).toBe(true);
    const lit = (y: number) => row(y).flatMap((v, x) => (v === 0xffff ? [x] : []));
    expect(lit(420)).toEqual(Array.from({ length: 8 }, (_, i) => 316 + i)); // «AA»: ширина 8 → 320 − 4
    expect(lit(430)).toEqual(Array.from({ length: 18 }, (_, i) => 311 + i)); // «BBB» на следующей строке (пустая пропущена)
  });
  it('без текста — только чёрная полоса; со сдвигом экрана ролика в кадре', () => {
    const f = createFrame(800, 600);
    f.px.fill(0x1234);
    paintSubtitle(f, font, null, 80, 60);
    expect(f.px[(480 + 1) * 800 + 80]).toBe(0);
    expect(f.px[(480 - 1) * 800 + 80]).toBe(0x1234);
    putTextCentered(f, font, 'A', 400, 10, { x: 0, y: 0, w: 800, h: 600 }, 0);
    expect(f.px[10 * 800 + 398]).toBe(0xffff);
  });
});
