// Этап 41, кусок В: состояния лаборатории v41/<сцена> (port/states/battles/v41-*.json, срез stages/41-verify-tails/src/v-lab-slice.ts)
// открываются видом magic-exact; порт ведёт сцену записи (люди консоли, приказы, hp := 0 подмостков) и сходится с ней в каждом
// кадре (ГСЧ, позиции, жизни) и по заклинаниям ufoList. Записи — work/41-verify-tails/v (нет — пропуск); описания — в git.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildCatalog, type OracleDesc, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { listedWorkFiles, readBattleDescs, readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { portFrameOf } from '../src/lab/battle-exact.ts';
import { portSpells, recordSpells } from '../src/lab/magic-exact.ts';
import { attachMagic, MAGIC_VIEW } from '../src/app/magic-exact-lab.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { V41 } from './lib/v41-magic.ts';

const files = diskFiles();
const view = findView(MAGIC_VIEW)!;
const src: StateSource = {
  files,
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
};
const descs = readBattleDescs().filter(d => d.name.startsWith('v41/'));
const ready = descs.filter(d => [...Object.values(d.files), ...Object.values(d.records ?? {})].every(f => workFileStatus(f).status === 'ok'));
const cat = buildCatalog(readOracleDescs(), [], descs);
const openScene = (d: OracleDesc, t: number) => openSession(cat, src, parseAddress(
  `view=${MAGIC_VIEW}&state=${d.name}&modules=${PLAY_MODULES}&game=pause&cmd=enterProvince:province=${d.prov}&t=${t}`), undefined, view.open!.bind(view));

describe('описания состояний v41/* (в git)', () => {
  it('у каждой сцены куска — состояние; провинция 25, start.tsg и срез с sha256, файлы раздаёт дев-сервер', () => {
    const names = new Set(descs.map(d => d.name));
    for (const n of Object.keys(V41)) expect(names.has(`v41/${n.slice('v41-'.length)}`), n).toBe(true);
    const listed = listedWorkFiles();
    for (const d of descs) {
      expect(d.prov, d.name).toBe(25);
      expect(d.recreate, d.name).toMatch(/v-lab-slice\.ts/);
      for (const f of [d.files.X, d.records!.frames]) { expect(f.sha256).toMatch(/^[0-9a-f]{64}$/); expect(listed.get(f.file)).toEqual(f); }
    }
  });
});

describe.skipIf(!ready.length)('сцены куска В в лаборатории (work/41-verify-tails/v; нет — пропуск)', () => {
  it.each(ready.map(d => [d.name, d] as const))('%s: порт ведёт сцену записи, все кадры и заклинания сходятся', async (n, d) => {
    const s = await openScene(d, 0);
    const lab = await attachMagic(s);
    const rec = lab.record!;
    let spellsFirst: number | null = null;
    for (let i = 0; i <= rec.last + 1; i++) {
      s.step();
      const f = portFrameOf(s.state, rec.prov);
      if (f < 1 || f > rec.last) continue;
      const b = recordSpells(rec, f);
      if (!b) continue;
      if (spellsFirst === null && portSpells(s.state, rec.prov).join('|') !== b.join('|')) spellsFirst = f;
    }
    const t = lab.battle.track!;
    console.log(`${n}: сверено ${t.compared}/${rec.frames.length}; первый расходящийся ${t.first ?? 'нет'}; заклинания — ${spellsFirst ?? 'до конца'}`);
    expect([t.from, t.compared]).toEqual([1, rec.frames.length]);
    expect([t.first, spellsFirst]).toEqual([null, null]);
  }, 600_000);
});
