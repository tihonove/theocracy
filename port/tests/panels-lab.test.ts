// Критерий 4 и 12 этапа 14: каждый вид панели (src/app/panel-lab.ts) × каждое состояние каталога открывается через реестр
// лаборатории (src/lab/views.ts — тот же код, что в браузере) на заглушках модулей и даёт кадр 800×600 в node; свои
// состояния этапа (built/panels-*, states/built/panels.ts) — не меньше 6 и меняют то, что обещают.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildCatalog, ORIGIN_TITLE, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { moduleRows, openSession } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { PANEL_STATES } from '../states/built/panels.ts';
import { loadGame } from '../src/core/index.ts';
import { AppSession } from '../src/app/session.ts';
import { PANEL_LAB_VIEWS, panelLabCtx, panelLabFrame } from '../src/app/panel-lab.ts';
import { provincePanelFiles, BUILD_PANEL, BLD_PANEL, panelRegions, selectedBuilding, groupFractions, selectedMen } from '../src/view/panels/index.ts';
import { gameFile } from './lib/data.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());

/** Контейнер вида: canvas с getContext/putImageData и строка состояния (как в tests/lab-frame-views.test.ts). */
function fakeEl() {
  const st = { canvas: null as null | { dataset: Record<string, string>; puts: number; px: Uint8ClampedArray | null }, status: { textContent: '', className: '' } };
  const el = {
    set innerHTML(_v: string) {
      const c = { dataset: {} as Record<string, string>, puts: 0, px: null as Uint8ClampedArray | null };
      st.canvas = c; st.status = { textContent: '', className: '' };
      (c as unknown as { getContext(): unknown }).getContext = () => ({
        createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
        putImageData: (img: { data: Uint8ClampedArray }) => { c.puts++; c.px = img.data; },
      });
    },
    querySelector(sel: string) { return sel.startsWith('canvas') ? st.canvas : sel === '#frame-status' ? st.status : null; },
  };
  return { el: el as unknown as HTMLElement, st };
}

describe('свои состояния этапа 14 (панели провинции)', () => {
  it('не меньше 6, в каталоге, «собрано кодом», с описанием и пометками', () => {
    expect(PANEL_STATES.length).toBeGreaterThanOrEqual(6);
    for (const b of PANEL_STATES) {
      expect(BUILT_STATES).toContain(b);
      const e = cat.find(x => x.id === `built/${b.id}`);
      expect(e, b.id).toBeDefined();
      expect(ORIGIN_TITLE[e!.origin]).toBe('собрано кодом');
      expect(b.description, b.id).toMatch(/📖|✅|❓/);
    }
  });
  const init = () => loadGame(gameFile('data/campaign/init.dat'));
  const st = (id: string) => PANEL_STATES.find(b => b.id === id)!.build(init());
  it('panels-all-enabled / none-enabled: кнопок в сетке 24 (+10 пирамид) / 0', async () => {
    const app = await AppSession.open(diskFiles());
    for (const [id, page, n] of [['panels-all-enabled', 0, 24], ['panels-all-enabled', 1, 10], ['panels-none-enabled', 0, 0]] as const) {
      await panelLabFrame(app.files, 'panel-build', st(id), { page });
      const c = panelLabCtx(app, st(id), 'panel-build', { page });
      await app.res.load([...provincePanelFiles(c)]);
      expect(panelRegions(BUILD_PANEL, c).filter(r => r.id.startsWith('build-') && r.id !== 'build-page').length, `${id} ${page}`).toBe(n);
    }
  });
  it('panels-construction: выделенный храм — стройка; panels-wounded: полосы группы на половину', async () => {
    const app = await AppSession.open(diskFiles());
    const c = panelLabCtx(app, st('panels-construction'), 'panel-bld', {});
    expect(selectedBuilding(c)!.underConstruction).toBe(1);
    // стройка: картинка — своя по типу (bossu-c1 — только улучшенный дворец), поверх надпись Under Construction (small_1pix) ✅ кадры bld-s1-orders
    expect(BLD_PANEL.elements(c).some(e => e.kind === 'custom' && e.files?.(c).includes('data/fonts/small_1pix.mft'))).toBe(true);
    const w = panelLabCtx(app, st('panels-wounded'), 'panel-men', {});
    const [hp, sta, xp] = groupFractions(selectedMen(w));
    expect(hp).toBeGreaterThan(0.45); expect(hp).toBeLessThanOrEqual(0.5); // число: половина (усечение)
    expect(sta).toBeLessThanOrEqual(0.5); // число: половина
    expect(xp).toBe(0.5); // число: 500 / 1000
  });
});

describe('каждый вид панели × каждое состояние каталога — кадр в node на заглушках', () => {
  for (const e of cat) {
    it(`${e.id}: ${PANEL_LAB_VIEWS.join(', ')}`, async () => {
      for (const id of PANEL_LAB_VIEWS) {
        const s = await openSession(cat, src, parseAddress(`view=${id}&state=${e.id}&game=pause`));
        expect(moduleRows(s.modules).every(r => r.stub), 'все модули — заглушки').toBe(true);
        const f = fakeEl();
        findView(id)!.render(f.el, s);
        const t0 = Date.now();
        while (!f.st.status.textContent && Date.now() - t0 < 60_000) await new Promise(r => setTimeout(r, 10)); // число: ожидание кадра, мс
        expect(f.st.status.className, `${id} × ${e.id}: ${f.st.status.textContent}`).toBe('');
        expect(f.st.canvas!.px!.length).toBe(800 * 600 * 4); // число: кадр 800×600 RGBA
      }
    }, 300_000); // число: пять видов, провинция — загрузка карты и тумана
  }
});
