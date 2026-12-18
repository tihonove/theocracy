// Данные для тестов: файлы игры (каталог эталона) и сохранения из work/ (общие, только читать).
//   THEO_WORK — каталог work/ основного репозитория; по умолчанию ~/workspace/theocracy/work.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { requireGameDir } from '../../src/platform/node/gamedir.ts';

export const workDir = (): string => process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work');

const bytes = (p: string) => { const b = readFileSync(p); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength); };

/** Файл игры по пути от каталога игры; нет — понятная ошибка. */
export function gameFile(rel: string): Uint8Array {
  const p = join(requireGameDir(), rel);
  if (!existsSync(p)) throw new Error(`Нет файла игры ${p}`);
  return bytes(p);
}

/** Файл из work/; нет — понятная ошибка (тест не пропускается молча). */
export function workFile(rel: string): Uint8Array {
  const p = join(workDir(), rel);
  if (!existsSync(p)) throw new Error(`Нет ${p} (общий work/ основного каталога; THEO_WORK)`);
  return bytes(p);
}

/** Сохранение эталона из out/saves этапа 0. */
export const ORACLE_SAVE = '0-oracle/saves/prophecy-1419-07-08/save00.tsg';
/** Сохранение с маной (этап 3, часть D; Д-38): 1000/1000/1000/1424/1000. */
export const MANA_SAVE = '3-cross-check/d/live1-s1.tsg';

// Все .tsg под work/ (бывший allTsg) — allWorkTsg в tests/lib/save-manifest.ts; в обычном прогоне — перечень (этап 74).
export const readAbs = bytes;
