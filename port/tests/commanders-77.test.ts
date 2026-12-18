// Этап 77, замечание 47 (командир с отрядом не идёт): запрос пути FUN_08153360 с флагом «проверять соседей» — у командира с
// подчинёнными 0. FUN_0809c660 / FUN_0809c7b0 (cMan.c 5228…) 📖: флаг = 0, если vtable +0x98 (cFormationLeader::vslot36
// 0x80b3b50 — байт +0x20c, строевой) ≠ 0, FUN_080acb10 (DAT_084c7740[каста] — командирская) ≠ 0 и список подчинённых
// (+0x10) не пуст. До правки порт проверял всех: командир в кольце своего отряда получал отказ (rsState 4) навсегда.
import { describe, expect, it } from 'vitest';
import { CASTES, IS_LEADER_CASTE, type Man } from '../src/core/index.ts';
import { gridFor, liveOf, moveCtx, requestRoute, RS, step } from '../src/combat/index.ts';
import { field, put, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';

const cOf = (f: Field) => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });

/** Командир Comm1 в (30, 30), вокруг — 8 мечников; `team` — они его отряд. */
function ring(team: boolean, leading = 1): { f: Field; leader: Man } {
  const f = field(30, 30);
  const leader = put(f, 'Comm1', 30, 30);
  leader.formationLeading = leading;
  const ring: Man[] = [];
  for (let d = 0; d < 8; d++) { const n = step(30, 30, d); ring.push(put(f, 'Swordsman', n.x, n.y)); }
  const l = f.s.save.game.realm.provinces.items[f.province].men[0];
  if (team) {
    l.singles = l.singles.filter(m => !ring.includes(m));
    const g = l.groups.find(x => x.leader === leader); // createMan у командирской касты уже завёл отряд (пустой)
    if (g) g.members = ring; else l.groups.push({ leader, members: ring });
  }
  return { f, leader };
}

describe('замечание 47: командир в кольце своего отряда получает путь', () => {
  it('строевой командир с подчинёнными — запрос в очередь (state 1), а не отказ', () => {
    expect(CASTES.indexOf('Comm1')).toBeGreaterThan(0);
    const { f, leader } = ring(true);
    expect(IS_LEADER_CASTE[leader.caste]).toBeTruthy();
    requestRoute(cOf(f), leader, { x: 40, y: 30 });
    expect(liveOf(leader).mv.rsState).toBe(RS.greedy);
  });
  it('без подчинённых или нестроевой — проверка соседей как у всех: окружён — отказ (state 4)', () => {
    const a = ring(false);
    requestRoute(cOf(a.f), a.leader, { x: 40, y: 30 });
    expect(liveOf(a.leader).mv.rsState).toBe(RS.fail);
    const b = ring(true, 0);
    requestRoute(cOf(b.f), b.leader, { x: 40, y: 30 });
    expect(liveOf(b.leader).mv.rsState).toBe(RS.fail);
  });
});
