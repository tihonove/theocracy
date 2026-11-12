// init.dat (data/campaign/init.dat, data/scenario/scnN/init.dat): начальное состояние кампании/сценария.
// Это СОХРАНЕНИЕ ИГРЫ того же формата, что save/saveNN.tsg (📖 по коду, ✅ тот же разбор проходит на сохранениях эталона):
//
//   0x00  64 байта  title — имя сохранения (у .tsg — дата «1419/07/08\0…»; у init.dat — мусор памяти редактора)
//   0x40  8 байт    "theosg42" — сигнатура сохранения
//   0x48  …         поток состояния мира — последовательные Read() объектов (без выравнивания и без длин секций);
//                   разбор — src/formats/savestate/ (game.ts — верхний уровень, objects.ts — зарегистрированные объекты,
//                   man.ts — люди, building.ts — постройки). Границы всех секций выводятся из счётчиков в данных.
//
// Родной код (theocracy.real, символов нет):
//   загрузка сохранения   0x81a07f0 — «Loading Game», Read 0x48, проверка «theosg42», cGameInfo(stream) 0x817b610
//   запись                0x81a0a10 — «Saving Game», Write 0x48, cGameInfo::Save 0x817b830
//   init.dat из консоли   0x81f3886 — команда «save» в режиме редактора: sprintf(«%s/init.dat») → 0x81a0a10
//   путь кампании          0x817ad60 — каталог кампании/сценария + «/init.dat»
// Подробно (дерево секций, адреса, доли разобранного) — formats.md, раздел init.dat.

import { ByteReader, FormatError, parseStrict } from '../reader.ts';
import { SaveReader, type ByteStats, type Section } from './savestate/sreader.ts';
import { readGameState, type GameState } from './savestate/game.ts';

export const SAVE_MAGIC = 'theosg42';

export interface SaveState {
  title: Uint8Array;        // 64 байта как есть
  titleText: string;        // до первого \0 (у init.dat — мусор)
  game: GameState;          // разобранный поток
  sections: Section[];      // дерево секций потока (смещения — от начала файла)
  stats: ByteStats;         // учёт байтов потока: известно / структура без смысла / непрозрачно
}

export function readSaveState(r: ByteReader): SaveState {
  const title = r.take(64);
  r.expectMagic(SAVE_MAGIC);
  const s = new SaveReader(r);
  const game = readGameState(s);
  r.expectEnd();
  let titleText = '';
  for (const c of title) { if (!c) break; titleText += String.fromCharCode(c); }
  const sections: Section[] = [{ name: 'header', offset: 0, length: 0x48, fn: '0x81a07f0' }, ...s.root];
  // секции верхнего уровня идут встык и покрывают файл целиком
  let at = 0;
  for (const x of sections) {
    if (x.offset !== at) throw new FormatError(`savestate: секция ${x.name} с 0x${x.offset.toString(16)}, ожидалось 0x${at.toString(16)}`, x.offset);
    at += x.length;
  }
  if (at !== r.length) throw new FormatError(`savestate: сумма секций ${at} ≠ длина файла ${r.length}`);
  return { title, titleText, game, sections, stats: s.stats };
}

export function parseSaveState(bytes: Uint8Array): SaveState { return parseStrict(bytes, readSaveState, 'init.dat'); }
