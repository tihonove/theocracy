// Манифесты жирного этапа 7 (stages/7-economy/out/manifest-*.sha256): каждый файл на месте в work/ и с тем sha256;
// всё, что тесты этапа 7 берут из work/7-economy/ (сценарии экономики, сохранения порта в эталоне), — в манифестах.
// Что в манифест не входит (с причиной):
//  - game.log, run.json — журнал оригинала (номер дисплея, адреса) и каталог прогона/время: от съёмки к съёмке другие,
//    сверяются только по наличию (смысл журнала — tests/newgame-oracle.test.ts);
//  - scenarios/_in/, port-saves/*/in/ — копии входа прогона (слот загрузки = before.tsg / P.tsg, уже в манифесте);
//  - scenarios/_sessions/ — вывод управления сеансом эталона (отладка съёмки);
//  - full/ — живые пересъёмки check:full (tests/full/oracle-economy.test.ts, oracle-newgame.test.ts), записи не трогают.
// .tsg эталона в port-saves (Q, R) — sha256 тела с 0x40 (заголовок — имя позиции и мусор памяти оригинала).
// Пересоздать: python3 -I stages/7-economy/src/economy_oracle.py manifest; python3 -I stages/7-economy/src/province_oracle.py manifest.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { parseManifest } from '../src/platform/files.ts';
import { workDir, workFile } from './lib/data.ts';

const manifestText = (n: string) => readFileSync(join(repoRoot, 'stages/7-economy/out', n), 'utf8');
const manifest = (n: string) => parseManifest(manifestText(n));
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const HEADER = 0x40; // число: заголовок .tsg эталона (этап 5, scenarios.md «Заголовок»)
const VOLATILE = new Set(['run.json', 'game.log']);
const base = (p: string) => p.slice(p.lastIndexOf('/') + 1);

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

describe('manifest-scenarios.sha256 (сценарии экономики, economy_oracle.py)', () => {
  const m = manifest('manifest-scenarios.sha256');
  it('каждый файл в work/ на месте и с тем sha256 (иначе: python3 -I stages/7-economy/src/economy_oracle.py all)', () => {
    expect(m.length).toBeGreaterThan(200); // число: сохранения, кадры Province Info, meta.json 35 сценариев
    expect(m.filter(e => sha(workFile(e.path)) !== e.sha256).map(e => e.path)).toEqual([]);
  });
  it('покрывает всё, что лежит в work/7-economy/scenarios, кроме журналов, входов прогона и вывода сеансов', () => {
    const inM = new Set(m.map(e => e.path));
    const all = filesUnder('7-economy/scenarios').filter(p => !/\/(_in|_sessions)\//.test(p));
    expect(all.filter(p => !inM.has(p) && !VOLATILE.has(base(p)))).toEqual([]);
    // у каждого сценария (каталог с meta.json) есть before.tsg и журнал прогона
    const sets = [...new Set(all.filter(p => base(p) === 'meta.json' && /\/(e7|open)-/.test(p)).map(p => p.slice(0, p.lastIndexOf('/'))))];
    expect(sets.length).toBeGreaterThanOrEqual(21); // число: каталогов e7-* (19) и open-* (2) — scenarios.md
    expect(sets.filter(s => !inM.has(`${s}/before.tsg`) || !all.includes(`${s}/game.log`))).toEqual([]);
  });
});

describe('manifest-port-saves.sha256 (сохранения в эталоне с входом в провинцию, province_oracle.py)', () => {
  const text = manifestText('manifest-port-saves.sha256');
  // строки «sha  путь  # тело с 0x40» — пометка после пути (parseManifest её не знает)
  const m = manifest('manifest-port-saves.sha256').map(e => ({ ...e, path: e.path.replace(/\s+#.*$/, '') }));
  const body = new Set(text.split('\n').filter(l => /# тело с 0x40/.test(l)).map(l => l.split(/\s+/)[1]));
  it('каждый файл на месте и с тем sha256 (Q, R — тело с 0x40)', () => {
    expect(m.length).toBeGreaterThanOrEqual(32); // число: 4 записи × (P.tsg, P.json, Q, R, gamesettings, 3 кадра)
    expect(m.filter(e => sha(workFile(e.path).subarray(body.has(e.path) ? HEADER : 0)) !== e.sha256).map(e => e.path)).toEqual([]);
    // .tsg эталона (не P) — все по телу
    expect(m.filter(e => /\/[QR]\.tsg$/.test(e.path) && !body.has(e.path)).map(e => e.path)).toEqual([]);
  });
  it('покрывает всё в work/7-economy/port-saves, кроме run.json, game.log и входа прогона; журнал и run.json есть у каждой записи', () => {
    const inM = new Set(m.map(e => e.path));
    const all = filesUnder('7-economy/port-saves').filter(p => !/\/in\//.test(p) && !base(p).startsWith('failed-'));
    expect(all.filter(p => !inM.has(p) && !VOLATILE.has(base(p)))).toEqual([]);
    const sets = [...new Set(all.map(p => p.split('/').slice(0, 3).join('/')))];
    expect(sets.length).toBe(4); // число: new-province, s6-year-enter, place-s3-built, place-s6-year
    expect(sets.flatMap(s => [...VOLATILE].map(v => `${s}/${v}`)).filter(p => !all.includes(p))).toEqual([]);
  });
});
