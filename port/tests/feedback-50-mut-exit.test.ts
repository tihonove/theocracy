// Этап 50, реализатор М (stages/50-province-enter-2/out/mutations.md): ветки выхода из провинции этапа 39, которые сплошной
// проход мутациями нашёл непокрытыми. Ожидания — по коду оригинала (📖 readable, cProvince.c):
//   FUN_081c9da0 0x81c9da0: по племенам — командир (ChangeToEmuMode FUN_080965a0, затем, если место есть, ReplaceToSmallMap
//     FUN_081c98d0), затем его подчинённые (то же); одиночки (то же). ChangeToEmuMode снимает человека с матрицы людей первым делом.
//   FUN_081c98d0: волна FUN_081529f0 с проверкой FUN_081c9700; итог — в рамке ли клетка (DAT_0865a654…), не FUN_081c9700.
import { describe, expect, it } from 'vitest';
import { paramsFromSelap, SELAP_PATH, BUILDING_TYPES, type Building, type Man } from '../src/core/index.ts';
import { emuModeAll, gridFor, liveOf, manToMapCell, mapCellCenter, MODE, replaceToSmallMap, smallMapStart, STATUS, step, freeCell } from '../src/combat/index.ts';
import { field, frame, put, setCell, withEconomy, BLD, type Field } from './lib/move.ts';
import { ctxOf as ecoCtx } from './lib/economy.ts';
import { gameFile } from './lib/data.ts';

const params = paramsFromSelap(gameFile(SELAP_PATH));
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];
const exitCtx = (f: Field) => ({ ...ecoCtx(f.s, params), terrain: f.world.terrain }) as never;
/** Клетки людей «центр + 8 соседей» клетки карты (X, Y) — те, что смотрит FUN_081c9700. */
const nine = (X: number, Y: number) => { const c = mapCellCenter(X, Y); return [c, ...Array.from({ length: 8 }, (_, d) => step(c.x, c.y, d))]; }; // число: 8 соседей
/** Занять клетки людьми племени `tribe` (по одному на клетку). */
function fill(f: Field, cells: { x: number; y: number }[], tribe = 1): Man[] {
  const seen = new Set<string>(), out: Man[] = [];
  for (const c of cells) { const k = `${c.x},${c.y}`; if (seen.has(k)) continue; seen.add(k); out.push(put(f, 'Swordsman', c.x, c.y, tribe)); }
  return out;
}
function group(f: Field, lead: Man, members: Man[]) {
  const l = prov(f).men[lead.tribe];
  for (const m of [lead, ...members]) { const i = l.singles.indexOf(m); if (i >= 0) l.singles.splice(i, 1); }
  l.groups = l.groups.filter(g => g.leader !== lead); // командира put() мог уже завести отрядом
  l.groups.push({ leader: lead, members } as never);
}

describe('этап 50 (М): ReplaceToSmallMap — волна ищет клетку FUN_081c9700, итог проверяет рамку', () => {
  it('ближайшая клетка рамки (20, 81) занята вся (центр и 8 соседей) — волна идёт дальше, к годной клетке', () => {
    const f = field(100, 200); // число: клеток карты; рамка [20, 80) × [40, 160)
    const c0 = mapCellCenter(10, 100), m = put(f, 'Swordsman', c0.x, c0.y); // число: клетка карты вне рамки
    fill(f, nine(20, 81)); // число: клетка, куда он встаёт без помех (feedback-39a-branches)
    const g = gridFor(f.s, f.province, f.world.terrain)!;
    replaceToSmallMap(g, m, null);
    const at = manToMapCell(m.x, m.y);
    expect(at).not.toEqual({ x: 20, y: 81 }); // число: занятая
    expect(at.x >= 20 && at.x < 80 && at.y >= 40 && at.y < 160).toBe(true); // число: в рамке
    expect(nine(at.x, at.y).some(c => freeCell(g, c.x, c.y))).toBe(true); // FUN_081c9700: годится
    expect(m.cur[0]).toBeGreaterThan(0);
  });
  it.each([
    [18, 30, 23, 40], [27, 30, 22, 40], // число: клетки карты — откуда и куда (поле 100 × 200 без помех)
  ] as const)('без помех: (%i, %i) → (%i, %i) — итог волны FUN_081529f0 (стек, нечётные 7, 5, 3, 1 +1; чётные 6, 4, 2, 0 +2) 📖, эталоном не сверен', (X, Y, TX, TY) => {
    const f = field(100, 200), c = mapCellCenter(X, Y), m = put(f, 'Swordsman', c.x, c.y); // число: клеток карты
    replaceToSmallMap(gridFor(f.s, f.province, f.world.terrain)!, m, null);
    expect(manToMapCell(m.x, m.y)).toEqual({ x: TX, y: TY });
  });
  it('начало волны FUN_081525c0 — далеко (кольцо 8): всё левее рамки непроходимо, человек на (12, 100) — встаёт в рамку, жив', () => {
    const f = field(100, 200); // число: клеток карты
    for (let Y = 0; Y < 200; Y++) for (let X = 0; X < 20; X++) setCell(f, X, Y, 0); // число: левее рамки — непроходимо
    const c = mapCellCenter(12, 100), m = put(f, 'Swordsman', c.x, c.y); // число: клетка карты
    replaceToSmallMap(gridFor(f.s, f.province, f.world.terrain)!, m, null);
    const at = manToMapCell(m.x, m.y);
    expect([at.x >= 20 && at.x < 80 && at.y >= 40 && at.y < 160, m.cur[0] > 0]).toEqual([true, true]); // число: рамка
  });
  it('волна не нашла годной, но начало волны в рамке — встаёт в начало (проверка итога — рамка, не FUN_081c9700), не умирает', () => {
    const f = field(100, 200); // число: клеток карты
    for (let Y = 0; Y < 200; Y++) for (let X = 0; X < 100; X++) setCell(f, X, Y, 0); // число: всё непроходимо…
    const island = [{ x: 20, y: 100 }, { x: 20, y: 99 }, { x: 20, y: 101 }, { x: 21, y: 100 }]; // число: …кроме островка у края рамки
    for (const q of island) setCell(f, q.x, q.y, 2); // число: трава
    const c0 = mapCellCenter(19, 100), m = put(f, 'Swordsman', c0.x, c0.y); // число: вне рамки, клетка непроходима
    const g0 = gridFor(f.s, f.province, f.world.terrain)!;
    const st = smallMapStart(g0, { x: 19, y: 100 })!; // число: начало волны — FUN_081525c0
    expect(st.x >= 20 && st.y >= 40 && st.x < 80 && st.y < 160).toBe(true); // число: начало — в рамке
    fill(f, island.flatMap(q => nine(q.x, q.y))); // островок занят весь — FUN_081c9700 нигде не годится
    replaceToSmallMap(gridFor(f.s, f.province, f.world.terrain)!, m, null);
    expect([manToMapCell(m.x, m.y), m.cur[0] > 0]).toEqual([st, true]);
  });
});

describe('этап 50 (М): FUN_081c9da0 — порядок и снятие с матрицы', () => {
  it('ChangeToEmuMode снимает с матрицы до переноса: клетка, откуда шедший перенесён в цель, свободна для обходимого позже', () => {
    // поле 42 × 82: рамка [20, 22) × [40, 42) — четыре клетки карты; все их клетки людей заняты племенем 1 (обходится после
    // племени 0), кроме центра (20, 40), где стоит A (идёт, mode 0) с целью в центре (21, 41)
    const f = field(42, 82); // число: клеток карты
    const cA = mapCellCenter(20, 40), dest = mapCellCenter(21, 41); // число: клетки рамки
    const a = put(f, 'Swordsman', cA.x, cA.y);
    const b0 = mapCellCenter(10, 41), b = put(f, 'Swordsman', b0.x, b0.y); // число: вне рамки
    const rect = [[20, 40], [21, 40], [20, 41], [21, 41]].flatMap(([X, Y]) => nine(X, Y)).filter(c => c.x !== cA.x || c.y !== cA.y); // число: клетки рамки
    fill(f, rect);
    const lv = liveOf(a); // живое состояние (без кадров: иначе племена 0 и 1 дерутся)
    lv.rt.mode = MODE.move; lv.rt.status = STATUS.walk; lv.mv.destX = dest.x; lv.mv.destY = dest.y;
    emuModeAll(f.s, f.province, exitCtx(f));
    expect([a.x, a.y, lv.mv.rsFromX, lv.mv.rsFromY]).toEqual([dest.x, dest.y, dest.x, dest.y]); // перенесён в цель (mode 0), rsFrom — цель
    expect([manToMapCell(b.x, b.y), b.cur[0] > 0]).toEqual([{ x: 20, y: 40 }, true]); // число: в освободившуюся клетку A
  });
  it('ChangeToEmuMode живому: st := maxSt (cMan.c 1302: this->st = this->maxSt); мёртвому — нет', () => {
    const f = field(100, 200); // число: клеток карты
    const a = put(f, 'Swordsman', 150, 300), d = put(f, 'Swordsman', 156, 300); // число: клетки людей (в рамке)
    a.cur[1] = 1; d.cur[1] = 1; d.cur[0] = 0; // число: усталость; мёртвый
    emuModeAll(f.s, f.province, exitCtx(f));
    expect([a.cur[1], d.cur[1]]).toEqual([a.max[1], 1]); // число: как был
  });
  it('подчинённый вне рамки переносится в рамку, как командир и одиночки', () => {
    const f = field(100, 200); // число: клеток карты
    const cl = mapCellCenter(50, 100), cm = mapCellCenter(10, 100); // число: командир в рамке, подчинённый — нет
    const lead = put(f, 'Comm1', cl.x, cl.y), mem = put(f, 'Swordsman', cm.x, cm.y);
    group(f, lead, [mem]);
    emuModeAll(f.s, f.province, exitCtx(f));
    const at = manToMapCell(mem.x, mem.y);
    expect(at.x >= 20 && at.x < 80 && at.y >= 40 && at.y < 160).toBe(true); // число: рамка
  });
  it('командир, дошедший до постройки, входит первым — подчинённые за ним (обход: командир, затем его подчинённые)', () => {
    const f = withEconomy(field(120, 160)); // число: клеток карты
    const hut = { type: BUILDING_TYPES.indexOf('Hut'), index: 900, tribe: 0, x: 40, y: 60, w: 1, h: 1, stage: 2, unkC: 0, unk19: 0, // число: хижина
      stock: [0, 0, 0, 0, 0, 0, 0], needLeft: [0, 0, 0, 0, 0, 0, 0], assignedMen: new Array(42).fill(0), capacity: 0, constructTicksLeft: 0, // число: поля
      constructResource: 7, menInside: 0, workers: [], underConstruction: 0, unkB9: 0 } as unknown as Building; // число: поля
    prov(f).buildings.push(hut); setCell(f, 40, 60, BLD); // число: клетка хижины
    const lead = put(f, 'Comm1', 150, 200), mem = put(f, 'Swordsman', 152, 200); // число: клетки людей (в рамке)
    group(f, lead, [mem]);
    frame(f, [{ type: 'manToBuilding', tribe: 0, province: f.province, men: [lead.index], building: hut.index }]);
    frame(f);
    expect(liveOf(lead).rt.mode).toBe(MODE.toBuilding);
    expect(lead.building).toBe(0);
    frame(f, [{ type: 'leaveProvince' }]);
    expect([lead.building, mem.building]).toEqual([hut.index, hut.index]);
  });
});
