// Этап 51, кусок Я: состояние воспроизведения ya51/m2 (port/states/battles/ya51-m2.json — start.tsg сцены эталона
// stages/51-verify-tails-2/src/ya_oracle.py; sha256 — в манифесте out/manifest-part-ya.sha256) в каталоге и лаборатории:
// открывается видом play с входом в 26 — отряды хозяев ягуаров. Записи — work/51-verify-tails-2/ya (нет — пропуск).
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
const descs = readBattleDescs().filter(d => d.name.startsWith('ya51/'));
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs(), [], descs);
const PROV = 26; // число: деревня М2
const MOJAGUAR = 29, JAGUAR = 2; // число: касты хозяина ягуаров и ягуара

describe('ya51/*: состояние куска Я в каталоге и лаборатории', () => {
  it('ya51/m2 есть; файл — в манифесте куска и раздаётся дев-сервером', () => {
    expect(descs.map(d => d.name)).toContain('ya51/m2');
    const listed = listedWorkFiles();
    const manifest = new Map(parseManifest(readFileSync(join(repoRoot, 'stages/51-verify-tails-2/out/manifest-part-ya.sha256'), 'utf8')).map(e => [e.path, e.sha256]));
    for (const d of descs) {
      expect(d.prov, d.name).toBe(PROV);
      expect(d.recreate, d.name).toMatch(/ya_oracle\.py/);
      for (const f of Object.values(d.files)) { expect(manifest.get(f.file), f.file).toBe(f.sha256); expect(listed.get(f.file)).toEqual(f); }
    }
  });

  const ready = descs.filter(d => Object.values(d.files).every(f => workFileStatus(f).status === 'ok'));
  for (const d of ready) {
    it(`${d.name}: открывается видом play, вход в 26 — 30 отрядов хозяев ягуаров, ягуары у хозяев`, async () => {
      const s = await openSession(cat, src, parseAddress(`view=play&state=${d.name}&modules=${PLAY_MODULES}&cmd=enterProvince:province=${PROV}&t=3`));
      expect(s.state.screen).toMatchObject({ kind: 'province', province: PROV });
      const groups = s.state.save.game.realm.provinces.items[PROV].men[0].groups.filter(g => g.leader.caste === MOJAGUAR && g.members.some(m => m.caste === JAGUAR));
      expect(groups.length).toBe(30); // число: хозяев ягуаров с ягуарами (b-m2: 30 хозяев, 114 ягуаров)
    }, 180_000);
  }
});
