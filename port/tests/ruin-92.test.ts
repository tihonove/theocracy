// Этап 92 (замечание 59, кусок А): «разрушить» постройку — bld vslot +0xf4 (vslot59). У 13 классов он пустой (`{ return; }` 📖
// work/1-code-map/decomp/theocracy.real/cBld_<класс>.c): Tent, RoadStone (N/S/W/E), Mhut1…4, Oracle, Ring, Monsta, Vampire,
// JadeMine, GoldMine, Quarry. Порт раньше ставил стадию 3 всем — у этих типов картинки стадии 3 нет, постройка не рисовалась и
// оставляла чёрный след. Теперь — общий core/ruin.ts (Realm: переход к испанцам; миссии: Dragon1).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BUILDING_TYPES, loadGame, NO_RUIN_TYPE_NAMES, RUIN_STAGE, ruinBuilding, ruinsNothing, type Building, type GameState } from '../src/core/index.ts';
import { buildingFile } from '../src/view/province/buildings.ts';
import { BUILDING_GFX } from '../src/view/province/tables.gen.ts';
import { start } from './lib/economy.ts';
import { selap } from './lib/realm.ts';
import { hasRecord, hasScene, replayScene, sceneDir } from './lib/late.ts';

const SPAIN_PROV = 25; // число: провинция lose-spain (Halls of Freedom), этап 28
/** Известное исключение: cBld_Scroll — vslot59 базовый (cBuilding::vslot59 0x81b8600 📖), картинки стадии 3 нет — у оригинала
 *  так же (что он рисует — кусок Б этапа 92, research.md). */
const RUIN_NO_IMAGE = ['Scroll'];

describe('vslot59 по классам (core/ruin.ts)', () => {
  it('ровно 16 типов (13 классов) не разрушаются; у остальных — стадия 3, стройка, запасы 0, внутри никого', () => {
    expect(NO_RUIN_TYPE_NAMES.every(n => BUILDING_TYPES.includes(n))).toBe(true);
    expect(BUILDING_TYPES.filter((_, t) => ruinsNothing(t)).sort()).toEqual([...NO_RUIN_TYPE_NAMES].sort());
    const s = start(), p = s.save.game.realm.provinces.items.find(q => q.buildings.length && q.men.some(l => l.singles.length))!;
    const proto = p.buildings[0];
    for (let t = 0; t < BUILDING_TYPES.length; t++) {
      const b: Building = { ...structuredClone(proto), type: t, stage: 2, underConstruction: 0, stock: proto.stock.map(() => 5), workers: [1], menInside: 1 }; // число: стадия, запасы, работник
      const m = p.men.flatMap(l => l.singles)[0], was = structuredClone(m);
      m.building = b.index;
      const before = structuredClone(b), hit = ruinBuilding(p, b, selap());
      if (ruinsNothing(t)) {
        expect(hit, BUILDING_TYPES[t]).toBe(false);
        expect(b, BUILDING_TYPES[t]).toEqual(before);
        expect(m.building).toBe(b.index);
      } else {
        expect(hit, BUILDING_TYPES[t]).toBe(true);
        expect([b.stage, b.underConstruction, b.unkB9, b.workers.length, b.menInside], BUILDING_TYPES[t]).toEqual([RUIN_STAGE, 1, 0, 0, 0]);
        expect(b.stock.every(v => v === 0)).toBe(true);
        expect(m.building).toBe(0);
      }
      Object.assign(m, was); // внутри — погиб (этап 93)
    }
  });

  it('после «разрушить» у каждого типа есть картинка (ближний и дальний вид) — чёрного следа нет', () => {
    const s = start(), proto = s.save.game.realm.provinces.items.find(q => q.buildings.length)!.buildings[0];
    for (let t = 0; t < BUILDING_TYPES.length; t++) {
      if (!BUILDING_GFX[t] || RUIN_NO_IMAGE.includes(BUILDING_TYPES[t])) continue;
      const b: Building = { ...structuredClone(proto), type: t, stage: 0 };
      ruinBuilding(s.save.game.realm.provinces.items[0], b, selap());
      expect(buildingFile(b, false), `${BUILDING_TYPES[t]} ближний`).toBeTruthy();
      expect(buildingFile(b, true), `${BUILDING_TYPES[t]} дальний`).toBeTruthy();
    }
  });
});

describe('переход провинции к испанцам — постройки как у эталона', () => {
  const key = (s: GameState) => s.save.game.realm.provinces.items[SPAIN_PROV].buildings.map(b => [b.index, BUILDING_TYPES[b.type], b.stage, b.underConstruction]);
  it.skipIf(!hasRecord('lose-spain') || !hasScene('lose-spain'))('lose-spain (этап 28): тип, стадия, стройка каждой постройки 25 = after.tsg эталона (Quarry — стадия 0 ✅)', { timeout: 600_000 }, async () => {
    const o = loadGame(new Uint8Array(readFileSync(sceneDir('lose-spain') + '/after.tsg')));
    expect(o.save.game.realm.provinces.items[SPAIN_PROV].owner).toBe(6); // число: испанцы
    expect(key(o).filter(r => r[1] === 'Quarry').map(r => [r[2], r[3]])).toEqual([[0, 0]]); // ✅ эталон: Quarry не тронут
    const run = await replayScene('lose-spain');
    expect(run.s.save.game.realm.provinces.items[SPAIN_PROV].owner).toBe(6);
    expect(key(run.s)).toEqual(key(o));
    for (const b of run.s.save.game.realm.provinces.items[SPAIN_PROV].buildings) expect(buildingFile(b, false), BUILDING_TYPES[b.type]).toBeTruthy();
  });
});
