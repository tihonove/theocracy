// Этап 51, кусок К: состояния воспроизведения в каталоге лаборатории.
//  - k51/k-wall (кр. 10): X — before.tsg сцены k-wall (носитель Symbol of Power №47 в (105, 303), стена стоит), after — после
//    прогона эталона (стена снесена). Описание — port/states/battles/k51-k-wall.json (пишет `k_wall.py lab`), файлы —
//    work/51-verify-tails-2/k/scenes/k-wall/, sha256 — в описании и в манифесте stages/51-verify-tails-2/out/manifest-part-k.sha256.
//  - built/k51-ghost (кр. 14): новая партия, провинция 25, камера кадров эталона Farm1 (k_ghost.py) — вид tent-hand, type=Store1/Farm1.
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
import { BUILDING_TYPES } from '../src/core/index.ts';
import { tentLabFrame } from '../src/app/tent-lab.ts';

const descs = readBattleDescs().filter(d => d.name.startsWith('k51/'));
const ready = descs.filter(d => Object.values(d.files).every(f => workFileStatus(f).status === 'ok'));
const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
};
const cat = buildCatalog(readOracleDescs(), [], descs);

describe('k51/k-wall (port/states/battles/k51-k-wall.json)', () => {
  it('«до» и «после» в каталоге; sha256 = манифесту куска К; файлы раздаёт дев-сервер', () => {
    expect(descs.map(d => d.name)).toEqual(['k51/k-wall']);
    const listed = listedWorkFiles();
    const manifest = new Map(parseManifest(readFileSync(join(repoRoot, 'stages/51-verify-tails-2/out/manifest-part-k.sha256'), 'utf8')).map(e => [e.path, e.sha256]));
    for (const d of descs) {
      expect(d.recreate, d.name).toMatch(/k_wall\.py/);
      expect(Object.keys(d.files).sort(), d.name).toEqual(['X', 'after']);
      for (const f of Object.values(d.files)) {
        expect(listed.get(f.file), f.file).toEqual(f);
        expect(manifest.get(`work/${f.file}`), f.file).toBe(f.sha256);
      }
      expect(cat.find(e => e.id === d.name)?.variants).toEqual(['X', 'after']);
    }
  });
  it.skipIf(ready.length < 1)('открывается в лаборатории: вход в 2 — стена стоит, cWallDestruct нет; @after — стена снесена (М12)', { timeout: 120_000 }, async () => {
    for (const [name, walls] of [['k51/k-wall', 0], ['k51/k-wall@after', 1]] as const) {
      const s = await openSession(cat, src, parseAddress(`view=play&state=${name}&modules=${PLAY_MODULES}&cmd=enterProvince:province=2&t=1`));
      expect(s.state.screen.kind).toBe('province');
      expect(s.state.save.game.missions.missions[11].extra[0]).toBe(walls); // число: М12 +0x3c
      expect(s.state.save.game.realm.provinces.items[2].wallUfo ?? null).toBeNull(); // число: провинция М11
    }
  });
});

describe('built/k51-ghost: Store1 / Farm1 в руке (вид tent-hand)', () => {
  it('в каталоге; вид tent-hand рисует призрак Store1 и Farm1 (годно и нельзя)', { timeout: 120_000 }, async () => {
    expect(cat.find(e => e.id === 'built/k51-ghost')).toBeTruthy();
    const out: string[] = [];
    for (const [type, at] of [['Store1', [240, 460]], ['Store1', [400, 300]], ['Farm1', [400, 300]]] as const) {
      const s = await openSession(cat, src, parseAddress('view=tent-hand&state=built/k51-ghost'));
      const r = await tentLabFrame(src.files, s.state, { type: BUILDING_TYPES.indexOf(type), at: [at[0], at[1]] });
      expect(r.run.ghost?.type).toBe(BUILDING_TYPES.indexOf(type));
      out.push(`${type} ${r.run.ghost?.ok}`);
    }
    expect(out).toEqual(['Store1 true', 'Store1 false', 'Farm1 false']);
  });
});
