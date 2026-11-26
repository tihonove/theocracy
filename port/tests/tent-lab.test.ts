// Этап 24, кусок Г: вид лаборатории tent-hand (src/app/tent-lab.ts) и состояния каталога built/tent-near, built/tent-far —
// открываются адресом лаборатории, кадр считается в node; призрак вида — те же пиксели, что кадры эталона tent_frames.py.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { loadGame } from '../src/core/index.ts';
import { tentLabFrame, tentLabOpts } from '../src/app/tent-lab.ts';
import { TENT } from '../src/app/panels.ts';
import { frameToRgba } from '../src/view/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { TENT_STATES } from '../states/built/tent.ts';
import { gameFile, workDir } from './lib/data.ts';

const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const q = (s: string) => tentLabOpts(new URLSearchParams(s));
const built = (id: string) => TENT_STATES.find(b => b.id === id)!.build(loadGame(gameFile('data/campaign/init.dat')));
const DIR = join(workDir(), '24-ui-tails/tent');

describe('вид tent-hand и состояния этапа 24 (кусок Г)', () => {
  it('состояния в каталоге (≥ 2), с пометками; вид в реестре лаборатории; адрес', () => {
    expect(TENT_STATES.length).toBeGreaterThanOrEqual(2);
    for (const b of TENT_STATES) { expect(BUILT_STATES).toContain(b); expect(b.description).toMatch(/📖|✅|❓/); }
    expect(findView('tent-hand')).toBeDefined();
    expect(q('at=350,480&type=5&v=1')).toMatchObject({ at: [350, 480], type: 5, v: 1 }); // число: точка, тип, вид
    expect(q('at=1')).not.toHaveProperty('at');
  });

  it('клетки и коды места — как метки эталона (tent 01, 02, 04, 05, 06); строка вида; курсор вне окна — призрака нет', async () => {
    const near = built('tent-near'), far = built('tent-far');
    const cases: [typeof near, string, [number, number], boolean][] = [
      [near, 'at=350,480', [41, 79], true], [near, 'at=200,480', [39, 79], false], [near, 'at=60,470', [37, 78], false], // число: метки tent 01, 02, 04
      [far, 'at=300,480', [36, 105], true], [far, 'at=300,120', [36, 45], false], // число: метки tent 05, 06
    ];
    for (const [st, a, cell, ok] of cases) {
      const r = await tentLabFrame(files, st, q(a));
      expect(r.run.ghost, a).toMatchObject({ type: TENT, x: cell[0], y: cell[1], ok });
      expect(r.status).toMatch(ok ? /место: годно; щелчок: build/ : /место: нельзя \(\d: .+\); щелчок: warning_bldplace_\w+ в полосу, cannot — в руке/);
    }
    expect((await tentLabFrame(files, near, q('at=200,480'))).run.code).toBe(3); // число: «Cannot close down areas»
    expect((await tentLabFrame(files, near, q('at=700,300'))).run.ghost).toBeNull(); // число: над боковой панелью (окно 640)
    const off = await tentLabFrame(files, near, q('at=400,590'));
    expect(off.run.ghost).toBeNull();
    expect(off.status).toContain('призрака нет');
  }, 120_000);

  it.skipIf(!existsSync(join(DIR, '01-near-ok.png')))('кадр вида = кадр эталона по пикселям призрака (кроме курсора эталона)', async () => {
    for (const [id, a, png] of [['tent-near', 'at=350,480', '01-near-ok.png'], ['tent-near', 'at=200,480', '02-near-bad.png'], ['tent-far', 'at=300,480', '05-far-ok.png']] as const) {
      const r = await tentLabFrame(files, built(id), q(a));
      const b = readFileSync(join(DIR, png)), ref = decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)), mine = frameToRgba(r.f);
      const [px, py] = q(a).at!;
      let n = 0, same = 0;
      for (let y = py - 40; y < py - 10; y++) for (let x = px - 60; x < px + 60; x++) { // число: полоса над курсором — внутри призрака
        const i = (y * 800 + x) * 4; // число: ширина кадра
        n++; if (mine[i] === ref.rgba[i] && mine[i + 1] === ref.rgba[i + 1] && mine[i + 2] === ref.rgba[i + 2]) same++;
      }
      expect(same / n, png).toBeGreaterThan(0.95); // число: доля — под призраком на краях люди и трава вне картинки
    }
  }, 120_000);

  it('лаборатория открывает адрес view=tent-hand&state=built/tent-near', async () => {
    const s = await openSession(cat, src, parseAddress('view=tent-hand&state=built/tent-near&at=350,480'));
    expect(s.state.save.game.realm.provinces.items[25]).toMatchObject({ enterView: 0, panelToggle: 1 });
  }, 120_000);
});
