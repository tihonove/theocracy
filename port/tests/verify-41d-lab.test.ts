// Этап 41, кусок Д: состояния воспроизведения стены М11 в каталоге лаборатории — d41/d-wall (X — носитель ключа в стороне,
// стена стоит; after — после сноса, сохранение эталона) и d41/d-load (X — то же after: стена снесена после Load и входа).
// Описания — port/states/battles/d41-*.json (пишет `d_oracle.py lab`), файлы — work/41-verify-tails/d/scenes/, sha256 — в
// описании и в манифесте stages/41-verify-tails/out/manifest-part-d.sha256. Открываются видом play со всеми настоящими модулями:
// вход в 2 — стена снесена (М12 Start), если М12 +0x3c = 1.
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

const descs = readBattleDescs().filter(d => d.name.startsWith('d41/'));
const ready = descs.filter(d => Object.values(d.files).every(f => workFileStatus(f).status === 'ok'));
const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
};
const cat = buildCatalog(readOracleDescs(), [], descs);

describe('описания состояний d41/* (port/states/battles/d41-*.json)', () => {
  it('d-wall и d-load — «до» и «после» в каталоге; sha256 = манифесту куска Д; файлы раздаёт дев-сервер', () => {
    expect(descs.map(d => d.name).sort()).toEqual(['d41/d-load', 'd41/d-wall']);
    const listed = listedWorkFiles();
    const manifest = new Map(parseManifest(readFileSync(join(repoRoot, 'stages/41-verify-tails/out/manifest-part-d.sha256'), 'utf8')).map(e => [e.path, e.sha256]));
    for (const d of descs) {
      expect(d.recreate, d.name).toMatch(/d_oracle\.py/);
      expect(Object.keys(d.files).sort(), d.name).toEqual(['X', 'after']);
      for (const f of Object.values(d.files)) {
        expect(listed.get(f.file), f.file).toEqual(f);
        expect(manifest.get(`work/${f.file}`), f.file).toBe(f.sha256);
      }
      expect(cat.find(e => e.id === d.name)?.variants).toEqual(['X', 'after']);
    }
  });
});

describe.skipIf(ready.length < 2)('состояния открываются в лаборатории; вход в 2 — стена по М12 (work/41-verify-tails/d; нет — пропуск)', () => {
  it.each([['d41/d-wall', 0], ['d41/d-wall@after', 1], ['d41/d-load', 1]] as const)('%s: вход в 2 — правок карты %i', { timeout: 120_000 }, async (name, walls) => {
    const s = await openSession(cat, src, parseAddress(`view=play&state=${name}&modules=${PLAY_MODULES}&cmd=enterProvince:province=2&t=1`));
    expect(s.state.screen.kind).toBe('province');
    expect(s.state.save.game.missions.missions[11].extra[0]).toBe(walls); // число: М12 +0x3c
    expect(s.state.mapEdits?.cells.length ?? 0).toBe(walls ? 3 : 0); // число: FUN_08215c30 — 3 клетки
  });
});
