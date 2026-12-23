// Этап 90: вид лаборатории `realm-letter` и состояния built/letter-* (states/built/power-letter.ts) — открываются адресом
// лаборатории, кадр считается в node; снимки (sha256 кадра) — регрессия картинки; с эталоном область окна сверяет
// power-letter-oracle.test.ts. В каждом состоянии письмо приходит в первые же сутки.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { realmPanelLabFrame, realmPanelLabOpts, realmPanelLabState } from '../src/app/panels/realm-lab.ts';
import { resolveModules, stepInPlace } from '../src/core/index.ts';
import { parseAddress } from '../src/lab/address.ts';
import { buildEnv } from '../src/lab/build-env.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { openSession } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { REGISTRY } from '../src/registry.ts';
import { LETTER_AT } from '../src/view/panels/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { LETTER_STATES } from '../states/built/power-letter.ts';
import { selap } from './lib/realm.ts';

const files = diskFiles();
const src: StateSource = { files, work: async () => null, human: () => null };
const cat = buildCatalog([]);
const SPEC = 'economy=original,realm=original,ai=original,missions=original';
/** Состояние, адрес вида → держава и отношение «до» в окне; письма первых суток. */
const CASES: [state: string, addr: string, tribe: number, before: number, day: number[]][] = [
  ['letter-war', '', 2, 3, [2]], ['letter-allied', '', 2, 5, [2]], ['letter-friendly', '', 2, 4, [2]], ['letter-hostile', '', 2, 2, [2]], // число: Yaxuna; отношения
  ['letter-queue', 'sel=5', 5, 3, [2, 4, 5]], ['letter-fast', 'before=5', 2, 5, [2]], // число: Teotitlan; союз
];

describe('вид realm-letter и состояния этапа 90', () => {
  it('состояния в каталоге (≥ 5), с пометками; вид в реестре', () => {
    expect(LETTER_STATES.length).toBeGreaterThanOrEqual(5);
    for (const b of LETTER_STATES) { expect(BUILT_STATES).toContain(b); expect(b.description).toMatch(/📖|✅|❓/); }
    expect(findView('realm-letter')).toBeDefined();
    expect(CASES.map(c => c[0])).toEqual(LETTER_STATES.map(b => b.id));
  });
  for (const [state, addr, tribe, before, day] of CASES) {
    it(`${state} ${addr}: окно державы ${tribe}, письма первых суток`, async () => {
      const s = await openSession(cat, src, parseAddress(`view=realm-letter&state=built/${state}&game=pause${addr && `&${addr}`}`));
      const o = realmPanelLabOpts(new URLSearchParams(addr));
      expect(realmPanelLabState('realm-letter', s.state, o).letter).toEqual({ tribe, code: 6, before }); // число: код письма о войне
      const f = await realmPanelLabFrame(files, 'realm-letter', s.state, o), w = f.width;
      expect([w, f.height]).toEqual([800, 600]); // число: кадр
      expect(createHash('sha256').update(f.px).digest('hex')).toMatchSnapshot();
      const box = createHash('sha256');
      for (let y = 0; y < 258; y++) { const i = (LETTER_AT.y + y) * w + LETTER_AT.x; box.update(new Uint8Array(f.px.slice(i, i + 405).buffer)); } // число: box1.raw 405×258
      expect(box.digest('hex')).toMatchSnapshot('окно');
      const st = structuredClone(s.state), env = await buildEnv(files), got: number[] = [];
      st.timer.locks = 0;
      for (let dtUs = st.save.game.realm.msPerDay * 1000; ; dtUs = 0) { // число: мс → мкс
        for (const e of stepInPlace(st, { dtUs }, resolveModules(SPEC, REGISTRY), selap(), env.world)) if (e.type === 'diplomacyLetter') got.push(e.tribe);
        if (!st.dayRest?.letter) break;
      }
      expect(got).toEqual(day);
    }, 120_000);
  }
});
