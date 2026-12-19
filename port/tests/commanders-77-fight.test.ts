// Этап 77, замечание 47 (второй случай — бой): приказ «атаковать» командиру. cMan::Process mode 4 (cMan.c 9469…, 0x80a20ca…
// 0x80a211d) 📖: не стрелок (vslot21) и не боец ближнего боя (vslot20) продолжает атаку, только если он строевой (vtable +0x98 —
// байт +0x20c), каста командирская (FUN_080acb10) и список подчинённых (+0x10) не пуст; иначе LAB_080a69b1 — Man_GoToWork
// (охрана; без «надо охранять» — Rest). Касается командирских каст не бойцов: LamaDriver, BigVampire (Comm1, герои, рыцари — бойцы).
// До правки порт не проверял «с подчинёнными»: погонщик без лам шёл к врагу один.
import { describe, expect, it } from 'vitest';
import type { Man } from '../src/core/index.ts';
import { gridFor, liveOf, MODE, moveCtx } from '../src/combat/index.ts';
import { attackPerson, cmdAttack } from '../src/combat/fight.ts';
import { field, put, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';

const cOf = (f: Field) => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });

/** Строевой погонщик LamaDriver (каста 30 — командирская, не стрелок и не ближний бой) в (30, 30), враг (племя 1) в (40, 30); `team` — отряд из двух лам рядом. */
function scene(team: boolean): { f: Field; leader: Man; foe: Man } {
  const f = field(30, 30);
  const leader = put(f, 'LamaDriver', 30, 30);
  leader.formationLeading = 1;
  const foe = put(f, 'Swordsman', 40, 30, 1);
  const l = f.s.save.game.realm.provinces.items[f.province].men[0];
  const g = l.groups.find(x => x.leader === leader) ?? (l.groups.push({ leader, members: [] }), l.groups[l.groups.length - 1]);
  if (team) { const a = put(f, 'Lama', 30, 32), b = put(f, 'Lama', 30, 28); l.singles = l.singles.filter(m => m !== a && m !== b); g.members = [a, b]; }
  else g.members = [];
  return { f, leader, foe };
}

describe('замечание 47, бой: «атаковать» строевым командиром — не бойцом (погонщик)', () => {
  it('без подчинённых — Man_GoToWork (не боец — Rest), как у оригинала', () => {
    const { f, leader, foe } = scene(false);
    const c = cOf(f);
    cmdAttack(c, leader, foe, true);
    attackPerson(c, leader);
    expect(liveOf(leader).rt.mode).toBe(MODE.rest); // needGuard (FUN_080a0400): не боец — «не надо охранять» → FUN_080aa400
  });
  it('с подчинёнными — атака продолжается (mode 4)', () => {
    const { f, leader, foe } = scene(true);
    const c = cOf(f);
    cmdAttack(c, leader, foe, true);
    attackPerson(c, leader);
    expect(liveOf(leader).rt.mode).toBe(MODE.attack);
  });
});
