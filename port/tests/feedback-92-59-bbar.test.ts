// Этап 92, замечание 59, кусок Б: развалины Barrackb3 (стадия 3) — картинки data/builds/1bbar-d.spn и s1bbar-d.spn с фоном,
// записанным индексом 238 (чёрный во всех палитрах), а не ключом 0. Оригинал рисует чёрный прямоугольник ✅ (кадры эталона
// work/92-black-buildings/oracle-b/bbar3-{near,far}-0.png, съёмка stages/92-black-buildings/src/oracle92.py bbar3, старт —
// src/mk-ruins.ts bbar3). Классика — как оригинал; веб-режим (ViewMode.keyBuildingBackground) — фон прозрачный
// (buildings.ts keyedBackground); отличие — stages/92-black-buildings/out/differences.md.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { parseSprite } from '@loaders/formats/sprite.ts';
import { AppSession } from '../src/app/session.ts';
import { gameDir } from '../src/platform/node/gamedir.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { keyedBackground } from '../src/view/province/buildings.ts';
import { BUILDING_GFX } from '../src/view/province/tables.gen.ts';
import { workDir } from './lib/data.ts';

const DATA = join(gameDir(), 'data');
const D = `${workDir()}/92-black-buildings/oracle-b`;
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }, TOWN41 = { x: 292, y: 433 }, RIGHT = 2; // число: Load, слот 1, город 41 (этап 88), правая кнопка
const FRAME_US = 83_334; // число: кадр провинции, мкс
// камеры кадров эталона (oracle-b/meta.json: клетка (53,51) в точке (320,300)); вид 0 — ближний, 1 — дальний
const SHOTS = [{ name: 'near', view: { x: 4816, y: 1260 }, viewId: 0 }, { name: 'far', view: { x: 643, y: 36 }, viewId: 1 }] as const;
const MAP = { x0: 0, x1: 640, y0: 30, y1: 570 }; // число: окно карты с боковой панелью (кадры эталона)
const to565 = (rgba: Uint8Array, i: number) => // RGB888 кадра эталона → RGB565 (как tests/anim-oracle.test.ts)
  (Math.round(rgba[i * 4] * 31 / 255) << 11) | (Math.round(rgba[i * 4 + 1] * 63 / 255) << 5) | Math.round(rgba[i * 4 + 2] * 31 / 255); // число: каналы RGBA
const sprite = (f: string) => parseSprite(new Uint8Array(readFileSync(join(gameDir(), f)))).frames[0];

describe.skipIf(!existsSync(DATA))('замечание 59: фон картинки постройки, записанный цветом (Barrackb3, стадия 3)', () => {
  it('keyedBackground меняет только 1bbar-d и s1bbar-d; прозрачным становится ровно силуэт фона 1bbar-c, внутренние 238 — остаются', () => {
    const files = [...new Set(BUILDING_GFX.flatMap(g => g?.sets.flat() ?? []).filter((x): x is string => !!x))];
    expect(files.length).toBeGreaterThan(300); // число: картинок построек (ближний и дальний вид)
    const changed = files.filter(f => { const fr = sprite(f); return keyedBackground(fr) !== fr; });
    expect(changed.sort()).toEqual(['data/builds/1bbar-d.spn', 'data/builds/s1bbar-d.spn']);
    const d = sprite('data/builds/1bbar-d.spn'), k = keyedBackground(d), c = sprite('data/builds/1bbar-c.spn');
    const zeros = (p: Uint8Array) => p.reduce((n, v) => n + (v === 0 ? 1 : 0), 0);
    expect(zeros(d.pixels)).toBe(0);
    expect(zeros(k.pixels)).toBe(zeros(c.pixels)); // фон развалин = фон готовой постройки (тот же силуэт)
    expect(k.pixels.reduce((n, v) => n + (v === d.pixels[0] ? 1 : 0), 0)).toBeGreaterThan(0); // внутренние пиксели индекса фона
    const s = keyedBackground(sprite('data/builds/s1bbar-d.spn'));
    expect(zeros(s.pixels)).toBeGreaterThan(0);
  });

  async function scene(mode: 'classic' | 'web'): Promise<AppSession> {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
    const ev = (e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
    const click = (q: { x: number; y: number }, button = 0) => { ev({ kind: 'move', ...q }); ev({ kind: 'down', ...q, button }); ev({ kind: 'up', ...q, button }); };
    await app.importSave(new Uint8Array(readFileSync(`${D}/start-bbar3.tsg`)), 0);
    click(LOAD); await app.settled(); app.tick(0);
    click(SLOT1); await app.settled(); app.tick(0);
    click(TOWN41, RIGHT); await app.settled(); app.tick(0);
    expect(app.shell.province).toBe(41);
    app.tick(FRAME_US); await app.settled();
    ev({ kind: 'move', x: 700, y: 590 }); // число: курсор на нижней полосе (кадры эталона)
    return app;
  }

  it.skipIf(!existsSync(`${D}/start-bbar3.tsg`) || !existsSync(`${D}/bbar3-near-0.png`))('провинция 41 с Barrackb3/3: классика — чёрное ровно там же, где у эталона (ближний и дальний); веб — прямоугольника нет', async () => {
    const cls = await scene('classic'), web = await scene('web');
    for (const sh of SHOTS) {
      const ref = decodePng(new Uint8Array(readFileSync(`${D}/bbar3-${sh.name}-0.png`)));
      const frameOf = async (app: AppSession) => {
        (app as unknown as { shell: AppSession['shell'] }).shell = { ...app.shell, prov: { ...app.shell.prov!, view: sh.view, viewId: sh.viewId } };
        app.tick(FRAME_US); await app.settled();
        return app.render();
      };
      const fc = await frameOf(cls), fw = await frameOf(web);
      let rb = 0, cb = 0, both = 0, wb = 0;
      for (let y = MAP.y0; y < MAP.y1; y++) for (let x = MAP.x0; x < MAP.x1; x++) {
        const i = y * 800 + x, r = to565(ref.rgba, i) === 0; // число: ширина кадра эталона
        if (r) rb++;
        if (fc.px[i] === 0) cb++;
        if (r && fc.px[i] === 0) both++;
        if (fw.px[i] === 0) wb++;
      }
      expect(rb, `${sh.name}: у эталона чёрный прямоугольник`).toBeGreaterThan(2000); // число: s1bbar-d — 2671 пиксель фона
      expect([cb, both], `${sh.name}: классика = эталон`).toEqual([rb, rb]);
      expect(wb, `${sh.name}: веб`).toBeLessThan(rb / 100); // число: < 1 % прямоугольника
    }
  }, 120_000);
});
