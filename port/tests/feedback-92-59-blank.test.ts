// Этап 92, замечание 59 (главная причина — stages/92-black-buildings/out/research.md): «пара зданий… чёрными квадратами… на входе
// в провинцию» Lizard Harbour (41). Это не постройки: на карте 41 две клетки (88,64) — у точек входа 1 и 2 — и (80,16) с тайлом 0,
// а кадр 0 атласов земли — сплошной чёрный ромб. Оригинал рисует его так же ✅ (эталон этапа 92: work/92-black-buildings/oracle,
// stages/92-black-buildings/src/oracle92.py). Классический режим — как оригинал; веб-режим (ViewMode.fillBlankTiles) рисует такую
// клетку тайлом соседа (terrain.ts fillBlankTiles) — отличие в stages/92-black-buildings/out/differences.md.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { parseMap } from '@loaders/formats/map.ts';
import { AppSession } from '../src/app/session.ts';
import { provinceLabScreen } from '../src/app/lab-views.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { loadGame } from '../src/core/index.ts';
import { gameDir } from '../src/platform/node/gamedir.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { createFrame, type Frame } from '../src/view/frame.ts';
import { cellIndex } from '../src/view/province/geometry.ts';
import { paintProvinceScreen } from '../src/view/province/screen.ts';
import { BLANK_TILE, blankSubstitute, diamondNeighbours, fillBlankTiles, provinceMap } from '../src/view/province/terrain.ts';
import { workDir } from './lib/data.ts';

const REALM = join(gameDir(), 'data/campaign/map/realm');
const START = `${workDir()}/88-enemy-tactics/oracle/p41/start.tsg`; // save01 человека + 170 своих у входа 1 провинции 41 (этап 88)
const ORACLE = `${workDir()}/92-black-buildings/oracle`;
const SAVE09 = `${workDir()}/human-saves/save09.tsg`;
// клетки с пустым тайлом — все по перебору карт realm; 22 (88,183) и 24 (0,45) — за краем мира (кадр там чёрный и без них), видны 4
const ALL_BLANKS: readonly [number, number, number][] = [[22, 88, 183], [24, 0, 45], [37, 8, 52], [38, 71, 88], [41, 80, 16], [41, 88, 64]];
const BLANKS = ALL_BLANKS.filter(b => b[0] !== 22 && b[0] !== 24);
const DIAMOND = 2880; // число: непрозрачных пикселей кадра 0 terrainb.spn (95×60) — все чёрные (индекс 248)
const NO_DIAMOND = DIAMOND / 100; // число: веб — чёрных пикселей в прямоугольнике клетки меньше 1 % ромба (свои тени тайлов земли)
// камера: клетка (x, y) в точке (320, 300) окна карты без панели — как кадры эталона oracle92.py (view_of)
const viewOf = (x: number, y: number) => ({ x: x * 96 + (y & 1) * 48 - 320, y: y * 30 - 270 }); // число: CELL_W, полклетки, CELL_H/2; точка кадра
const BOX = { x0: 310, x1: 425, y0: 260, y1: 340 }; // число: прямоугольник кадра, накрывающий ромб клетки при viewOf
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }, TOWN41 = { x: 292, y: 433 }, RIGHT = 2; // число: Load, слот 1, город 41 на Realm (этап 88), правая кнопка
const FRAME_US = 83_334; // число: кадр провинции, мкс

const to565 = (rgba: Uint8Array, i: number) => // RGB888 кадра эталона → RGB565 (как tests/anim-oracle.test.ts)
  (Math.round(rgba[i * 4] * 31 / 255) << 11) | (Math.round(rgba[i * 4 + 1] * 63 / 255) << 5) | Math.round(rgba[i * 4 + 2] * 31 / 255); // число: каналы RGBA
function blackInBox(f: Frame, dx = 0): number {
  let n = 0;
  for (let y = BOX.y0; y < BOX.y1; y++) for (let x = BOX.x0 + dx; x < BOX.x1 + dx; x++) if (f.px[y * f.width + x] === 0) n++;
  return n;
}
const mapOf = (n: number) => provinceMap(parseMap(new Uint8Array(readFileSync(join(REALM, `map${String(n).padStart(2, '0')}.map`)))));

describe.skipIf(!existsSync(REALM))('замечание 59: пустые тайлы карты (тайл 0 — чёрный ромб)', () => {
  it('перебор всех карт realm: пустой тайл — только 22 (88,183), 24 (0,45), 37 (8,52), 38 (71,88), 41 (80,16) и (88,64)', () => {
    const found: [number, number, number][] = [];
    for (const f of readdirSync(REALM).filter(x => /^map\d+\.map$/.test(x)).sort()) {
      const n = Number(f.slice(3, -4)), pm = mapOf(n);
      for (let y = 0; y < pm.grid.h; y++) for (let x = 0; x < pm.grid.w + (y & 1); x++) {
        const i = cellIndex(pm.grid, x, y);
        if (i < pm.tiles.length && pm.tiles[i] === BLANK_TILE) found.push([n, x, y]);
      }
    }
    expect(found).toEqual(ALL_BLANKS);
  });

  it('fillBlankTiles: пустые клетки — тайл соседа (самый частый тип соседей, первый по порядку), типы и прочие тайлы — как были', () => {
    for (const n of [...new Set(BLANKS.map(b => b[0]))]) {
      const pm = mapOf(n), q = fillBlankTiles(pm);
      expect(q.flags).toBe(pm.flags);
      expect(fillBlankTiles(pm)).toBe(q); // кэш по карте
      let changed = 0;
      for (let i = 0; i < pm.tiles.length; i++) if (q.tiles[i] !== pm.tiles[i]) changed++;
      const mine = BLANKS.filter(b => b[0] === n);
      expect(changed).toBeGreaterThanOrEqual(mine.length);
      for (const [, x, y] of mine) {
        const i = cellIndex(pm.grid, x, y), t = q.tiles[i];
        expect(t).not.toBe(BLANK_TILE);
        expect(t).toBe(blankSubstitute(pm, x, y));
        const ns = diamondNeighbours(pm.grid, x, y).map(p => cellIndex(pm.grid, p.x, p.y));
        expect(ns).toHaveLength(4);
        expect(ns.map(j => pm.tiles[j])).toContain(t); // копия существующего соседнего тайла
      }
    }
    const m41 = mapOf(41), full = { ...m41, tiles: m41.tiles.map(t => (t === BLANK_TILE ? 1 : t)) }; // число: любой непустой тайл
    expect(fillBlankTiles(full)).toBe(full); // без пустых — та же карта
  });

  it.skipIf(!existsSync(SAVE09))('классика — чёрный ромб, как оригинал; веб (fillBlank) — без чёрного: все 4 клетки (вид провинции)', async () => {
    const s = loadGame(new Uint8Array(readFileSync(SAVE09)));
    const app = await AppSession.open(diskFiles());
    for (const [p, x, y] of BLANKS) {
      const sc = await provinceLabScreen(app, s, { prov: p, v: 0, ...viewOf(x, y), panel: 0 });
      const cls = createFrame(800, 600), web = createFrame(800, 600);
      paintProvinceScreen(cls, app.res, sc, app.params);
      paintProvinceScreen(web, app.res, { ...sc, fillBlank: true }, app.params);
      expect(blackInBox(cls), `классика ${p} (${x},${y})`).toBeGreaterThanOrEqual(DIAMOND - 30); // число: допуск — люди/объекты поверх
      expect(blackInBox(web), `веб ${p} (${x},${y})`).toBeLessThan(NO_DIAMOND);
    }
  });

  async function enter41(mode: 'classic' | 'web', fw: number): Promise<AppSession> {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
    if (fw !== 800) app.resize(fw); // число: ширина кадра оригинала
    const sh = fw === 800 ? 0 : centerShift(fw); // число: то же
    const ev = (e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
    const click = (q: { x: number; y: number }, button = 0) => {
      const r = { x: q.x + sh, y: q.y };
      ev({ kind: 'move', ...r }); ev({ kind: 'down', ...r, button }); ev({ kind: 'up', ...r, button });
    };
    await app.importSave(new Uint8Array(readFileSync(START)), 0);
    click(LOAD); await app.settled(); app.tick(0);
    click(SLOT1); await app.settled(); app.tick(0);
    click(TOWN41, RIGHT); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('game');
    expect(app.shell.province).toBe(41);
    app.tick(FRAME_US); await app.settled();
    ev({ kind: 'move', x: 700 + sh, y: 590 }); // число: курсор на нижней полосе (кадры эталона — PARK)
    return app;
  }
  function camOn(app: AppSession, x: number, y: number, sh: number): Frame {
    const v = viewOf(x, y);
    (app as unknown as { shell: AppSession['shell'] }).shell = { ...app.shell, prov: { ...app.shell.prov!, view: { x: v.x - sh, y: v.y } } };
    app.tick(FRAME_US);
    return app.render();
  }

  it.skipIf(!existsSync(START) || !existsSync(`${ORACLE}/p41-88-64-0.png`))('провинция 41, вход отрядом с Realm: классика — ромб как в кадре эталона; веб 800 и 1440 — без чёрного', async () => {
    const cls = await enter41('classic', 800);
    for (const [x, y] of [[88, 64], [80, 16]]) {
      const f = camOn(cls, x, y, 0);
      expect(cls.shell.prov!.view).toEqual(viewOf(x, y));
      const ref = decodePng(new Uint8Array(readFileSync(`${ORACLE}/p41-${x}-${y}-0.png`)));
      let refBlack = 0, both = 0;
      for (let py = BOX.y0; py < BOX.y1; py++) for (let px = BOX.x0; px < BOX.x1; px++) {
        const i = py * 800 + px; // число: ширина кадра эталона
        if (to565(ref.rgba, i) !== 0) continue;
        refBlack++;
        if (f.px[i] === 0) both++;
      }
      expect(refBlack, `эталон (${x},${y}) — чёрный ромб`).toBeGreaterThanOrEqual(DIAMOND);
      expect(both / refBlack, `порт (${x},${y}) — чёрный там же, где эталон`).toBeGreaterThan(0.99); // число: допуск — объекты поверх
    }
    for (const fw of [800, 1440]) { // число: ширины веб-кадра (наименьшая и наибольшая)
      const web = await enter41('web', fw), sh = fw === 800 ? 0 : centerShift(fw);
      for (const [x, y] of [[88, 64], [80, 16]]) expect(blackInBox(camOn(web, x, y, sh), sh), `веб ${fw} (${x},${y})`).toBeLessThan(NO_DIAMOND);
    }
  }, 120_000);
});
