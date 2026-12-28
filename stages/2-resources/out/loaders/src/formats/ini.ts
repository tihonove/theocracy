// INI движка MVOS: data/selap.txt (RSA4096, игровые константы) и mvos.cfg (открытый текст, настройки движка).
// Разбор повторяет cEnvSystem::ProcIniFile (libmvos.so.0.9, 📖):
//   ProcIniFile__10cEnvSystemPCcUl                      0x52dd0 — цикл по буферу: '\r' '\n' ' ' → пропуск (Step),
//                                                                 '[' → ReadGroupName, иначе AddVariable
//   ReadGroupName__12cProcIniFile                       0x96c10 — имя до ']' → cEnvSystem::CreateClass
//   AddVariable__12cProcIniFile                         0x96af0 — имя до '=' (встретил '\n'/'\r' раньше → «Broken line»),
//                                                                 значение до '\n'/'\r' КАК ЕСТЬ (хвостовые пробелы/табы остаются)
//   переменные до первой группы попадают в класс с пустым именем (CreateClass(""), 0x52df7).
// Кто читает: selap.txt — theocracy.real 0x80b3ee4: cTextFile::Read(buf, 100000) → ProcIniFile(buf, len);
//             mvos.cfg  — libmvos 0x94620…: cFile::OpenR + GetLength + Read → ProcIniFile(0, buf, len)
//             (пробует «mvos.cfg», затем «/etc/mvos.cfg»).
// Уровень 2: сравнивать группы/переменные с деревом cEnvSystem (EnvSystem, cEnvClass/cEnvVar: имя → строка значения).
// Особенность движка (📖): если буфер кончается без перевода строки, последний символ значения теряется
// (цикл останавливается при остатке 1). У всех файлов игры перевод строки в конце есть; иначе — флаг lastCharLost.

import { ByteReader, FormatError, parseStrict } from '../reader.ts';
import { latin1, readTextFile, type TextFile } from './rsa4096.ts';

export interface IniVar { name: string; value: string; offset: number }
export interface IniGroup { name: string; offset: number; vars: IniVar[] }
export interface Ini extends TextFile {
  groups: IniGroup[];       // [0] — безымянная группа (переменные до первого «[...]»), может быть пустой
  lastCharLost: boolean;
}

/** Разбор буфера ровно как ProcIniFile; бросает на «Broken line» и на незакрытой «[». */
export function parseIniText(data: Uint8Array): Omit<Ini, keyof TextFile> {
  const s = latin1(data);
  const groups: IniGroup[] = [{ name: '', offset: 0, vars: [] }];
  let i = 0, lastCharLost = false;
  while (i < s.length) {
    const c = s[i];
    if (c === '\r' || c === '\n' || c === ' ') { i++; continue; }
    if (c === '[') {
      const e = s.indexOf(']', i);
      const nl = s.slice(i, e < 0 ? s.length : e).search(/[\r\n]/);
      if (e < 0 || nl >= 0) throw new FormatError('unclosed group name “[”', i);
      groups.push({ name: s.slice(i + 1, e), offset: i, vars: [] });
      i = e + 1;
      continue;
    }
    const start = i;
    while (i < s.length && s[i] !== '=') {
      if (s[i] === '\n' || s[i] === '\r') throw new FormatError(`line without “=” (ProcIniFile: Broken line): ${JSON.stringify(s.slice(start, i))}`, start);
      i++;
    }
    if (i >= s.length) throw new FormatError('line without “=” at the end of the file', start);
    const name = s.slice(start, i);
    i++; // '='
    const vs = i;
    while (i < s.length && s[i] !== '\n' && s[i] !== '\r') i++;
    let value = s.slice(vs, i);
    if (i >= s.length && value.length) { lastCharLost = true; value = value.slice(0, -1); }
    if (i < s.length) i++; // один перевод строки съедает AddVariable
    groups[groups.length - 1].vars.push({ name, value, offset: start });
  }
  return { groups, lastCharLost };
}

export function readIni(r: ByteReader): Ini {
  const t = readTextFile(r);
  return { ...t, ...parseIniText(t.data) };
}
export function parseIni(bytes: Uint8Array): Ini { return parseStrict(bytes, readIni, 'ini'); }

/** Значение по группе и имени (как cEnvSystem: строка как есть). */
export function iniGet(ini: Ini, group: string, name: string): string | undefined {
  return ini.groups.find(g => g.name === group)?.vars.find(v => v.name === name)?.value;
}
