// Этап 50, реализатор К: состояния воспроизведения (states/built/feedback-50.ts) в каталоге и лаборатории — открываются по
// адресу с командами (как в description) и дают то, что описано.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { menOf, type Man, type Province } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB50_HUT, FB50_STATES, FB50_WOODC } from '../states/built/feedback-50.ts';

const files = diskFiles();
const HOME = 25; // число: Halls of Freedom
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const open = (id: string, cmd: string, t: number) => openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}${cmd}&t=${t}`));

describe('состояния воспроизведения этапа 50 (К): каталог и лаборатория', () => {
  it('в каталоге — одно', () => { expect(FB50_STATES.length).toBe(1); for (const b of FB50_STATES) expect(BUILT_STATES).toContain(b); }); // число: состояний
  it('fb50-hut-woodc: вход, 300 тактов — внутри хижины 8 (мест 8), двое её лесорубов снаружи; до этапа 50 — 10', async () => {
    const s = await open('fb50-hut-woodc', '', 300); // число: такты
    const p = s.state.save.game.realm.provinces.items[HOME];
    const hut = p.buildings.find(b => b.index === FB50_HUT)!;
    const mine = allMen(p).filter(m => m.workBuilding === FB50_HUT && m.caste === 19); // число: Woodc
    expect(mine.length).toBe(FB50_WOODC);
    expect([hut.menInside, mine.filter(m => m.building === FB50_HUT).length]).toEqual([8, 8]); // число: HUT_ROOM_FOR_PEOPLE
  }, 300_000);
});
