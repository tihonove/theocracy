// Этап 42, реализатор А (кр. 4): состояния воспроизведения b42/<состояние> (port/states/battles/b42-*.json, пишет
// stages/42-battle-exact-2/src/lab_slice_a.py; файлы — work/42-battle-exact-2/a/, sha256 в описании и в манифесте
// stages/42-battle-exact-2/out/manifest-lab-a.sha256): бои b32 и c2 этапа 30 целиком и моменты находок (кадр — поле frame).
// Открываются видом battle-exact со всеми настоящими модулями; порт ведёт бой записи — кадр момента совпадает с эталоном.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { parseManifest } from '../src/platform/files.ts';
import { buildCatalog, type OracleDesc, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { listedWorkFiles, readBattleDescs, readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { checkFrame } from '../src/lab/battle-exact.ts';
import { attachBattle, battleExactHtml, BATTLE_VIEW } from '../src/app/battle-exact-lab.ts';
import { PLAY_MODULES } from '../src/registry.ts';

/** Состояние → кадр момента (0 — бой целиком). */
const B42: Record<string, number> = { 'b32': 0, 'b32-box': 1799, 'b32-own': 2308, 'b32-end': 2357, 'c2p': 0, 'c2p-end': 1457 }; // число: кадры провинции

const descs = readBattleDescs().filter(d => d.name.startsWith('b42/')) as (OracleDesc & { frame?: number })[];
const ready = descs.filter(d => [...Object.values(d.files), ...Object.values(d.records ?? {})].every(f => workFileStatus(f).status === 'ok'));
const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
};
const cat = buildCatalog(readOracleDescs(), [], descs);
const view = findView(BATTLE_VIEW)!;
const open = (d: OracleDesc, t: number) => openSession(cat, src, parseAddress(
  `view=${BATTLE_VIEW}&state=${d.name}&modules=${PLAY_MODULES}&game=pause&cmd=enterProvince:province=${d.prov}&t=${t}`), undefined, view.open!.bind(view));

describe('описания состояний b42/* (port/states/battles/b42-*.json)', () => {
  it('шесть состояний: start.tsg и срез с sha256 = манифесту этапа; файлы раздаёт дев-сервер; кадр момента в описании', () => {
    expect(descs.map(d => d.name.slice(4)).sort()).toEqual(Object.keys(B42).sort());
    const listed = listedWorkFiles();
    const manifest = new Map(parseManifest(readFileSync(join(repoRoot, 'stages/42-battle-exact-2/out/manifest-lab-a.sha256'), 'utf8')).map(e => [e.path, e.sha256]));
    for (const d of descs) {
      expect(d.recreate, d.name).toMatch(/lab_slice_a\.py/);
      expect(d.frame, d.name).toBe(B42[d.name.slice(4)]);
      expect(d.description, d.name).toContain(`state=${d.name}`);
      for (const f of [d.files.X, d.records!.frames]) { expect(listed.get(f.file), f.file).toEqual(f); expect(manifest.get(f.file), f.file).toBe(f.sha256); }
    }
  });
});

describe.skipIf(!ready.length)('состояния b42 открываются в лаборатории (work/42-battle-exact-2/a; нет — пропуск)', () => {
  it.each(ready.map(d => [d.name, d] as const))('%s: вид battle-exact, все модули настоящие, кадр момента = эталону', async (_n, d) => {
    const s = await open(d, 0);
    const lab = await attachBattle(s);
    const rec = lab.record!;
    const t = d.frame || rec.last;
    for (let i = 0; i < t; i++) s.step();
    const c = checkFrame(s.state, rec);
    expect([c.f, c.recorded || !rec.frames.some(r => r.f === t), c.diffs]).toEqual([t, true, []]);
    const tr = lab.track!;
    expect([tr.from, tr.first]).toEqual([1, null]); // все сверенные кадры до момента — совпали
    expect(battleExactHtml(s, lab)).not.toContain('data-v="diverge"');
  }, 600_000);
});
