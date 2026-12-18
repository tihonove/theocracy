// Постановка здания (кусок Г2 этапа 7): src/economy/place.ts против кода оригинала и сохранений эталона.
//   cBuilding::vslot5 0x81b3900 (место), cBld_Hut::vslot5 0x8286d90, cBld_Boathouse::vslot5 0x82802c0, FUN_081b0610
//   (прямоугольник в мире), FUN_081aff40 (расширенная маска), FUN_081b2c30 / FUN_081b2d80 (флаг 0x40 по маске: карта и
//   матрица людей), FUN_081b0060 / FUN_081b0410 / FUN_081b4360 (места выхода, перемешивание, выход), cBuilding::cBuilding
//   0x81b4db0 (хэндл). Пометки: ✅ эталон, 📖 код. Тексты сообщений — sdb (warning_bldplace_*); construction.md «Прочие требования».
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  BUILDING_TYPES, loadGame, newGame, paramsFromSelap, rngInit, SELAP_PATH, startNewGame, stepInPlace, resolveModules,
  type GameEvent, type GameState, type ProvinceTerrain,
} from '../src/core/index.ts';
import {
  extendedMask, footprintCells, footprintOf, FOOTPRINTS, freeBuildingIndex, insideWorld, leaveCell, leaveOrder, leavePositions,
  leavingPos, manToMapCell, mapFlags, mixLeaveOrder, placeError, PLACE, PLACE_WARNING, sizeOf, STANDABLE,
} from '../src/economy/index.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { REGISTRY } from '../src/registry.ts';
import { BUILDING_GFX, PASSABLE, screenFiles, screenFromState } from '../src/view/province/index.ts';
import { provRes } from './lib/province-frames.ts';
import { gameFile, workDir } from './lib/data.ts';
import { manifestFiles } from './lib/save-manifest.ts';

const params = paramsFromSelap(gameFile(SELAP_PATH));
const P25 = 25; // число: Halls of Freedom (провинция игрока)
const T = (n: string) => BUILDING_TYPES.indexOf(n);
const fresh = () => startNewGame(newGame(gameFile('data/campaign/init.dat')));
const fromFile = (path: string): GameState => {
  const b = readFileSync(path);
  return loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
};
/** Сохранения каталога эталона (port/states/oracle, файл X) и новая партия из init.dat. */
function catalogStates(): { name: string; s: GameState }[] {
  const dir = join(import.meta.dirname, '../states/oracle');
  const out = [{ name: 'new', s: fresh() }];
  for (const f of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    const x = (JSON.parse(readFileSync(join(dir, f), 'utf8')) as { files: Record<string, { file: string }> }).files.X?.file;
    if (x?.endsWith('.tsg')) out.push({ name: f.replace('.json', ''), s: fromFile(join(workDir(), x)) });
  }
  return out;
}
async function terrain(s: GameState, i: number): Promise<ProvinceTerrain> {
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, i).province));
  return provinceTerrain(res, s.save.game.realm.provinces.items[i]);
}
const down = { col: (q: { x: number; y: number }) => ({ x: q.x + (q.y & 1 ? 0 : 1), y: q.y + 1 }),
  row: (q: { x: number; y: number }) => ({ x: q.x - (q.y & 1 ? 1 : 0), y: q.y + 1 }) };

describe('таблицы: след и «можно встать» (stages/7-economy/src/gen_footprints.py)', () => {
  it('маска +0x5c = маске вида (tables.gen.ts этапа 6 — свой разбор), размеры = CreateAt (+0xa0, +0xa4) 📖', () => {
    for (const f of FOOTPRINTS) {
      expect(f.mask, f.name).toEqual(BUILDING_GFX[f.type].mask);
      expect(f.w * f.h).toBe(f.mask.length);
      const sz = sizeOf(f.type);
      if (sz) expect([f.w, f.h], f.name).toEqual([...sz]);
    }
    expect(STANDABLE).toEqual(PASSABLE); // DAT_084c9320
  });
  it('расширенная маска FUN_081aff40: Hut 2×2 — след 2|1 = 3, рамка 1', () => {
    expect([...extendedMask(footprintOf(T('Hut')))]).toEqual([1, 1, 1, 1, 1, 3, 3, 1, 1, 3, 3, 1, 1, 1, 1, 1]); // число: 4×4
  });
  it('маска поиска +0x18c — только у Hut и Boathouse (их vslot5)', () => {
    expect(FOOTPRINTS.filter(f => f.near).map(f => f.name)).toEqual(['Boathouse', 'Hut']);
  });
  it('FUN_081b2c30: клетки следа — строки влево-вниз, столбцы вправо-вниз; Farm1 — 10 клеток из 12', () => {
    expect(footprintCells(T('Farm1'), 10, 20)).toHaveLength(10); // число: маска Farm1 — 10 единиц
    // число: ромб 2×2 от чётной строки: столбец (+W+1) → (11, 21), строка (+W) → (10, 21), их сумма → (10, 22)
    expect(footprintCells(T('Hut'), 10, 20)).toEqual([{ x: 10, y: 20 }, { x: 11, y: 21 }, { x: 10, y: 21 }, { x: 10, y: 22 }]); // число: см. выше
  });
});

describe('FUN_081b0610: прямоугольник постройки внутри мира', () => {
  it('у края — нельзя, в середине — можно', () => {
    const t = { w: 60, h: 120 }; // число: размер карты для примера
    expect(insideWorld(t, 2, 2, 30, 60)).toBe(true); // число: середина
    expect(insideWorld(t, 2, 2, 0, 60)).toBe(false);
    expect(insideWorld(t, 2, 2, 30, 1)).toBe(false);
    expect(insideWorld(t, 2, 2, 30, 117)).toBe(false); // число: низ
  });
});

describe('след на карте: флаг 0x40 — только от построек', () => {
  for (const { name, s } of catalogStates()) {
    it(`${name}: в файлах карт 0x40 нет; mapFlags = карте приложения (app/terrain.ts, тот же footprintCells)`, async () => {
      for (const [i, p] of s.save.game.realm.provinces.items.entries()) {
        if (!p.buildings.length) continue;
        const t = await terrain(s, i);
        expect(mapFlags(t, p)).toEqual(t.flags);
        expect(mapFlags(t, { ...p, buildings: [] }).some(b => b & 0x40)).toBe(false); // число: флаг постройки
      }
    });
  }
});

describe('✅ постройки, поставленные в игре (не картой), проходят проверку на своих клетках', () => {
  // этап 74: не все .tsg под work/ (набор рос с каждым прогоном эталона), а сохранения эталона из перечня tests/save-manifest.json
  // (те же корни, что раньше: 0-oracle/, 3-cross-check/; файлы с Hut и Store1 закреплены — PINNED в tests/lib/save-manifest.ts)
  it('сохранения эталона из перечня (tests/save-manifest.json): Hut (24, 75) и Store1 (33, 103) провинции 25 — игра их приняла; порт — тоже', async () => {
    const start = fresh(), seen = new Map<string, number>();
    for (const { entry, bytes } of manifestFiles(e => /^(0-oracle|3-cross-check)\//.test(e.path))) {
      const f = entry.path;
      // сцены t-fogwalk* этапа 51 (кусок Т): две Mstore вплотную вписаны в .tsg правкой файла (edit-tsg.ts), игра их
      // на проверку места не принимала — к «поставленным в игре» не относятся
      if (/t-fogwalk/.test(f)) continue; // число: имя сцены (прогоны эталона work/0-oracle/runs/s27-t-fogwalk*)
      let s: GameState;
      try { s = loadGame(bytes); } catch { continue; }
      for (const [i, p] of s.save.game.realm.provinces.items.entries()) {
        const fp = start.save.game.realm.provinces.items[i];
        if (!fp || fp.mapFile !== p.mapFile) continue;
        const pre = new Set(fp.buildings.map(b => `${b.type},${b.x},${b.y}`));
        for (const b of p.buildings) {
          const key = `p${i} ${BUILDING_TYPES[b.type]} (${b.x},${b.y})`;
          if (!sizeOf(b.type) || pre.has(`${b.type},${b.x},${b.y}`) || seen.has(key)) continue;
          const t = await terrain(s, i);
          seen.set(key, placeError(s, p, b, t, mapFlags(t, p, b.index), params));
        }
      }
    }
    // мышью поставлены Hut (24, 75) и Store1 (33, 103); прочие — консолью `building` (этап 7 В3 e7-jewel, разведка этапа 14) —
    // игра их тоже приняла: все проходят проверку (0); набор — перечень tests/save-manifest.json
    const got = Object.fromEntries(seen);
    expect(got).toMatchObject({ 'p25 Hut (24,75)': 0, 'p25 Store1 (33,103)': 0 });
    expect(Object.entries(got).filter(([, v]) => v !== 0)).toEqual([]);
  }, 300_000); // число: мс — проход по сохранениям эталона из перечня (замер — research.md этапа 74, «3»)
});

describe('📖 cBuilding::vslot5 и Hut/Boathouse: коды ошибок на карте провинции 25 (новая партия)', async () => {
  const s = fresh(), p = s.save.game.realm.provinces.items[P25];
  const t = await terrain(s, P25), fl = mapFlags(t, p);
  const at = (n: string, x: number, y: number, tribe = p.owner) => placeError(s, p, { type: T(n), x, y, tribe }, t, fl, params);
  it('можно: Store1 (30, 97), Hut (50, 47), Boathouse (42, 42), School1 (47, 47) — клетки состояний econ-*', () => {
    expect([at('Store1', 30, 97), at('Hut', 50, 47), at('Boathouse', 42, 42), at('School1', 47, 47)]).toEqual([0, 0, 0, 0]);
  });
  it('1 «only on grassed plain»: на постройке (Boathouse 461 в (35, 38)), на воде, за краем', () => {
    expect(at('Store1', 35, 38)).toBe(PLACE.nonpassable);
    expect(t.flags[t.w * 36 + 42 + 18]).toBe(4); // число: клетка (42, 36) — вода (тип 4)
    expect(at('Store1', 42, 36)).toBe(PLACE.nonpassable); // число: на воде
    expect([at('Store1', 0, 0), at('Store1', t.w - 1, 80), at('Store1', 40, t.h - 2)]).toEqual([1, 1, 1]); // число: края
  });
  it('2 «Buildings cannot touch»: вплотную к постройке', () => { expect(at('Store1', 33, 38)).toBe(PLACE.building); });
  it('3 «Cannot close down areas»: проходимые соседи не связны', () => { expect(at('Store1', 36, 50)).toBe(PLACE.obstruct); });
  it('4 «Cannot place a building on units»: под следом стоит человек', () => { expect(at('Store1', 45, 68)).toBe(PLACE.men); });
  it('5/6 лесопилка: нет леса; другая ближе HUT_MIN_DISTANCE (квадраты)', () => {
    expect(at('Hut', 27, 43)).toBe(PLACE.hutForest);
    expect(at('Hut', 50, 48)).toBe(PLACE.hutClose); // Hut 479 в (58, 53): 8² + 5² = 89 < 10²
    expect(at('Hut', 50, 47)).toBe(PLACE.ok);       // 8² + 6² = 100 — не меньше
  });
  it('7/8 рыбацкая хижина: нет воды; другая ближе BOATHOUSE_MIN_DISTANCE', () => {
    expect(at('Boathouse', 33, 39)).toBe(PLACE.boatWater);
    expect(at('Boathouse', 42, 41)).toBe(PLACE.boatClose);
  });
  it('поля у построек ИИ (tribe ≠ игрока): на сплошной траве у края игроку можно, ИИ — нет (x − w/2 < 17, y < 33)', () => {
    const W = 60, H = 120, n = W * H + (H >> 1); // число: синтетическая карта 60×120
    const grass: ProvinceTerrain = { w: W, h: H, flags: new Uint8Array(n).fill(2), tiles: new Uint16Array(n) }; // число: тип 2 — трава
    const empty = { ...p, buildings: [], men: [] };
    const on = (x: number, y: number, tribe: number) => placeError(s, empty, { type: T('Store1'), x, y, tribe }, grass, grass.flags, params);
    expect([on(10, 60, 0), on(10, 60, 1)]).toEqual([0, 1]); // число: x = 10 — в поле 17
    expect([on(30, 20, 0), on(30, 20, 1)]).toEqual([0, 1]); // число: y = 20 — в поле 33
    expect([on(30, 60, 0), on(30, 60, 1)]).toEqual([0, 0]); // число: середина
  });
  it('тексты сообщений — по коду (sdb)', () => {
    expect(PLACE_WARNING.map(w => w.key).slice(1)).toEqual(['warning_bldplace_nonpassable', 'warning_bldplace_building',
      'warning_bldplace_obstruct', 'warning_bldplace_men', 'warning_bldplace_hutforest', 'warning_bldplace_hutclose',
      'warning_bldplace_boathousewater', 'warning_bldplace_boathouseclose']);
  });
});

describe('команда build: место, хэндл, ГСЧ (Place → FUN_081b0410)', async () => {
  const t = await terrain(fresh(), P25);
  const run = (s: GameState, x: number, y: number, world = true) => {
    const ev: GameEvent[] = stepInPlace(s, { dtUs: 0, commands: [{ type: 'build', tribe: 0, province: P25, building: T('Store1'), x, y }] },
      resolveModules('economy=original', REGISTRY), params, world ? { terrain: () => t } : undefined);
    return ev.filter(e => e.type === 'buildRefused' || e.type === 'unhandled');
  };
  it('нельзя — постройки нет, событие buildRefused с кодом и строкой, ГСЧ не тронут', () => {
    const s = fresh(), n = s.save.game.realm.provinces.items[P25].buildings.length, rng = structuredClone(s.rng);
    expect(run(s, 33, 38)).toEqual([{ type: 'buildRefused', province: P25, building: T('Store1'), x: 33, y: 38, code: 2, warning: 'warning_bldplace_building' }]); // число: клетка и код
    expect(s.save.game.realm.provinces.items[P25].buildings.length).toBe(n);
    expect(s.rng).toEqual(rng);
  });
  it('можно — фундамент в конце списка, хэндл — первый свободный, ГСЧ: n вызовов (n мест выхода типа)', () => {
    const s = fresh(), c = s.rng.main.count, idx = freeBuildingIndex(s);
    expect(run(s, 30, 97)).toEqual([]);
    const b = s.save.game.realm.provinces.items[P25].buildings.at(-1)!;
    expect([b.type, b.index, b.x, b.y, b.stage, b.underConstruction]).toEqual([T('Store1'), idx, 30, 97, 0, 1]); // число: поля фундамента
    expect(s.rng.main.count - c).toBe(leavePositions(T('Store1')).length);
    expect(leavePositions(T('Store1'))).toHaveLength(34); // число: рамка (3·3+2)×(3·2+2) − 9·6
  });
  it('без карты (шов World не дан) — ставится без проверки', () => {
    const s = fresh();
    expect(run(s, 33, 38, false)).toEqual([]);
    expect(s.save.game.realm.provinces.items[P25].buildings.at(-1)!.x).toBe(33); // число: x команды
  });
});

describe('📖 хэндл и места выхода', () => {
  it('freeBuildingIndex: первый свободный с 1 по всем провинциям; нет — 0', () => {
    const s = fresh();
    const used = new Set(s.save.game.realm.provinces.items.flatMap(p => p.buildings.map(b => b.index)));
    let k = 1;
    while (used.has(k)) k++;
    expect(freeBuildingIndex(s)).toBe(k);
    const p = s.save.game.realm.provinces.items[0], b0 = s.save.game.realm.provinces.items[P25].buildings[0];
    for (let i = 1; i < 0x2000; i++) p.buildings.push({ ...b0, index: i }); // число: buildingByIndex — 0x2000
    expect(freeBuildingIndex(s)).toBe(0);
  });
  it('места выхода — клетки людей вокруг следа, не в нём (FUN_081b0060 + FUN_081b4360)', () => {
    for (const f of FOOTPRINTS) {
      const x = 40, y = 60 + (f.type & 1); // число: место для примера (обе чётности строки)
      const inside = new Set(footprintCells(f.type, x, y).map(c => `${c.x},${c.y}`));
      for (const l of leavePositions(f.type)) {
        const m = manToMapCell(leaveCell(x, y, l).x, leaveCell(x, y, l).y);
        expect(inside.has(`${m.x},${m.y}`), `${f.name} ${l.x},${l.y}`).toBe(false);
      }
    }
  });
  it('FUN_081b2d80: клетки людей 3×3 под клеткой маски — та же клетка карты, что даёт таблица DAT_0865a420', () => {
    const w3 = 86 * 3; // число: ширина карты 86 для примера
    for (const [x, y] of [[40, 60], [41, 61]]) for (let r3 = 0; r3 < 9; r3++) for (let c3 = 0; c3 < 9; c3++) { // число: 3×3 клетки маски
      const sx = x * 3 + (~y & 1), sy = y * 3 - 2; // число: начало FUN_081b2d80
      const L = w3 * sy + sx + (sy >> 1) + r3 * w3 + c3 * (w3 + 1);
      let my = Math.floor(L / (w3 + 0.5)); // число: строка по линейному индексу
      while (w3 * (my + 1) + ((my + 1) >> 1) <= L) my++;
      while (w3 * my + (my >> 1) > L) my--;
      let q = { x, y };
      for (let i = 0; i < Math.floor(r3 / 3); i++) q = down.row(q);
      for (let i = 0; i < Math.floor(c3 / 3); i++) q = down.col(q);
      expect(manToMapCell(L - w3 * my - (my >> 1), my)).toEqual(q);
    }
  });
  it('FUN_081b4360: прежняя клетка, иначе первая свободная; выбранная — в конец списка; занятые и непроходимые — мимо', () => {
    const s = fresh(), type = T('Hut'), pos = leavePositions(type), x = 40, y = 60; // число: место для примера
    const all = () => true, w3 = 300, h3 = 400; // число: размер матрицы людей для примера
    const c5 = leaveCell(x, y, pos[5]); // число: шестое место
    // начальный порядок — после статической инициализации процесса (этап 39: LEAVE_STATIC_INIT, ✅ rndshim), не 0, 1, 2, …
    const o0 = [...leaveOrder(s, type)], k = o0.indexOf(5); // число: шестое место
    expect(leavingPos(s, type, x, y, c5, w3, h3, all, new Set())).toEqual(c5);
    expect(leaveOrder(s, type).at(-1)).toBe(5); // число: выбранное — последним
    expect(leaveOrder(s, type)).toEqual([...o0.slice(k + 1), ...o0.slice(0, k).reverse(), 5]); // число: после выбранного — в начало, до него — за ними наоборот
    const first = leaveCell(x, y, pos[leaveOrder(s, type)[0]]);
    const busy = new Set([w3 * first.y + first.x + (first.y >> 1)]);
    const second = leaveCell(x, y, pos[leaveOrder(s, type)[1]]);
    expect(leavingPos(s, type, x, y, { x: -1, y: -1 }, w3, h3, all, busy)).toEqual(second);
    expect(leavingPos(s, type, x, y, { x: -1, y: -1 }, w3, h3, () => false, new Set())).toBeNull();
  });
  it('FUN_081b0410: перестановка, n вызовов RandomServer (ROUND(0 + Rnd·осталось)); одно место — без вызовов', () => {
    const r = rngInit(), o = [0, 1, 2, 3, 4, 5, 6]; // число: семь мест
    mixLeaveOrder(o, r);
    expect([...o].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]); // число: те же места
    expect(r.count).toBe(7); // число: семь вызовов
    const one = [0], r1 = rngInit();
    mixLeaveOrder(one, r1);
    expect(r1.count).toBe(0);
  });
});
