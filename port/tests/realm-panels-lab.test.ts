// Критерии 4 и 12 этапа 14 (кусок Б): каждый вид окна Realm (src/app/panels/realm-lab.ts) × каждое состояние каталога
// открывается через реестр лаборатории (src/lab/views.ts) на заглушках модулей и даёт кадр 800×600 в node; свои состояния
// (built/realm-*, states/built/realm-panels.ts) — не меньше 4 и меняют то, что обещают; кадр вида = кадр эталона в окне.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildCatalog, ORIGIN_TITLE, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { moduleRows, openSession } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { REALM_PANEL_STATES } from '../states/built/realm-panels.ts';
import { loadGame } from '../src/core/index.ts';
import { compareRgba } from '../src/view/index.ts';
import { REALM_PANEL_LAB_VIEWS, realmPanelLabFrame, realmPanelLabOpts, realmPanelLabState } from '../src/app/panels/realm-lab.ts';
import { DIP_AT, DIP_SIZE, knownTribes, SETTINGS_AT, SETTINGS_SIZE, STORAGE_AT, STORAGE_SIZE, relationTo } from '../src/view/panels/index.ts';
import { gameFile } from './lib/data.ts';
import { realmPanelFrame, setState } from './lib/realm-panel-frames.ts';

const files = diskFiles();
const src: StateSource = {
  files,
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const init = () => loadGame(gameFile('data/campaign/init.dat'));
const st = (id: string) => REALM_PANEL_STATES.find(b => b.id === id)!.build(init());

function fakeEl() {
  const s = { canvas: null as null | { dataset: Record<string, string>; px: Uint8ClampedArray | null }, status: { textContent: '', className: '' } };
  const el = {
    set innerHTML(_v: string) {
      const c = { dataset: {} as Record<string, string>, px: null as Uint8ClampedArray | null };
      s.canvas = c; s.status = { textContent: '', className: '' };
      (c as unknown as { getContext(): unknown }).getContext = () => ({
        createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
        putImageData: (img: { data: Uint8ClampedArray }) => { c.px = img.data; },
      });
    },
    querySelector(sel: string) { return sel.startsWith('canvas') ? s.canvas : sel === '#frame-status' ? s.status : null; },
  };
  return { el: el as unknown as HTMLElement, s };
}

describe('свои состояния этапа 14, кусок Б (панели Realm)', () => {
  it('не меньше 4, в каталоге, «собрано кодом», с описанием и пометками', () => {
    expect(REALM_PANEL_STATES.length).toBeGreaterThanOrEqual(4);
    for (const b of REALM_PANEL_STATES) {
      expect(BUILT_STATES).toContain(b);
      const e = cat.find(x => x.id === `built/${b.id}`);
      expect(e, b.id).toBeDefined();
      expect(ORIGIN_TITLE[e!.origin]).toBe('собрано кодом');
      expect(b.description, b.id).toMatch(/📖|✅|❓/);
    }
  });
  it('меняют то, что обещают: лимиты, отношения, настройки', () => {
    expect(st('realm-storage-limits').save.game.realm.provinces.items[25].storageLimit.slice(0, 6)).toEqual([0, 7, 250, 1000, 12345, 99999]);
    const rel = st('realm-relations');
    expect(knownTribes(rel, 0)).toEqual([1, 2, 3, 4, 5]);
    expect([1, 2, 3, 4, 5].map(i => relationTo(rel, 0, i))).toEqual([1, 2, 3, 4, 5]);
    expect(relationTo(st('realm-allied'), 1, 0)).toBe(5);
    expect(knownTribes(st('realm-war'), 0)).toEqual([1, 3]);
    expect(knownTribes(st('realm-no-contact'), 0)).toEqual([]);
    expect(st('realm-settings').settings).toMatchObject({ value51: 150, volume: 200, ambient: 300, unkLast: 0 });
  });
  it('адрес вида: dialog, sel, jewels, mode, open, limit', () => {
    const s = st('realm-relations');
    const o = realmPanelLabOpts(new URLSearchParams('dialog=declareWar&sel=3&jewels=5&mode=1&open=1&limit=1&prov=25&px=1&py=2'));
    expect(o).toMatchObject({ dialog: 'declareWar', sel: 3, jewels: 5, mode: 1, open: 1, limit: 1, prov: 25, px: 1, py: 2 });
    expect(realmPanelLabState('realm-diplomacy', s, o).diplomacy).toMatchObject({ sel: 3, dialog: { action: 'declareWar', jewels: 5 } });
    expect(realmPanelLabState('realm-storage', s, o).mode).toBe(1);
    expect(realmPanelLabState('realm-info', s, o)).toMatchObject({ info: 25, storage: { province: 25 } });
    expect(realmPanelLabState('realm-info', s, {}).mode).toBe(2);
  });
});

describe('кадр вида лаборатории = кадр эталона (окно; курсор — как у эталона)', () => {
  it('realm-settings / realm-storage / realm-diplomacy на oracle/s3-built и s6-year', async () => {
    for (const set of ['realm-s3-built', 'realm-s6-year']) {
      const s = setState(set);
      for (const [view, name, rect] of [
        ['realm-settings', 'settings', { ...SETTINGS_AT, ...SETTINGS_SIZE }],
        ['realm-storage', 'storage', { ...STORAGE_AT, ...STORAGE_SIZE }],
        ['realm-diplomacy', 'diplomacy', { ...DIP_AT, ...DIP_SIZE }],
      ] as const) {
        const r = compareRgba(await realmPanelLabFrame(files, view, s), realmPanelFrame(set, name), rect);
        expect(r.matched, `${set} ${view}`).toBe(r.total);
      }
    }
  });
});

describe('каждый вид окна Realm × каждое состояние каталога — кадр в node на заглушках', () => {
  for (const e of cat) {
    it(`${e.id}: ${REALM_PANEL_LAB_VIEWS.join(', ')}`, async () => {
      for (const id of REALM_PANEL_LAB_VIEWS) {
        const s = await openSession(cat, src, parseAddress(`view=${id}&state=${e.id}&game=pause`));
        expect(moduleRows(s.modules).every(r => r.stub), 'все модули — заглушки').toBe(true);
        const f = fakeEl();
        findView(id)!.render(f.el, s);
        const t0 = Date.now();
        while (!f.s.status.textContent && Date.now() - t0 < 60_000) await new Promise(r => setTimeout(r, 10)); // число: ожидание кадра, мс
        expect(f.s.status.className, `${id} × ${e.id}: ${f.s.status.textContent}`).toBe('');
        expect(f.s.canvas!.px!.length).toBe(800 * 600 * 4); // число: кадр 800×600 RGBA
      }
    }, 120_000); // число: четыре вида
  }
});
