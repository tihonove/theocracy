// init.dat (data/campaign/init.dat, data/scenario/scnN/init.dat): начальное состояние кампании/сценария.
// Это СОХРАНЕНИЕ ИГРЫ того же формата, что save/saveNN.tsg (📖 по коду, ✅ сравнение заголовков с сохранением эталона):
//
//   0x00  64 байта  title — имя сохранения (у .tsg — дата «1419/07/08\0…»; у init.dat — мусор памяти редактора: указатели 0x08……)
//   0x40  8 байт    "theosg42" — сигнатура сохранения
//   0x48  …         stateStream — поток состояния мира (Realm::Load: «Other Data, Provinces, Units, Roads, Crosses,
//                   Missons, Spain Units»; поля читаются по одному, ошибки «LOAD ERROR (FLOAD_FIELD)», «FLOAD_REG_OBJPTR»)
//
// Родной код (theocracy.real, символов нет):
//   загрузка сохранения   0x81a07f0 — «Loading Game», cFile::OpenR, Read 0x48 байт, проверка «theosg42» («LoadGame(): header
//                         check failed»), затем загрузчики подсистем (0x817b130, 0x814b730, 0x80bb390, 0x817b610 …), «Loading OK»
//   запись                0x81a0a10 — «Saving Game», cFile::OpenW, Write 0x48, затем Save подсистем (0x817b830)
//   init.dat из консоли   0x81f3886 — команда «save» в режиме редактора: sprintf(«%s/init.dat») → 0x81a0a10
//   путь кампании          0x817ad60 — каталог кампании/сценария + «/init.dat»
//
// ❓ stateStream здесь НЕ разобран: это полный формат сохранения (сериализация всех объектов мира) — отдельная задача порта
// («формат сохранений», см. журнал этапа). Загрузчик учитывает его как один именованный блок; уровень 1 тут означает
// «заголовок разобран, сигнатура и границы сходятся», а не «каждое поле осмыслено».
// Уровень 2: сравнивать нечего, пока поток не разобран; можно сверить, что игра принимает заголовок (сигнатура) — ✅ эталон
// грузит data/campaign/init.dat при старте Prophecy (prophecy-files.txt).

import { ByteReader, parseStrict } from '../reader.ts';

export const SAVE_MAGIC = 'theosg42';

export interface SaveState {
  title: Uint8Array;        // 64 байта как есть
  titleText: string;        // до первого \0 (у init.dat — мусор)
  stateStream: Uint8Array;  // ❓ не разобран — формат сохранения
}

export function readSaveState(r: ByteReader): SaveState {
  const title = r.take(64);
  r.expectMagic(SAVE_MAGIC);
  const stateStream = r.take(r.remaining);
  let titleText = '';
  for (const c of title) { if (!c) break; titleText += String.fromCharCode(c); }
  return { title, titleText, stateStream };
}

export function parseSaveState(bytes: Uint8Array): SaveState { return parseStrict(bytes, readSaveState, 'init.dat'); }
