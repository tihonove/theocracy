// data/rd/rd.txt: подписи «rolling demo» (демо-ролик в меню). Контейнер RSA4096.
// Строка: «start=N end=N x=N y=N width=N height=N "текст"»; в тексте «\n» (два символа) — перевод строки.
//
// Родной загрузчик (theocracy.real, 📖 частично): у 0x80637a8 — cTextFile::OpenR, CountLines, ReadLine; разбор strtok
// по пробелам и «=», ключи start/end/x/y/width/height (strtol), неизвестный ключ → Fatal «Unknown parameter in config file line %d!».
// Как именно выделяется текст в кавычках — ❓ (не дизассемблировано до конца); здесь: от первой «"» до последней «"» строки.
// Уровень 2: сравнить массив подписей (кадры start/end, прямоугольник, текст) со структурой, которую строит этот код.

import { ByteReader, parseStrict } from '../reader.ts';
import { INT, lineError, readRsa4096, textLines, type TextFile } from './rsa4096.ts';

export interface RollCaption { start: number; end: number; x: number; y: number; width: number; height: number; text: string; raw: string; line: number }
export interface RollDemo extends TextFile { captions: RollCaption[] }

const KEYS = ['start', 'end', 'x', 'y', 'width', 'height'] as const;
const ROW = new RegExp(`^\\s*${KEYS.map(k => `${k}=(${INT})`).join('\\s+')}\\s+"(.*)"\\s*$`);

export function parseRollDemoText(data: Uint8Array): RollCaption[] {
  const out: RollCaption[] = [];
  for (const l of textLines(data)) {
    if (!l.text.trim()) continue;
    const m = ROW.exec(l.text);
    if (!m) throw lineError(l, 'ожидалось «start= end= x= y= width= height= "текст"»');
    const n = m.slice(1, 7).map(Number);
    out.push({ start: n[0], end: n[1], x: n[2], y: n[3], width: n[4], height: n[5], raw: m[7], text: m[7].replace(/\\n/g, '\n'), line: l.n });
  }
  return out;
}

export function readRollDemo(r: ByteReader): RollDemo {
  const t = readRsa4096(r);
  return { ...t, captions: parseRollDemoText(t.data) };
}
export function parseRollDemo(bytes: Uint8Array): RollDemo { return parseStrict(bytes, readRollDemo, 'rd.txt'); }
