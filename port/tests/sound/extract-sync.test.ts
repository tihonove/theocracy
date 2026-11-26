// Производные документы этапа 21 в git = пересборка генератором: `stages/21-sound/src/extract.ts` пишет
// out/sound-table.json и out/sounds.md (столбец «в записи» знает все out/records/*.sound.log). Новая запись эталона без
// пересборки — тест красный: `node stages/21-sound/src/extract.ts` из корня репозитория и закоммитить оба файла.
// Входы генератора — общие жирные файлы основного каталога (disc2/linux/theocracy.real, work/4-balance; THEO_ROOT), как у
// остальных тестов, читающих work/; нет их — тест падает с ошибкой генератора, а не пропускается.
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { STAGE21 } from './lib.ts';

describe('out/sound-table.json и out/sounds.md = пересборка extract.ts', () => {
  it('генератор в отдельный каталог даёт ровно файлы в git', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sound-extract-'));
    try {
      const r = spawnSync(process.execPath, [join(STAGE21, 'src/extract.ts')], { env: { ...process.env, SOUND_OUT_DIR: dir }, encoding: 'utf8' });
      expect(r.status, r.stderr).toBe(0);
      for (const f of ['sound-table.json', 'sounds.md']) {
        expect(readFileSync(join(dir, f), 'utf8') === readFileSync(join(STAGE21, 'out', f), 'utf8'), `${f} отстал — node stages/21-sound/src/extract.ts`).toBe(true);
      }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }, 60_000); // число: таймаут генератора (≈3 с, objdump этапа 4)
});
