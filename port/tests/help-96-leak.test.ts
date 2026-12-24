// Этап 96, критерий 1: расшифрованных текстов и картинок справки в репозитории нет (сборка — tests/build.test.ts той же проверкой).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { HAS_HELP } from './lib/help96.ts';
import { helpLeaks, helpMarks } from './lib/help96-leak.ts';

describe.skipIf(!HAS_HELP)('тексты и картинки справки — только у пользователя', () => {
  it('проверка ловит строку справки и файл картинки', async () => {
    const { lines, shas } = helpMarks(), dir = mkdtempSync(join(tmpdir(), 'help96-'));
    expect(lines.length).toBeGreaterThan(200); expect(shas.size).toBeGreaterThan(300);
    try {
      const a = join(dir, 'a.js'), b = join(dir, 'b.js');
      writeFileSync(a, `x="${Buffer.from(lines[7]!, 'latin1').toString('latin1')}"`, 'latin1'); writeFileSync(b, 'x="Hotkeys"');
      expect(await helpLeaks([a, b])).toHaveLength(1);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('файлы git и ещё не добавленные', async () => {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: repoRoot, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean)
      .map(f => join(repoRoot, f)).filter(f => existsSync(f));
    expect(files.length).toBeGreaterThan(1000);
    expect(await helpLeaks(files)).toEqual([]);
  }, 120_000);
});
