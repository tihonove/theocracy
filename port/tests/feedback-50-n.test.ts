// Этап 50, реализатор Н, п. 16 (stages/50-province-enter-2/out/feedback-16.md): слоты людей постройки с дырами — каждое место
// входа (AddMan 0x81b40d0: первая дыра) и выхода (FUN_081b4220/4250: слот := 0) и каждый читатель «сколько внутри» (по занятым).
// Юнит-тесты по одному на место (регрессия: откат к push/splice/length краснеет). Записи эталона — feedback-50-n16 (plus3t).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, insideCountOf, type Building, type Man } from '../src/core/index.ts';
import { battleOps, emuModeAll, enterBuilding, gridFor, leaveBuilding, liveOf, moveCtx, CMD } from '../src/combat/index.ts';
import { leaveBuildingClosed, putInBuilding, roomOf } from '../src/economy/index.ts';
import { tooManyToBuilding } from '../src/app/warnings.ts';
import { insideCount as soundInside } from '../src/sound/buildings.ts';
import { insideCount as panelInside } from '../src/view/panels/province/bld-common.ts';
import { ctxOf } from './lib/economy.ts';
import { field, put, setCell, BLD, type Field } from './lib/move.ts';

const T = (n: string) => BUILDING_TYPES.indexOf(n);
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];
function building(f: Field, workers: number[], type = T('Hut'), x = 20, y = 20): Building {
  const b = { type, index: 900, tribe: 0, x, y, w: 1, h: 1, stage: 2, unkC: 0, unk19: 0, stock: [0, 0, 0, 0, 0, 0, 0], needLeft: [0, 0, 0, 0, 0, 0, 0],
    assignedMen: new Array(42).fill(0), capacity: 0, constructTicksLeft: 0, constructResource: 7, menInside: workers.filter(i => i).length,
    workers, underConstruction: 0, unkB9: 0 } as unknown as Building; // число: поля постройки, номер 900
  prov(f).buildings.push(b);
  setCell(f, x, y, BLD);
  return b;
}
/** Трое в постройке: слоты [a, b, c]. */
function three(f: Field): { b: Building; men: Man[] } {
  const men = [put(f, 'Slave', 10, 10), put(f, 'Slave', 12, 10), put(f, 'Slave', 14, 10)]; // число: клетки
  const b = building(f, men.map(m => m.index));
  for (const m of men) m.building = b.index;
  return { b, men };
}
const cOf = (f: Field) => { const g = gridFor(f.s, f.province, f.world.terrain)!; return moveCtx(f.s, f.province, g, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never); };

describe('п. 16: выход оставляет дыру — на каждом месте выхода', () => {
  it('экономика, закрытая провинция (leaveBuildingClosed, vslot36 вне реального режима)', () => {
    const f = field(); const { b, men } = three(f);
    leaveBuildingClosed(prov(f), men[0]);
    expect([b.workers, b.menInside]).toEqual([[0, men[1].index, men[2].index], 2]);
  });
  it('бой: выход по приказу (orders.ts leaveBuilding)', () => {
    const f = field(); const { b, men } = three(f);
    leaveBuilding(cOf(f), men[1]);
    expect(b.workers).toEqual([men[0].index, 0, men[2].index]);
  });
  it('боевой ИИ: BattleOps.leaveBuilding', () => {
    const f = field(); const { b, men } = three(f);
    battleOps(f.s, f.province, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never)!.leaveBuilding(men[0]);
    expect(b.workers).toEqual([0, men[1].index, men[2].index]);
  });
  it('выход из провинции: «выйти» внутри (ChangeToEmuMode → vslot36)', () => {
    const f = field(); const { b, men } = three(f);
    cOf(f); liveOf(men[0]).mv.userCmd = { cmd: CMD.leave, flag: true };
    emuModeAll(f.s, f.province, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never);
    expect(b.workers).toEqual([0, men[1].index, men[2].index]);
  });
});

describe('п. 16: вход — в первую дыру — на каждом месте входа', () => {
  it('экономика: Man_InitInBuilding (putInBuilding)', () => {
    const f = field(); const { b, men } = three(f);
    b.workers = [0, men[1].index, men[2].index];
    const x = put(f, 'Slave', 16, 10); // число: клетка
    putInBuilding(b, x);
    expect(b.workers).toEqual([x.index, men[1].index, men[2].index]);
  });
  it('бой без шва экономики: vslot35 (move.ts enterBuilding)', () => {
    const f = field(); const { b, men } = three(f);
    b.workers = [men[0].index, 0, men[2].index];
    const x = put(f, 'Swordsman', 16, 10); // число: клетка
    expect(enterBuilding(cOf(f), x, b)).toBe(true);
    expect(b.workers).toEqual([men[0].index, x.index, men[2].index]);
  });
});

describe('п. 16: «сколько внутри» — по занятым слотам', () => {
  it('ядро, звук, панель постройки', () => {
    const b = { workers: [0, 5, 0, 7] }; // число: двое
    expect([insideCountOf(b), soundInside(b as never), panelInside(b as never)]).toEqual([2, 2, 2]);
  });
  it('warning_manytobld (FUN_081c0d60): мест — по занятым', () => {
    const f = field();
    const room = roomOf(T('Hut'), f.params);
    const inside = put(f, 'Slave', 10, 10);
    const b = building(f, [0, inside.index]); // число: внутри один, слот 0 — дыра
    inside.building = b.index;
    const sent = Array.from({ length: room - 1 }, (_, k) => put(f, 'Swordsman', 10 + 2 * k, 14)); // число: клетки
    expect(tooManyToBuilding(prov(f), b, sent, f.params)).toBe(false); // 1 + (room − 1) = room
    expect(tooManyToBuilding(prov(f), b, [...sent, put(f, 'Swordsman', 50, 50)], f.params)).toBe(true); // число: клетка
  });
});
