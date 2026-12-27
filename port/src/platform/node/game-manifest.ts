// Только node (плагин Vite, тесты): манифест сборки «принеси свои» — game-manifest.json.
// Источник — выходы этапов (пути + sha256, без самих файлов):
//   все файлы data/ из манифеста установки этапа 0 (manifest-install.sha256) — порт читает только data/;
//   «обязательные» = файлы, которые Prophecy открывает (этап 0, prophecy-files.txt; снят без сценария panels)
//   + файлы data/, найденные этапом 3 сверх этого списка (c-files.tsv, «в_принятом_списке»=нет, Д-15).
// Переопределить: THEO_PROPHECY_FILES, THEO_EXTRA_FILES (пути к спискам).

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseManifest } from '../files.ts';
import { PORT_REQUIRED } from '../required.gen.ts';
import type { GameManifestJson } from '../upload.ts';
import { manifestPath, repoRoot } from './gamedir.ts';

export const prophecyFilesPath = (): string => process.env.THEO_PROPHECY_FILES ?? join(repoRoot, 'stages/0-oracle/out/prophecy-files.txt');
export const extraFilesPath = (): string => process.env.THEO_EXTRA_FILES ?? join(repoRoot, 'stages/3-cross-check/out/parts/c-files.tsv');

const need = (p: string): string => {
  if (!existsSync(p)) throw new Error(`Нет ${p} — нужен для манифеста сборки «принеси свои»`);
  return readFileSync(p, 'utf8');
};

/** Все обязательные файлы: флаги манифеста + то, без чего не идёт порт (этап 106, required.gen.ts) — как у parseGameManifest. */
export const requiredPaths = (): Set<string> => new Set([...flaggedPaths(), ...PORT_REQUIRED]);

/** Флаг «обязательный» манифеста: пути data/, которые Prophecy открывает на чтение (этап 0 + Д-15 этапа 3). */
export function flaggedPaths(): Set<string> {
  const req = new Set<string>();
  for (const l of need(prophecyFilesPath()).split('\n')) if (l.startsWith('data/')) req.add(l.trim());
  const rows = need(extraFilesPath()).split('\n');
  const head = rows[0].split('\t');
  const col = (n: string) => { const i = head.indexOf(n); if (i < 0) throw new Error(`c-files.tsv: нет колонки ${n}`); return i; };
  const cPath = col('путь'), cOpen = col('открыт'), cIn = col('в_принятом_списке');
  for (const r of rows.slice(1)) {
    const f = r.split('\t');
    if (f[cPath]?.startsWith('data/') && f[cIn] === 'нет' && f[cOpen] === 'чтение') req.add(f[cPath]);
  }
  return req;
}

export function buildGameManifest(): GameManifestJson {
  const req = flaggedPaths(); // не requiredPaths: текст манифеста — версия хранилища игрока (required.gen.ts)
  const files = parseManifest(need(manifestPath())).filter(e => e.path.startsWith('data/'))
    .map(e => [e.path, e.sha256, req.has(e.path) ? 1 : 0] as [string, string, 0 | 1]);
  files.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return {
    format: 1,
    source: 'stages/0-oracle/out/manifest-install.sha256 (data/); обязательные: prophecy-files.txt + c-files.tsv (Д-15)',
    files,
  };
}
