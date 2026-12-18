// Этап 71, критерий 3, пачка «частицы и большие»: поля «только для вида», добавленные в симуляцию (Stars2 px/py, Nature6 px/py,
// Soul1 ox/oy/k, Soul3 bx/by/bf) — заполняются как vslot8 оригинала и хода не меняют: двойной прогон «как есть» и «поля стёрты
// после каждого такта» даёт тот же ГСЧ, людей и прочие поля объекта; в .tsg не пишутся (Province.magic — живое состояние; сцены
// этапа 27 кадр в кадр — tests/magic-exact.test.ts). Нужны файлы игры (init.dat, selap.txt) — вне CI; вид — feedback-71-spells-fx.test.ts.
import { describe, expect, it } from 'vitest';
import { NO_LEAD_PCT, recalcStats, type Man } from '../src/core/index.ts';
import { fightOf } from '../src/combat/index.ts';
import { PHASE, SPELL_CLASSES, manPix, type SpellClass, type SpellClasses } from '../src/magic/index.ts';
import { arena, make, NATURE, priestAt, put, rig, runSpell, selap, SOUL, STARS, type Field } from './lib/magic.ts';

const P = selap();

describe('Soul1 Daemon of Blood — смещения vslot8 0x8273530', () => {
  it('симуляция: смещения как vslot8 — фаза 2 trunc(5·sin(((2f − 5i) & 31)/5)), y −15…15; фаза 4 — y сползает на 1 за такт', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SOUL, 30, 40), t = dummy(f, 34, 40);
    const r = rig(f);
    const sp = make(f, r, pr, 25, { man: t.index })!;
    let seen2 = false, endY: number[] = [];
    runSpell(f, r, 2000, (_, s) => {
      if (s.phase === PHASE.act && s.frame > 0 && !seen2) { // такт фазы 2 (на такте фазы 1 — переход, смещений ещё нет)
        seen2 = true;
        const ox = s.data.ox as number[];
        expect(ox).toEqual(ox.map((_, i) => Math.trunc(Math.sin(((s.frame * 2 - 5 * i) & 31) / 5) * 5))); // число: формула vslot8
        expect(s.data.oy).toEqual([-15, -9, -3, 3, 9, 15]); // число: конструктор 0x8271fe0
      }
      if (s.phase === PHASE.end) endY = (s.data.oy as number[]).slice();
    });
    expect(seen2).toBe(true);
    expect(sp.data.k).toBe(4); // число: 30 − 26 тактов фазы 4 (EndTime + 11 … EndTime + 36 от задержки)
    expect(endY).toEqual([-41, -35, -29, -23, -17, -11]); // число: −26 за 26 тактов фазы 4
  });
});

describe('Soul3 Charge of Souls — души B (vslot8 0x8275630)', () => {
  it('симуляция: удар душ, убивший человека, рождает душу B в его пикселе с кадром рождения', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SOUL, 30, 40);
    const foes = [dummy(f, 33, 40), dummy(f, 34, 41), dummy(f, 35, 40)]; // число: враги на пути душ (души идут ≈ 1/6 пути за волну)
    for (const m of foes) m.cur[0] = 1; // число: умрут от первого удара
    const r = rig(f); // сетка людей — после расстановки
    const sp = make(f, r, pr, 27, { x: 40, y: 40 })!; // число: клетка людей цели
    const born: number[] = [];
    runSpell(f, r, 2000, (_, s) => { const n = ((s.data.bf as number[]) ?? []).length; while (born.length < n) born.push(s.frame); });
    const bf = sp.data.bf as number[], bx = sp.data.bx as number[];
    expect(bf.length).toBeGreaterThan(0);
    expect(bf).toEqual(born);
    expect(bx.length).toBe(bf.length);
  });
});

describe('Stars2 / Nature6 / Soul1 / Soul3: поля «только для вида» хода не меняют', () => {
  /** Класс, у которого после каждого такта стёрты поля вида — если бы ход от них зависел, прогон разошёлся бы. */
  const strip = (cls: SpellClass, keys: string[]): SpellClass => ({ ...cls, tick(sp, w) { const r = cls.tick(sp, w); for (const k of keys) delete sp.data[k]; return r; } });
  type Run = { rng: string; men: string; spell: string; frames: number; filled?: boolean };
  function run(classes: SpellClasses, no: number, sphere: number, aim: (f: Field, foes: Man[]) => { man?: number; x?: number; y?: number }, keys: string[], high = false): Run {
    const f = arena(classes); mana(f);
    const pr = priestAt(f, sphere, 30, 40, { high });
    const foes = [dummy(f, 32, 40), dummy(f, 30, 38), dummy(f, 33, 41), dummy(f, 31, 42), dummy(f, 33, 40)]; // число: враги рядом
    foes[2].cur[0] = 1; foes[4].cur[0] = 1; // число: двое гибнут от удара (Soul3 — души B)
    const r = rig(f, classes);
    const sp = make(f, r, pr, no, aim(f, foes))!;
    let frames = 0;
    runSpell(f, r, 3000, () => { frames++; });
    const data = Object.fromEntries(Object.entries(sp.data).filter(([k]) => !keys.includes(k)));
    const filled = keys.every(k => Array.isArray(sp.data[k]) ? (sp.data[k] as number[]).length > 0 : sp.data[k] !== undefined);
    const men = [pr, ...foes].map(m => [m.index, m.cur[0], m.doing, m.x, m.y].join(',')).join(';');
    return { rng: `${f.s.rng.main.count}/${f.s.rng.main.x}`, men, spell: JSON.stringify({ ...sp, data }), frames, filled };
  }
  const cases: [string, number, number, string[], (f: Field, foes: Man[]) => { man?: number; x?: number; y?: number }, boolean][] = [
    ['Stars2', 14, STARS, ['px', 'py'], () => ({}), false], // число: класс 14
    ['Nature6', 24, NATURE, ['px', 'py'], () => ({}), true], // число: класс 24
    ['Soul1', 25, SOUL, ['ox', 'oy', 'k'], (_, foes) => ({ man: foes[0].index }), false], // число: класс 25
    ['Soul3', 27, SOUL, ['bx', 'by', 'bf'], () => ({ x: 33, y: 41 }), false], // число: класс 27, клетка цели
  ];
  it.each(cases)('%s: ГСЧ, люди и прочие поля объекта — те же, поля вида заполнены', (_, no, sphere, keys, aim, high) => {
    const a = run(SPELL_CLASSES, no, sphere, aim, keys, high);
    const b = run({ ...SPELL_CLASSES, [no]: strip(SPELL_CLASSES[no]!, keys) }, no, sphere, aim, keys, high);
    expect({ ...b, filled: true }).toEqual(a); // у b поля вида стёрты
    expect(a.frames).toBeGreaterThan(10); // число: заклинание прожило
  });
  it('Stars2: пиксель чужого в клетке кольца — Man_GetPixel (manPix) на кадре счёта', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60), foe = dummy(f, 40, 58), r = rig(f); // число: враг в клетке кольца 0 (шаг 0 — y − 2)
    const sp = make(f, r, pr, 14)!;
    runSpell(f, r, 3);
    expect([(sp.data.px as number[])[0], (sp.data.py as number[])[0]]).toEqual([manPix(foe, r.body).x, manPix(foe, r.body).y]);
    expect((sp.data.cnt as number[])[0]).toBeGreaterThan(0);
  });
  it('Nature6: частица — pos + разброс (тот же Rnd, что тратит симуляция)', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 40, 60, { high: true }), r = rig(f);
    const sp = make(f, r, pr, 24)!;
    runSpell(f, r, 60);
    const n = sp.data.count as number, px = sp.data.px as number[], py = sp.data.py as number[];
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) { expect(Math.abs(px[i] - sp.posX)).toBeLessThanOrEqual(30 + 5 * 10); expect(Math.abs(py[i] - sp.posY)).toBeLessThanOrEqual(30 + 5 * 10); } // число: разброс ±30, дрожь ±5 раз в 7 кадров
  });
});

function dummy(f: Field, x: number, y: number, tribe = 1, caste = 'Swordsman'): Man {
  const m = put(f, caste, x, y, tribe);
  m.magicRes = [0, 0, 0, 0, 0]; m.bonus[0] = 30000; // число: HP с запасом
  recalcStats(m, [100, 100, 100, 100], P, NO_LEAD_PCT); // число: статы 100 %
  m.cur[0] = m.max[0];
  fightOf(m).visible = true;
  return m;
}
function mana(f: Field, n = 10000): void { f.s.save.game.tribes[0].mana = [n, n, n, n, n]; } // число: мана с запасом
