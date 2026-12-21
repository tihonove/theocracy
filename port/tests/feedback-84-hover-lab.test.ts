// Этап 84, замечание 55: вид лаборатории `hover` (src/app/hover-lab.ts) и состояния каталога built/fb84-* (states/built/feedback-84.ts)
// — открываются адресом лаборатории, кадр считается в node. Снимки — регрессия картинки (sha256 кадра по случаю); по каждому
// случаю ещё и смысл: кто под курсором, есть ли рамка, сколько её пикселей (с отсечением окном), курсор. Кадры случаев —
// в work/84-feedback-21/lab/*.png (для глаз; не в git).
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { encodePng } from '@loaders/node/png.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { hoverLabFrame, hoverLabOpts } from '../src/app/hover-lab.ts';
import { frameToRgba, type Frame } from '../src/view/index.ts';
import { hoverRect, mapWindow, menOnMap } from '../src/view/province/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB84_COMMANDER, FB84_FOE, FB84_OWN, FB84_STATES } from '../states/built/feedback-84.ts';
import { workDir } from './lib/data.ts';

const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const OUT = join(workDir(), '84-feedback-21/lab');
const sha = (f: Frame) => createHash('sha256').update(f.px).digest('hex');
const BLUE = [49, 48, 255]; // число: 0xff3030 в кадре
const blue = (f: Frame) => { const q = frameToRgba(f); let n = 0; for (let i = 0; i < q.length; i += 4) if (q[i] === BLUE[0] && q[i + 1] === BLUE[1] && q[i + 2] === BLUE[2]) n++; return n; };
// Число синих пикселей — периметр рамки без того, что закрыл курсор (рисуется поверх): 20×30 — 96, под курсором «ход» у
// точки (112, 184) / (291, 290) остаётся 80, у раба 18×28 — 73, у врага — 82: те же числа, что в кадрах A2, A3, A4, B-n06/07
// эталона (out/research.md, analysis.txt) ✅.

interface Case { state: string; addr: string; atMan?: number; who: 'man' | 'building' | null; man?: number; rect: number | 'clip' | 0; pointer?: string; note: string }
const CASES: Case[] = [
  { state: 'fb84-start', addr: 'panel=1&at=112,184', who: 'man', rect: 80, note: 'свой (разведчик), никто не выделен — A2' }, // число: 96 периметра 20×30 минус 16 под курсором — как в кадре A2 эталона (80)
  { state: 'fb84-start', addr: 'panel=1&at=577,368', who: 'man', rect: 73, note: 'раб 18×28 — A4' }, // число: 88 периметра 18×28 минус под курсором — как в кадре A4 (73)
  { state: 'fb84-start', addr: 'panel=1&at=520,150', who: 'building', rect: 0, note: 'храм: блок постройки, рамки нет — A5' },
  { state: 'fb84-start', addr: 'panel=1&at=400,590', who: null, rect: 0, note: 'курсор на полосе — никого' },
  { state: 'fb84-start', addr: 'panel=1&at=720,330', who: null, rect: 0, note: 'над боковой панелью — никого (U-open)' },
  { state: 'fb84-sel', addr: 'panel=1&selmen=f8&at=112,184', who: 'man', rect: 80, note: 'выделен командир, наведён разведчик — A9' },
  { state: 'fb84-sel', addr: 'panel=1&selmen=f8&at=291,290', who: 'man', man: FB84_COMMANDER, rect: 80, note: 'выделенный сам под курсором — A10' },
  { state: 'fb84-sel', addr: 'panel=1&selmen=f8&at=112,184&drag=1', who: 'man', rect: 0, note: 'тянут рамку выделения — рамки нет' },
  { state: 'fb84-group', addr: 'panel=1&selmen=f8&at=112,184', who: 'man', rect: 80, note: 'выделены трое — блок над панелью группы' },
  { state: 'fb84-far', addr: 'panel=1&selmen=f8', atMan: FB84_COMMANDER, who: 'man', man: FB84_COMMANDER, rect: 9, note: 'дальний вид — 4×4' }, // число: 12 периметра 4×4, 3 под курсором (как F-109, F-144 эталона — 9)
  { state: 'fb84-edge-right', addr: 'panel=1&at=631,290', who: 'man', man: FB84_COMMANDER, rect: 'clip', note: 'у правого края окна — срезана' },
  { state: 'fb84-edge-top', addr: 'panel=1&at=291,40', who: 'man', man: FB84_COMMANDER, rect: 'clip', note: 'у верхней полосы — срезана' },
  { state: 'fb84-wide', addr: 'panel=1&fw=1280&at=1011,290', who: 'man', man: FB84_COMMANDER, rect: 80, note: 'широкий кадр 1280' },
  { state: 'fb84-foe', addr: 'panel=1&at=288,115', who: 'man', man: FB84_FOE, rect: 82, pointer: 'move2', note: 'враг, никто не выделен — B-n' },
  { state: 'fb84-foe-sel', addr: 'panel=1&selmen=f8&at=288,115', who: 'man', man: FB84_FOE, rect: 86, pointer: 'attack', note: 'враг при выделенном своём — меч, B-s' },
  { state: 'fb84-foe-group', addr: 'panel=1&selmen=f8&at=288,115', who: 'man', man: FB84_FOE, rect: 86, pointer: 'attack', note: 'враг при выделенных мечнике и рабе — меч' },
];

describe('вид hover и состояния этапа 84 (замечание 55)', () => {
  it('состояния в каталоге (≥ 10), с пометками; вид в реестре; адрес', () => {
    expect(FB84_STATES.length).toBeGreaterThanOrEqual(10);
    for (const b of FB84_STATES) { expect(BUILT_STATES).toContain(b); expect(b.description).toMatch(/📖|✅|❓/); }
    expect(findView('hover')).toBeDefined();
    expect(hoverLabOpts(new URLSearchParams('at=112,184&fw=1280&drag=1&selmen=f8'))).toMatchObject({ at: [112, 184], fw: 1280, drag: true, selmen: 'f8' });
    expect(hoverLabOpts(new URLSearchParams('at=1&fw=300'))).not.toHaveProperty('at');
  });

  for (const c of CASES) {
    it(`${c.state} ${c.addr}: ${c.note}`, async () => {
      const s = await openSession(cat, src, parseAddress(`view=hover&state=built/${c.state}&${c.addr}`));
      let addr = c.addr;
      if (c.atMan !== undefined) { // точка — середина рамки человека (место — по экрану вида)
        const r0 = await hoverLabFrame(files, s.state, hoverLabOpts(new URLSearchParams(addr)));
        const m = menOnMap(s.state.save.game.realm.provinces.items[25]!).find(x => x.index === c.atMan)!;
        const q = hoverRect(m, r0.run.sc.view, mapWindow(true), r0.run.sc.viewId === 1, r0.run.sc.people?.pose)!;
        addr += `&at=${q.x + (q.w >> 1)},${q.y + (q.h >> 1)}`; // число: середина
      }
      const r = await hoverLabFrame(files, s.state, hoverLabOpts(new URLSearchParams(addr)));
      const h = r.run.hover;
      expect(h.man ? 'man' : h.building ? 'building' : null, r.status).toBe(c.who);
      if (c.man !== undefined) expect(h.man?.index, r.status).toBe(c.man);
      expect(r.run.ctx.ui.hover).toEqual({ man: h.man?.index ?? null, building: h.building?.index ?? null });
      const n = blue(r.f);
      if (c.rect === 'clip') { expect(n).toBeGreaterThan(0); expect(n).toBeLessThan(96); } // число: меньше полного периметра 20×30
      else expect(n, r.status).toBe(c.rect);
      if (c.pointer) expect(r.run.pointer).toBe(c.pointer);
      mkdirSync(OUT, { recursive: true });
      writeFileSync(join(OUT, `${c.state}_${c.addr.replace(/[^\w,]+/g, '_')}.png`), encodePng({ width: r.f.width, height: r.f.height, rgba: new Uint8Array(frameToRgba(r.f).buffer) }));
      expect(`${r.f.width}×${r.f.height} ${sha(r.f)}`).toMatchSnapshot();
    }, 120_000);
  }

  it('fb84-foe-far: дальний вид, выделен свой, курсор на враге — рамка 4×4 и меч', async () => {
    const s = await openSession(cat, src, parseAddress('view=hover&state=built/fb84-foe-far&panel=1&selmen=f8'));
    const p = s.state.save.game.realm.provinces.items[25]!, foe = menOnMap(p).find(m => m.index === FB84_FOE)!;
    expect(menOnMap(p).find(m => m.index === FB84_OWN)!.unkF8 & 0x80).toBe(0x80); // число: бит выделения
    const r0 = await hoverLabFrame(files, s.state, hoverLabOpts(new URLSearchParams('panel=1&selmen=f8')));
    expect(r0.run.sc.viewId).toBe(1);
    const q = hoverRect(foe, r0.run.sc.view, mapWindow(true), true)!;
    const addr = `panel=1&selmen=f8&at=${q.x + 1},${q.y + 1}`; // число: внутри 4×4
    const r = await hoverLabFrame(files, s.state, hoverLabOpts(new URLSearchParams(addr)));
    expect(r.run.hover.man?.index, r.status).toBe(FB84_FOE);
    expect(r.run.pointer).toBe('attack');
    expect(blue(r.f)).toBe(3); // число: 12 периметра 4×4, остальное под курсором-мечом
    expect(hoverRect(foe, r.run.sc.view, mapWindow(true), true)).toMatchObject({ w: 4, h: 4 }); // число: FUN_080992d0
    expect(`${r.f.width}×${r.f.height} ${sha(r.f)}`).toMatchSnapshot();
  }, 120_000);
});
