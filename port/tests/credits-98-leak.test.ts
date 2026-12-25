// Этап 98, критерий 3: картинок титров (data/credits) в репозитории нет (сборка — tests/build.test.ts той же проверкой);
// в режиме «принеси свои файлы» титры берутся из файлов пользователя (порт читает data/credits/N.raw через шов файлов игры).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameDir, repoRoot } from '../src/platform/node/gamedir.ts';
import { CREDITS_FILES } from '../src/view/index.ts';
import { creditsLeaks, creditsMarks } from './lib/credits98-leak.ts';

const HAS = (() => { try { return CREDITS_FILES.every(f => existsSync(join(gameDir(), f))); } catch { return false; } })();

describe.skipIf(!HAS)('картинки титров — только у пользователя', () => {
  it('проверка ловит копию файла, кусок пикселей и тот же кусок в base64', () => {
    const { shas, chunks } = creditsMarks(), dir = mkdtempSync(join(tmpdir(), 'credits98-'));
    expect(shas.size).toBe(CREDITS_FILES.length);
    expect(chunks.size).toBeGreaterThan(CREDITS_FILES.length * 8); // число: кусков на картинку — с запасом
    try {
      const raw = new Uint8Array(readFileSync(join(gameDir(), CREDITS_FILES[4]!)));
      const mid = raw.subarray(raw.length >> 1, (raw.length >> 1) + 30_000); // число: треть картинки 800×600 по 1 байту — с запасом на кусок
      const a = join(dir, 'a.raw'), b = join(dir, 'b.js'), c = join(dir, 'c.json'), d = join(dir, 'd.js');
      writeFileSync(a, raw);
      writeFileSync(b, Buffer.concat([Buffer.from('x="'), Buffer.from(mid), Buffer.from('"')]));
      writeFileSync(c, JSON.stringify({ img: Buffer.from(mid.subarray(1)).toString('base64') }));
      writeFileSync(d, 'x="Credits"');
      expect(creditsLeaks([a, b, c, d]).map(s => s.slice(dir.length + 1, dir.length + 7))).toEqual(['a.raw:', 'b.js: ', 'c.json']);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('файлы git и ещё не добавленные', () => {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: repoRoot, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean)
      .map(f => join(repoRoot, f)).filter(f => existsSync(f));
    expect(files.length).toBeGreaterThan(1000);
    expect(creditsLeaks(files)).toEqual([]);
  }, 120_000);
});
