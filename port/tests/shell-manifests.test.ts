// Манифесты жирного этапа 6 (stages/6-shell/out/manifest-*.sha256): каждый файл на месте в work/ и с тем sha256;
// всё, что тесты этапа 6 берут из work/6-shell/ (кадры эталона, записи сохранений порта, бит выделения), — в манифестах.
// Пересъёмка живым эталоном (check:full) манифестов не меняет: то, что от прогона к прогону другое, сверяется иначе —
//  .tsg эталона (Q.tsg) — sha256 тела с 0x40 (manifest-port-saves-body; заголовок — имя позиции и мусор памяти оригинала);
//  run.json (каталог прогона, время) и game.log (журнал оригинала) — только наличие (смысл журнала сверяет port-saves.test.ts).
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

/** Заголовок .tsg эталона: имя позиции и мусор памяти оригинала (этап 5, scenarios.md «Заголовок»). */
const HEADER = 0x40;
/** От прогона к прогону другие — сверяются только по наличию. */
const VOLATILE = new Set(['run.json', 'game.log']);
const base = (p: string) => p.slice(p.lastIndexOf('/') + 1);

describe.each([
  ['manifest-frames.sha256', 'python3 -I stages/6-shell/src/frames.py manifest', 0],
  ['manifest-port-saves.sha256', 'python3 -I stages/6-shell/src/port_saves.py manifest', 0],
  ['manifest-port-saves-body.sha256', 'python3 -I stages/6-shell/src/port_saves.py manifest', HEADER],
])('%s', (name, cmd, from) => {
  const m = manifest(name);
  it(`каждый файл в work/ на месте и с тем sha256${from ? ' байт с 0x40' : ''} (иначе: ${cmd})`, () => {
    expect(m.length).toBeGreaterThan(0);
    const bad = m.filter(e => sha(workFile(e.path).subarray(from)) !== e.sha256).map(e => e.path);
    expect(bad).toEqual([]);
  });
});

describe('манифесты этапа 6 покрывают то, что читают тесты', () => {
  it('кадры эталона (work/6-shell/frames/**/*.png, tests/lib/shell-frames.ts) — все в manifest-frames; у каждого набора run.json', () => {
    const m = new Set(manifest('manifest-frames.sha256').map(e => e.path));
    const all = filesUnder('6-shell/frames');
    const pngs = all.filter(p => p.endsWith('.png'));
    expect(pngs.length).toBeGreaterThanOrEqual(100);
    expect(pngs.filter(p => !m.has(p))).toEqual([]);
    // кроме кадров — только run.json (происхождение), по одному на набор
    expect(all.filter(p => !p.endsWith('.png') && base(p) !== 'run.json')).toEqual([]);
    const sets = [...new Set(pngs.map(p => p.slice(0, p.lastIndexOf('/'))))];
    expect(sets.filter(s => !all.includes(`${s}/run.json`))).toEqual([]);
  });
  it('в манифестах нет файлов, которые от прогона к прогону другие (run.json, game.log), и .tsg эталона целиком', () => {
    const full = ['manifest-frames.sha256', 'manifest-port-saves.sha256'].flatMap(n => manifest(n).map(e => e.path));
    expect(full.filter(p => VOLATILE.has(base(p)) || base(p) === 'Q.tsg')).toEqual([]);
  });
  it('записи сохранений порта в эталоне (work/6-shell/port-saves, tests/port-saves.test.ts) и бит выделения (selbit/Q.tsg) — в manifest-port-saves', () => {
    const m = new Set(['manifest-port-saves.sha256', 'manifest-port-saves-body.sha256'].flatMap(n => manifest(n).map(e => e.path)));
    const all = filesUnder('6-shell/port-saves');
    // in/save/saveNN.tsg — копия P.tsg, подложенная эталону (port_saves.py); тесты её не читают — сверяем, что это P
    const copies = all.filter(p => p.includes('/in/'));
    for (const c of copies) expect(sha(workFile(c)), c).toBe(sha(workFile(c.replace(/\/in\/save\/save\d\d\.tsg$/, '/P.tsg'))));
    // selbit/in/ — копия сохранения каталога этапа 5 (oracle/s0-start X.tsg), подложенная эталону; тесты её не читают
    const used = [...all, ...filesUnder('6-shell/selbit')].filter(p => !p.includes('/in/'));
    expect(used.length).toBeGreaterThanOrEqual(20);
    // всё, кроме run.json и game.log, — под sha256 (Q.tsg — тело с 0x40)
    expect(used.filter(p => !m.has(p) && !VOLATILE.has(base(p)))).toEqual([]);
    expect(m.has('6-shell/selbit/Q.tsg')).toBe(true);
    // run.json и game.log — на месте у каждой записи (game.log читает port-saves.test.ts; run.json — происхождение)
    const saves = [...new Set(all.filter(p => base(p) === 'P.tsg' && !p.includes('/in/')).map(p => p.slice(0, -'/P.tsg'.length)))];
    expect(saves.length).toBeGreaterThanOrEqual(4);
    const need = [...saves.flatMap(d => [`${d}/run.json`, `${d}/game.log`]), '6-shell/selbit/run.json'];
    expect(need.filter(p => !used.includes(p))).toEqual([]);
  });
});
