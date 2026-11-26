// Этап 28, критерий 4: состояние «перед событием миссии» для каждой миссии 2–12 — в каталоге лаборатории
// (port/states/battles/late-<сцена>.json, пишет `late_oracle.py lab`; файлы — work/28-verify-late/scenes/, sha256 в описании
// и в манифесте stages/28-verify-late/out/manifest-late.sha256). Открывается видом `missions` со всеми настоящими модулями;
// сутки адресом (`t=`) доводят партию до события миссии (окно в журнале сессии).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { parseManifest } from '../src/platform/files.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { listedWorkFiles, readBattleDescs, readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { missionTablesHtml } from '../src/app/missions/lab.ts';
import { PLAY_MODULES } from '../src/registry.ts';

/** Сцена → миссия (scenarios.md этапа 28). */
export const LATE_SCENES: Record<string, number> = { m2: 2, m3: 3, m4: 4, m5: 5, m6: 6, m7: 7, m8: 8, m9: 9, m10: 10, m11: 11, m12: 12 }; // число: номера миссий

const descs = readBattleDescs().filter(d => d.name.startsWith('late/'));
const ready = descs.filter(d => Object.values(d.files).every(f => workFileStatus(f).status === 'ok'));
const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
};
const cat = buildCatalog(readOracleDescs(), [], descs);

describe('описания состояний late/* (port/states/battles/late-*.json)', () => {
  it('у каждой миссии 2–12 — состояние «до» в каталоге; файлы с sha256 из манифеста этапа; их раздаёт дев-сервер', () => {
    const names = new Set(descs.map(d => d.name));
    for (const id of Object.keys(LATE_SCENES)) expect(names.has(`late/${id}`), id).toBe(true);
    const listed = listedWorkFiles();
    const manifest = new Map(parseManifest(readFileSync(join(repoRoot, 'stages/28-verify-late/out/manifest-late.sha256'), 'utf8')).map(e => [e.path, e.sha256]));
    for (const d of descs) {
      expect(d.recreate, d.name).toMatch(/late_oracle\.py/);
      for (const f of Object.values(d.files)) {
        expect(listed.get(f.file), f.file).toEqual(f);
        expect(manifest.get(`work/${f.file}`) ?? manifest.get(f.file), f.file).toBe(f.sha256);
      }
      expect(cat.find(e => e.id === d.name)?.variants[0]).toBe('X');
    }
  });
});

describe.skipIf(!ready.length)('состояния открываются в лаборатории (work/28-verify-late; нет — пропуск)', () => {
  it.each(ready.map(d => [d.name] as const))('%s: вид missions, все модули настоящие', { timeout: 120_000 }, async name => {
    const s = await openSession(cat, src, parseAddress(`view=missions&state=${name}&modules=${PLAY_MODULES}`));
    expect(s.modules.missions.impl).toBe('original');
    expect(s.modules.ai.impl).toBe('original');
    expect(missionTablesHtml(s.state)).toContain('id="missions-list"');
  });
});

describe.skipIf(!ready.some(d => d.name === 'late/m2'))('сутки адресом доводят до события миссии', () => {
  it('late/m2 (1424/09/10, 200 мс/сутки): t=15 — брифинг М2 mission02_info в журнале сессии', { timeout: 300_000 }, async () => {
    const s = await openSession(cat, src, parseAddress(`view=missions&state=late/m2&modules=${PLAY_MODULES}&t=15`)); // число: 15 тактов по 83 333 мкс ≈ 6 суток
    const ev = s.log.flatMap(r => r.events);
    expect(ev.some(e => e.type === 'missionInfo' && (e as { text: string }).text === 'mission02_info')).toBe(true);
    expect(s.state.save.game.missions.missions[1].flags.slice(0, 3)).toEqual([0, 1, 1]); // М2: active, initialized
  });
});
