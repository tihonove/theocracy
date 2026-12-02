// Этап 41, кусок Г: состояния воспроизведения в каталоге и лаборатории — built/g41-site-foreign, built/g41-m11-foreign-key
// (states/built/verify-41g.ts) и g41/g-m3 (сцена эталона, port/states/battles/g41-g-m3.json; файлы — work/41-verify-tails/g,
// sha256 — в манифесте stages/41-verify-tails/out/manifest-part-g.sha256).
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
import { playLabFrame } from '../src/app/playthrough-lab.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { defaultParams } from '../src/core/index.ts';
import { computeVisibility, sceneMap, screenFiles } from '../src/view/province/index.ts';
import { Resources } from '../src/view/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { VERIFY41G_STATES } from '../states/built/verify-41g.ts';

const files = diskFiles();
const descs = readBattleDescs().filter(d => d.name.startsWith('g41/'));
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs(), [], descs);
const FOE = 3; // число: чужое племя состояния g41-site-foreign

describe('verify-41g: состояния в каталоге и лаборатории', () => {
  it('built/g41-*: в каталоге; g41-site-foreign — три чужие постройки разной формы, светлые (кольцо) в тумане ядра', async () => {
    for (const b of VERIFY41G_STATES) expect(BUILT_STATES).toContain(b);
    const s = await openSession(cat, src, parseAddress('view=play&state=built/g41-site-foreign&t=1'));
    const f = await playLabFrame(s.files, s.state);
    expect(f.px.reduce((a, v) => a + (v ? 1 : 0), 0)).toBeGreaterThan(800 * 300); // число: кадр в основном не чёрный
    const g = s.state.save.game, p = g.realm.provinces.items[25]; // число: провинция 25
    const foe = p.buildings.filter(b => b.tribe === FOE);
    expect(new Set(foe.map(b => `${b.w}x${b.h}`)).size).toBe(3); // число: три формы
    const res = new Resources(files);
    await res.load(screenFiles(p));
    const m = sceneMap(res, p);
    const v = computeVisibility({ province: p, terrain: m.flags, grid: m.grid, tribes: g.tribes, playerTribe: g.playerTribe,
      params: { VRADIUS_PERCENT_IN_FOREST: defaultParams().VRADIUS_PERCENT_IN_FOREST } });
    for (const b of foe) expect(v.litBuilding[p.buildings.indexOf(b)], `${b.index}`).toBe(1); // рядом свои — клетки следа видны
  }, 180_000);

  it('built/g41-m11-foreign-key: ключ у воина Teotitlan в центре тайла стены, людей игрока там нет', async () => {
    const s = await openSession(cat, src, parseAddress('view=missions&state=built/g41-m11-foreign-key'));
    const p = s.state.save.game.realm.provinces.items[2]; // число: провинция М11
    const holders = p.men.flatMap(l => [...l.groups.flatMap(x => [x.leader, ...x.members]), ...l.singles]).filter(m => m.items.some(it => it.type === 47)); // число: Symbol_of_Power
    expect(holders.map(m => [m.tribe, m.x, m.y])).toEqual([[5, 117, 297]]); // число: племя 5, центр тайла (0x27, 99)
    expect(missionTablesHtml(s.state)).toContain('id="missions-list"');
  }, 120_000);

  it('g41/g-m3 (эталон): «до» и «после» в каталоге, sha256 = манифесту куска Г; открывается видом missions', async () => {
    expect(descs.map(d => d.name)).toEqual(['g41/g-m3']);
    const listed = listedWorkFiles();
    const manifest = new Map(parseManifest(readFileSync(join(repoRoot, 'stages/41-verify-tails/out/manifest-part-g.sha256'), 'utf8')).map(e => [e.path, e.sha256]));
    for (const f of Object.values(descs[0].files)) {
      expect(listed.get(f.file), f.file).toEqual(f);
      expect(manifest.get(`work/${f.file}`), f.file).toBe(f.sha256);
    }
    if (Object.values(descs[0].files).every(f => workFileStatus(f).status === 'ok')) {
      const s = await openSession(cat, src, parseAddress(`view=missions&state=g41/g-m3&modules=${PLAY_MODULES}`));
      expect(missionTablesHtml(s.state)).toContain('id="missions-list"');
    }
  }, 120_000);
});
