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
import { lineError, readRsa4096, readTextFile, textLines, type TextFile, type TextLine } from './rsa4096.ts';

export interface TextDoc extends TextFile { lines: TextLine[] }
export interface PathList extends TextFile { paths: string[] }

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
/** Список путей к файлам (по строке). */
export function readPathList(r: ByteReader): PathList {
  const t = readRsa4096(r);
  const paths: string[] = [];
  for (const l of textLines(t.data)) {
    if (!l.text.trim()) continue;
    if (!PATH.test(l.text.trim())) throw lineError(l, 'ожидался путь data/…');
    paths.push(l.text.trim());
  }
  return { ...t, paths };
}
export function parsePathList(bytes: Uint8Array): PathList { return parseStrict(bytes, readPathList, 'список путей'); }
