// Файлы `data/anim/Green` и `data/8/anim/Green` (без расширения): 5 байт ASCII "Green", без перевода строки.
// Игра их не открывает (нет в prophecy-files.txt; в бинарниках нет пути ".../anim/Green" ❓) — похоже на остаток
// инструмента (имя набора/цвета анимаций ❓). Загрузчик просто проверяет и возвращает текст.

import { ByteReader, FormatError, parseStrict } from '../reader.ts';

export interface Green { text: string }

export function readGreen(r: ByteReader): Green {
  const text = r.str(r.length, false);
  if (!/^[\x20-\x7e]*$/.test(text)) throw new FormatError('Green: не печатный ASCII');
  return { text };
}

export function parseGreen(bytes: Uint8Array): Green {
  return parseStrict(bytes, readGreen, 'Green');
}
