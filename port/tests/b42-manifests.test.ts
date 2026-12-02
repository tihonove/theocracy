// Манифесты жирного этапа 42 (stages/42-battle-exact-2/out/manifest-*.sha256): каждый файл work/42-battle-exact-2/ на месте и с тем
// sha256, и всё, что лежит в work/42-battle-exact-2/, — в манифестах (записи эталона rng_a.py / rng_late.py, срезы лаборатории,
// входы сеансов in/, логи). Нет work/ — пропуск.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { parseManifest } from '../src/platform/files.ts';
import { workDir } from './lib/data.ts';

const OUT = join(repoRoot, 'stages/42-battle-exact-2/out');
const NAMES = readdirSync(OUT).filter(n => /^manifest-.*\.sha256$/.test(n)).sort();
const entries = NAMES.flatMap(n => parseManifest(readFileSync(join(OUT, n), 'utf8')));
const ROOT = join(workDir(), '42-battle-exact-2');
const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');
function walk(d: string): string[] {
  return readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [relative(workDir(), p)]; });
}

describe('манифесты этапа 42', () => {
  it('манифесты есть и не пусты', () => {
    expect(NAMES).toEqual(['manifest-in.sha256', 'manifest-lab-a.sha256', 'manifest-oracle-b.sha256', 'manifest-rng-a.sha256']);
    expect(entries.length).toBeGreaterThan(0);
  });
  it.skipIf(!existsSync(ROOT))('каждый файл на месте и с тем sha256', () => {
    expect(entries.filter(e => sha(join(workDir(), e.path)) !== e.sha256).map(e => e.path)).toEqual([]);
  });
  it.skipIf(!existsSync(ROOT))('всё в work/42-battle-exact-2/ — в манифестах', () => {
    const listed = new Set(entries.map(e => e.path));
    expect(walk(ROOT).filter(p => !listed.has(p))).toEqual([]);
  });
});
