// Этап 41, кусок Г, критерий 14: туман порта (view/province/fog.ts computeVisibility — сумма кругов по текущим местам) против
// счётчиков клеток из памяти эталона (cMapItem u16 [4] & 0x1fff, FUN_08074e40) и засветки построек (+0x15, FUN_081b6310 —
// кольцо вокруг следа; +0x11 — видимых клеток следа). Снимки — stages/41-verify-tails/src/g_oracle.py start (новая партия,
// провинция 25: старт, после постановки лесопилки, после сеток щелчков, поход воинов). Места людей порта ставятся по снимку
// (номера людей init.dat у порта и эталона общие), остальное — состояние новой партии порта.
import { describe, expect, it } from 'vitest';
import { defaultParams, newGame, type Province } from '../src/core/index.ts';
import { cellIndex, computeVisibility, manToCell, sceneMap, screenFiles } from '../src/view/province/index.ts';
import { FOOTPRINTS } from '../src/economy/index.ts';
import { BUILDING_TYPES, type Building } from '../src/core/index.ts';
import { provRes } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';
import { applyMen, hasRec, readDumps, unrle, type FogDump } from './lib/g41-fog.ts';

const PROV = 25; // число: провинция игрока новой партии
const NIBBLE = 4, NIBBLE_MASK = 0xf; // число: u32 [6] клетки — 4 бита на племя (cProvince::Appear 0x81d1a80: += 1 << 4·племя)

/** Постройки снимка, которых нет в порте (поставленная эталоном лесопилка), — в провинцию порта тем же местом и типом. */
function applyBuildings(p: Province, d: FogDump): void {
  for (const o of Object.values(d.blds)) {
    if (p.buildings.some(b => b.index === o.index)) continue;
    const type = BUILDING_TYPES.indexOf('Hut'); // Lumberyard — тип Hut (этап 36)
    const tmpl = p.buildings[0];
    const b: Building = { ...structuredClone(tmpl), index: o.index, type, tribe: o.tribe, x: o.x, y: o.y, w: o.w, h: o.h,
      stage: o.stage, underConstruction: o.uc };
    expect(FOOTPRINTS[type]).toMatchObject({ w: o.w, h: o.h });
    p.buildings.push(b);
  }
}

async function compare(tag: string) {
  const d = readDumps('fog-25.json')[tag];
  const s = newGame(gameFile('data/campaign/init.dat'));
  const p = s.save.game.realm.provinces.items[PROV];
  applyBuildings(p, d);
  const miss = applyMen(p, d);
  const { res } = await provRes();
  await res.load(screenFiles(p));
  const m = sceneMap(res, p);
  expect({ W: m.grid.w, H: m.grid.h }).toEqual({ W: d.W, H: d.H });
  const v = computeVisibility({ province: p, terrain: m.flags, grid: m.grid, tribes: s.save.game.tribes, playerTribe: s.save.game.playerTribe,
    params: { VRADIUS_PERCENT_IN_FOREST: defaultParams().VRADIUS_PERCENT_IN_FOREST } });
  const oc = unrle(d.count), os = unrle(d.sides);
  const cnt: string[] = [], side: string[] = [];
  oc.forEach((c, i) => { if (c !== v.count[i]) cnt.push(`${i}: эталон ${c}, порт ${v.count[i]}`); });
  os.forEach((c, i) => { if (c !== v.sides[i]) side.push(`${i}`); });
  const lit: string[] = [];
  for (const o of Object.values(d.blds)) {
    const k = p.buildings.findIndex(b => b.index === o.index);
    if (k < 0 || (o.lit ? 1 : 0) !== v.litBuilding[k]) lit.push(`${o.index} ${o.name}: эталон ${o.lit}, порт ${v.litBuilding[k]}`);
  }
  // люди племени в клетке (u32 [6], по 4 бита): у оригинала — счётчик Appear; у порта — по местам людей на карте (manToCell)
  const nib = new Map<number, number>();
  for (const o of Object.values(d.men)) {
    if (o.building || o.x < 0 || o.doing === 10 || o.tribe >= 8) continue; // число: призрак (doing 10); племена 0…7 — u32 [6]
    const c = manToCell(o.x, o.y), i = cellIndex(m.grid, c.x, c.y);
    nib.set(i, (nib.get(i) ?? 0) + (1 << (NIBBLE * o.tribe)));
  }
  const tm: string[] = [];
  for (const [i, v2] of Object.entries(d.tribeMen)) if (nib.get(Number(i)) !== v2) tm.push(`${i}: ${v2.toString(16)} / ${(nib.get(Number(i)) ?? 0).toString(16)}`);
  for (const [i, v2] of nib) if (!(String(i) in d.tribeMen)) tm.push(`${i}: — / ${v2.toString(16)}`);
  return { d, v, miss, cnt, side, lit, tm, visible: oc.filter(Boolean).length, nibOf: (t: number) => (x: number) => (x >> (NIBBLE * t)) & NIBBLE_MASK };
}

describe.skipIf(!hasRec('fog-25.json'))('verify-41g: туман 25 — счётчики клеток и засветка построек против памяти эталона', () => {
  for (const tag of ['start-0', 'placed', 'grids', ...[0, 2, 4, 6].map(k => `walk-${k}`)]) { // число: снимки похода
    it(tag, async () => {
      const r = await compare(tag);
      expect(r.miss).toEqual({ missingPort: [], missingOracle: [] });
      console.log(tag, 'видно клеток', r.visible, 'расх. счётчиков', r.cnt.length, 'сторон', r.side.length, 'засветки', r.lit.length, 'людей в клетке', r.tm.length);
      expect(r.cnt.slice(0, 20)).toEqual([]);
      expect(r.side.length).toBe(0);
      expect(r.lit).toEqual([]);
      expect(r.tm.slice(0, 20)).toEqual([]);
    }, 120_000);
  }
});
