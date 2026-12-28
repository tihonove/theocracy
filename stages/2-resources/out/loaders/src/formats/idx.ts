// .idx (data/mananim/*.idx): индекс кадров анимации человечка к спрайту .spn. Контейнер RSA4096 (см. rsa4096.ts).
// Содержимое — строки «кадр событие [звук]», конец — строка, первое число которой -1 («-1 -1»).
//
// Родной загрузчик (theocracy.real, символов нет; 📖): функция 0x814ba70 (вызывается из таблиц анимаций
// человечков вида `f(anim, "data/mananim/X.spn", "data/mananim/X.idx")`, напр. 0x823e5f6):
//   1) cTextFile::OpenR; ReadLine(buf, 100) + sscanf("%d") до строки, где число == -1 → count строк до неё;
//      пустая строка (ReadLine вернул 0) раньше «-1» → Fatal("Nincs -1 : %s");
//   2) три массива int[count+1] (поля объекта +0xc, +0x10, +0x14): [0] = count, [1+i] = sscanf("%d %d %d") строки i;
//      третье поле по умолчанию 0 (переменная обнуляется перед sscanf), первые два — не обнуляются.
//   Строки после «-1» игра не читает.
// Уровень 2: сравнивать три массива объекта анимации (+0xc/+0x10/+0x14) с [count, ...frame], [count, ...event], [count, ...sound].
// Смысл полей: frame — номер кадра в .spn (📖 по использованию в таблицах — ❓ не проверено);
//   event ❓ 0/1/2: 1 — момент удара/выстрела (в *_hit/_shoot/_cast), 2 — в первой строке *_die; sound ❓ 0/1/2/8.

import { ByteReader, FormatError, parseStrict } from '../reader.ts';
import { INT, lineError, readRsa4096, textLines, type TextFile } from './rsa4096.ts';

export interface IdxFrame { frame: number; event: number; sound: number; fields: 2 | 3 }
export interface Idx extends TextFile {
  frames: IdxFrame[];   // строки до «-1»
  endLine: number;      // номер строки «-1 …»
  trailing: number;     // сколько строк после «-1» (все пустые; игра их не читает)
}

const ROW = new RegExp(`^\\s*(${INT})\\s+(${INT})(?:\\s+(${INT}))?\\s*$`);

export function parseIdxText(data: Uint8Array): Pick<Idx, 'frames' | 'endLine' | 'trailing'> {
  const lines = textLines(data);
  const frames: IdxFrame[] = [];
  for (const l of lines) {
    if (l.text.length >= 99) throw lineError(l, 'longer than the ReadLine buffer (100)');
    const m = ROW.exec(l.text);
    if (!m) throw lineError(l, l.text.trim() ? 'expected “frame event [sound]”' : 'empty line before “-1” (game: Fatal “Nincs -1”)');
    if (Number(m[1]) === -1) {
      const rest = lines.slice(l.n);
      for (const t of rest) if (t.text.trim()) throw lineError(t, 'only empty lines are expected after “-1”');
      return { frames, endLine: l.n, trailing: rest.length };
    }
    frames.push({ frame: Number(m[1]), event: Number(m[2]), sound: m[3] === undefined ? 0 : Number(m[3]), fields: m[3] === undefined ? 2 : 3 });
  }
  throw new FormatError('no “-1” line (game: Fatal “Nincs -1”)');
}

export function readIdx(r: ByteReader): Idx {
  const t = readRsa4096(r);
  return { ...t, ...parseIdxText(t.data) };
}

export function parseIdx(bytes: Uint8Array): Idx {
  return parseStrict(bytes, readIdx, '.idx');
}

/** Как в памяти игры: три массива int[count+1], [0] = count. */
export function idxNativeArrays(x: Idx): [Int32Array, Int32Array, Int32Array] {
  const mk = (f: (e: IdxFrame) => number) => Int32Array.from([x.frames.length, ...x.frames.map(f)]);
  return [mk(e => e.frame), mk(e => e.event), mk(e => e.sound)];
}
