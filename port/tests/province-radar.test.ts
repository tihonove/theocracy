// Карта провинции (вид 2, «мини-карта», кусок В2 этапа 6) против кадров эталона province-*/map (stages/6-shell/src/frames.py:
// после кадров провинции сценарий жмёт «build» (371, 13), затем кнопку вида «карта» (212, 13)). Код — view/province/radar.ts
// (cRadarVO 0x8126580, cRealRadarVO 0x8124e10, FUN_08124330 / FUN_08124490), туман — fog.ts.
//
// Сдвиг ГСЧ земли радара (сколько вызовов RandomServer было с загрузки до входа в провинцию) в сохранении нет — тест
// подбирает его по кадру (как позы людей, Д-39): «тёмные» и «светлые» картинки земли дают для каждого ГСЧ-пикселя два
// возможных цвета; первые 96 различимых пикселей задают сдвиг, затем кадр сверяется целиком. Маски: бегущая строка нижней
// полосы, курсор. Остаток — точки людей (идущие сдвигаются за секунды между загрузкой и кадром; люди без места, которых
// ставит FUN_081ca040 при входе).
import { describe, expect, it } from 'vitest';
import { loadGame, rngInit, rngNext, type GameState } from '../src/core/index.ts';
import { createFrame, intersect, type Frame, type Rect } from '../src/view/index.ts';
import {
  BAR_TEXT, RADAR_BACK, ditherPixels, edgeOfWorld, markMapAnims, mapPath, paintBottomBar, paintRadar, paintTopBar, PROVINCE_POINTER, radarPos,
  radarShow, radarSize, radarTerrain, RADAR_PALETTE, rngDither, sceneMap, screenFiles, screenFromState, screenVisibility, switchView,
  VIEW_MAP, type ProvinceMap,
} from '../src/view/province/index.ts';
import { loadSave, PARK, provRes } from './lib/province-frames.ts';
import { oracleFrame } from './lib/shell-frames.ts';
import { gameFile } from './lib/data.ts';
import { provinceLabFrame } from '../src/app/lab-views.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILT_STATES } from '../states/built/index.ts';

const PROVINCE = 0x19; // число: провинция 25
const SKIP_MAX = 20000; // число: предел подбора сдвига ГСЧ (в кадрах эталона — 1361…1509)
const PROBE = 96; // число: различимых ГСЧ-пикселей для подбора сдвига

const to565 = (rgba: Uint8Array, i: number) =>
  (Math.round(rgba[i * 4] * 31 / 255) << 11) | (Math.round(rgba[i * 4 + 1] * 63 / 255) << 5) | Math.round(rgba[i * 4 + 2] * 31 / 255); // число: RGB888 → 565

/** residual — точное число пикселей остатка (прогон 2026-11-12; объяснение — stages/6-shell/out/scenarios.md, «Карта
 *  провинции»): тест требует равенства — любое изменение вида или кадра эталона ловится и требует нового объяснения. */
interface MapCase { st: string; state: () => GameState; skip: number; residual: number; why: string }
const WALK = 'точки идущих людей и край тумана у них (за секунды между загрузкой и кадром люди сдвигаются на клетку-две, круг обзора — с ними)';
const cases: MapCase[] = [
  { st: 'new', state: () => loadGame(gameFile('data/campaign/init.dat')), skip: 1361, residual: 108, why: WALK },
  ...([['s1-orders', 130], ['s2-days', 130], ['s3-built', 134], ['s4-console', 145]] as const).map(([st, residual]) =>
    ({ st, state: () => loadSave(`5-core/saves/${st}/X.tsg`), skip: 1509, residual, why: WALK })),
  { st: 's6-year', state: () => loadSave('5-core/saves/s6-year/X.tsg'), skip: 1449, residual: 206, why: `${WALK}; 7 рабов без места (FUN_081ca040)` },
]; // число: сдвиги ГСЧ — найденные по кадрам эталона; остатки — записанные числа (108…206)

/** Подбор сдвига ГСЧ земли радара по кадру: первые PROBE различимых пикселей. */
function findSkip(map: ProvinceMap, ref: Uint8Array, pal: Uint16Array, show: (t: ReturnType<typeof radarTerrain>) => Uint8Array): number {
  const a = show(radarTerrain(map, () => 0)), b = show(radarTerrain(map, () => 1)), pos = radarPos(map.grid), w = radarSize(map.grid).w;
  const obs: [number, number][] = [];
  ditherPixels(map).forEach((p, k) => {
    if (obs.length >= PROBE || pal[a[p]] === pal[b[p]]) return;
    const c = to565(ref, (pos.y + Math.floor(p / w)) * 800 + pos.x + p % w); // число: ширина кадра
    if (c === pal[a[p]]) obs.push([k, 0]); else if (c === pal[b[p]]) obs.push([k, 1]);
  });
  const last = obs[obs.length - 1][0], r = rngInit(), xs = new Uint32Array(SKIP_MAX + last + 1);
  for (let i = 0; i < xs.length; i++) xs[i] = rngNext(r);
  for (let s = 0; s < SKIP_MAX; s++) if (obs.every(([k, v]) => xs[s + k] >>> 31 === v)) return s; // число: старший бит — ROUND(2·Rnd) с отсечением
  return -1;
}

describe('карта провинции (вид 2) против кадров эталона', () => {
  for (const c of cases) {
    it(`province-${c.st}/map`, async () => {
      const { res, params } = await provRes();
      const s = c.state();
      let sc = screenFromState(s, PROVINCE);
      await res.load([...screenFiles(sc.province), PROVINCE_POINTER]);
      sc = switchView(res, sc, VIEW_MAP);
      const map = sceneMap(res, sc.province), vis = screenVisibility(res, sc), ref = oracleFrame(`province-${c.st}`, 'map').rgba;
      const pal = res.image(RADAR_PALETTE).pal;
      const inp = { map, province: sc.province, vis, playerTribe: 0, tribes: s.save.game.tribes };
      const skip = findSkip(map, ref, pal, terrain => radarShow({ ...inp, terrain }).px);
      expect(skip).toBe(c.skip);
      const f = createFrame();
      paintRadar(f, res, { ...inp, terrain: radarTerrain(map, rngDither(skip)) });
      paintTopBar(f, res, { ...sc.top, pressed: new Set(['build']) }, params); // «build» нажата сценарием перед картой
      paintBottomBar(f, res);
      const ptr = res.sprite(PROVINCE_POINTER).sprite.frames[0];
      // (744, 575): вид 2 эту точку не рисует (back800 — 542 строки от 30, полоса Fill — 570…574, dd2 — с ключом 0):
      // в кадре эталона там остаётся пиксель прошлого кадра; в порте — 0
      expect(f.px[575 * 800 + 744]).toBe(0); // число: точка (744, 575)
      const masks: Rect[] = [BAR_TEXT, { x: PARK.x + ptr.x, y: PARK.y + ptr.y, w: ptr.width, h: ptr.height }, { x: 744, y: 575, w: 1, h: 1 }]; // число: та же точка
      const masked = (i: number) => masks.some(m => { const x = i % 800, y = Math.floor(i / 800); return x >= m.x && y >= m.y && x < m.x + m.w && y < m.y + m.h; }); // число: ширина кадра
      // где люди могут менять картинку: их точка и ромб их клетки (± 2 пикселя — идущий за секунды уходит на клетку-две)
      const near = new Uint8Array(f.px.length), pos = radarPos(map.grid), rw = radarSize(map.grid).w;
      const mark = (x: number, y: number) => { for (let dy = -4; dy <= 6; dy++) for (let dx = -4; dx <= 6; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < 800 && Y < 600) near[Y * 800 + X] = 1; } }; // число: окрестность ±(4…6) пикс., экран 800×600
      for (const l of sc.province.men) for (const m of [...l.singles, ...l.groups.flatMap(g => [...g.members, g.leader])]) {
        if (m.x > 0xfff0) continue; // без места (0xffff)
        mark(pos.x + 2 + Math.trunc((m.x * 4 - (m.y & 1 ? 2 : 0)) / 3), pos.y + 2 + Math.trunc((m.y * 2) / 3)); // число: cRealRadarVO::vslot1
      }
      void rw;
      let total = 0, same = 0, radarOff = 0, farFromMen = 0;
      const rr = radarRect(map);
      for (let i = 0; i < f.px.length; i++) {
        if (masked(i)) continue;
        total++;
        if (f.px[i] === to565(ref, i)) same++;
        else if (!near[i]) farFromMen++;
        else if (!inRect(rr, i)) { radarOff++; console.log('вне радара', i % 800, Math.floor(i / 800)); } // число: ширина кадра
      }
      console.log(`province-${c.st}/map: ГСЧ +${skip}; совпало ${same}/${total} (${(100 * same / total).toFixed(3)}%), остаток ${total - same} (вне радара ${radarOff}, вдали от людей ${farFromMen})`);
      expect(radarOff).toBe(0); // пергамент, полосы, украшения, кнопки — целиком
      expect(total - same, c.why).toBe(c.residual);
    }, 60_000);
  }
});

function radarRect(map: ProvinceMap): Rect { const p = radarPos(map.grid), s = radarSize(map.grid); return intersect({ x: p.x, y: p.y, w: s.w, h: s.h }, { x: 0, y: 0, w: 800, h: 600 }); } // число: экран
const inRect = (r: Rect, i: number) => { const x = i % 800, y = Math.floor(i / 800); return x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h; }; // число: ширина кадра

describe('радар: единицы', () => {
  it('размер и место: 3 + 4W × 4 + 2H по центру окна (FUN_08124a80) — провинция 25: 347×322 в (226, 142)', async () => {
    const { res } = await provRes();
    const sc = screenFromState(loadGame(gameFile('data/campaign/init.dat')), PROVINCE);
    await res.load(screenFiles(sc.province));
    const map = sceneMap(res, sc.province);
    expect(radarSize(map.grid)).toEqual({ w: 347, h: 322 });
    expect(radarPos(map.grid)).toEqual({ x: 226, y: 142 });
    await res.load([RADAR_BACK]);
    expect(res.image(RADAR_BACK).height).toBe(542); // пергамент не доходит до строки 575
    // край мира (MakeEdgeOfTheWorld): первые 34 строки целиком, в средних — по 17 клеток с краёв
    const e = edgeOfWorld(map.grid);
    expect(e[0]).toBe(1);
    const mid = 80 * map.grid.w + 40; // число: клетка (0, 80) → индекс W·80 + 80/2
    expect(e[mid]).toBe(1);
    expect(edgeOfWorld(map.grid, false)[mid + 20]).toBe(0);
    // анимации карты: клетка под «chick2» (3358, 1174) → (35, 39) получает тип 0xb
    expect(map.flags[39 * map.grid.w + 35 + 19]).toBe(0xb);
    expect(markMapAnims(map, null)).toBe(map);
    expect(mapPath(sc.province)).toMatch(/map25\.map$/);
  });
});

describe('вид лаборатории minimap (карта провинции) — кадр в node', () => {
  it('по собранным состояниям провинции и сохранению: пергамент, радар, полосы; v=2 в адресе', async () => {
    const files = diskFiles();
    const { res } = await provRes();
    await res.load([RADAR_BACK]);
    const back = res.image(RADAR_BACK);
    for (const id of ['prov-empty', 'prov-tribes', 'prov-walk']) {
      const st = BUILT_STATES.find(b => b.id === id)!.build(loadGame(gameFile('data/campaign/init.dat')));
      const f = await provinceLabFrame(files, 'minimap', st);
      expect(f.px[100 * 800 + 100]).toBe(back.pal[back.pixels[70 * back.width + 100]]); // число: (100, 100) — пергамент (окно с y = 30)
      expect(f.px[300 * 800 + 400]).not.toBe(f.px[100 * 800 + 100]); // число: середина — радар
    }
    const g = await provinceLabFrame(files, 'province', loadSave('5-core/saves/s3-built/X.tsg'), { v: 2 });
    const m = await provinceLabFrame(files, 'minimap', loadSave('5-core/saves/s3-built/X.tsg'));
    expect([...g.px]).toEqual([...m.px]);
  }, 60_000);
});
