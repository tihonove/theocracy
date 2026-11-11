import { beforeAll, describe, expect, test } from 'vitest';
import { mapEngineCells, parseMap } from '../src/formats/map.ts';
import { parseSaveState } from '../src/formats/initdat.ts';
import { lookup } from '../src/registry.ts';
import { readGameFile, requireGameDir } from '../src/node/gamedata.ts';
import { level1Row, prophecyResources } from '../src/node/level1.ts';

beforeAll(() => { requireGameDir(); });

describe('.map (MP4)', () => {
  test('map00: сетка с рамкой 6, объекты, цепочек нет', () => {
    const m = parseMap(readGameFile('data/campaign/map/realm/map00.map'));
    expect([m.width, m.height, m.gridWidth, m.gridHeight]).toEqual([100, 120, 112, 132]);
    expect(m.cells).toHaveLength(112 * 132);
    expect(m.cells[0]).toEqual({ tile: 0x19c, terrain: 2, unknown3: 0, occupancy: 0, unknown8: 4, unknown9: 4 });
    expect(m.objects).toHaveLength(36);
    expect(m.objects[0]).toMatchObject({ type: 55, unknown2: 5 });
    expect(m.chains).toHaveLength(0);
    expect(m.tail).toBe(0);
    // массив движка: H строк по W / W+1 клеток (W = width-1), 15 байт
    const e = mapEngineCells(m);
    expect(e.length).toBe((99 * 120 + 60) * 15);
    const c = m.cells[6 * 112 + 6];
    expect([e[0], e[2] | (e[3] << 8)]).toEqual([c.terrain, c.tile]);
  });

  test('map02: цепочки (головы и звенья)', () => {
    const m = parseMap(readGameFile('data/campaign/map/realm/map02.map'));
    expect([m.width, m.height, m.objects.length]).toEqual([87, 164, 25]);
    expect(m.chains.length).toBe(108);
    expect(m.chains[0].head).toMatchObject({ type: 24, x: 162, y: 183 });
    expect(m.chains.reduce((n, c) => n + 1 + c.links.length, 0)).toBe(144);
  });

  test('несходящиеся смещения — ошибка', () => {
    const b = readGameFile('data/campaign/map/realm/map00.map').slice();
    b[0x14] ^= 1; // ширина
    expect(() => parseMap(b)).toThrow(/сетка/);
  });

  test('все .map Prophecy (44) — без ошибок и остатков', () => {
    const paths = prophecyResources().filter(p => lookup(p)?.format === 'map');
    expect(paths.length).toBe(44);
    const bad = paths.map(level1Row).filter(r => r.status !== 'ok');
    expect(bad, bad.map(r => `${r.path}: ${r.message}`).join('\n')).toEqual([]);
  });
});

describe('init.dat (формат сохранения)', () => {
  test('campaign/init.dat: заголовок 64 + «theosg42», поток состояния', () => {
    const s = parseSaveState(readGameFile('data/campaign/init.dat'));
    expect(s.title.length).toBe(64);
    expect(s.stateStream.length).toBe(550831 - 0x48);
    expect(() => parseSaveState(new Uint8Array(100))).toThrow(/theosg42/);
  });
});
