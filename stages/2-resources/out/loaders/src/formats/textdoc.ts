// Свободный текст в контейнере RSA4096 (или открытый): тексты миссий (mission/text, в Prophecy — misi000s.txt),
// справка (help/texts, help/config), сценарии и обучение (scenario/*, tutorial/*), описания сетевых карт (.drn),
// списки файлов справки (locale/help/<язык>/tutorialN.txt). Разбор — строки как у cTextFile::ReadLine.
//
// Родные загрузчики (theocracy.real, 📖 по строкам):
//   • locale/help/<язык>/tutorialN.txt — формат «%s/tutorial%d.txt» (0x8340878): список путей к страницам справки, по строке;
//   • mission/text — путь берётся из базы строк .sdb (записи с флагом «имя файла», напр. mission02_text_e0) и
//     читается cTextFile в текстовое окно (❓ конкретная функция не найдена);
//   • help/config/*.cfg — команды вёрстки справки («space N», «btext файл [center]», «bitmap файл N», «text файл»),
//     читает справочная система (строки data/help/config/ в theocracy.real), не для Prophecy.
// Уровень 2: сравнивать `data` (весь расшифрованный буфер) с cTextFile::Read — этого достаточно, разбор строк тривиален.

import { ByteReader, parseStrict } from '../reader.ts';
import { gameLines, lineError, readRsa4096, readTextFile, textLines, type TextFile, type TextLine } from './rsa4096.ts';

export interface TextDoc extends TextFile { lines: TextLine[] }
export interface PathList extends TextFile {
  paths: string[];   // пути, которые читает игра
  unread: string[];  // строки файла, которые игра не читает (последняя строка без '\n' — см. gameLines) ✅ уровень 2
}

export function readTextDoc(r: ByteReader): TextDoc {
  const t = readTextFile(r);
  return { ...t, lines: textLines(t.data) };
}
/** То же, но открытый текст — ошибка (для .txt/.drn в data/: все зашифрованы). */
export function readRsaTextDoc(r: ByteReader): TextDoc {
  const t = readRsa4096(r);
  return { ...t, lines: textLines(t.data) };
}
export function parseTextDoc(bytes: Uint8Array): TextDoc { return parseStrict(bytes, readTextDoc, 'текст'); }

const PATH = /^data\/[A-Za-z0-9_./-]+$/;
/**
 * Список путей к файлам (по строке). Игра читает его «CountLines + ReadLine» (✅ уровень 2, живой прогон Prophecy):
 * последняя строка без '\n' не читается — у tutorial1.txt так теряется help17.txt (в `unread`).
 */
export function readPathList(r: ByteReader): PathList {
  const t = readRsa4096(r);
  const all = textLines(t.data);
  const read = gameLines(t.data).length;
  const paths: string[] = [], unread: string[] = [];
  for (const [i, l] of all.entries()) {
    if (!l.text.trim()) continue;
    if (!PATH.test(l.text.trim())) throw lineError(l, 'ожидался путь data/…');
    (i < read ? paths : unread).push(l.text.trim());
  }
  return { ...t, paths, unread };
}
export function parsePathList(bytes: Uint8Array): PathList { return parseStrict(bytes, readPathList, 'список путей'); }
