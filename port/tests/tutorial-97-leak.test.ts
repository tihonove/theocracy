// Этап 97, критерий 6: расшифрованных текстов (описания уроков, субтитры) и картинок туториала в репозитории нет (сборка —
// tests/build.test.ts той же проверкой; ролики уроков — по sha256 манифеста там же).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { HAS_TUTORIAL } from './lib/tutorial97.ts';
import { tutorialLeaks, tutorialMarks } from './lib/tutorial97-leak.ts';

describe.skipIf(!HAS_TUTORIAL)('тексты и картинки туториала — только у пользователя', () => {
  it('проверка ловит строку субтитров или описания и файл картинки', async () => {
    const { lines, shas } = tutorialMarks(), dir = mkdtempSync(join(tmpdir(), 'tut97-'));
    expect(lines.length).toBeGreaterThan(50); expect(shas.size).toBeGreaterThan(90); // число: строк и файлов-признаков
    try {
      const a = join(dir, 'a.js'), b = join(dir, 'b.js');
      writeFileSync(a, `x="${lines[3]!}"`, 'latin1'); writeFileSync(b, 'x="Tutorials"');
      expect(await tutorialLeaks([a, b])).toHaveLength(1);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('файлы git и ещё не добавленные', async () => {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: repoRoot, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean)
      .map(f => join(repoRoot, f)).filter(f => existsSync(f));
    expect(files.length).toBeGreaterThan(1000); // число: файлов в репозитории
    expect(await tutorialLeaks(files)).toEqual([]);
  }, 120_000);
});
