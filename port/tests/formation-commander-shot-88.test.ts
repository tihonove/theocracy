// Этап 88, Р2: командир-стрелок в бою строем — конец FUN_080b0440 (0x80b0720…0x80b0832): врагу, который не насыщен, а
// свободных стрелков в отряде нет, отвечает сам командир: attackState (+0x274) 0, стрелок (vslot19), достаёт (0x80afc30) —
// target (+0x10d) := враг, attackState := 1, счётчик пути := 0; дальше — его свой бой Man_AttackInFormation 0x80b1570
// (1 → 4 → 5). Достижимо: мушкетёр-командир 37 (испанцы), герои 34 и 35. Каста 35 — ✅ запись hero (герой-лучник 1204, кадры 1592,
// 1678, 1756 — tests/enemy-88-oracle.test.ts); для 34 и 37 записи нет 📖 (stages/88…/out/assumptions.md).
// Подчинённый в сценах стоит без дела: свой выбор цели 0x80b1570 (состояние 0) тогда не идёт — командир стреляет только отсюда.
import { describe, expect, it } from 'vitest';
import type { Man } from '../src/core/index.ts';
import { addInferior, fightOf, gridFor, liveOf, moveCtx } from '../src/combat/index.ts';
import { formationAttack } from '../src/combat/formation-fight.ts';
import { newLook } from '../src/combat/live.ts';
import { field, frame, put, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';

const cOf = (f: Field) => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
const CMD_ATTACK = 7, DOING_SHOOT = 5; // число: userCmd 7 — «атаковать»; doing 5 — выстрел

/** Командир касты `leader` (60, 60) с отрядом `team` (касты, рядом слева); враги `foes` — клетки; осмотр строя готов. */
function scene(leader: string, team: string[], foes: [number, number][]) {
  const f = field(60, 60);
  const L = put(f, leader, 60, 60);
  L.formationLeading = 1;
  const men = team.map((k, i) => put(f, k, 56, 56 + 4 * i));
  const enemies = foes.map(([x, y]) => put(f, 'Swordsman', x, y, 1));
  const c = cOf(f);
  for (const m of men) { expect(addInferior(c, L, m)).toBe(true); liveOf(m).mv.userCmd = null; } // addInferior: «стоп»
  for (const e of enemies) fightOf(e).visible = true;
  const look = () => { fightOf(L).lookF = { ...newLook(), ready: true, set: enemies.map(m => m.index) }; };
  look();
  return { f, c, L, men, enemies, look };
}
const shooting = (L: Man) => (liveOf(L).mv.formAttack ?? 0) !== 0;

describe('командир-стрелок в бою строем (0x80b0440, 0x80b0720)', () => {
  it('свободных стрелков нет — цель берёт командир (37, 34, 35); первый враг списка', () => {
    for (const [k, sub] of [['MainMusketeer', 'ChPriest'], ['Spearman_Hero', 'Swordsman'], ['Archer_Hero', 'Swordsman']]) {
      const { c, L, enemies } = scene(k, [sub], [[66, 60], [60, 72]]); // первый — в дальности: в том же вызове 0x80b1570 только поворот
      liveOf(L).mv.findRouteCounter = 9;
      expect(formationAttack(c, L), k).toBe(true); // FUN_080b12a0: attackState ≠ 0 — строй занят
      expect([fightOf(L).target, shooting(L), liveOf(L).mv.findRouteCounter], k).toEqual([enemies[0].index, true, 0]);
    }
  });
  it('командир не стрелок (Comm1) — цели из 0x80b0440 не берёт', () => {
    const { c, L } = scene('Comm1', ['Swordsman'], [[70, 60]]);
    formationAttack(c, L);
    expect([fightOf(L).target ?? 0, shooting(L)]).toEqual([0, false]);
  });
  it('сначала свободные стрелки отряда, командир — после них; отряд насытил врага — командир не стреляет', () => {
    const one = scene('Archer_Hero', ['Archer'], [[70, 60]]);
    formationAttack(one.c, one.L);
    expect(liveOf(one.men[0]).mv.userCmd).toMatchObject({ cmd: CMD_ATTACK, man: one.enemies[0].index });
    expect(shooting(one.L)).toBe(true);
    const sat = scene('Archer_Hero', ['Archer', 'Archer'], [[70, 60]]);
    for (const m of sat.men) { m.max[2] = 1000; } // сила отряда ≥ 6·(maxAtt + maxDef) врага — насыщен (0x80aee20)
    formationAttack(sat.c, sat.L);
    expect(shooting(sat.L)).toBe(false);
  });
  it('свой бой уже идёт (attackState ≠ 0) — цель не меняется', () => {
    const { c, L, enemies } = scene('Archer_Hero', ['Swordsman'], [[70, 60], [60, 72]]);
    fightOf(L).target = enemies[1].index; liveOf(L).mv.formAttack = 1;
    formationAttack(c, L);
    expect(fightOf(L).target).toBe(enemies[1].index);
  });
  it('враг вплотную к командиру-лучнику (не ближний) — не достаёт (0x80afc30)', () => {
    const { c, L } = scene('Archer_Hero', ['Swordsman'], [[61, 60]]);
    formationAttack(c, L);
    expect(shooting(L)).toBe(false);
  });
  it('по кадрам: командир разворачивается, стреляет (doing 5), враг ранен', () => {
    const { f, L, enemies } = scene('Archer_Hero', ['Swordsman'], [[70, 60]]);
    const e = enemies[0];
    e.max[0] = e.cur[0] = 5000; e.max[3] = e.cur[3] = 0; // живучий и без защиты: виден каждый выстрел
    let shots = 0, was = 0;
    for (let i = 0; i < 200; i++) { frame(f); if (L.doing === DOING_SHOOT && was !== DOING_SHOOT && liveOf(L).mv.formAttack === 5) shots++; was = L.doing; }
    expect(shots).toBeGreaterThan(1);
    expect(f.events.some(v => v.type === 'manHit' && v.attacker === L.index && v.victim === e.index)).toBe(true);
  });
});
