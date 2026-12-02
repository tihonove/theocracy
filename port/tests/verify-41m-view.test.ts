// Этап 41, критерий 3 (аудит мутаций, stages/41-verify-tails/out/mutations.md M104, M105, M107–M111): вид рисует карту открытой
// провинции с правками (core/mapedit.ts — байт [0] и тайл клетки, как их пишет FUN_08215c30 у стены М11; part-d-wall.md) —
// земля ближнего вида, радар (вид 2), туман (лес под своим — радиус Man_UpdateVision) и флажок «в лесу» (+0xe8). Провинция 25
// из init.dat, правки — синтетические (тот же шов, что у стены: ProvinceScreen.mapEdits).
import { describe, expect, it } from 'vitest';
import { loadGame, manToCell, menOf, type MapCellEdit, type Man } from '../src/core/index.ts';
import { createFrame } from '../src/view/index.ts';
import { cellCenter, mapWindow, paintProvince, paintProvinceScreen, sceneMap, screenFiles, screenFromState, screenPeople, screenVisibility, VIEW_MAP } from '../src/view/province/index.ts';
import { provRes } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';
import { selap } from './lib/missions.ts';

const PROV = 25; // число: Halls of Freedom
const FOREST = 3; // число: байт [0] клетки «лес» (cProvince::Appear: +0xe8 = клетка == 3)

async function setup() {
  const { res } = await provRes();
  const st = loadGame(gameFile('data/campaign/init.dat')), sc = screenFromState(st, PROV);
  await res.load(screenFiles(sc.province));
  const pm = sceneMap(res, sc.province);
  const at = (x: number, y: number) => pm.grid.w * y + x + (y >> 1);
  return { res, st, sc, pm, at };
}
const differs = (a: Uint16Array, b: Uint16Array): number => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };

describe('M104: sceneMap — кэш карты с правками по содержимому правок', () => {
  it('две разные правки одной карты — две разные карты; без правок — карта файла', async () => {
    const { res, sc, pm, at } = await setup();
    const a: MapCellEdit[] = [{ x: 30, y: 40, type: 2, tile: 0x19e }], b: MapCellEdit[] = [{ x: 31, y: 41, type: 2, tile: 0x19e }]; // число: клетки и тайл для примера
    expect(sceneMap(res, sc.province, a).tiles[at(30, 40)]).toBe(0x19e); // число: тайл правки
    const mb = sceneMap(res, sc.province, b);
    expect(mb.tiles[at(31, 41)]).toBe(0x19e); // число: тайл правки
    expect(mb.tiles[at(30, 40)]).toBe(pm.tiles[at(30, 40)]); // число: клетка правки a — как в файле
    expect(sceneMap(res, sc.province)).toBe(pm);
  }, 120_000);
});

describe('M105 / M108 / M107: земля ближнего вида и радар рисуются с правками', () => {
  /** Блок клеток вокруг (cx, cy) := байт и тайл другой клетки карты (другой вид земли). */
  async function block() {
    const { res, sc, pm, at } = await setup();
    const cx = 30, cy = 60; // число: клетка середины блока
    const t0 = pm.tiles[at(cx, cy)];
    let other = -1;
    for (let i = 0; i < pm.tiles.length && other < 0; i++) if (pm.tiles[i] !== t0 && pm.flags[i] !== pm.flags[at(cx, cy)] && !(pm.flags[i] & 0x40)) other = i; // число: не постройка
    const edits: MapCellEdit[] = [];
    for (let y = cy - 8; y <= cy + 8; y++) for (let x = cx - 6; x <= cx + 6; x++) edits.push({ x, y, type: pm.flags[other], tile: pm.tiles[other] }); // число: блок 13×17
    const c = cellCenter(cx, cy), win = mapWindow(sc.panel), view = { x: c.x - (win.w >> 1), y: c.y - (win.h >> 1) };
    return { res, sc, edits, view };
  }
  it('M105 paintProvince: кадр с правками ≠ кадру без них', async () => {
    const { res, sc, edits, view } = await block();
    const f0 = createFrame(), f1 = createFrame();
    paintProvince(f0, res, { province: sc.province, view });
    paintProvince(f1, res, { province: sc.province, view, mapEdits: edits });
    expect(differs(f0.px, f1.px)).toBeGreaterThan(100); // число: пикселей
  }, 120_000);
  it('M108 paintProvinceScreen (ближний вид): ProvinceScreen.mapEdits доходит до земли', async () => {
    const { res, sc, edits, view } = await block();
    const f0 = createFrame(), f1 = createFrame();
    paintProvinceScreen(f0, res, { ...sc, view, fog: undefined }, selap());
    paintProvinceScreen(f1, res, { ...sc, view, fog: undefined, mapEdits: edits }, selap());
    expect(differs(f0.px, f1.px)).toBeGreaterThan(100); // число: пикселей
  }, 120_000);
  it('M107 радар (вид 2, cRadarVO): карта с правками', async () => {
    const { res, sc, edits } = await block();
    const f0 = createFrame(), f1 = createFrame();
    paintProvinceScreen(f0, res, { ...sc, viewId: VIEW_MAP, fog: undefined }, selap());
    paintProvinceScreen(f1, res, { ...sc, viewId: VIEW_MAP, fog: undefined, mapEdits: edits }, selap());
    expect(differs(f0.px, f1.px)).toBeGreaterThan(0);
  }, 120_000);
});

describe('M109 / M110 / M111: туман и «в лесу» — по карте с правками', () => {
  /** Свой на карте не в лесу; правка его клетки в лес. */
  async function forestUnder() {
    const { res, sc, pm, at } = await setup();
    const own = menOf(sc.province.men[0]).find(m => m.building === 0 && m.doing !== 10 && pm.flags[at(manToCell(m.x, m.y).x, manToCell(m.x, m.y).y)] !== FOREST) as Man; // число: doing 10 — призрак
    const c = manToCell(own.x, own.y);
    const edits: MapCellEdit[] = [{ x: c.x, y: c.y, type: FOREST, tile: pm.tiles[at(c.x, c.y)] }];
    return { res, sc, own, edits };
  }
  it('M109 / M110 screenVisibility: свой встал в лес правкой — радиус обзора меньше (VRADIUS_PERCENT_IN_FOREST), счётчики другие', async () => {
    const { res, sc, edits } = await forestUnder();
    expect(selap().VRADIUS_PERCENT_IN_FOREST).toBeLessThan(100); // число: проценты
    const sum = (v: { count: Int32Array }) => v.count.reduce((a, x) => a + x, 0);
    const v0 = sum(screenVisibility(res, sc)!);
    const v1 = sum(screenVisibility(res, { ...sc, mapEdits: edits })!); // тот же объект провинции — кэш видимости по нему
    expect(v1).toBeLessThan(v0);
  }, 120_000);
  it('M111 screenPeople: флажок «в лесу» (+0xe8) — по клетке карты с правкой', async () => {
    const { res, sc, own, edits } = await forestUnder();
    expect(screenPeople(res, sc)!.forest!(own)).toBe(false);
    expect(screenPeople(res, { ...sc, mapEdits: edits })!.forest!(own)).toBe(true);
  }, 120_000);
});
