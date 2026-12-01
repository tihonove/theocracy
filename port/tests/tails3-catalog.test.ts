// Этап 40, сборка (критерий 4): все состояния этапа (built/t40-*: куски А, Б, В, Г) — в каталоге «собрано кодом», с описанием,
// и открываются сессией лаборатории (адрес view=play&state=built/<id>) на заглушках остальных модулей. Виды каждого куска на этих
// состояниях — tests/sound/sound-40-lab, tails3-realm-lab, tails3-lab, tails3-far-spell («лаборатория»).
import { describe, expect, it } from 'vitest';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { moduleRows, openSession } from '../src/lab/session.ts';
import { readOracleDescs } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';

const IDS = [
  't40-snd-barracks', 't40-snd-sun2', 't40-snd-attacked', 't40-snd-shell', // кусок А
  't40-realm-army', 't40-realm-caravan', 't40-realm-route', // кусок Б
  't40-units-six', 't40-slaves-many', 't40-pyramid-slaves', 't40-team-commanders', 't40-team-lonely', 't40-edu-governor', // кусок В
  't40-far-moon', 't40-far-group', // кусок Г
];
const src: StateSource = { files: diskFiles(), work: async () => null, human: () => null };
const cat = buildCatalog(readOracleDescs());

describe('состояния этапа 40 в каталоге и лаборатории', () => {
  it('в каталоге ровно эти t40-* (не меньше 10), у каждого описание', () => {
    const got = cat.filter(e => e.id.startsWith('built/t40-'));
    expect(got.map(e => e.id.replace(/^built\//, '')).sort()).toEqual([...IDS].sort());
    expect(got.length).toBeGreaterThanOrEqual(10); // число: критерий 4
    for (const e of got) { expect(e.description.length, e.id).toBeGreaterThan(0); expect(e.title.length, e.id).toBeGreaterThan(0); }
  });
  for (const id of IDS)
    it(`${id}: открывается сессией лаборатории на заглушках`, async () => {
      const s = await openSession(cat, src, parseAddress(`view=play&state=built/${id}`));
      expect(s.entry.id).toBe(`built/${id}`);
      expect(moduleRows(s.modules).every(r => r.stub)).toBe(true);
      expect(s.state.save.game.realm.provinces.items.length).toBeGreaterThan(0);
    }, 120_000);
});
