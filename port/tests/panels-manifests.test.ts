// Манифесты жирного этапа 14 (stages/14-panels/out/manifest-frames-{province,realm,buildings}.sha256): каждый файл на месте в
// work/ и с тем sha256; всё, что тесты этапа 14 берут из work/14-panels/ (кадры эталона, сохранения наборов, .gamesettings,
// точки щелчков targets*.json, сохранения a4), — под манифестами. Пересоздать — out/scenarios.md, «Как пересоздать».
// run.json (сценарий съёмки: клики, клавиши, shot — его прогоняет tests/lib/realm-replay.ts) и state.txt (состояние каталога
// набора) — не под sha256: в run.json каталог прогона и время. Их строки выписывает скрипт съёмки из git (src/frames_*.py),
// тест сверяет согласованность: у каждого кадра набора есть «shot <кадр>» в его run.json.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { parseManifest } from '../src/platform/files.ts';
import { workDir, workFile } from './lib/data.ts';

const OUT = 'stages/14-panels/out';
const MANIFESTS = [
  ['manifest-frames-province.sha256', 'python3 -I stages/14-panels/src/frames_province.py manifest'],
  ['manifest-frames-realm.sha256', 'python3 -I stages/14-panels/src/frames_realm.py manifest'],
  ['manifest-frames-buildings.sha256', 'python3 -I stages/14-panels/src/frames_buildings.py manifest'],
] as const;
const manifest = (n: string) => parseManifest(readFileSync(join(repoRoot, OUT, n), 'utf8'));
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const have = existsSync(join(workDir(), '14-panels/frames'));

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
const base = (p: string) => p.slice(p.lastIndexOf('/') + 1);

describe.each(MANIFESTS)('%s', (name, cmd) => {
  it.runIf(have)(`каждый файл в work/ на месте и с тем sha256 (иначе: ${cmd})`, () => {
    const m = manifest(name);
    expect(m.length).toBeGreaterThan(0);
    expect(m.filter(e => !existsSync(join(workDir(), e.path)) || sha(workFile(e.path)) !== e.sha256).map(e => e.path)).toEqual([]);
  });
});

describe.runIf(have)('манифесты этапа 14 покрывают то, что читают тесты', () => {
  const all = new Set(MANIFESTS.flatMap(([n]) => manifest(n).map(e => e.path)));
  it('три манифеста не пересекаются', () => {
    const n = MANIFESTS.reduce((a, [m]) => a + manifest(m).length, 0);
    expect(all.size).toBe(n);
  });
  it('кадры, сохранения наборов, .gamesettings (work/14-panels/frames) — все под манифестами; кроме них — только run.json, state.txt, game.log', () => {
    const fs = filesUnder('14-panels/frames');
    const data = fs.filter(p => /\.(png|tsg)$/.test(p) || base(p) === 'gamesettings');
    expect(data.length).toBeGreaterThanOrEqual(300); // число: PNG, .tsg и .gamesettings на день куска Г — больше 350
    expect(data.filter(p => !all.has(p))).toEqual([]);
    expect(fs.filter(p => !data.includes(p) && !['run.json', 'state.txt', 'game.log'].includes(base(p)))).toEqual([]);
  });
  it('точки щелчков (targets.json, targets-bld.json) и сохранения a4 (tests/lib/bld-sets.ts) — под манифестами', () => {
    for (const p of ['14-panels/targets.json', '14-panels/targets-bld.json']) expect(all, p).toContain(p);
    const saves = filesUnder('14-panels/a4/saves').filter(p => p.endsWith('.tsg'));
    expect(saves.length).toBeGreaterThanOrEqual(2); // число: a4-s3, a4-s6
    expect(saves.filter(p => !all.has(p))).toEqual([]);
  });
  it('у каждого набора есть run.json; у каждого кадра — «shot <кадр>» в нём или сценарий этапа 0 (menu, prophecy) (сценарий съёмки, по нему прогон порта)', () => {
    const pngs = filesUnder('14-panels/frames').filter(p => p.endsWith('.png'));
    const sets = [...new Set(pngs.map(p => p.slice(0, p.lastIndexOf('/'))))];
    expect(sets.length).toBeGreaterThanOrEqual(25); // число: наборов на день куска Г — 26
    const bad: string[] = [];
    for (const s of sets) {
      const rj = join(workDir(), s, 'run.json');
      if (!existsSync(rj)) { bad.push(`${s}: нет run.json`); continue; }
      const run = JSON.parse(readFileSync(rj, 'utf8')) as { lines: string[]; scenarios?: string[] };
      // кадр — «shot <кадр>» сценария набора или кадр сценария этапа 0, с которого набор начат (menu — всегда, prophecy — у новой партии)
      const shots = new Set([...run.lines.map(l => l.trim()).filter(l => l.startsWith('shot ')).map(l => l.split(/\s+/)[1]), ...run.scenarios ?? [], 'menu']);
      for (const p of pngs.filter(q => q.startsWith(`${s}/`))) {
        const f = base(p).replace(/\.png$/, '');
        if (!shots.has(f)) bad.push(`${s}: кадр ${f} без shot в run.json`);
      }
    }
    expect(bad).toEqual([]);
  });
});
