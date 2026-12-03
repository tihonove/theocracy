// Этап 51, кусок Т: состояния воспроизведения t51/<сцена> (port/states/battles/t51-*.json — start.tsg сцен эталона
// stages/51-verify-tails-2/src/t_oracle.py; sha256 — в манифесте out/manifest-part-t.sha256) в каталоге и лаборатории:
// открываются видом play с входом в 25. Записи — work/51-verify-tails-2/t (нет — пропуск); описания — в git.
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
import { PLAY_MODULES } from '../src/registry.ts';

const files = diskFiles();
const descs = readBattleDescs().filter(d => d.name.startsWith('t51/'));
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs(), [], descs);
const WANT = ['t51/fogwalk', 't51/hover', 't51/stars2-forest', 't51/sun2-forest', 't51/nature4-fog', 't51/soul6-fog']; // по сцене на пункт

describe('t51/*: состояния куска Т в каталоге и лаборатории', () => {
  it('по состоянию на пункт; файлы — в манифесте куска и раздаются дев-сервером', () => {
    const names = descs.map(d => d.name);
    for (const n of WANT) expect(names, n).toContain(n);
    const listed = listedWorkFiles();
    const manifest = new Map(parseManifest(readFileSync(join(repoRoot, 'stages/51-verify-tails-2/out/manifest-part-t.sha256'), 'utf8')).map(e => [e.path, e.sha256]));
    for (const d of descs) {
      expect(d.prov, d.name).toBe(25);
      expect(d.recreate, d.name).toMatch(/t_oracle\.py/);
      for (const f of Object.values(d.files)) { expect(manifest.get(f.file), f.file).toBe(f.sha256); expect(listed.get(f.file)).toEqual(f); }
    }
  });

  const ready = descs.filter(d => Object.values(d.files).every(f => workFileStatus(f).status === 'ok'));
  for (const d of ready) {
    it(`${d.name}: открывается видом play, вход в 25, живой туман после такта`, async () => {
      const s = await openSession(cat, src, parseAddress(`view=play&state=${d.name}&modules=${PLAY_MODULES}&cmd=enterProvince:province=25&t=3`));
      expect(s.state.screen).toMatchObject({ kind: 'province', province: 25 }); // число: провинция сцены
      expect(s.state.save.game.realm.provinces.items[25].fogLive?.count.length).toBeGreaterThan(0);
    }, 180_000);
  }
});
