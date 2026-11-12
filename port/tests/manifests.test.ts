// Манифесты жирного этапа 5 (stages/5-core/out/manifest-*.sha256; пересоздаёт `python3 -I stages/5-core/src/oracle.py manifest`):
// каждый файл на месте в work/ и с тем sha256; всё, что тесты берут из work/, — в манифестах.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { parseManifest } from '../src/platform/files.ts';
import { MANA_SAVE, ORACLE_SAVE, workFile } from './lib/data.ts';
import { oracleStates } from './lib/oracle.ts';

const manifest = (n: string) => parseManifest(readFileSync(join(repoRoot, 'stages/5-core/out', n), 'utf8'));
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

describe.each(['manifest-saves.sha256', 'manifest-inputs.sha256'])('%s', name => {
  const m = manifest(name);
  it('каждый файл в work/ на месте и с тем sha256 (иначе: пересоздать — stages/5-core/out/README.md)', () => {
    expect(m.length).toBeGreaterThan(0);
    const bad = m.filter(e => sha(workFile(e.path)) !== e.sha256).map(e => e.path);
    expect(bad).toEqual([]);
  });
});

describe('манифесты покрывают то, что читают тесты', () => {
  it('файлы каталога состояний (port/states/oracle/*.json) — в manifest-saves с тем же sha256', () => {
    const m = new Map(manifest('manifest-saves.sha256').map(e => [e.path, e.sha256]));
    const missing = oracleStates().flatMap(s => Object.values(s.files)).filter(f => m.get(f!.file) !== f!.sha256).map(f => f!.file);
    expect(missing).toEqual([]);
  });
  it('сохранения других этапов (tests/lib/data.ts) — в manifest-inputs', () => {
    expect(manifest('manifest-inputs.sha256').map(e => e.path).sort()).toEqual([ORACLE_SAVE, MANA_SAVE].sort());
  });
});
