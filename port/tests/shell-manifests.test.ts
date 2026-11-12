// Манифесты жирного этапа 6 (stages/6-shell/out/manifest-*.sha256): каждый файл на месте в work/ и с тем sha256;
// всё, что тесты этапа 6 берут из work/6-shell/ (кадры эталона, записи сохранений порта, бит выделения), — в манифестах.
// Пересоздать: python3 -I stages/6-shell/src/frames.py manifest; python3 -I stages/6-shell/src/port_saves.py manifest.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { parseManifest } from '../src/platform/files.ts';
import { workDir, workFile } from './lib/data.ts';

const manifest = (n: string) => parseManifest(readFileSync(join(repoRoot, 'stages/6-shell/out', n), 'utf8'));
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

/** Файлы под work/<rel> (пути от work/). */
function filesUnder(rel: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(join(workDir(), d)).sort()) {
      const p = `${d}/${e}`;
      if (statSync(join(workDir(), p)).isDirectory()) walk(p); else out.push(p);
    }
  };
  if (existsSync(join(workDir(), rel))) walk(rel);
  return out;
}

describe.each([
  ['manifest-frames.sha256', 'python3 -I stages/6-shell/src/frames.py manifest'],
  ['manifest-port-saves.sha256', 'python3 -I stages/6-shell/src/port_saves.py manifest'],
])('%s', (name, cmd) => {
  const m = manifest(name);
  it(`каждый файл в work/ на месте и с тем sha256 (иначе: ${cmd})`, () => {
    expect(m.length).toBeGreaterThan(0);
    const bad = m.filter(e => sha(workFile(e.path)) !== e.sha256).map(e => e.path);
    expect(bad).toEqual([]);
  });
});

describe('манифесты этапа 6 покрывают то, что читают тесты', () => {
  it('кадры эталона (work/6-shell/frames/**/*.png, tests/lib/shell-frames.ts) — все в manifest-frames', () => {
    const m = new Set(manifest('manifest-frames.sha256').map(e => e.path));
    const pngs = filesUnder('6-shell/frames').filter(p => p.endsWith('.png'));
    expect(pngs.length).toBeGreaterThanOrEqual(100);
    expect(pngs.filter(p => !m.has(p))).toEqual([]);
  });
  it('записи сохранений порта в эталоне (work/6-shell/port-saves, tests/port-saves.test.ts) и бит выделения (selbit/Q.tsg) — в manifest-port-saves', () => {
    const m = new Set(manifest('manifest-port-saves.sha256').map(e => e.path));
    const all = filesUnder('6-shell/port-saves');
    // in/save/saveNN.tsg — копия P.tsg, подложенная эталону (port_saves.py); тесты её не читают — сверяем, что это P
    const copies = all.filter(p => p.includes('/in/'));
    for (const c of copies) expect(sha(workFile(c)), c).toBe(sha(workFile(c.replace(/\/in\/save\/save\d\d\.tsg$/, '/P.tsg'))));
    const used = [...all.filter(p => !p.includes('/in/')), '6-shell/selbit/Q.tsg'];
    expect(used.length).toBeGreaterThanOrEqual(20);
    expect(used.filter(p => !m.has(p))).toEqual([]);
  });
});
