// Этап 88, Р1: раздача целей отряду в строю, FUN_080b0880, часть 1 — поток управления по листингу 📖
// (stages/88-enemy-tactics/out/research.md, раздел 5 «Расхождения»):
//  — рядом с врагом нет нашего не-ближнего, или на врага уже есть чистый ближний (0x80b0b5b) → следующий враг (0x80b0e95);
//  — свободный чистый ближний нашёлся → назначить, следующий враг (0x80b0e95);
//  — не нашёлся (0x80b0dd5: best < 0) → 0x80b0eae: часть 1 кончилась для всех оставшихся врагов, начинается часть 2.
// Различие видно только при guardFlag командира 1 (Man_Guard 0x80aa530, «держать позицию»): при 0 «достаёт» 0x80afc30 для
// чистого ближнего всегда истинно (0x80afc77), и «не нашёлся» значит, что свободных нет ни для одного врага.
import { describe, expect, it } from 'vitest';
import type { Man } from '../src/core/index.ts';
import { addInferior, fightOf, formPos, gridFor, liveOf, moveCtx, step } from '../src/combat/index.ts';
import { formationAttack } from '../src/combat/formation-fight.ts';
import { newLook } from '../src/combat/live.ts';
import { field, put, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';

const cOf = (f: Field) => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
const CMD_ATTACK = 7; // число: userCmd 7 — «атаковать» (FUN_080a8be0)

/** Comm1 (60, 60); у каждого врага рядом наш лучник. Дальний враг (80, 60) — из мест строя мечников не достать; ближний —
 *  (60, 70), рядом с ним два мечника. `order` — порядок врагов в наборе осмотра строя. */
function scene(order: 'far-near' | 'near-far', guardFlag: number) {
  const f = field(60, 60);
  const L = put(f, 'Comm1', 60, 60);
  L.formationLeading = 1;
  const far = put(f, 'Swordsman', 80, 60, 1), near = put(f, 'Swordsman', 60, 70, 1);
  const beside = (e: Man, d: number, caste: string) => { const n = step(e.x, e.y, d); return put(f, caste, n.x, n.y); };
  const team = [beside(far, 2, 'Archer'), beside(near, 2, 'Archer'), beside(near, 6, 'Swordsman'), beside(near, 5, 'Swordsman')];
  const c = cOf(f);
  for (const m of team) expect(addInferior(c, L, m)).toBe(true);
  for (const m of team) liveOf(m).mv.userCmd = null; // addInferior: «стоп»
  for (const e of [far, near]) fightOf(e).visible = true;
  liveOf(L).rt.guardFlag = guardFlag;
  fightOf(L).lookF = { ...newLook(), ready: true, set: (order === 'far-near' ? [far, near] : [near, far]).map(m => m.index) };
  formationAttack(c, L);
  const swords = team.slice(2);
  const onto = (e: Man) => swords.filter(m => { const u = liveOf(m).mv.userCmd; return u?.cmd === CMD_ATTACK && u.man === e.index; }).length;
  return { c, far, near, swords, onto };
}

describe('раздача целей в строю, часть 1 (0x80b0880): свободного ближнего нет — часть 1 кончается', () => {
  it('сцена: мечники стоят на местах строя у ближнего врага', () => {
    const { c, swords } = scene('far-near', 1);
    for (const m of swords) { // место строя — по чётным рядам от командира: ряд y может отличаться на 1 (addInferior)
      const p = formPos(c, m);
      expect([p.x, Math.abs(p.y - m.y) <= 1]).toEqual([m.x, true]);
    }
  });
  it('первым — недостижимый враг: часть 1 прервана (0x80b0dd9 → 0x80b0eae), ближнему — один мечник из части 2', () => {
    const { far, near, onto } = scene('far-near', 1);
    expect([onto(far), onto(near)]).toEqual([0, 1]);
  });
  it('первым — достижимый: мечник из части 1 (0x80b0e95 — дальше) и ещё один из части 2', () => {
    const { far, near, onto } = scene('near-far', 1);
    expect([onto(far), onto(near)]).toEqual([0, 2]);
  });
  it('guardFlag 0 (так у ИИ): «достаёт» всегда — часть 1 раздаёт обоим врагам в любом порядке', () => {
    for (const order of ['far-near', 'near-far'] as const) {
      const { far, near, onto } = scene(order, 0);
      expect([onto(far), onto(near)], order).toEqual([1, 1]);
    }
  });
});
