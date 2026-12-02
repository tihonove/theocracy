// Этап 42, реализатор Б: состояния воспроизведения b42b/<сцена> (port/states/battles/b42b-*.json, пишет
// `rng_late.py lab`; файлы — work/42-battle-exact-2/b/<сцена>/start.tsg, sha256 в описании и в манифесте
// stages/42-battle-exact-2/out/manifest-oracle-b.sha256) — сохранения, с которых снята покадровая запись ГСЧ эталона.
// Открываются видом missions со всеми настоящими модулями; с командой входа — бой с кадра 1 там, где его держат миссии.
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
import { provLive } from '../src/combat/index.ts';

/** Сцена → провинция входа (rng_late.py STARTS). */
const B42B: Record<string, number> = { 'm11': 2, 'm8': 11, 'a-annex': 33, 'a-m9': 38, 'b-m2': 26 }; // число: провинции входа

const descs = readBattleDescs().filter(d => d.name.startsWith('b42b/'));
const ready = descs.filter(d => Object.values(d.files).every(f => workFileStatus(f).status === 'ok'));
const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
};
const cat = buildCatalog(readOracleDescs(), [], descs);

describe('описания состояний b42b/* (port/states/battles/b42b-*.json)', () => {
  it('у каждой сцены — состояние X; sha256 = манифесту; файлы раздаёт дев-сервер', () => {
    expect(descs.map(d => d.name).sort()).toEqual(Object.keys(B42B).map(k => `b42b/${k}`).sort());
    const listed = listedWorkFiles();
    const manifest = new Map(parseManifest(readFileSync(join(repoRoot, 'stages/42-battle-exact-2/out/manifest-oracle-b.sha256'), 'utf8')).map(e => [e.path, e.sha256]));
    for (const d of descs) {
      expect(d.recreate, d.name).toMatch(/rng_late\.py/);
      expect(Object.keys(d.files), d.name).toEqual(['X']);
      for (const f of Object.values(d.files)) {
        expect(listed.get(f.file), f.file).toEqual(f);
        expect(manifest.get(f.file), f.file).toBe(f.sha256);
      }
      expect(cat.find(e => e.id === d.name)?.variants).toEqual(['X']);
    }
  });
});

describe.skipIf(!ready.length)('состояния открываются в лаборатории (work/42-battle-exact-2/b; нет — пропуск)', () => {
  it.each(ready.map(d => [d.name] as const))('%s: вид missions, все модули настоящие', { timeout: 120_000 }, async name => {
    const s = await openSession(cat, src, parseAddress(`view=missions&state=${name}&modules=${PLAY_MODULES}`));
    expect(s.modules.missions.impl).toBe('original');
    expect(missionTablesHtml(s.state)).toContain('id="missions-list"');
  });
  it.skipIf(!ready.some(d => d.name === 'b42b/m11'))('b42b/m11 + вход в 2: Finish М11 держит бой — рамки края нет, бой с кадра 1 (FUN_081d7e40)', { timeout: 120_000 }, async () => {
    const s = await openSession(cat, src, parseAddress(`view=missions&state=b42b/m11&modules=${PLAY_MODULES}&cmd=enterProvince:province=2&t=0`));
    const ev = s.step();
    expect(s.state.screen.kind).toBe('province');
    expect(s.state.edgeFramed).toBe(false);
    expect(ev.some(e => e.type === 'battleBegin')).toBe(true);
    expect(provLive(s.state.save.game.realm.provinces.items[B42B.m11]).battle!.hostiles).toBe(true);
  });
});
