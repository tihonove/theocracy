// Этап 51, кусок Э (кр. 11): состояния воспроизведения в каталоге лаборатории.
//  - e51/e-win, e51/e-lose: X — K0 этапа 10 + люди кадра эталона перед Emulate в провинции 25 (pre.tsg), after — after.tsg
//    эталона. Описания — port/states/battles/e51-*.json (пишет stages/51-verify-tails-2/src/e-lab.ts), файлы —
//    work/51-verify-tails-2/e/scenarios/<сцена>/, sha256 — в описании и в манифесте out/manifest-part-e.sha256.
//  Адрес: вход в 25, на такте 1 — Emulate (команда окна выхода), модули — все, кроме ИИ (port/tests/lib/e51.ts E_MODULES).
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
import { castesIn, eRecord, E_MODULES, hasERecord, PROV } from './lib/e51.ts';

const descs = readBattleDescs().filter(d => d.name.startsWith('e51/'));
const ready = descs.filter(d => Object.values(d.files).every(f => workFileStatus(f).status === 'ok'));
const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
};
const cat = buildCatalog(readOracleDescs(), [], descs);
export const E51_ADDRESS = (id: string) => `view=play&state=e51/${id}&modules=${E_MODULES}&cmd=enterProvince:province=${PROV}&cmd=1@provinceEmulate:tribe=0,province=${PROV}&t=2`;

describe('e51/* (port/states/battles/e51-*.json)', () => {
  it('«до» и «после» в каталоге; sha256 = манифесту куска Э', () => {
    expect(descs.map(d => d.name).sort()).toEqual(['e51/e-lose', 'e51/e-win']);
    const listed = listedWorkFiles();
    const manifest = new Map(parseManifest(readFileSync(join(repoRoot, 'stages/51-verify-tails-2/out/manifest-part-e.sha256'), 'utf8')).map(e => [e.path, e.sha256]));
    for (const d of descs) {
      expect(d.recreate, d.name).toMatch(/e_oracle\.py/);
      expect(Object.keys(d.files).sort(), d.name).toEqual(['X', 'after']);
      for (const f of Object.values(d.files)) {
        expect(listed.get(f.file), f.file).toEqual(f);
        expect(manifest.get(`work/${f.file}`), f.file).toBe(f.sha256);
      }
      expect(cat.find(e => e.id === d.name)?.variants).toEqual(['X', 'after']);
    }
  });
  it.skipIf(ready.length < 2 || !hasERecord('e-win'))('открывается в лаборатории: вход в 25 → Emulate — владелец и живые «племя:каста» = after.tsg эталона; @after — то же из сохранения', { timeout: 120_000 }, async () => {
    for (const id of ['e-win', 'e-lose']) {
      const r = eRecord(id);
      const s = await openSession(cat, src, parseAddress(E51_ADDRESS(id)));
      expect(s.state.save.game.realm.provinces.items[PROV].owner, id).toBe(r.after.owner);
      // ГСЧ лаборатории — не эталона (кадр кнопки другой): в e-win может погибнуть другой мечник — сравниваются не-бойцы
      const nonFighters = (c: Record<string, number>) => Object.fromEntries(Object.entries(c).filter(([k]) => !k.endsWith(':26'))); // число: каста 26 — мечник
      expect(nonFighters(castesIn(s.state.save, PROV)), id).toEqual(nonFighters(r.after.castes));
      const a = await openSession(cat, src, parseAddress(`view=play&state=e51/${id}@after`));
      expect(castesIn(a.state.save, PROV), id).toEqual(r.after.castes);
    }
  });
});
