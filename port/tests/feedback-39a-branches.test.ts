// Этап 39, реализатор А: ветки правок поведения (сплошной проход мутациями, stages/39-province-enter/out/mutations-a.md).
// Ожидания — по коду оригинала (📖, адреса — в комментариях) и, где есть, записям эталона (✅).
//   Building_CanTakeWorker 0x81b7930 (economy/work.ts takeWorker), ReplaceToSmallMap FUN_081c98d0 / FUN_081c9700
//   (combat/enter.ts), выход без места (combat/orders.ts leaveBuilding).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, menOf, paramsFromSelap, placeVoidMen, rngInit, SELAP_PATH, subcellBits, type Building, type EnterCells, type GameState, type Man, type SimContext } from '../src/core/index.ts';
import { addMan, masterCasteOf, initialLeaveOrders, leaveOrder, mixLeaveOrder, resetWork, takeWorker } from '../src/economy/index.ts';
import { emuModeAll, freePositions, gridFor, leaveBuilding, manToMapCell, moveCtx, replaceToSmallMap, smallMapStart, step } from '../src/combat/index.ts';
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

describe('Building_CanTakeWorker: стройка — материал с запасом не везут', () => {
  it('needLeft ≠ 0, но запас есть (stock ≠ 0) — дальше по курсору', () => {
    const { s, b, slaves } = hut(); b.assignedMen[SLAVE] = 0; // число: внутрь не берут
    b.underConstruction = 1; b.needLeft = [0, 5, 5, 0, 0, 0, 0]; b.stock = [0, 3, 0, 0, 0, 0, 0]; // число: камень (1) в запасе, дерева (2) нет
    b.work!.sources = [460, 461, 462, 463, 464, 465, 466]; b.work!.cursor = 0; // число: источники
    expect(takeWorker(s, HOME, b, slaves[0], cellsAll, ctxOf(ROUTE))).toBe(true);
    expect(slaves[0].work!.cmd).toMatchObject({ target: 462, res2: 2 }); // число: за деревом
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
  it.each([
    [60, 300, 20, 100], [237, 300, 79, 100], [150, 120, 50, 40], [151, 477, 50, 159], // число: клетка людей не в центре и её клетка карты
  ] as const)('в рамке, но не в центре клетки: (%i, %i) ⊂ (%i, %i) — не трогают (ранний выход FUN_081c98d0)', (x, y, X, Y) => {
    const f = field(100, 200), m = put(f, 'Swordsman', x, y); // число: клеток карты
    expect(manToMapCell(x, y)).toEqual({ x: X, y: Y });
    expect([x, y]).not.toEqual([at(X, Y).x, at(X, Y).y]);
    replaceToSmallMap(gridFor(f.s, f.province, f.world.terrain)!, m, null);
    expect([m.x, m.y]).toEqual([x, y]);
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

describe('Building_CanTakeWorker: остальные ветки', () => {
  const noCarry = (b: Building) => { b.work!.store = 0; b.work!.sources = [0, 0, 0, 0, 0, 0, 0]; }; // число: носить некуда
  it('в базу квоты входят назначенные мастера (vslot 0x58 ≠ «*»): 2 раба + 2 мастера, 50 % — q = 2, внутрь никого', () => {
    const { s, b, slaves } = hut(); noCarry(b);
    const master = masterCasteOf(b); // мастер лесопилки (vslot 0x58)
    expect(master).not.toBe(42); // число: 42 — «*», нет мастера
    b.assignedMen[SLAVE] = 2; b.assignedMen[master] = 2; // число: рабы, мастера
    expect(takeWorker(s, HOME, b, slaves[0], cellsAll, ctxOf(ROUTE))).toBe(false); // q = ⌊4·50/100⌋ = 2: 2 + 0 < 2 — нет
  });
  it('q — целая часть: 3 раба, 50 % — q = ⌊1,5⌋ = 1: внутрь двое, третий — нет', () => {
    const { s, b, slaves } = hut(); noCarry(b);
    b.assignedMen[SLAVE] = 3; // число: рабов
    expect(slaves.slice(0, 3).map(m => takeWorker(s, HOME, b, m, cellsAll, ctxOf(ROUTE)))).toEqual([true, true, false]);
  });
  it('внутрь — только при menInside + 1 < room (одно место — не по квоте, а AddMan в конце)', () => {
    const { s, b, slaves } = hut(); noCarry(b);
    b.assignedMen[SLAVE] = 2; b.menInside = params.HUT_ROOM_FOR_PEOPLE - 1; // число: q = 1; осталось одно место
    expect(takeWorker(s, HOME, b, slaves[0], cellsAll, ctxOf(ROUTE))).toBe(false);
    expect([slaves[0].building, b.menInside]).toEqual([b.index, params.HUT_ROOM_FOR_PEOPLE]); // AddMan в конце впустил
  });
  it('нет источника / нет склада — FUN_081b7c40 не зовётся (ГСЧ не тратится)', () => {
    const { s, b, slaves } = hut(); noCarry(b); b.assignedMen[SLAVE] = 0; // число: сразу попытки
    b.type = BUILDING_TYPES.indexOf('Goldsmith1'); b.stock = [0, 0, 0, 0, 0, 0, 0]; // число: сырья нет, источников нет
    const ctx = ctxOf(ROUTE);
    expect(takeWorker(s, HOME, b, slaves[0], cellsAll, ctx)).toBe(false);
    expect([ctx.rng.count, ctx.calls]).toEqual([0, 0]); // число: ни перемешивания мест выхода, ни пути
  });
  it('FUN_081b7c40: свободной клетки у точки пути нет — не носильщик', () => {
    const { s, b, slaves } = hut(); b.assignedMen[SLAVE] = 0; b.work!.store = 468; b.work!.cursor = 1; // число: склад; дерево
    const m = slaves[0], x0 = m.x;
    expect(takeWorker(s, HOME, b, m, { ...cellsAll, search: () => null }, ctxOf(ROUTE))).toBe(false);
    expect([m.x, m.work?.cmd ?? null]).toEqual([x0, null]);
  });
  it('носильщик: причина 3, +0x100 = 0, подклетка по клетке, картинка груза по стадии (FUN_082509d0: 3, 4, 1, 2, 5, 7, 0)', () => {
    const { s, b, slaves } = hut(); b.assignedMen[SLAVE] = 0; b.work!.sources = [0, 0, 0, 0, 0, 0, 0]; b.work!.store = 468; // число: склад
    const SHAPE = [3, 4, 1, 2, 5, 7, 0, 0]; // число: таблица FUN_082509d0 по ресурсу 0…7
    const ctx = ctxOf(ROUTE), stages = new Set<number>();
    for (const m of slaves) {
      m.unk100 = 629; m.voidPosReason = 2; // число: как после выселения
      expect(takeWorker(s, HOME, b, m, cellsAll, ctx)).toBe(true);
      const c = m.work!.cmd!;
      stages.add(c.stage);
      expect([m.voidPosReason, m.unk100, m.unkF8 & 0xf, m.unkB1]).toEqual([3, 0, subcellBits(m.x, m.y), SHAPE[c.stage ? c.res2 : c.res1]]); // число: «стоит»
    }
    expect([...stages].sort()).toEqual([0, 1]); // число: обе стадии встретились
  });
  it('AddMan: menInside + 1', () => {
    const { b, slaves } = hut();
    expect(addMan(b, slaves[0], { params } as never)).toBe(true);
    expect([b.menInside, b.workers]).toEqual([1, [slaves[0].index]]); // число: один
  });
});

describe('места выхода: свой порядок у каждой партии', () => {
  it('начальный порядок копируется: перемешивание в одной партии не трогает другую', () => {
    const a = loadSave('5-core/saves/s3-built/X.tsg'), c = loadSave('5-core/saves/s3-built/X.tsg');
    const hutT = BUILDING_TYPES.indexOf('Hut');
    const before = [...leaveOrder(c, hutT)];
    mixLeaveOrder(leaveOrder(a, hutT), rngInit());
    expect(leaveOrder(c, hutT)).toEqual(before);
    expect([...initialLeaveOrders().get(hutT)!]).toEqual(before);
  });
});

describe('расстановка: ветки ядра', () => {
  async function terrain(s: GameState) {
    const { provRes } = await import('./lib/province-frames.ts');
    const { provinceTerrain } = await import('../src/app/terrain.ts');
    const { screenFiles, screenFromState } = await import('../src/view/province/index.ts');
    const { res } = await provRes();
    await res.load(screenFiles(screenFromState(s, HOME).province));
    return provinceTerrain(res, s.save.game.realm.provinces.items[HOME]);
  }
  function withMember(s: GameState) {
    const p = s.save.game.realm.provinces.items[HOME], l = p.men[0], g = l.groups[0];
    const member = l.singles.find(m => !m.workBuilding && !m.building && m.caste !== SLAVE)!;
    l.singles.splice(l.singles.indexOf(member), 1); g.members.push(member);
    return { g, member };
  }
  it('без шва formPos — клетка строя = клетка командира (так у нестроевого): подчинённый рядом с ним', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s), { g, member } = withMember(s);
    placeVoidMen(s.save, HOME, t, undefined, { takeWorker: () => true, menReach: () => true });
    expect(Math.abs(member.x - g.leader.x) + Math.abs(member.y - g.leader.y)).toBeLessThan(6); // число: рядом
  });
  it('призрак (doing 10) в постройку командира не входит (prov.vslot35: Fatal «man is ghost» — не зовётся)', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s), { g, member } = withMember(s);
    g.leader.workBuilding = 629; member.doing = 10; // число: лесопилка; призрак
    placeVoidMen(s.save, HOME, t, undefined, { takeWorker: () => true, addMan: () => true, menReach: () => true });
    expect([g.leader.building, member.building]).toEqual([629, 0]); // число: командир вошёл, призрак — нет
  });
  it('пропущенное племя (бой: ставит cBattleAI::Init) не снимается с работы в другой провинции', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s), p = s.save.game.realm.provinces.items[HOME];
    const away = s.save.game.realm.provinces.items.find((q, i) => i !== HOME && q.buildings.length)!.buildings[0];
    const w = p.men[0].singles.find(m => m.workBuilding === 629)!; // число: раб лесопилки
    w.workBuilding = away.index;
    placeVoidMen(s.save, HOME, t, tr => tr === 0, { takeWorker: () => true, menReach: () => true }); // число: племя 0 пропущено
    expect(w.workBuilding).toBe(away.index);
  });
});

describe('ReplaceToSmallMap: ещё ветки', () => {
  const at = (X: number, Y: number) => ({ x: X * 3 + (~Y & 1), y: Y * 3 }); // число: центр клетки карты
  const run = (X: number, Y: number, prep?: (f: ReturnType<typeof field>, m: Man) => void, W = 100, H = 200) => { // число: клеток карты
    const f = field(W, H), p = at(X, Y), m = put(f, 'Swordsman', p.x, p.y);
    prep?.(f, m);
    replaceToSmallMap(gridFor(f.s, f.province, f.world.terrain)!, m, null);
    return m;
  };
  it('сверху и снизу — в ближайшую строку рамки: (50, 39) → (50, 40), (50, 160) → (51, 159) 📖', () => {
    expect(manToMapCell(run(50, 39).x, run(50, 39).y)).toEqual({ x: 50, y: 40 }); // число: клетки
    const m = run(50, 160);
    expect(manToMapCell(m.x, m.y)).toEqual({ x: 51, y: 159 }); // число: клетки
  });
  it('стена непроходимых клеток — волна обходит её: (10, 100) → (20, 131) 📖', async () => {
    const { setCell } = await import('./lib/move.ts');
    const m = run(10, 100, f => { for (let y = 60; y < 140; y++) setCell(f, 15, y, 0); }); // число: стена x = 15, y 60…139
    expect(manToMapCell(m.x, m.y)).toEqual({ x: 20, y: 131 }); // число: клетка
  });
  it('FUN_081c9700: свободного центра достаточно, хоть все 8 соседей заняты', () => {
    const m = run(10, 100, f => { // число: клетка карты
      for (let Y = 40; Y < 160; Y++) { const c = at(20, Y); for (let d = 0; d < 8; d++) { const n = step(c.x, c.y, d); put(f, 'Swordsman', n.x, n.y, 1); } } // число: столбец 20
    });
    expect(manToMapCell(m.x, m.y)).toEqual({ x: 20, y: 81 }); // число: как без помех
  });
  it('FUN_081c9700: годится и сосед по направлению 7 (последний из восьми)', () => {
    const m = run(10, 100, f => { // число: клетка карты
      for (let Y = 40; Y < 160; Y++) { // число: столбец 20 — центр и соседи 0…6 заняты, 7 свободен
        const c = at(20, Y);
        put(f, 'Swordsman', c.x, c.y, 1);
        for (let d = 0; d < 7; d++) { const n = step(c.x, c.y, d); put(f, 'Swordsman', n.x, n.y, 1); } // число: 7 соседей
      }
    });
    expect(manToMapCell(m.x, m.y)).toEqual({ x: 20, y: 81 }); // число: как без помех
  });
  it('мёртвый, умирающий (doing 2), призрак (10) не переносятся', () => {
    for (const prep of [(m: Man) => { m.cur[0] = 0; }, (m: Man) => { m.doing = 2; }, (m: Man) => { m.doing = 10; }]) { // число: doing
      const m = run(10, 100, (_f, x) => prep(x));
      expect(manToMapCell(m.x, m.y)).toEqual({ x: 10, y: 100 }); // число: на месте
    }
  });
  it('рамка пуста (поле 40 × 40) — Man_Die: HP 0 (без контекста боя)', () => {
    const f = field(40, 40), m = put(f, 'Swordsman', 30, 30); // число: поле; клетка людей не в центре клетки карты (10, 10)
    replaceToSmallMap(gridFor(f.s, f.province, f.world.terrain)!, m, null);
    expect([m.cur[0], m.x, m.y]).toEqual([0, 30, 30]); // число: мёртв и на месте (в центр (31, 30) не переносится)
  });
  it('перенесённый: подклетка по новой клетке, +0x100 = 0', () => {
    const m = run(10, 100, (_f, x) => { x.unk100 = 629; x.unkF8 = 0xff; x.voidPosReason = 2; }); // число: прежние значения
    expect([m.unk100, m.unkF8 & 0xf, m.unkF8 & 0xf0, m.voidPosReason]).toEqual([0, subcellBits(m.x, m.y), 0xf0, 3]); // число: старшие биты — как были; «стоит»
  });
  it('выход: человек без места (−1, −1) не переносится (FUN_081c9da0 — только с местом)', () => {
    const f = field(100, 200), m = put(f, 'Swordsman', 30, 300); // число: поле, клетка
    m.x = 0xffff; m.y = 0xffff; // число: места нет
    emuModeAll(f.s, f.province, { ...ecoCtx(f.s, params), terrain: f.world.terrain } as never);
    expect([m.x, m.y, m.cur[0] > 0]).toEqual([0xffff, 0xffff, true]); // число: как был и жив (без места ReplaceToSmallMap «не нашёл бы места» — Man_Die)
  });
});

describe('выход без места: постройки нет', () => {
  it('человек без места в неизвестной постройке — не выходит (места не найти), без падения', () => {
    const f = field(100, 200), m = put(f, 'Swordsman', 30, 300); // число: поле, клетка
    m.x = 0xffff; m.y = 0xffff; m.building = 4000; // число: места нет; хэндл, которого нет
    const g = gridFor(f.s, f.province, f.world.terrain)!;
    const c = moveCtx(f.s, f.province, g, { ...ecoCtx(f.s, params), terrain: f.world.terrain } as never);
    expect(leaveBuilding(c, m)).toBe(false);
    expect(m.building).toBe(4000); // число: внутри
  });
});

describe('расстановка: матрица людей пуста в начале (Man_PlaceOnMap по очереди)', () => {
  async function terrain(s: GameState) {
    const { provRes } = await import('./lib/province-frames.ts');
    const { provinceTerrain } = await import('../src/app/terrain.ts');
    const { screenFiles, screenFromState } = await import('../src/view/province/index.ts');
    const { res } = await provRes();
    await res.load(screenFiles(screenFromState(s, HOME).province));
    return provinceTerrain(res, s.save.game.realm.provinces.items[HOME]);
  }
  it('работник этой провинции на карте клетку заранее не занимает: одиночка в его клетке остаётся на месте', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s), p = s.save.game.realm.provinces.items[HOME];
    const w = p.men[0].singles.find(m => m.workBuilding === 629 && m.building === 0 && m.x !== 0xffff)!; // число: раб лесопилки на карте
    const lone = p.men[0].singles.find(m => !m.workBuilding && !m.building && m.caste !== SLAVE && m.x !== 0xffff)!;
    lone.x = w.x; lone.y = w.y;
    placeVoidMen(s.save, HOME, t, undefined, { takeWorker: (b, m) => { m.building = b.index; return true; }, menReach: () => true });
    expect([lone.x, lone.y]).toEqual([w.x, w.y]); // проходы ставят одиночку первым — клетка свободна
  });
  it('мёртвый работник, не взятый в постройку, клетку не занимает (Man_PlaceOnMap: только живой) — следующий встаёт в ту же', async () => {
    const s = loadSave('5-core/saves/s6-year/X.tsg'), t = await terrain(s), p = s.save.game.realm.provinces.items[HOME];
    const slaves = p.men[0].singles.filter(m => m.caste === SLAVE && m.workBuilding === 629); // число: рабы лесопилки
    const d = slaves[0], next = slaves[1];
    d.cur[0] = 0; d.building = 629; // число: мёртвый внутри — выселяется, FUN_081ce810 ставит и его
    placeVoidMen(s.save, HOME, t, undefined, { takeWorker: () => false, menReach: () => true });
    expect(d.x).not.toBe(0xffff); // число: место есть
    expect([next.x, next.y]).toEqual([d.x, d.y]); // его клетка на матрице свободна
  });

});

describe('расстановка: ещё ветки ядра (мёртвые, режим без шва экономики, подчинённые из постройки)', () => {
  async function terrain(s: GameState) {
    const { provRes } = await import('./lib/province-frames.ts');
    const { provinceTerrain } = await import('../src/app/terrain.ts');
    const { screenFiles, screenFromState } = await import('../src/view/province/index.ts');
    const { res } = await provRes();
    await res.load(screenFiles(screenFromState(s, HOME).province));
    return provinceTerrain(res, s.save.game.realm.provinces.items[HOME]);
  }
  it('мёртвый работник, не взятый в постройку, получает место у неё (FUN_081ce810 без проверки «жив»), но клетку не занимает', async () => {
    const s = loadSave('5-core/saves/s6-year/X.tsg'), t = await terrain(s), p = s.save.game.realm.provinces.items[HOME];
    const d = p.men[0].singles.find(m => m.caste === SLAVE && m.workBuilding === 629)!; // число: раб лесопилки
    d.cur[0] = 0; d.building = 629; // число: мёртвый внутри (выселяется)
    placeVoidMen(s.save, HOME, t, undefined, { takeWorker: () => false, menReach: () => true });
    expect(d.x).not.toBe(0xffff); // число: место есть
    expect([d.voidPosReason, d.unk100]).toEqual([3, 0]); // число: «стоит»
  });
  it('без шва экономики (по-старому): мёртвый подчинённый из постройки места не получает', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s), p = s.save.game.realm.provinces.items[HOME];
    const l = p.men[0], g = l.groups[0];
    const member = l.singles.find(m => !m.workBuilding && !m.building && m.caste !== SLAVE)!;
    l.singles.splice(l.singles.indexOf(member), 1); g.members.push(member);
    member.building = 629; member.cur[0] = 0; // число: мёртвый внутри лесопилки
    placeVoidMen(s.save, HOME, t);
    expect([member.x, member.y]).toEqual([0xffff, 0xffff]); // число: без места
  });
  it('без шва экономики (по-старому): работник этой провинции без места (из Realm, причина 1) ставится проходом по касте', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s), p = s.save.game.realm.provinces.items[HOME];
    const w = p.men[0].singles.find(m => m.workBuilding === 629 && m.building === 0)!; // число: раб лесопилки на карте
    w.x = 0xffff; w.y = 0xffff; w.voidPosReason = 1; // число: без места, причина 1
    placeVoidMen(s.save, HOME, t);
    expect(w.x).not.toBe(0xffff); // число: поставлен
  });
  it('шов экономики есть: подчинённый из постройки встаёт только через PlaceInferior — клетку у постройки не занимает', async () => {
    const run = async (inside: boolean) => {
      const s = loadSave('5-core/saves/s6-year/X.tsg'), t = await terrain(s), p = s.save.game.realm.provinces.items[HOME];
      const l = p.men[0], g = l.groups[0];
      const member = l.singles.find(m => !m.workBuilding && !m.building && m.caste !== SLAVE)!;
      l.singles.splice(l.singles.indexOf(member), 1); g.members.push(member);
      if (inside) { member.building = 629; p.buildings.find(b => b.index === 629)!.workers.push(member.index); } // число: лесопилка
      const first = l.singles.find(m => m.caste === SLAVE && m.workBuilding === 629)!; // число: первый раб лесопилки
      placeVoidMen(s.save, HOME, t, undefined, { takeWorker: () => false, formPos: () => ({ x: 60, y: 300 }), menReach: () => true }); // число: клетка строя
      return { x: first.x, y: first.y };
    };
    expect(await run(true)).toEqual(await run(false));
  });
});

describe('расстановка: работник с несуществующей постройкой, пропущенное племя в конце (prov.vslot35)', () => {
  async function terrain(s: GameState) {
    const { provRes } = await import('./lib/province-frames.ts');
    const { provinceTerrain } = await import('../src/app/terrain.ts');
    const { screenFiles, screenFromState } = await import('../src/view/province/index.ts');
    const { res } = await provRes();
    await res.load(screenFiles(screenFromState(s, HOME).province));
    return provinceTerrain(res, s.save.game.realm.provinces.items[HOME]);
  }
  it('постройки работы нет нигде (vslot 0xf0 = 0) — в проходы работников не идёт', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s), p = s.save.game.realm.provinces.items[HOME];
    const w = p.men[0].singles.find(m => m.workBuilding === 629)!; // число: раб лесопилки
    w.workBuilding = 0x1fff; // число: хэндл, которого нет
    const asked: number[] = [];
    placeVoidMen(s.save, HOME, t, undefined, { takeWorker: (b, m) => { expect(b).toBeDefined(); asked.push(m.index); return true; }, menReach: () => true });
    expect(asked).not.toContain(w.index);
  });
  it('пропущенное племя (бой): уже сидящий в постройке подчинённый командира второй раз не входит (AddMan не зовётся)', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s), p = s.save.game.realm.provinces.items[HOME];
    const l = p.men[0], g = l.groups[0];
    const member = l.singles.find(m => !m.workBuilding && !m.building && m.caste !== SLAVE)!;
    l.singles.splice(l.singles.indexOf(member), 1); g.members.push(member);
    g.leader.building = 629; member.building = 629; // число: оба в лесопилке; племя 0 пропущено — не выселяются
    const added: number[] = [];
    placeVoidMen(s.save, HOME, t, tr => tr === 0, { takeWorker: () => true, addMan: (_b, m) => { added.push(m.index); return true; }, menReach: () => true }); // число: племя 0
    expect(added).toEqual([]);
  });

  it('без шва menReach путь считается найденным ❓: подчинённый — у клетки строя', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s), p = s.save.game.realm.provinces.items[HOME];
    const l = p.men[0], g = l.groups[0];
    const member = l.singles.find(m => !m.workBuilding && !m.building && m.caste !== SLAVE)!;
    l.singles.splice(l.singles.indexOf(member), 1); g.members.push(member);
    const far = { x: 60, y: 300 }; // число: клетка строя
    placeVoidMen(s.save, HOME, t, undefined, { takeWorker: () => true, formPos: () => far });
    expect(Math.abs(member.x - far.x) + Math.abs(member.y - far.y)).toBeLessThan(8); // число: у клетки строя
  });
});

describe('FUN_081525c0: начало волны ReplaceToSmallMap', () => {
  it('годная клетка — сама; иначе кольца от (x − r, y) по 2r шагов направлениями 1, 3, 5, 7 📖', async () => {
    const { setCell } = await import('./lib/move.ts');
    const q1 = step(9, 100, 1), q2 = step(q1.x, q1.y, 1); // число: шаги направлением 1 от (9, 100)
    const cases: [{ x: number; y: number }[], { x: number; y: number }][] = [
      [[], { x: 10, y: 100 }], // число: клетки
      [[{ x: 10, y: 100 }], { x: 9, y: 100 }], // число: кольцо 1 — (x − 1, y)
      [[{ x: 10, y: 100 }, { x: 9, y: 100 }], q1], // число: дальше шаг направлением 1
      [[{ x: 10, y: 100 }, { x: 9, y: 100 }, q1], q2], // число: второй шаг стороны (2r = 2)
      [[{ x: 10, y: 100 }, { x: 9, y: 100 }, q1, q2], { x: 11, y: 99 }], // число: следующая сторона — направление 3
    ];
    for (const [blocked, want] of cases) {
      const f = field(100, 200); // число: клеток карты
      for (const c of blocked) setCell(f, c.x, c.y, 0); // число: тип 0 — нельзя встать
      expect(smallMapStart(gridFor(f.s, f.province, f.world.terrain)!, { x: 10, y: 100 })).toEqual(want); // число: клетка
    }
  });
});

describe('волна FUN_081529f0: переход уровня — до двух сдвигов (FUN_082d2290)', () => {
  it('коридор в одну строку карты: только «прямые» шаги (+2) — волна идёт и находит рамку (20, 100) 📖', async () => {
    const { setCell } = await import('./lib/move.ts');
    const f = field(100, 200); // число: клеток карты
    for (let y = 0; y < 200; y++) for (let x = 0; x < 100; x++) if (y !== 100) setCell(f, x, y, 0); // число: всё непроходимо, кроме строки 100
    const m = put(f, 'Swordsman', 30, 300); // число: клетка карты (10, 100)
    replaceToSmallMap(gridFor(f.s, f.province, f.world.terrain)!, m, null);
    expect([manToMapCell(m.x, m.y), m.cur[0] > 0]).toEqual([{ x: 20, y: 100 }, true]); // число: клетка; жив
  });
});
