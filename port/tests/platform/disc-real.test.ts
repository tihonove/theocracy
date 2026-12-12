// Этап 59: цепочка на НАСТОЯЩИХ образах (raw/images/THEOCRACY_DISC2.mdf+.mds и .iso; нет файлов — пропуск).
// Образ открывается как Blob файла (fs.openAsBlob) и читается срезами — как в браузере, целиком в память не грузится.
// Проверка: найдены все пути data/ из prophecy-files.txt, sha256 всех файлов установки = manifest-install.sha256
// (сколько совпало / нет — в отчёт), музыка (дорожки 2–8) — из того же .mdf. Замеры: время и пик RSS — в консоль
// (переносятся в stages/59-image-import/out/research.md).
// Каталог образов — THEO_IMAGES (по умолчанию ~/workspace/theocracy/raw/images).
import { describe, expect, it } from 'vitest';
import { existsSync, openAsBlob, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseManifest, sha256Hex } from '../../src/platform/files.ts';
import { importMusic, memoryMusicStore } from '../../src/platform/music-import.ts';
import { parseMusicManifest } from '../../src/platform/music.ts';
import { buildGameManifest, prophecyFilesPath } from '../../src/platform/node/game-manifest.ts';
import { manifestPath } from '../../src/platform/node/gamedir.ts';
import { expandSource, sourceEntriesFromFiles } from '../../src/platform/source.ts';
import { parseGameManifest } from '../../src/platform/upload.ts';

const dir = process.env.THEO_IMAGES ?? join(homedir(), 'workspace/theocracy/raw/images');
const MDF = join(dir, 'THEOCRACY_DISC2.mdf'), MDS = join(dir, 'THEOCRACY_DISC2.mds'), ISO = join(dir, 'THEOCRACY_DISC2.iso');
const MUSIC = join(import.meta.dirname, '../../../stages/22-music/out/music-manifest.json');

async function run(paths: string[]) {
  const m = await parseGameManifest(JSON.stringify(buildGameManifest()));
  const install = new Map(parseManifest(readFileSync(manifestPath(), 'utf8')).map(e => [e.path, e.sha256]));
  const required = readFileSync(prophecyFilesPath(), 'utf8').split('\n').map(s => s.trim()).filter(s => s.startsWith('data/'));
  const files = await Promise.all(paths.map(async p => ({ name: p.split('/').pop()!, blob: await openAsBlob(p) })));
  const rss0 = process.memoryUsage().rss;
  let peak = rss0;
  const t0 = performance.now();
  const r = await expandSource(sourceEntriesFromFiles(files), m);
  const tOpen = performance.now() - t0;
  expect(r.found).toBe(true);
  const sums = new Map<string, string>();
  let bytes = 0;
  for (const e of r.entries) {
    const b = await e.read();
    bytes += b.length;
    sums.set(e.path, await sha256Hex(b));
    peak = Math.max(peak, process.memoryUsage().rss);
  }
  const t = performance.now() - t0;
  let same = 0;
  const differ: string[] = [], missing: string[] = [];
  for (const [p, s] of install) { const got = sums.get(p); if (got === undefined) missing.push(p); else if (got === s) same++; else differ.push(p); }
  const extra = [...sums.keys()].filter(p => !install.has(p));
  const report = {
    образ: paths.map(p => p.split('/').pop()).join(' + '), цепочка: r.origin, файлов: r.entries.length, байт: bytes,
    'манифест установки': install.size, совпало: same, отличается: differ.length, нет: missing.length, лишних: extra.length,
    'разбор, мс': Math.round(tOpen), 'всего, мс': Math.round(t), 'RSS до, МБ': Math.round(rss0 / 2 ** 20), 'пик RSS, МБ': Math.round(peak / 2 ** 20),
  };
  console.log(JSON.stringify(report));
  expect({ differ, missing, extra }).toEqual({ differ: [], missing: [], extra: [] });
  expect(required.length).toBeGreaterThan(550);
  expect(required.filter(p => sums.get(p) !== install.get(p))).toEqual([]);
  return r;
}

describe('настоящие образы', () => {
  it.skipIf(!existsSync(MDF) || !existsSync(MDS))('THEOCRACY_DISC2.mdf + .mds → все файлы установки = manifest-install.sha256; музыка 2–8', async () => {
    const r = await run([MDF, MDS]);
    expect(r.chain.map(s => s.kind)).toEqual(['mdf+mds', 'iso9660', 'Wise']);
    expect(r.tracks.filter(t => t.audio).map(t => t.track)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    if (existsSync(MUSIC)) {
      const mm = await parseMusicManifest(readFileSync(MUSIC, 'utf8'));
      const rep = await importMusic(r.music, mm, memoryMusicStore());
      expect(rep.ok).toEqual([2, 3, 4, 5, 6, 7, 8]);
    }
  }, 600_000);

  it.skipIf(!existsSync(ISO))('THEOCRACY_DISC2.iso → то же, без музыки', async () => {
    const r = await run([ISO]);
    expect(r.chain.map(s => s.kind)).toEqual(['iso9660', 'Wise']);
    expect(r.music).toEqual([]);
  }, 600_000);
});
