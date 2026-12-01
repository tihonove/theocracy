// Этап 50, реализатор М (stages/50-province-enter-2/out/mutations.md): ветки приказов этапа 39 (combat/orders.ts), которые
// сплошной проход мутациями нашёл непокрытыми.
//   FUN_081c0fb0 0x81c0fb0 (труба 0x12, «идти»): prov vslot 0xfc и FUN_080a85d0 — каждому выделенному, КРОМЕ подчинённого,
//     чей командир тоже выделен (cProvince.c 15434…15449: goto LAB_081c1bfc) 📖.
//   leaveBuilding (выход по приказу) БЕЗ шва экономики (модуль боя на заглушке экономики — ctx без leavingPos): у человека с
//     местом — поиск от его места, без места (−1, −1) — от клетки постройки (этап 39). Этап 50 (К, п. 10): со швом экономики
//     выход — FUN_081b4360 (места выхода типа, предпочтение — клетка до входа) ✅ c/hut-wait — tests/feedback-50-k.test.ts,
//     feedback-50-hutwait.test.ts; здесь — поведение заглушки (out/assumptions.md).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, type Building, type Man } from '../src/core/index.ts';
import { gridFor, leaveBuilding, moveCtx } from '../src/combat/index.ts';
import { field, frame, put, setCell, BLD, type Field } from './lib/move.ts';
import { soundActions } from '../src/app/sound.ts';
import { ctxOf } from './lib/economy.ts';

const T = (n: string) => BUILDING_TYPES.indexOf(n);
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];
function building(f: Field, index: number, type: number, x: number, y: number): Building {
  const b = { type, index, tribe: 0, x, y, w: 1, h: 1, stage: 2, unkC: 0, unk19: 0, stock: [0, 0, 0, 0, 0, 0, 0], needLeft: [0, 0, 0, 0, 0, 0, 0],
    assignedMen: new Array(42).fill(0), capacity: 0, constructTicksLeft: 0, constructResource: 7, menInside: 0, workers: [], underConstruction: 0, unkB9: 0 } as unknown as Building; // число: поля постройки
  prov(f).buildings.push(b);
  setCell(f, x, y, BLD);
  return b;
}
function group(f: Field, lead: Man, members: Man[]) {
  const l = prov(f).men[lead.tribe];
  for (const m of [lead, ...members]) { const i = l.singles.indexOf(m); if (i >= 0) l.singles.splice(i, 1); }
  l.groups = l.groups.filter(g => g.leader !== lead); // командира put() мог уже завести отрядом
  l.groups.push({ leader: lead, members } as never);
}

describe('этап 50 (М): «идти» — снятие с работы (prov vslot 0xfc) не трогает подчинённого выделенного командира', () => {
  it('выделен командир: его подчинённый-работник остаётся на работе; выделен один подчинённый — снят', () => {
    for (const leaderSelected of [true, false]) {
      const f = field(120, 160); // число: клеток карты
      const hut = building(f, 900, T('Hut'), 40, 60); // число: хэндл, клетка
      const lead = put(f, 'Comm1', 150, 200), mem = put(f, 'Swordsman', 152, 200); // число: клетки людей
      group(f, lead, [mem]);
      mem.workBuilding = hut.index; hut.assignedMen[mem.caste] = 1; // число: назначен один
      frame(f, [{ type: 'manMove', tribe: 0, province: f.province, men: [leaderSelected ? lead.index : mem.index], x: 170, y: 220 }]); // число: клетка цели
      expect([mem.workBuilding, hut.assignedMen[mem.caste]]).toEqual(leaderSelected ? [hut.index, 1] : [0, 0]); // число: назначенных
    }
  });
});

describe('этап 50 (М): выход из постройки по приказу — откуда искать место', () => {
  it('без шва экономики: у человека есть место (x, y сохранены при входе) — первое свободное у его места, не у постройки', () => {
    const f = field(120, 160); // число: клеток карты
    const hut = building(f, 900, T('Hut'), 40, 60); // число: клетка карты хижины — клетки людей ≈ (120, 180)
    const m = put(f, 'Swordsman', 200, 300); // число: далеко от хижины
    m.building = hut.index; hut.workers.push(m.index); hut.menInside = 1;
    const g = gridFor(f.s, f.province, f.world.terrain)!;
    const c = moveCtx(f.s, f.province, g, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never);
    expect(leaveBuilding(c, m)).toBe(true);
    expect(Math.abs(m.x - 200) + Math.abs(m.y - 300)).toBeLessThan(4); // число: рядом со своим местом
    expect([m.building, hut.menInside, hut.workers]).toEqual([0, 0, []]);
  });
});

describe('этап 50 (М): кнопка выхода всех (tkhg, 0xdb) — звук «выбор» и у подчинённых внутри', () => {
  it('командир и его подчинённый внутри (оба живы) — 4 «select»; одиночка — 2', () => {
    const f = field(120, 160); // число: клеток карты
    const hut = building(f, 900, T('Hut'), 40, 60); // число: хэндл, клетка
    const lead = put(f, 'Comm1', 150, 200), mem = put(f, 'Swordsman', 152, 200), one = put(f, 'Swordsman', 154, 200); // число: клетки людей
    group(f, lead, [mem]);
    for (const m of [lead, mem, one]) { m.building = hut.index; hut.workers.push(m.index); }
    const ui = soundActions([{ type: 'command', command: { type: 'leaveBuilding', tribe: 0, province: f.province, building: hut.index } } as never], f.s);
    expect(ui.length).toBe(6); // число: по 2 на живого внутри
  });
});
