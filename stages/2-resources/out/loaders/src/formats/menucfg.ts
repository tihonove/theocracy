// data/menu/menu.cfg: положения кнопок главного меню. Контейнер RSA4096. Строка: «имя x y» (разделитель — пробелы).
//
// Родной загрузчик (theocracy.real, 📖): построение меню у 0x812ee44 (printf «Inint menu buttons begin ...») вызывает
// для каждой кнопки (single, multi, load, intro, demo, tutorial, scenario, credits, help, exit) поиск 0x812e750:
//   cTextFile::OpenR, CountLines, ReadLine; strtok(line, " ") == имя → strtol(strtok(NULL," ")) = x, затем y;
//   нет чисел → printf «MenuConfig: Title[%s] missing position (X Y)/(Y)».
// Уровень 2: сравнить (x, y) кнопок (cVOAButton, прямоугольник) с записями.

import { ByteReader, parseStrict } from '../reader.ts';
import { INT, lineError, readRsa4096, textLines, type TextFile } from './rsa4096.ts';

export interface MenuButton { name: string; x: number; y: number; line: number }
export interface MenuCfg extends TextFile { buttons: MenuButton[] }

const ROW = new RegExp(`^ *(\\S+) +(${INT}) +(${INT}) *$`);

export function parseMenuCfgText(data: Uint8Array): MenuButton[] {
  const out: MenuButton[] = [];
  for (const l of textLines(data)) {
    if (!l.text.trim()) continue;
    const m = ROW.exec(l.text);
    if (!m) throw lineError(l, 'ожидалось «имя x y»');
    out.push({ name: m[1], x: Number(m[2]), y: Number(m[3]), line: l.n });
  }
  return out;
}

export function readMenuCfg(r: ByteReader): MenuCfg {
  const t = readRsa4096(r);
  return { ...t, buttons: parseMenuCfgText(t.data) };
}
export function parseMenuCfg(bytes: Uint8Array): MenuCfg { return parseStrict(bytes, readMenuCfg, 'menu.cfg'); }
