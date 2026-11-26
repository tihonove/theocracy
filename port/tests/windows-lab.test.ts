// Критерии 4 и 12 этапа 14 (кусок В): каждый вид окна (src/app/panels/windows-lab.ts) × каждое состояние каталога
// открывается через реестр лаборатории (src/lab/views.ts) на заглушках модулей и даёт кадр 800×600 в node; свои состояния
// (built/prov-hostiles*, states/built/windows.ts) меняют то, что обещают; кадр вида = кадр эталона в окне.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildCatalog, ORIGIN_TITLE, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { moduleRows, openSession } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { WINDOW_STATES } from '../states/built/windows.ts';
import { loadGame } from '../src/core/index.ts';
import { compareRgba, createFrame } from '../src/view/index.ts';
import { WINDOW_LAB_VIEWS, windowLabFrame, windowLabOpts } from '../src/app/panels/windows-lab.ts';
import { hostilesPresent, emulateOff, paintWindows, windowStack } from '../src/app/panels/windows.ts';
import { EXIT_AT, exitFiles } from '../src/view/panels/windows/index.ts';
import { gameFile, workFile } from './lib/data.ts';
import { realmPanelFrame, setState } from './lib/realm-panel-frames.ts';
import { oracleFrame, shellRes } from './lib/shell-frames.ts';
import { V1, v1After, v1Frame, v1Has } from './lib/v1.ts';
import { PROVINCE } from './lib/panel-frames.ts';

const files = diskFiles();
const src: StateSource = {
  files,
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const init = () => loadGame(gameFile('data/campaign/init.dat'));
const st = (id: string) => WINDOW_STATES.find(b => b.id === id)!.build(init());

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

describe('свои состояния этапа 14, кусок В (окна)', () => {
  it('в каталоге, «собрано кодом», с описанием и пометками; меняют то, что обещают', () => {
    expect(WINDOW_STATES.length).toBeGreaterThanOrEqual(2);
    for (const b of WINDOW_STATES) {
      expect(BUILT_STATES).toContain(b);
      const e = cat.find(x => x.id === `built/${b.id}`);
      expect(ORIGIN_TITLE[e!.origin]).toBe('собрано кодом');
      expect(b.description, b.id).toMatch(/📖|✅|❓/);
    }
    const p0 = init().save.game.realm.provinces.items[25], h = st('prov-hostiles'), t6 = st('prov-hostiles-tribe6');
    expect(hostilesPresent(p0, 0)).toBe(false);
    expect(hostilesPresent(h.save.game.realm.provinces.items[25], 0)).toBe(true);
    expect(emulateOff(h, h.save.game.realm.provinces.items[25])).toBe(false);
    expect(emulateOff(t6, t6.save.game.realm.provinces.items[25])).toBe(true);
  });
  it('адрес вида: confirm, off, text, pos, ins, pulse, sel, mouse', () => {
    expect(windowLabOpts(new URLSearchParams('confirm=escape&off=1&text=ab&pos=2&first=0&ins=0&pulse=55&sel=1,2&mouse=2&px=3&py=4')))
      .toMatchObject({ confirm: 'escape', off: 1, text: 'ab', pos: 2, first: 0, ins: 0, pulse: 55, sel: [1, 2], mouse: 2, px: 3, py: 4 });
  });
});

describe('кадр вида лаборатории = кадр эталона (окно)', () => {
  it('win-exit-realm на oracle/s3-built и s6-year: окно (267, 242) 266×116 = кадр quit; win-exit-menu = menu-exit целиком', async () => {
    for (const set of ['realm-s3-built', 'realm-s6-year']) {
      const r = compareRgba(await windowLabFrame(files, 'win-exit-realm', setState(set)), realmPanelFrame(set, 'quit'), { ...EXIT_AT, w: 266, h: 116 }); // число: alap.raw
      expect(r.matched, set).toBe(r.total);
    }
    const m = compareRgba(await windowLabFrame(files, 'win-exit-menu', init()), realmPanelFrame('menu-exit', 'menu-exit'));
    expect(m.matched).toBe(m.total);
  });
  it('win-editrow на oracle/s0-start: окно имени (231, 240) 338×120 = кадр save-name этапа 6 (яркость — из кадра)', async () => {
    const ref = oracleFrame('realm-s0-start', 'save-name');
    let best = 0;
    for (let v = 0; v <= 155; v += 5) { // число: ряд яркости 0…155
      const r = compareRgba(await windowLabFrame(files, 'win-editrow', loadGame(workFile('5-core/saves/s0-start/X.tsg')), { pulse: v }), ref, { x: 231, y: 240, w: 338, h: 120 }); // число: namepnl.raw
      best = Math.max(best, r.matched === r.total ? 1 : 0);
    }
    expect(best).toBe(1);
  });
});

describe.runIf(v1Has('v1-new'))('окно «понизить» в лаборатории (этап 24, замечание 1 валидатора): win-exit-prov&confirm=demote|demote2', () => {
  it('адрес confirm=demote2 разбирается', () => expect(windowLabOpts(new URLSearchParams('confirm=demote2')).confirm).toBe('demote2'));
  // окно — не прямоугольник: в углах и по краю рамки (442 точки из 30 856) видна карта провинции, а она у эталона живёт (люди,
  // анимации) — сверяются непрозрачные точки окна: те, что не зависят от фона (окно порта на чёрном = на белом)
  for (const [kind, frame] of [['demote', 'demote-win'], ['demote2', 'demote2-win']] as const) {
    it(`${kind}: непрозрачные точки окна = кадр эталона этапа 16 v1-new/${frame} (${V1})`, async () => {
      const f = await windowLabFrame(files, 'win-exit-prov', v1After(), { prov: PROVINCE, confirm: kind });
      const w = { confirm: { kind, command: { type: 'menOrder' as const, tribe: 0, province: PROVINCE, men: [], order: 'demote' as const, code: 0x24 } } }; // число: труба 0x24
      const { res } = await shellRes();
      await res.load(exitFiles());
      const on = (c: number) => { const g = createFrame(); g.px.fill(c); paintWindows(g, w, res, null, null); return g; };
      const black = on(0), white = on(0xffff); // число: RGB565 чёрный / белый
      const rect = windowStack(w).at(-1)!.rect;
      const bg = (x: number, y: number) => black.px[y * 800 + x] !== white.px[y * 800 + x]; // число: ширина кадра
      const r = compareRgba(f, v1Frame('v1-new', frame), rect, bg);
      expect(r.total, 'непрозрачных точек').toBeGreaterThan(rect.w * rect.h * 0.98); // число: углы и прозрачные точки рамки — меньше 2 %
      expect(r.matched, JSON.stringify(r.firstDiff)).toBe(r.total);
    });
  }
});

describe('каждый вид окна × каждое состояние каталога — кадр в node на заглушках', () => {
  for (const e of cat) {
    it(`${e.id}: ${WINDOW_LAB_VIEWS.join(', ')}`, async () => {
      for (const id of WINDOW_LAB_VIEWS) {
        const s = await openSession(cat, src, parseAddress(`view=${id}&state=${e.id}&game=pause`));
        expect(moduleRows(s.modules).every(r => r.stub), 'все модули — заглушки').toBe(true);
        const f = fakeEl();
        findView(id)!.render(f.el, s);
        const t0 = Date.now();
        while (!f.s.status.textContent && Date.now() - t0 < 60_000) await new Promise(r => setTimeout(r, 10)); // число: ожидание кадра, мс
        expect(f.s.status.className, `${id} × ${e.id}: ${f.s.status.textContent}`).toBe('');
        expect(f.s.canvas!.px!.length).toBe(800 * 600 * 4); // число: кадр 800×600 RGBA
      }
    }, 120_000); // число: пять видов
  }
});
