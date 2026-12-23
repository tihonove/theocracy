// Этап 94: состояния built/vision-* (states/built/ally-vision.ts) и вид `realm-vision` — открываются адресом лаборатории, открытые
// провинции и кадр (sha256) — снимки; застывший обзор после загрузки пересчитывается. Против эталона — ally-vision-oracle.test.ts.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { openProvinces, realmVisionLabRender } from '../src/app/realm-vision-lab.ts';
import { loadGame, realmMapDraw, realmMapReset, saveGame } from '../src/core/index.ts';
import { parseAddress } from '../src/lab/address.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { openSession } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { VISION_STATES } from '../states/built/ally-vision.ts';

const files = diskFiles();
const src: StateSource = { files, work: async () => null, human: () => null };
const cat = buildCatalog([]);
const open = async (id: string) => (await openSession(cat, src, parseAddress(`view=realm-vision&state=built/${id}&game=pause`))).state;
/** Застывший обзор: сброс карты его изменит. */
const STALE = ['vision-ally-war', 'vision-unit-gone'];

describe('обзор провинций: состояния и вид realm-vision', () => {
  it('состояния в каталоге (≥ 5), с пометками; вид в реестре', () => {
    expect(VISION_STATES.length).toBeGreaterThanOrEqual(5); // число: критерий 3
    for (const b of VISION_STATES) { expect(BUILT_STATES).toContain(b); expect(b.description).toMatch(/📖|✅|❓/); }
    expect(findView('realm-vision')).toBeDefined();
  });
  for (const { id } of VISION_STATES) {
    it(`${id}: открытые провинции, кадр; пересчёт меняет только застывший обзор`, async () => {
      const s = await open(id), was = openProvinces(s);
      expect(was).toMatchSnapshot('открыты');
      const f = await realmVisionLabRender(files, s);
      expect([f.width, f.height]).toEqual([800, 600]); // число: кадр
      expect(createHash('sha256').update(f.px).digest('hex')).toMatchSnapshot('кадр');
      const back = loadGame(saveGame(s)); // файл хранит обзор как есть, после загрузки его пересчитает первый кадр Realm
      expect(openProvinces(back)).toEqual(was);
      realmMapDraw(back);
      realmMapReset(s); realmMapDraw(s);
      expect(openProvinces(back)).toEqual(openProvinces(s));
      expect(openProvinces(s).join() !== was.join()).toBe(STALE.includes(id));
    }, 120_000); // число: мс
  }
  it('союзник объявил войну: открыто то же, что при союзе; после сброса — меньше', async () => {
    const [ally, war, loaded] = await Promise.all(['vision-ally', 'vision-ally-war', 'vision-ally-loaded'].map(open));
    expect(openProvinces(war!)).toEqual(openProvinces(ally!));
    expect(openProvinces(loaded!).length).toBeLessThan(openProvinces(ally!).length);
  }, 120_000); // число: мс
});
