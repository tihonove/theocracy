// Этап 41, кусок Д (остаток критерия 11): стена М11 на карте. FUN_08215c30 (cWallDestruct) меняет карту открытой провинции:
// три клетки карты (байт [0], тайл), 9 клеток людей тайла (0x28, 0x60) := 2, таблица маршрутов (0x28, 0x60) := 0x7fff;
// М12 Start повторяет её при каждом входе (в т. ч. после Load: в .tsg — только М12 +0x3c). Сцены эталона d-wall, d-load —
// stages/41-verify-tails/out/part-d-wall.md.
import { beforeAll, describe, expect, it } from 'vitest';
import { editMap, loadGame, mapEditsOf, withMapEdits, type GameState, type MapCellEdit } from '../src/core/index.ts';
import { decodePng } from '@loaders/node/pngread.ts';
import { createFrame } from '../src/view/index.ts';
import { MAP_WINDOW, NEAR, paintTerrain, sceneMap, screenFiles, screenFromState } from '../src/view/province/index.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { WALL_DOWN } from '../src/missions/descr/m11.ts';
import { buildGrid, menIndex, passable } from '../src/combat/grid.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { provRes } from './lib/province-frames.ts';
import { cellsOf, D41_RECREATE, dDir, dEv, dRecord, hasDRecord, hasDScene, mapDiff, portMap, replayD, type DRun } from './lib/d41.ts';

const PROV = 2; // число: провинция М11
const WALL = { x: 0x28, y: 0x60 }; // число: тайл пролома
const BREACH_CENTRE = { x: 121, y: 288 }; // число: центр клетки людей тайла (0x28, 0x60): (3·0x28 + (~0x60 & 1), 3·0x60)

const ok = hasDRecord('d-wall') && hasDScene('d-wall');

describe.skipIf(!hasDRecord('d-wall'))('d-wall: факты эталона (срез records-d)', () => {
  const r = hasDRecord('d-wall') ? dRecord('d-wall') : null!;
  it('FUN_08215c30 ✅: ровно 3 клетки карты (байт [0], тайл), 9 клеток людей тайла (0x28, 0x60) 5 → 2, маршрут (0x28, 0x60) 0xffff → 0x7fff', () => {
    const b = dEv(r, 'dmap', 'before').dmap!, a = dEv(r, 'dmap', 'after').dmap!;
    const cell = (h: string) => { const x = Buffer.from(h, 'hex'); return [x[0], x.readUInt16LE(2)]; }; // число: [0], u16 [2]
    const tiles = b.tiles.flatMap((t, i) => (cell(t[2]).join() !== cell(a.tiles[i][2]).join() ? [[t[0], t[1], ...cell(t[2]), ...cell(a.tiles[i][2])]] : []));
    expect(tiles).toEqual([[0x28, 0x5f, 5, 0x54, 5, 0x6c], [0x28, 0x60, 5, 0x7f, 2, 0x19e], [0x29, 0x61, 5, 0x80, 5, 0x65]]); // число: до → после
    const men = b.men.flatMap((m, i) => (m[2] !== a.men[i][2] ? [[m[0], m[1], m[2], a.men[i][2]]] : []));
    expect(men.map(m => `${m[0]},${m[1]}`).sort()).toEqual(['120,288', '121,286', '121,287', '121,288', '121,289', '121,290', '122,287', '122,288', '122,289']); // число: центр (121, 288) и 8 соседей
    expect(men.every(m => m[2] === 5 && m[3] === 2)).toBe(true); // число: тип 5 → 2
    const route = b.route.flatMap((q, i) => (q[2] !== a.route[i][2] ? [[q[0], q[1], q[2].slice(0, 4), a.route[i][2].slice(0, 4)]] : []));
    expect(route).toEqual([[0x28, 0x60, 'ffff', 'ff7f']]); // число: u16 0xffff → 0x7fff
    expect(b.nb).toEqual([-2 * b.mw - 1, -b.mw, 1, b.mw + 1, 2 * b.mw + 1, b.mw, -1, -b.mw - 1]); // число: prov+0x400bc — направления 0…7
    expect([dEv(r, 'dmap', 'before').m12, dEv(r, 'dmap', 'after').m12]).toEqual([0, 1]);
  });
  it('путь ✅: до стены носитель идёт к ключу, после — сквозь пролом (121, 288) за стену (123, 279); после Load — назад тем же проломом', () => {
    const o = r.events.filter(e => e.kind === 'order');
    expect(o.map(e => e.at)).toEqual([[117, 297], [123, 279]]); // число: оба приказа дошли
    expect(cellsOf(o[1].path!)).toContain('121,288');
    const l = dRecord('d-load');
    expect(dEv(l, 'dmap', 'load').m12).toBe(1); // М12 +0x3c из .tsg
    expect(cellsOf(dEv(l, 'order').path!)).toContain('121,286'); // число: клетка тайла пролома
    expect(dEv(l, 'order').at).toEqual([117, 297]); // число: дошёл назад
  });
});

describe.skipIf(!ok)('d-wall: порт против эталона', () => {
  let run: DRun;
  beforeAll(async () => { run = await replayD('d-wall'); }, 600_000); // число: мс
  it('карта до стены, после стены и после прохода = памяти эталона (байт [0], тайл, тип 9×… клеток людей, барьер маршрута)', () => {
    const r = dRecord('d-wall');
    for (const tag of ['before', 'after', 'walked']) expect(mapDiff(run.maps.get(tag)!, dEv(r, 'dmap', tag).dmap!), tag).toEqual([]);
    expect([run.m12.get('before'), run.m12.get('after')]).toEqual([0, 1]);
  });
  it('путь носителя к ключу и сквозь пролом = эталону (клетка в клетку)', () => {
    const r = dRecord('d-wall'), o = r.events.filter(e => e.kind === 'order');
    for (const e of o) expect(cellsOf(run.paths.get(e.f0!)!), `приказ в ${e.cell}`).toEqual(cellsOf(e.path!));
  });
  it('сутки и итог М11 = эталону', () => {
    expect(run.daily.filter(d => d.diff.some(x => !x.startsWith('rng'))), D41_RECREATE).toEqual([]);
  });
});

describe.skipIf(!(hasDRecord('d-load') && hasDScene('d-load')))('d-load: после Load стена снесена при входе (М12 Start), проход открыт', () => {
  let run: DRun;
  beforeAll(async () => { run = await replayD('d-load'); }, 600_000); // число: мс
  it('карта при входе = эталону, путь назад сквозь пролом = эталону', () => {
    const r = dRecord('d-load');
    expect(mapDiff(run.maps.get('load')!, dEv(r, 'dmap', 'load').dmap!)).toEqual([]);
    const o = dEv(r, 'order');
    expect(cellsOf(run.paths.get(o.f0!)!)).toEqual(cellsOf(o.path!));
  });
});

describe.skipIf(!hasDScene('d-wall'))('правки карты: шов и сохранение', () => {
  const load = (id: string, f: string): GameState => loadGame(new Uint8Array(readFileSync(join(dDir(id), f))));
  it('без правок клетки пролома непроходимы, с FUN_08215c30 — 9 клеток людей тайла проходимы, остальные — как были', async () => {
    const { res } = await provRes();
    const s = load('d-wall', 'before.tsg');
    await res.load(screenFiles(s.save.game.realm.provinces.items[PROV]));
    const t0 = provinceTerrain(res, s.save.game.realm.provinces.items[PROV]);
    editMap(s, PROV, WALL_DOWN);
    const t1 = withMapEdits(t0, mapEditsOf(s, PROV))!;
    const g0 = buildGrid(t0), g1 = buildGrid(t1);
    const open = (g: typeof g0) => { const a: string[] = []; for (let y = 280; y < 298; y++) for (let x = 114; x < 130; x++) if (passable(g.type[menIndex(g, x, y)])) a.push(`${x},${y}`); return a; }; // число: окрестность пролома
    const diff = open(g1).filter(c => !open(g0).includes(c));
    expect(diff.sort()).toEqual(['120,288', '121,286', '121,287', '121,288', '121,289', '121,290', '122,287', '122,288', '122,289']);
    expect(t0.tiles[t0.w * WALL.y + WALL.x + (WALL.y >> 1)]).toBe(0x7f); // число: тайл стены в файле карты
    expect(t1.tiles[t1.w * WALL.y + WALL.x + (WALL.y >> 1)]).toBe(0x19e); // число: проход
    expect(t0.tiles[t0.w * WALL.y + WALL.x + (WALL.y >> 1)]).toBe(0x7f); // исходная карта не тронута
    expect(passable(g1.type[menIndex(g1, BREACH_CENTRE.x, BREACH_CENTRE.y)])).toBe(true);
  });
  it('в .tsg правок нет: сохранение → загрузка — карта файла; М12 +0x3c сохраняется', () => {
    const s = load('d-wall', 'after.tsg');
    expect(s.mapEdits).toBeUndefined();
    expect(s.save.game.missions.missions[11].extra[0]).toBe(1); // число: М12 +0x3c
  });
});

describe.skipIf(!(hasDScene('d-wall') && hasDScene('d-load')))('кадр: земля вокруг стены (240×120 у тайла (0x28, 0x60)) против кадров эталона', () => {
  // Земля порта (paintTerrain по карте вида: файл + правки ProvinceScreen.mapEdits) в камере кадра эталона; сравнение 565.
  // Люди и туман не рисуются: в прямоугольнике в момент кадров никого нет (событие shot: near), клетки видны своим.
  const RECT = { w: 220, h: 120 }; // число: прямоугольник вокруг пролома, пикс.
  async function score(id: string, tag: string, edits: readonly MapCellEdit[]): Promise<number> {
    const { res } = await provRes();
    const s = loadGame(new Uint8Array(readFileSync(join(dDir(id), 'before.tsg')))), p = s.save.game.realm.provinces.items[PROV];
    await res.load(screenFiles(p));
    const e = dEv(dRecord(id), 'shot', tag), png = decodePng(new Uint8Array(readFileSync(join(dDir(id), e.file!))));
    const view = { x: e.view![0], y: e.view![1] };
    const sc = { ...screenFromState(s, PROV), view, viewId: 0 as const, fog: undefined, ...(edits.length ? { mapEdits: edits } : {}) };
    const f = createFrame();
    paintTerrain(f, res, sceneMap(res, p, sc.mapEdits), view, MAP_WINDOW, NEAR);
    const cx = WALL.x * 96 + 48 - view.x, cy = WALL.y * 30 - view.y + 30; // число: тайл ближнего вида 96×30, окно с y = 30
    let n = 0, eq = 0;
    for (let y = cy - RECT.h / 2; y < cy + RECT.h / 2; y++) for (let x = cx - RECT.w / 2; x < cx + RECT.w / 2; x++) {
      const i = y * f.width + x, r = png.rgba[i * 4], g = png.rgba[i * 4 + 1], b = png.rgba[i * 4 + 2]; // число: RGBA
      const v = (Math.round(r * 31 / 255) << 11) | (Math.round(g * 63 / 255) << 5) | Math.round(b * 31 / 255); // число: RGB888 → 565
      n++; if (f.px[i] === v) eq++;
    }
    return eq / n;
  }
  it('до стены — карта файла; после стены и после Load — карта с FUN_08215c30 (и не карта файла)', async () => {
    expect(await score('d-wall', 'before', [])).toBeGreaterThan(0.99); // число: доля совпавших пикселей
    expect(await score('d-wall', 'after', WALL_DOWN)).toBe(1); // число: все
    expect(await score('d-wall', 'after', [])).toBeLessThan(0.8); // число: стена на месте — не то
    expect(await score('d-load', 'load', WALL_DOWN)).toBeGreaterThan(0.99); // число: доля
    expect(await score('d-load', 'load', [])).toBeLessThan(0.8); // число: доля
  }, 120_000); // число: мс
  it('screenFromState несёт правки открытой провинции в вид', () => {
    const s = loadGame(new Uint8Array(readFileSync(join(dDir('d-wall'), 'before.tsg'))));
    expect(screenFromState(s, PROV).mapEdits).toBeUndefined();
    editMap(s, PROV, WALL_DOWN);
    expect(screenFromState(s, PROV).mapEdits).toEqual(WALL_DOWN);
    expect(screenFromState(s, 25).mapEdits).toBeUndefined(); // число: другая провинция
  });
});
