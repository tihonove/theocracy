// Только node: файлы игры с диска (тесты, скрипты). Список строится при создании (рекурсивный обход каталога).

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { GameFileMissing, normPath, type GameFiles } from '../files.ts';
import { requireGameDir } from './gamedir.ts';

function walk(dir: string, root: string, out: string[]): void {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, e.name);
    if (e.isDirectory()) walk(abs, root, out);
    else if (e.isFile()) out.push(relative(root, abs).split(sep).join('/'));
  }
}

/** Каталог игры с диска; по умолчанию — каталог эталона (THEO_GAME_DIR / THEO_CHROOT, см. gamedir.ts). */
export function diskFiles(dir: string = requireGameDir()): GameFiles {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error(`Нет каталога игры ${dir}`);
  const paths: string[] = [];
  walk(dir, dir, paths);
  paths.sort();
  const set = new Set(paths);
  const origin = `диск ${dir}`;
  return {
    origin,
    list: () => paths,
    has: p => set.has(normPath(p)),
    async read(p) {
      const path = normPath(p);
      if (!set.has(path)) throw new GameFileMissing(path, origin);
      const b = readFileSync(join(dir, path));
      return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
    },
  };
}
