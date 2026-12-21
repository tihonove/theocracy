// Этап 88, Р2: жрецы отряда в бою строем — FUN_080afdd0 и приказ FUN_080a90d0 из FUN_080b12f0 (0x80b1509) 📖. У ИИ достижимо:
// SetupFormation 0x80554b0 ставит жрецов в отряд Comm1 (CanLead 0x8099190: касты 0, 21…24). Поток управления по листингу:
//  — сфера 5 (не жрец) и 3 (Природа) — мимо; проба дальности R 1-й кнопки — создать и удалить объект (0x80aff75…0x80affbe);
//  — враг не насыщен, «достаёт», dx² + dy²/4 < ⌊4R²/9⌋; ближайший без назначений, иначе ближайший; нет — return (0x80b0347);
//  — жрецу userCmd 10 «колдовать на человека», оглушённому — ничего (0x80a90d0).
// Дальности — stages/4-balance/out/balance/spells.md (Sun1 20, Moon1 16, Soul1 14), из selap. Записи эталона нет (assumptions.md).
import { describe, expect, it } from 'vitest';
import type { Man } from '../src/core/index.ts';
import { addInferior, fightOf, liveOf, MODE } from '../src/combat/index.ts';
import { formationAttack } from '../src/combat/formation-fight.ts';
import { newLook } from '../src/combat/live.ts';
import { arena, frame, MOON, NATURE, priestAt, put, rig, SOUL, STARS, SUN } from './lib/magic.ts';

const CMD_CAST = 10; // число: userCmd 10 — «колдовать на человека» (FUN_080a90d0)
const REC = 8; // число: запись cSpellStat — 8 байт

/** Comm1 (60, 60), жрецы [сфера, x, y] в порядке отряда, враги — клетки в порядке набора осмотра. */
function scene(priests: [number, number, number][], foes: [number, number][]) {
  const f = arena();
  const L = put(f, 'Comm1', 60, 60);
  L.formationLeading = 1;
  const men = priests.map(([s, x, y]) => priestAt(f, s, x, y));
  const enemies = foes.map(([x, y]) => put(f, 'Swordsman', x, y, 1));
  const r = rig(f), c = r.c;
  for (const m of [...men].reverse()) { expect(addInferior(c, L, m)).toBe(true); liveOf(m).mv.userCmd = null; } // в голову списка; addInferior: «стоп»
  for (const e of enemies) fightOf(e).visible = true;
  const attack = () => { fightOf(L).lookF = { ...newLook(), ready: true, set: enemies.map(m => m.index) }; return formationAttack(c, L); };
  const aims = () => men.map(m => { const u = liveOf(m).mv.userCmd; return u?.cmd === CMD_CAST ? enemies.findIndex(e => e.index === u.man) : null; });
  const probes = (no: number) => f.s.save.game.realm.spellStat[no * REC]; // племя 0: count (младший байт)
  return { f, r, c, L, men, enemies, attack, aims, probes };
}
/** Клетка в dx от (60, 60) по строке. */
const at = (dx: number): [number, number] => [60 + dx, 60];

describe('жрецы строя: кому и когда колдовать (0x80afdd0)', () => {
  it('сцена: порядок отряда — как в списке жрецов', () => {
    const { c, L, men } = scene([[SUN, 60, 62], [MOON, 60, 64]], []);
    expect(c.p.men[L.tribe].groups.find(g => g.leader === L)!.members.map((m: Man) => m.index)).toEqual(men.map(m => m.index));
  });
  it('ближе 2/3 дальности 1-й кнопки: dx² < ⌊4R²/9⌋ — Sun1 (20): 13 да, 14 нет; Moon1 (16): 10 да, 11 нет; Soul1 (14): 9 да, 10 нет', () => {
    for (const [s, yes] of [[SUN, 13], [STARS, 13], [MOON, 10], [SOUL, 9]] as const) for (const [dx, want] of [[yes, 0], [yes + 1, null]] as const) {
      const v = scene([[s, 60, 62]], [[60 + dx, 62]]);
      expect(v.attack(), `сфера ${s}, dx ${dx}`).toBe(want === 0);
      expect(v.aims(), `сфера ${s}, dx ${dx}`).toEqual([want]);
    }
  });
  it('первым — враг без назначений, затем просто ближайший', () => {
    const two = scene([[SUN, 60, 62], [SUN, 60, 64]], [at(9), at(5)]);
    two.attack();
    expect(two.aims()).toEqual([1, 0]); // второму ближний уже назначен
    const one = scene([[SUN, 60, 62], [SUN, 60, 64]], [at(5)]);
    one.attack();
    expect(one.aims()).toEqual([0, 0]);
  });
  it('насыщенный враг (сумма ≥ 6·(maxAtt + maxDef)) — мимо', () => {
    const v = scene([[SUN, 60, 62], [SUN, 60, 64]], [at(5)]);
    v.men[0].max[2] = 1000; // первый насыщает врага один
    v.attack();
    expect(v.aims()).toEqual([0, null]);
  });
  it('жрец Природы пропущен, следующие — нет; жрец без цели — конец для всех следующих', () => {
    const n = scene([[NATURE, 60, 62], [SUN, 60, 64]], [at(5)]);
    n.attack();
    expect(n.aims()).toEqual([null, 0]);
    const far: [number, number, number] = [SUN, 40, 60], near: [number, number, number] = [SUN, 60, 62];
    const stop = scene([far, near], [at(5)]);
    expect(stop.attack()).toBe(false);
    expect(stop.aims()).toEqual([null, null]);
    const go = scene([near, far], [at(5)]);
    go.attack();
    expect(go.aims()).toEqual([0, null]);
  });
});

describe('проба дальности: объект создан и удалён (0x80aff75…0x80affbe)', () => {
  it('врагов нет — проба есть у первого жреца (дальше return): cSpellStat + 1, конструктор Soul1 — 1 вызов ГСЧ', () => {
    const v = scene([[SOUL, 60, 62], [SOUL, 60, 64]], []);
    const before = v.f.s.rng.main.count;
    expect(v.attack()).toBe(false);
    expect([v.f.s.rng.main.count - before, v.probes(25)]).toEqual([1, 1]); // число: Soul1 — №25
    expect(v.c.p.magic?.spells ?? []).toEqual([]);
  });
  it('выбранная кнопка (spellNo) и текущее заклинание жреца не меняются', () => {
    const v = scene([[SUN, 60, 62]], [at(5)]);
    fightOf(v.men[0]).spellNo = 3; fightOf(v.men[0]).attackTarget = v.enemies[0].index; // число: 4-я кнопка
    v.attack();
    expect([fightOf(v.men[0]).spellNo, fightOf(v.men[0]).attackTarget, fightOf(v.men[0]).spell ?? 0]).toEqual([3, v.enemies[0].index, 0]);
  });
});

describe('приказ жрецу (0x80b12f0 → 0x80a90d0)', () => {
  it('оглушённому — ничего; уже колдующему (mode 11, status 4) — не повторяется, стоящему (0xd) — снова', () => {
    const st = scene([[SUN, 60, 62]], [at(5)]);
    liveOf(st.men[0]).rt.stunTimer = 5;
    st.attack();
    expect(st.aims()).toEqual([null]);
    for (const [status, want] of [[4, null], [0x19, null], [0xd, 0]] as const) { // число: статусы 0x80b13a1…0x80b14c6
      const v = scene([[SUN, 60, 62]], [at(5)]);
      Object.assign(liveOf(v.men[0]).rt, { mode: MODE.cast, status });
      v.attack();
      expect(v.aims(), `status ${status}`).toEqual([want]);
    }
  });
  it('по кадрам: жрец отряда колдует 1-й кнопкой, мана списана, враг ранен; без маны — нет', () => {
    for (const mana of [1000, 0]) {
      const { f, men, enemies } = scene([[SUN, 60, 62]], [at(8)]);
      const e = enemies[0];
      e.max[0] = e.cur[0] = 5000; // число: живучий
      f.s.save.game.tribes[0].mana[SUN] = mana;
      for (let i = 0; i < 150; i++) frame(f);
      const cast = f.events.filter(v => v.type === 'spellCast' && v.caster === men[0].index);
      expect(cast.length > 0, `мана ${mana}`).toBe(mana > 0);
      expect(f.events.some(v => v.type === 'manHit' && v.kind === 'spell' && v.victim === e.index), `мана ${mana}`).toBe(mana > 0);
      if (mana) expect(cast[0]).toMatchObject({ spell: 1, cost: 30 }); // число: Sun1 — №1, 30 маны (spells.md)
    }
  });
});
