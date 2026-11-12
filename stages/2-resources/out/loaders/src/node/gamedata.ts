// Только для node (тесты, скрипты): где лежат данные игры. В браузерный код не импортировать.
//
//   THEO_CHROOT    — корень chroot эталона (по умолчанию ~/workspace/theocracy/work/0-oracle/chroot)
//   THEO_GAME_DIR  — каталог игры (по умолчанию <chroot>/usr/games/theocracy_base, в нём data/)
//   THEO_CD_DIR    — содержимое CD (по умолчанию <chroot>/mnt/cdrom, в нём Addon/data)
// Данные — выход этапа 0 (`stages/0-oracle/out/extract`, затем `out/setup`). Только читать.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export const chrootDir = (): string =>
  process.env.THEO_CHROOT ?? join(homedir(), 'workspace/theocracy/work/0-oracle/chroot');
export const gameDir = (): string => process.env.THEO_GAME_DIR ?? join(chrootDir(), 'usr/games/theocracy_base');
export const cdDir = (): string => process.env.THEO_CD_DIR ?? join(chrootDir(), 'mnt/cdrom');

/** Список файлов Prophecy — выход этапа 0. */
export const prophecyFilesPath = (): string => resolve(here, '../../../../../0-oracle/out/prophecy-files.txt');

const HOWTO = 'Данные игры — выход этапа 0: stages/0-oracle/out/extract и out/setup (или задайте THEO_GAME_DIR / THEO_CHROOT).';

/** Проверить, что каталог игры на месте; иначе — понятная ошибка (тесты не пропускаются молча). */
export function requireGameDir(): string {
  const d = gameDir();
  if (!existsSync(join(d, 'data')) || !statSync(join(d, 'data')).isDirectory())
    throw new Error(`Нет данных игры: не найден каталог ${join(d, 'data')}. ${HOWTO}`);
  return d;
}

/** Абсолютный путь файла из prophecy-files.txt: относительный — от каталога игры, абсолютный — от корня chroot. */
export function resolveGamePath(p: string): string {
  return isAbsolute(p) ? join(chrootDir(), p) : join(gameDir(), p);
}

/** Прочитать файл игры (путь как в prophecy-files.txt); нет файла — понятная ошибка. */
export function readGameFile(p: string): Uint8Array {
  const abs = resolveGamePath(p);
  if (!existsSync(abs)) throw new Error(`Нет файла игры ${abs}. ${HOWTO}`);
  const b = readFileSync(abs);
  return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
}

/** Записи prophecy-files.txt (пути как есть). */
export function prophecyFiles(): string[] {
  const p = prophecyFilesPath();
  if (!existsSync(p)) throw new Error(`Нет ${p} (выход этапа 0).`);
  return readFileSync(p, 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
}
