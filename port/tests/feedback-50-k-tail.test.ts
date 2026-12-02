// Этап 50, реализатор К, хвосты прохода мутациями (out/mutations.md, «Мёртвый код»): убраны резервная ветка leaveOrder
// (economy/place.ts — начальный порядок мест выхода есть у каждого типа) и проверка includes в AddMan (economy/work.ts — у
// оригинала 0x81b40d0 её нет). Тесты — что убранное действительно не нужно / не было у оригинала 📖.
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, type Building, type Man } from '../src/core/index.ts';
import { addMan, initialLeaveOrders, leaveListKey, leavePositions } from '../src/economy/index.ts';
import { selap } from './lib/economy.ts';

const T = (n: string) => BUILDING_TYPES.indexOf(n);

describe('этап 50 (К): мёртвый код этапа 39 убран', () => {
  it('AddMan (0x81b40d0): без проверки «уже в списке» — номер добавляется всякий раз (вход — только снаружи)', () => {
    const b = { type: T('Hut'), menInside: 0, workers: [] as number[] } as unknown as Building;
    const m = { index: 5 } as Man; // число: номер
    const ctx = { params: selap() } as never;
    expect([addMan(b, m, ctx), addMan(b, m, ctx)]).toEqual([true, true]);
    expect([b.workers, b.menInside]).toEqual([[5, 5], 2]); // число: дважды
  });
  it('у каждого типа построек есть начальный порядок мест выхода (резервная ветка leaveOrder не нужна)', () => {
    for (let t = 0; t < BUILDING_TYPES.length; t++) {
      if (!BUILDING_TYPES[t]) continue;
      expect(initialLeaveOrders().get(leaveListKey(t))?.length, BUILDING_TYPES[t]).toBe(leavePositions(t).length);
    }
  });
});
