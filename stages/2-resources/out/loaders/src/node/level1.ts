// Уровень 1 по файлам Prophecy: каждый файл через реестр, итог — учтён ли каждый байт. Только node.

import { existsSync } from 'node:fs';
import { measure } from '../reader.ts';
import { lookup, nonResourceReason } from '../registry.ts';
import { prophecyFiles, readGameFile, resolveGamePath } from './gamedata.ts';

export type Level1Status = 'ok' | 'error' | 'uncovered' | 'no-loader' | 'not-needed' | 'missing';

export interface Level1Row {
  path: string;
  format: string;          // имя формата из реестра или '—'
  status: Level1Status;
  size: number;
  uncovered: number;       // неучтённые байты (только для разобранных)
  overlapped: number;
  message: string;         // ошибка, причина «не нужен» и т. п.
}

/** Пути из prophecy-files.txt, которые — ресурсы игры (не системные файлы, не сохранения и пр.). */
export function prophecyResources(): string[] {
  return prophecyFiles().filter(p => nonResourceReason(p) === null);
}

export function level1Row(path: string): Level1Row {
  const e = lookup(path);
  const row: Level1Row = { path, format: e?.format ?? '—', status: 'no-loader', size: 0, uncovered: 0, overlapped: 0, message: '' };
  if (!existsSync(resolveGamePath(path))) return { ...row, status: 'missing', message: 'файла нет на диске' };
  const bytes = readGameFile(path);
  row.size = bytes.length;
  if (!e) return { ...row, message: 'нет загрузчика' };
  if (e.kind === 'not-needed') return { ...row, status: 'not-needed', message: e.reason };
  try {
    const { coverage } = measure(bytes, e.read);
    row.uncovered = coverage.uncovered;
    row.overlapped = coverage.overlapped;
    row.status = coverage.uncovered ? 'uncovered' : 'ok';
    if (coverage.uncovered)
      row.message = 'не учтено: ' + coverage.gaps.slice(0, 3).map(g => `0x${g.start.toString(16)}..0x${g.end.toString(16)}`).join(', ');
  } catch (err) {
    row.status = 'error';
    row.message = err instanceof Error ? err.message : String(err);
  }
  return row;
}

export function level1All(paths = prophecyResources()): Level1Row[] {
  return paths.map(level1Row);
}
