// Этап 50, реализатор М (stages/50-province-enter-2/out/mutations.md): ветки Building_CanTakeWorker 0x81b7930 (economy/work.ts
// takeWorker) и FUN_081b7c40, которые сплошной проход мутациями нашёл непокрытыми. Ожидания — по коду оригинала (📖 readable).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, menOf, paramsFromSelap, rngInit, SELAP_PATH, type Building, type EnterCells, type GameState, type Man, type SimContext } from '../src/core/index.ts';
import { resetWork, takeWorker, transportPercent } from '../src/economy/index.ts';
import { loadSave } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';

const HOME = 25; // число: Halls of Freedom
const SLAVE = 25, BUILDER = 8; // число: касты раба и строителя
const params = paramsFromSelap(gameFile(SELAP_PATH));
const allMen = (s: GameState): Man[] => s.save.game.realm.provinces.items[HOME].men.flatMap(l => (l ? menOf(l) : []));
const cellsAll: EnterCells = { inMen: () => true, free: () => true, search: (x, y) => ({ x: x + 1, y }) };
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

describe('этап 50 (М): Building_CanTakeWorker — строители в квоте только у стройки', () => {
  it('готовая постройка с назначенными строителями (+0xbe[8]): в базу квоты они не входят', () => {
    const { s, b, slaves } = hut();
    b.work!.store = 0; b.work!.sources = [0, 0, 0, 0, 0, 0, 0]; // число: носить некуда
    b.underConstruction = 0; b.assignedMen[SLAVE] = 2; b.assignedMen[BUILDER] = 4; // число: 2 раба, 4 строителя
    const pct = transportPercent(b, ctxOf(ROUTE));
    const q = Math.min(Math.trunc((2 * pct) / 100), 2), qb = Math.min(Math.trunc((6 * pct) / 100), 2); // число: без и со строителями
    expect(q < 2 && qb >= 2).toBe(true); // тест различает
    expect(takeWorker(s, HOME, b, slaves[0], cellsAll, ctxOf(ROUTE))).toBe(true); // q + 0 < 2 — внутрь
    expect(slaves[0].building).toBe(b.index);
  });
});

describe('этап 50 (М): Building_CanTakeWorker — курсор переноски (+0x134): ++, > 6 → 0', () => {
  it('курсор 6 → 0: зерно (0) фермы — на склад', () => {
    const { s, b, slaves } = hut();
    b.assignedMen[SLAVE] = 0; // число: внутрь не берут — сразу попытки
    b.type = BUILDING_TYPES.indexOf('Farm1'); b.stock = [0, 0, 0, 0, 0, 0, 0]; // число: ферма
    b.work!.sources = [0, 0, 0, 0, 0, 0, 0]; b.work!.store = 468; b.work!.cursor = 6; // число: склад, курсор
    expect(takeWorker(s, HOME, b, slaves[0], cellsAll, ctxOf(ROUTE))).toBe(true);
    expect([b.work!.cursor, slaves[0].work!.cmd]).toMatchObject([0, { target: 468, res1: 0, res2: 7 }]); // число: зерно, обратно — ничего
  });
});

describe('этап 50 (М): Building_CanTakeWorker — у стройки без источника недостающего материала FUN_081b7c40 не зовётся', () => {
  it('нужен камень, источника нет: ни перемешивания мест выхода (ГСЧ), ни пути; не носильщик', () => {
    const { s, b, slaves } = hut();
    b.assignedMen[SLAVE] = 0; b.underConstruction = 1; // число: внутрь не берут — сразу попытки; стройка
    b.needLeft = [1, 1, 1, 1, 1, 1, 1]; b.stock = [0, 0, 0, 0, 0, 0, 0]; // число: нужно всё, нет ничего
    b.work!.sources = [0, 0, 0, 0, 0, 0, 0]; b.work!.store = 468; // число: источников нет, склад есть
    const ctx = ctxOf(ROUTE);
    expect(takeWorker(s, HOME, b, slaves[0], cellsAll, ctx)).toBe(false);
    expect([ctx.rng.count, ctx.calls, slaves[0].work?.cmd ?? null]).toEqual([0, 0, null]); // число: ГСЧ не тратился
  });
});

describe('этап 50 (М): FUN_081b7c40 — место выхода и длина пути', () => {
  const carrier = () => { const h = hut(); h.b.assignedMen[SLAVE] = 0; h.b.work!.sources = [0, 0, 0, 0, 0, 0, 0]; h.b.work!.store = 468; h.b.work!.cursor = 1; return h; }; // число: склад; дерево
  it('путь ровно 2 шага — годится (короче 2 — нет)', () => {
    const { s, b, slaves } = carrier();
    expect(takeWorker(s, HOME, b, slaves[0], cellsAll, ctxOf([3, 3]))).toBe(true); // число: 2 шага
  });
  it('места выхода вне ромба матрицы (cells.inMen = нет) — не годятся, хоть и «свободны»: места нет, пути не спрашивают', () => {
    const { s, b, slaves } = carrier();
    const ctx = ctxOf(ROUTE);
    expect(takeWorker(s, HOME, b, slaves[0], { ...cellsAll, inMen: () => false }, ctx)).toBe(false);
    expect(ctx.calls).toBe(0);
    // порядок мест перемешан и без места (FUN_081b0410 до проверки «нашлось ли» — 0x81b7c40) — ГСЧ потрачен
    expect(ctx.rng.count).toBeGreaterThan(0);
  });
  it('постройки-цели нет (источник +0x114 снесён) — не носильщик, хоть путь и «есть»', () => {
    const { s, b, slaves } = carrier();
    b.work!.store = 0x7777; // число: хэндл, которого нет в провинции
    expect(takeWorker(s, HOME, b, slaves[0], cellsAll, ctxOf(ROUTE))).toBe(false);
    expect(slaves[0].work?.cmd ?? null).toBeNull();
  });
  it('носильщик: старшие биты +0xf8 — как были; прежние цель и «выйти» живой команды — сброшены (новая команда vslot60)', () => {
    const { s, b, slaves } = carrier();
    const m = slaves[0];
    m.unkF8 = 0xa5; // число: старшие биты 0xa0
    (m as { work: unknown }).work = { cmd: null, goal: { building: 1 }, stepAcc: 0, frame: 0, speed: 0, leave: true }; // число: прежняя цель
    expect(takeWorker(s, HOME, b, m, cellsAll, ctxOf(ROUTE))).toBe(true);
    expect([m.unkF8 & 0xf0, m.work!.goal, m.work!.leave]).toEqual([0xa0, null, false]); // число: старшие биты
  });
});
