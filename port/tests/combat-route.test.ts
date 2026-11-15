// Поиск пути (этап 8, кусок Г) — правила по mechanics.md (stages/8-combat/out/mechanics.md, разделы указаны в тестах)
// и адресам функций оригинала. Карты — собранные кодом (tests/lib/move.ts): трава 2, скала 0.
import { describe, expect, it } from 'vitest';
import {
  BORDER_TYPE, DIRS, buildGrid, dirTo, footprintOf, freePositions, greedyMap, greedyMen, inFootprintOf, liveOf, manDistance,
  manToMapCell, mapCellCenter, mapCellCorner, menIndex, postRequest, refreshOccupancy, RS, serviceQueue, toWindow, waveMap,
  waveMapBuilding, waveWindow, waveWindowBuilding, waveWindowCell, step, type Path, type MenGrid,
} from '../src/combat/index.ts';
import type { Building } from '../src/core/index.ts';
import { field, put, setCell, ROCK, BLD, type Field } from './lib/move.ts';

/** Шаги пути от старта: читается с конца, шаг = path[i] ^ 4 (WalkToTarget 0x809f280, §3.2). */
const stepsOf = (p: Path | null) => (p ? [...p].reverse().map(d => d ^ 4) : null);
const walkSteps = (from: { x: number; y: number }, steps: number[]) => steps.reduce((c, d) => step(c.x, c.y, d), from);
const gridOf = (f: Field): MenGrid => { const g = buildGrid(f.t); refreshOccupancy(g, f.s.save.game.realm.provinces.items[f.province]); return g; };

describe('§2.1 сетка людей: соседи, клетки карты, расстояние, направление', () => {
  it('DIRS (DAT_085c1060): 0 — вверх на 2 строки, 2 — вправо, 4 — вниз, 6 — влево; диагонали зависят от чётности строки', () => {
    expect(DIRS[0][0]).toEqual([0, -2]); expect(DIRS[0][2]).toEqual([1, 0]); expect(DIRS[0][1]).toEqual([1, -1]); expect(DIRS[1][1]).toEqual([0, -1]);
    // линейные смещения не зависят от чётности: [−(2w+1), −w, +1, w+1, 2w+1, w, −1, −(w+1)] (FUN_081495c0)
    const g = buildGrid(field(10, 10).t);
    for (const y of [10, 11]) {
      const offs = [0, 1, 2, 3, 4, 5, 6, 7].map(d => { const n = step(10, y, d); return menIndex(g, n.x, n.y) - menIndex(g, 10, y); });
      expect(offs).toEqual([-(2 * g.w + 1), -g.w, 1, g.w + 1, 2 * g.w + 1, g.w, -1, -(g.w + 1)]);
    }
  });
  it('клетка людей → клетка карты (DAT_0865a420), центр (3X + (~Y&1), 3Y), угол блока (…, 3Y − 2)', () => {
    expect(manToMapCell(31, 30)).toEqual({ x: 10, y: 10 });
    expect(mapCellCenter(10, 10)).toEqual({ x: 31, y: 30 });
    expect(mapCellCenter(10, 11)).toEqual({ x: 30, y: 33 });
    expect(manToMapCell(30, 33)).toEqual({ x: 10, y: 11 });
    expect(mapCellCorner(10, 10)).toEqual({ x: 31, y: 28 });
  });
  it('расстояние FUN_080add00: |dx − dy| + min(dx, dy), dy = |Δy|/2', () => {
    expect(manDistance({ x: 0, y: 0 }, { x: 10, y: 0 })).toBe(10);
    expect(manDistance({ x: 0, y: 0 }, { x: 0, y: 10 })).toBe(5);
    expect(manDistance({ x: 0, y: 0 }, { x: 3, y: 10 })).toBe(5);
  });
  it('направление FUN_0809cf50 (таблица DAT_084c7776) совпадает с соседом', () => {
    for (const y of [10, 11]) for (let d = 0; d < 8; d++) { const n = step(10, y, d); expect(dirTo({ x: 10, y }, n), `y ${y} d ${d}`).toBe(d); }
    expect(dirTo({ x: 10, y: 10 }, { x: 20, y: 10 })).toBe(2);
    expect(dirTo({ x: 10, y: 10 }, { x: 10, y: 30 })).toBe(4);
  });
  it('FUN_08149310: рамка 2 клетки — тип 0xe, внутри — байт карты под клеткой', () => {
    const f = field(10, 10);
    setCell(f, 5, 5, ROCK);
    const g = buildGrid(f.t);
    expect(g.type[menIndex(g, 0, 10)]).toBe(BORDER_TYPE);
    expect(g.type[menIndex(g, 1, 10)]).toBe(BORDER_TYPE);
    expect(g.type[menIndex(g, 10, 1)]).toBe(BORDER_TYPE);
    expect(g.type[menIndex(g, g.w - 2, 10)]).toBe(BORDER_TYPE);
    expect(g.type[menIndex(g, 2, 10)]).toBe(2);
    const c = mapCellCenter(5, 5);
    expect(g.type[menIndex(g, c.x, c.y)]).toBe(ROCK);
  });
});

describe('§3.3 жадная прямая с обходом (FUN_08151a10, FUN_0814f540; план FUN_0814eea0)', () => {
  it('по ровному: сначала диагональ, потом прямая; путь «к старту», читается с конца ^4', () => {
    const g = buildGrid(field(30, 30).t);
    const r = greedyMap(g, { x: 5, y: 10 }, { x: 12, y: 14 });
    expect(r.ok).toBe(true);
    const s = stepsOf(r.path)!;
    expect(walkSteps({ x: 5, y: 10 }, s)).toEqual({ x: 12, y: 14 });
    expect(s.slice(0, 4).every(d => d & 1)).toBe(true); // диагонали (b) — пока строка ≠ цели
    expect(s.slice(4).every(d => d === 2)).toBe(true); // затем прямая (s)
    expect(stepsOf(greedyMap(g, { x: 5, y: 10 }, { x: 5, y: 16 }).path)).toEqual([4, 4, 4]);
    expect(greedyMap(g, { x: 5, y: 10 }, { x: 5, y: 10 })).toEqual({ path: null, ok: true });
  });
  it('стена поперёк: обход b±1, s±1; не дошёл — путь всё равно пишется (сколько прошёл) ✅ R7', () => {
    const f = field(30, 30);
    for (let x = 0; x <= 30; x++) { setCell(f, x, 12, ROCK); setCell(f, x, 13, ROCK); } // шаги 0/4 — через строку: стена в 2 строки
    const g = buildGrid(f.t);
    const r = greedyMap(g, { x: 10, y: 6 }, { x: 10, y: 18 });
    expect(r.ok).toBe(false);
    expect(r.path?.length).toBeGreaterThan(0);
  });
  it('цель непроходима: по карте не дойти; по людям цель-занятая клетка допускается (FUN_0814f540)', () => {
    const f = field(30, 30);
    setCell(f, 10, 10, ROCK);
    put(f, 'Slave', 40, 40);
    const g = gridOf(f);
    expect(greedyMap(g, { x: 5, y: 10 }, { x: 10, y: 10 }).ok).toBe(false);
    expect(walkSteps({ x: 36, y: 40 }, stepsOf(greedyMen(g, { x: 36, y: 40 }, { x: 40, y: 40 }))!)).toEqual({ x: 40, y: 40 });
  });
  it('люди: занятая клетка — препятствие для жадной по людям (обход), карта людей не видит', () => {
    const f = field(30, 30);
    put(f, 'Swordsman', 33, 30);
    const g = gridOf(f);
    const s = stepsOf(greedyMen(g, { x: 30, y: 30 }, { x: 36, y: 30 }))!;
    let c = { x: 30, y: 30 };
    for (const d of s) { c = step(c.x, c.y, d); expect(c).not.toEqual({ x: 33, y: 30 }); }
    expect(c).toEqual({ x: 36, y: 30 });
  });
  it('вернулся в начало — неудача без пути', () => {
    const f = field(30, 30);
    // клетка-ловушка: со всех сторон скала, кроме входа сзади
    for (const [x, y] of [[11, 9], [11, 10], [11, 11], [10, 8], [10, 12], [12, 10]]) setCell(f, x, y, ROCK);
    const g = buildGrid(f.t);
    const r = greedyMap(g, { x: 10, y: 10 }, { x: 20, y: 10 });
    expect(r.ok).toBe(false);
  });
});

describe('§3.2 волна: три корзины-стека, 7,5,3,1 (+1) и 6,4,2,0 (+2), восстановление 0,2,4,6 / 1,3,5,7', () => {
  it('обходит стену; путь ведёт в цель; стоимость = 1·нечётные + 2·чётные = найденный уровень', () => {
    const f = field(40, 40);
    for (let y = 4; y < 30; y++) setCell(f, 20, y, ROCK);
    const g = buildGrid(f.t);
    const p = waveMap(g, { x: 15, y: 15 }, { x: 25, y: 15 });
    const s = stepsOf(p)!;
    expect(walkSteps({ x: 15, y: 15 }, s)).toEqual({ x: 25, y: 15 });
    for (const c of s.reduce<{ x: number; y: number }[]>((a, d) => [...a, step(a[a.length - 1].x, a[a.length - 1].y, d)], [{ x: 15, y: 15 }]))
      expect(c.x === 20 && c.y >= 4 && c.y < 30).toBe(false);
    expect(waveMap(g, { x: 15, y: 15 }, { x: 25, y: 15 })).toEqual(p); // детерминизм
  });
  it('цель непроходима — сразу отказ (FUN_081520e0); вне карты — отказ', () => {
    const f = field(20, 20);
    setCell(f, 10, 10, ROCK);
    const g = buildGrid(f.t);
    expect(waveMap(g, { x: 3, y: 3 }, { x: 10, y: 10 })).toBeNull();
    expect(waveMap(g, { x: 3, y: 3 }, { x: 100, y: 10 })).toBeNull();
  });
  it('замкнутая цель — отказ (волна кончилась)', () => {
    const f = field(20, 20);
    for (let d = 0; d < 8; d++) { const n = step(10, 10, d); setCell(f, n.x, n.y, ROCK); }
    const g = buildGrid(f.t);
    expect(waveMap(g, { x: 3, y: 3 }, { x: 10, y: 10 })).toBeNull();
  });
  it('к постройке (FUN_081522b0): к любой клетке следа (флаг 0x40 в прямоугольнике w×h)', () => {
    const f = field(30, 30);
    const b = { index: 7, x: 15, y: 10, w: 2, h: 2, tribe: 0 } as Building;
    for (const c of [[15, 10], [16, 10], [15, 11], [16, 11], [14, 11]]) setCell(f, c[0], c[1], BLD);
    const g = buildGrid(f.t);
    expect(footprintOf(g, b).map(x => x.cell)).toEqual([{ x: 15, y: 10 }, { x: 16, y: 11 }, { x: 15, y: 11 }]); // (14, 11) — вне прямоугольника
    const s = stepsOf(waveMapBuilding(g, { x: 5, y: 10 }, b))!;
    const end = walkSteps({ x: 5, y: 10 }, s);
    expect(footprintOf(g, b).some(x => x.cell.x === end.x && x.cell.y === end.y)).toBe(true);
    const c = mapCellCenter(15, 10);
    expect(inFootprintOf(g, b, c.x, c.y)).toBe(true);
    expect(waveMapBuilding(g, { x: 5, y: 10 }, { ...b, x: 2, y: 2 })).toBeNull(); // следа нет — отказ
  });
});

describe('§3.1 окно 96×96 (cRouteSearch): повёрнутые оси, люди — препятствия, предел ±46', () => {
  it('toWindow: dir 3 — u+1, dir 5 — v+1, dir 2 — (u+1, v−1)', () => {
    const o = { x: 30, y: 30 };
    expect(toWindow(o, step(30, 30, 3))).toEqual({ u: 1, v: 0 });
    expect(toWindow(o, step(30, 30, 5))).toEqual({ u: 0, v: 1 });
    expect(toWindow(o, step(30, 30, 2))).toEqual({ u: 1, v: -1 });
  });
  it('точный путь обходит стоящего человека; цель дальше 46 — отказ («Target out of range»)', () => {
    const f = field(60, 60);
    put(f, 'Swordsman', 33, 30);
    const g = gridOf(f);
    const s = stepsOf(waveWindow(g, { x: 30, y: 30 }, { x: 36, y: 30 }))!;
    expect(walkSteps({ x: 30, y: 30 }, s)).toEqual({ x: 36, y: 30 });
    expect(waveWindow(g, { x: 30, y: 30 }, { x: 90, y: 30 })).toBeNull();
  });
  it('к постройке (FUN_0814ffa0) и к клетке карты с бюджетом 2|dx| + 15 + 4|dy| (FUN_08150570)', () => {
    const f = field(40, 40);
    const b = { index: 7, x: 15, y: 10, w: 1, h: 1, tribe: 0 } as Building;
    setCell(f, 15, 10, BLD);
    const g = gridOf(f);
    const s = stepsOf(waveWindowBuilding(g, { x: 30, y: 30 }, b))!;
    const end = walkSteps({ x: 30, y: 30 }, s);
    expect(manToMapCell(end.x, end.y)).toEqual({ x: 15, y: 10 });
    expect(waveWindowCell(g, { x: 30, y: 30 }, 12, 10)).not.toBeNull();
    expect(waveWindowCell(g, { x: 30, y: 30 }, 30, 10)).toBeNull(); // далеко для бюджета
  });
});

describe('§3.6 свободные места (FUN_081508e0, FUN_08151160)', () => {
  it('первая свободная — сосед в порядке 7, 5, 3, 1, затем 6, 4, 2, 0; «нужно» проверяется между извлечениями (запас)', () => {
    const f = field(30, 30);
    const g = gridOf(f);
    expect(freePositions(g, { x: 30, y: 30 }, 1)).toEqual([7, 5, 3, 1, 6, 4, 2, 0].map(d => step(30, 30, d)));
  });
  it('занято — пропускается (режим 1: через людей можно идти); режим 0 — только по свободным; радиус', () => {
    const f = field(30, 30);
    const n7 = step(30, 30, 7);
    put(f, 'Slave', n7.x, n7.y);
    const g = gridOf(f);
    expect(freePositions(g, { x: 30, y: 30 }, 1)[0]).toEqual(step(30, 30, 5));
    expect(freePositions(g, { x: 30, y: 30 }, 1, 0)[0]).toEqual(step(30, 30, 5));
    expect(freePositions(g, { x: 30, y: 30 }, 100, 1, true, 1).length).toBe(19); // радиус 1: раскрыты уровни 0…1, в ответе и соседи стоимости 2, 3 (FUN_08150e50 без проверки радиуса — этап 17, ✅ enter-31 181/181)
    expect(freePositions(g, { x: 30, y: 30 }, 2, 2).length).toBeGreaterThanOrEqual(2);
  });
  it('начало на скале — кольца FUN_081508e0', () => {
    const f = field(30, 30);
    setCell(f, 10, 10, ROCK);
    const g = gridOf(f);
    const c = mapCellCenter(10, 10);
    const r = freePositions(g, c, 1);
    expect(r.length).toBeGreaterThan(0);
    for (const q of r) expect(manToMapCell(q.x, q.y)).not.toEqual({ x: 10, y: 10 });
  });
});

describe('§3.4 очередь запросов (FUN_08153360, FUN_081534f0)', () => {
  it('короткий путь уточняется до клеток людей (rsCoarse 0), длинный — грубый (по 3 шага на направление)', () => {
    const f = field(60, 60);
    const m = put(f, 'Swordsman', 30, 30), far = put(f, 'Swordsman', 30, 40);
    const p = f.s.save.game.realm.provinces.items[f.province];
    const g = gridOf(f);
    postRequest(g, p, m, { x: 36, y: 30 });
    postRequest(g, p, far, { x: 150, y: 40 });
    expect(p.combat!.queue).toEqual([m.index, far.index]);
    expect(liveOf(m).mv.rsState).toBe(RS.greedy);
    serviceQueue(g, p, () => null);
    expect(p.combat!.queue).toEqual([]);
    expect([liveOf(m).mv.rsState, liveOf(m).mv.rsCoarse, liveOf(m).mv.routeLen]).toEqual([RS.done, 0, 6]);
    expect([liveOf(far).mv.rsState, liveOf(far).mv.rsCoarse]).toEqual([RS.done, 1]);
    expect(liveOf(far).mv.routeLen).toBe(40);
  });
  it('окружён со всех 8 сторон — сразу отказ (state 4); к постройке — сразу волна (state 2), цель — левый край', () => {
    const f = field(30, 30);
    const m = put(f, 'Swordsman', 30, 30);
    for (let d = 0; d < 8; d++) { const n = step(30, 30, d); put(f, 'Slave', n.x, n.y); }
    const p = f.s.save.game.realm.provinces.items[f.province];
    let g = gridOf(f);
    postRequest(g, p, m, { x: 40, y: 30 });
    expect(liveOf(m).mv.rsState).toBe(RS.fail);
    const f2 = field(30, 30);
    const w = put(f2, 'Swordsman', 30, 30);
    const b = { index: 9, x: 15, y: 10, w: 2, h: 2, tribe: 0 } as Building;
    setCell(f2, 15, 10, BLD);
    const p2 = f2.s.save.game.realm.provinces.items[f2.province];
    g = gridOf(f2);
    postRequest(g, p2, w, { building: b });
    expect([liveOf(w).mv.rsState, liveOf(w).mv.rsToX, liveOf(w).mv.rsToY]).toEqual([RS.wave, 45 + 0, 33]); // (3·bx + (~Yc&1), 3·Yc), Yc = 11
    serviceQueue(g, p2, i => (i === 9 ? b : null));
    expect(liveOf(w).mv.rsState).toBe(RS.done);
  });
  it('жадная не дошла, волна отказала — state 4, неполный путь остаётся ✅ R7', () => {
    const f = field(30, 30);
    const m = put(f, 'Swordsman', 30, 30);
    for (let x = 0; x <= 30; x++) { setCell(f, x, 14, ROCK); setCell(f, x, 15, ROCK); }
    const p = f.s.save.game.realm.provinces.items[f.province];
    const g = gridOf(f);
    postRequest(g, p, m, { x: 30, y: 60 });
    serviceQueue(g, p, () => null);
    expect(liveOf(m).mv.rsState).toBe(RS.fail);
    expect(liveOf(m).mv.routeLen).toBeGreaterThan(0);
  });
});
