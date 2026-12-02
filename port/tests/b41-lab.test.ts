// Этап 41, кусок Б: состояния воспроизведения в каталоге лаборатории — b41/<сцена> (port/states/battles/b41-*.json, пишет
// `b_oracle.py lab`; файлы — work/41-verify-tails/b/scenes/, sha256 в описании и в манифесте
// stages/41-verify-tails/out/manifest-part-b.sha256). Открываются видом `missions` со всеми настоящими модулями.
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

/** Сцена → миссия (stages/41-verify-tails/out/part-b-missions.md). */
const B41_SCENES: Record<string, number> = { 'b-m2': 2, 'b-m4': 4, 'b-m7': 7, 'b-m8': 8, 'b-m10': 10, 'b-m11w': 11 }; // число: номера миссий

const descs = readBattleDescs().filter(d => d.name.startsWith('b41/'));
const ready = descs.filter(d => Object.values(d.files).every(f => workFileStatus(f).status === 'ok'));
const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
};
const cat = buildCatalog(readOracleDescs(), [], descs);

describe('описания состояний b41/* (port/states/battles/b41-*.json)', () => {
  it('у каждой сцены куска Б — состояние «до» и «после» в каталоге; sha256 = манифесту этапа; файлы раздаёт дев-сервер', () => {
    const names = new Set(descs.map(d => d.name));
    for (const id of Object.keys(B41_SCENES)) expect(names.has(`b41/${id}`), id).toBe(true);
    const listed = listedWorkFiles();
    const manifest = new Map(parseManifest(readFileSync(join(repoRoot, 'stages/41-verify-tails/out/manifest-part-b.sha256'), 'utf8')).map(e => [e.path, e.sha256]));
    for (const d of descs) {
      expect(d.recreate, d.name).toMatch(/b_oracle\.py/);
      expect(Object.keys(d.files).sort(), d.name).toEqual(['X', 'after']);
      for (const f of Object.values(d.files)) {
        expect(listed.get(f.file), f.file).toEqual(f);
        expect(manifest.get(`work/${f.file}`), f.file).toBe(f.sha256);
      }
      expect(cat.find(e => e.id === d.name)?.variants).toEqual(['X', 'after']);
    }
  });
});

describe.skipIf(!ready.length)('состояния открываются в лаборатории (work/41-verify-tails/b; нет — пропуск)', () => {
  it.each(ready.map(d => [d.name] as const))('%s: вид missions, все модули настоящие', { timeout: 120_000 }, async name => {
    const s = await openSession(cat, src, parseAddress(`view=missions&state=${name}&modules=${PLAY_MODULES}`));
    expect(s.modules.missions.impl).toBe('original');
    expect(missionTablesHtml(s.state)).toContain('id="missions-list"');
  });
});
