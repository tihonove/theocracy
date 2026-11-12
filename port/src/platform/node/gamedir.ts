// Только node (тесты, скрипты, дев-сервер): где лежат файлы игры и манифест. В браузерный код не импортировать.
//   THEO_GAME_DIR — каталог игры (в нём data/); по умолчанию <THEO_CHROOT>/usr/games/theocracy_base
//   THEO_CHROOT   — корень chroot эталона; по умолчанию ~/workspace/theocracy/work/0-oracle/chroot
//   THEO_MANIFEST — манифест sha256 (формат sha256sum); по умолчанию stages/0-oracle/out/manifest-install.sha256
// Те же переменные, что у загрузчиков этапа 2 (loaders/src/node/gamedata.ts).

import { existsSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
/** Корень репозитория (port/src/platform/node → ../../../..). */
export const repoRoot = resolve(here, '../../../..');

export const chrootDir = (): string => process.env.THEO_CHROOT ?? join(homedir(), 'workspace/theocracy/work/0-oracle/chroot');
export const gameDir = (): string => process.env.THEO_GAME_DIR ?? join(chrootDir(), 'usr/games/theocracy_base');
export const manifestPath = (): string => process.env.THEO_MANIFEST ?? join(repoRoot, 'stages/0-oracle/out/manifest-install.sha256');

const HOWTO = 'Файлы игры — выход этапа 0 (stages/0-oracle/out/extract, out/setup) или задайте THEO_GAME_DIR / THEO_CHROOT.';

/** Каталог игры на месте — иначе понятная ошибка (тесты не пропускаются молча). */
export function requireGameDir(): string {
  const d = gameDir();
  if (!existsSync(join(d, 'data')) || !statSync(join(d, 'data')).isDirectory())
    throw new Error(`Нет файлов игры: не найден каталог ${join(d, 'data')}. ${HOWTO}`);
  return d;
}
