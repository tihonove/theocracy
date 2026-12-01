// Этап 39, реализатор А: ветки правок поведения (сплошной проход мутациями, stages/39-province-enter/out/mutations-a.md).
// Ожидания — по коду оригинала (📖, адреса — в комментариях) и, где есть, записям эталона (✅).
//   Building_CanTakeWorker 0x81b7930 (economy/work.ts takeWorker), ReplaceToSmallMap FUN_081c98d0 / FUN_081c9700
//   (combat/enter.ts), выход без места (combat/orders.ts leaveBuilding).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, menOf, paramsFromSelap, rngInit, SELAP_PATH, type Building, type EnterCells, type GameState, type Man, type SimContext } from '../src/core/index.ts';
import { resetWork, takeWorker } from '../src/economy/index.ts';
import { freePositions, gridFor, leaveBuilding, manToMapCell, moveCtx, replaceToSmallMap } from '../src/combat/index.ts';
import { loadSave } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';
import { field, put } from './lib/move.ts';
import { ctxOf as ecoCtx } from './lib/economy.ts';

const HOME = 25; // число: Halls of Freedom
const SLAVE = 25, BUILDER = 8; // число: касты раба и строителя
const params = paramsFromSelap(gameFile(SELAP_PATH));
const allMen = (s: GameState): Man[] => s.save.game.realm.provinces.items[HOME].men.flatMap(l => (l ? menOf(l) : []));
const cellsAll: EnterCells = { inMen: () => true, free: () => true, search: (x, y) => ({ x: x + 1, y }) };
/** Контекст с подставным путём FUN_081522b0: по очереди из `routes` (последний — дальше всегда). */
function ctxOf(...routes: (number[] | null)[]): SimContext & { calls: number } {
  const c = { params, rng: rngInit(), emit: () => {}, calls: 0 } as unknown as SimContext & { calls: number };
  (c as { battleOps: unknown }).battleOps = () => ({ bldRoute: () => routes[Math.min(c.calls++, routes.length - 1)] });
  return c;
}
/** Лесопилка 629 s3-built, пустая; её рабы. */
function hut(): { s: GameState; b: Building; slaves: Man[] } {
  const s = loadSave('5-core/saves/s3-built/X.tsg'), p = s.save.game.realm.provinces.items[HOME];
  const b = p.buildings.find(x => x.index === 629)!; // число: лесопилка
  for (const m of allMen(s)) if (m.building === b.index) m.building = 0;
  b.workers = []; b.menInside = 0;
  resetWork(p);
  return { s, b, slaves: allMen(s).filter(m => m.workBuilding === b.index && m.caste === SLAVE) };
}
const ROUTE = [3, 3, 3]; // число: путь — 3 шага

describe('Building_CanTakeWorker 0x81b7930: квота носильщиков', () => {
  it('у стройки в базу квоты входят строители (+0xbe[8]): 4 раба + 4 строителя, 50 % — q = 4, внутрь никого', () => {
    const { s, b, slaves } = hut();
    b.underConstruction = 1; b.needLeft = [0, 0, 0, 0, 0, 0, 0]; // число: материал не нужен — носить нечего
    b.assignedMen[SLAVE] = 4; b.assignedMen[BUILDER] = 4; // число: 4 раба, 4 строителя
    expect(params.BUILD_TRANSPORT_PERCENT).toBe(50); // число: q = min(⌊8·50/100⌋, 4) = 4 (без строителей было бы 2)
    expect(takeWorker(s, HOME, b, slaves[0], cellsAll, ctxOf(ROUTE))).toBe(false); // q + 0 < 4 — нет: попытки, AddMan, false
  });
  it('«внутри» — только рабы (+0xb3 == 0x19): не раб внутри квоту не занимает', () => {
    const { s, b, slaves } = hut();
    const other = allMen(s).find(m => m.caste !== SLAVE && m.building === 0)!;
    b.workers = [other.index]; b.menInside = 1;
    b.assignedMen[SLAVE] = 2; b.work!.store = 0; b.work!.sources = [0, 0, 0, 0, 0, 0, 0]; // число: q = ⌊2·50/100⌋ = 1; носить некуда
    expect(takeWorker(s, HOME, b, slaves[0], cellsAll, ctxOf(ROUTE))).toBe(true); // 1 + 0 < 2 — внутрь
    expect(slaves[0].building).toBe(b.index);
  });
});

describe('Building_CanTakeWorker: попытки по курсору переноски (+0x134, ++, > 6 → 0; восемь попыток — local_19 > 7)', () => {
  const carrier = () => { const h = hut(); h.b.assignedMen[SLAVE] = 0; return h; }; // число: внутрь не берут — сразу попытки
  it('курсор 5 → 6: драгоценности (6) ювелирной — на склад', () => {
    const { s, b, slaves } = carrier();
    b.type = BUILDING_TYPES.indexOf('Goldsmith1'); b.stock = [0, 0, 0, 0, 9, 9, 0]; // число: золото и нефрит есть — за ними не идут
    b.work!.sources = [0, 0, 0, 0, 0, 0, 0]; b.work!.store = 468; b.work!.cursor = 5; // число: склад, курсор
    expect(takeWorker(s, HOME, b, slaves[0], cellsAll, ctxOf(ROUTE))).toBe(true);
    expect(slaves[0].work!.cmd).toMatchObject({ target: 468, res1: 6, res2: 7 }); // число: несёт драгоценности, обратно — ничего
  });
  it('восьмая попытка — тот же ресурс, что первая: первый раз пути нет, восьмой — есть', () => {
    const { s, b, slaves } = carrier();
    b.work!.sources = [0, 0, 0, 0, 0, 0, 0]; b.work!.store = 468; b.work!.cursor = 1; // число: склад; дерево (2) — 1-я и 8-я попытки
    const ctx = ctxOf(null, ROUTE);
    expect(takeWorker(s, HOME, b, slaves[0], cellsAll, ctx)).toBe(true);
    expect(ctx.calls).toBe(2); // число: путь спрошен дважды
    expect(slaves[0].work!.cmd).toMatchObject({ target: 468, res1: 2 }); // число: дерево
  });
  it('нужное сырьё с запасом — не везут, дальше по курсору (нефрит без запаса)', () => {
    const { s, b, slaves } = carrier();
    b.type = BUILDING_TYPES.indexOf('Goldsmith1'); b.stock = [0, 0, 0, 0, 9, 0, 0]; // число: золото есть, нефрита нет
    b.work!.sources = [0, 0, 0, 0, 470, 471, 0]; b.work!.store = 0; b.work!.cursor = 3; // число: источники золота и нефрита
    expect(takeWorker(s, HOME, b, slaves[0], cellsAll, ctxOf(ROUTE))).toBe(true);
    expect(slaves[0].work!.cmd).toMatchObject({ target: 471, res1: 7, res2: 5 }); // число: за нефритом
  });
  it('у стройки — только недостающий материал (needLeft ≠ 0)', () => {
    const { s, b, slaves } = carrier();
    b.underConstruction = 1; b.stock = [0, 0, 0, 0, 0, 0, 0]; b.needLeft = [0, 0, 5, 0, 0, 0, 0]; // число: нужно только дерево
    b.work!.sources = [460, 461, 462, 463, 464, 465, 466]; b.work!.cursor = 0; // число: источники всего
    expect(takeWorker(s, HOME, b, slaves[0], cellsAll, ctxOf(ROUTE))).toBe(true);
    expect(slaves[0].work!.cmd).toMatchObject({ target: 462, res2: 2 }); // число: дерево у 462
  });
});

describe('ReplaceToSmallMap FUN_081c98d0: рамка, проверка клетки, постройка', () => {
  // поле 100 × 200 клеток карты: рамка [0x14, W − 0x14) × [0x28, H − 0x28) = [20, 80) × [40, 160)
  const at = (X: number, Y: number) => ({ x: X * 3 + (~Y & 1), y: Y * 3 }); // число: центр клетки карты в клетках людей
  it.each([
    [20, 100, true], [19, 100, false], [79, 100, true], [80, 100, false], // число: x на границах
    [50, 40, true], [50, 39, false], [50, 159, true], [50, 160, false], // число: y на границах
  ] as const)('клетка карты (%i, %i): в рамке — %s', (X, Y, inside) => {
    const f = field(100, 200), p = at(X, Y), m = put(f, 'Swordsman', p.x, p.y); // число: клеток карты
    replaceToSmallMap(gridFor(f.s, f.province, f.world.terrain)!, m, null);
    expect([m.x, m.y].join() === [p.x, p.y].join()).toBe(inside);
  });
  it('FUN_081c9700: центр клетки занят — годится, если свободен сосед центра (человек встаёт в центр)', () => {
    const f = field(100, 200); // число: клеток карты
    const m = put(f, 'Swordsman', 30, 300); // число: клетка карты (10, 100), без помех → (20, 81)
    for (let Y = 40; Y < 160; Y++) { const c = at(20, Y); put(f, 'Swordsman', c.x, c.y, 1); } // число: центры столбца 20 заняты
    replaceToSmallMap(gridFor(f.s, f.province, f.world.terrain)!, m, null);
    expect(manToMapCell(m.x, m.y)).toEqual({ x: 20, y: 81 }); // число: та же клетка, что без помех — соседи центра свободны
  });
  it('человек внутри постройки (+0xe9 ≠ 0) не переносится', () => {
    const f = field(100, 200), m = put(f, 'Swordsman', 30, 300); // число: вне рамки
    m.building = 4000; // число: хэндл постройки (пример)
    replaceToSmallMap(gridFor(f.s, f.province, f.world.terrain)!, m, null);
    expect([m.x, m.y]).toEqual([30, 300]); // число: на месте
  });
});

describe('выход из постройки без места (−1, −1): поиск от клетки постройки (3x + (~ly & 1), 3·ly), ly = y + h/2 ❓', () => {
  it('место — первое свободное FUN_08151160 от этой клетки (чётность строки ly)', () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), p = s.save.game.realm.provinces.items[HOME];
    const b = p.buildings.find(x => x.index === 629)!; // число: лесопилка (24, 75), h = 2 → ly = 76 (чётная)
    const m = allMen(s).find(x => x.building === b.index)!;
    m.x = 0xffff; m.y = 0xffff; // число: места нет
    const t = { w: 100, h: 200, flags: new Uint8Array(100 * 200 + 101).fill(2), tiles: new Uint16Array(100 * 200 + 101) }; // число: трава
    const g = gridFor(s, HOME, () => t)!;
    const c = moveCtx(s, HOME, g, { ...ecoCtx(s, params), terrain: () => t } as never);
    const ly = b.y + (b.h >> 1);
    const want = freePositions(g, { x: b.x * 3 + (~ly & 1), y: ly * 3 }, 1)[0];
    const alt = freePositions(g, { x: b.x * 3 + (ly & 1), y: ly * 3 }, 1)[0]; // другая чётность — другая клетка (тест различает)
    expect([alt.x, alt.y]).not.toEqual([want.x, want.y]);
    expect(leaveBuilding(c, m)).toBe(true);
    expect([m.x, m.y, m.building]).toEqual([want.x, want.y, 0]);

  });
});
