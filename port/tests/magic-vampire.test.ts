// Заклинания вне сфер: Vampire1/2 (№31/32, вампир и король вампиров) и ChPriest (№33, иезуит) — src/magic/spells/vampire.ts,
// chpriest.ts; stages/9-magic/out/mechanics.md §7.2.7, §7.2.8, §2.7 (автоцель, перезарядка), ошибки — original-bugs.md
// (VAMPIRE_FREE, CHPRIEST_ALWAYS, CHPRIEST_IDLE_RESET, CHPRIEST_ANY_TRIBE). ✅ эталон: этап 27, сцены vampire1/2, vampire1b,
// chpriest, chpriest2 (tests/magic-exact.test.ts, кадр в кадр). Числа — selap.txt.
import { describe, expect, it } from 'vitest';
import { NO_LEAD_PCT, recalcStats, rngNext, type GameEvent, type Man } from '../src/core/index.ts';
import { fightOf, liveOf } from '../src/combat/index.ts';
import { PHASE, SPELL_CLASSES, cellOf, spellInfo, spriteFrames, type ActiveSpell } from '../src/magic/index.ts';
import { arena, frame, make, MOON, priestAt, put, rig, runSpell, selap, spellHits, type Field } from './lib/magic.ts';

const P = selap();
function dummy(f: Field, x: number, y: number, tribe = 1, caste = 'Swordsman'): Man {
  const m = put(f, caste, x, y, tribe);
  m.magicRes = [0, 0, 0, 0, 0]; m.bonus[0] = 30000;
  recalcStats(m, [100, 100, 100, 100], P, NO_LEAD_PCT);
  m.cur[0] = m.max[0];
  return m;
}
const mana = (f: Field, n = 10000) => { f.s.save.game.tribes[0].mana = [n, n, n, n, n]; };
const ev = (f: Field, type: GameEvent['type']) => f.events.filter(e => e.type === type) as (GameEvent & { spell: number })[];

describe('Vampire1/2 Daemon Touch (V1 0x825aff0, V2 0x825bcd0)', () => {
  it('ошибка VAMPIRE_FREE: цена в объект не пишется — Spell_Finish без маны и опыта; дальность — база 3·обзор − 3; анимация veres (25 кадров)', () => {
    const f = arena();
    const v = put(f, 'Vampire', 40, 60, 0), t = dummy(f, 42, 60);
    const r = rig(f);
    const sp = make(f, r, v, 31, { man: t.index })!;
    expect([sp.no, sp.cost, sp.sphere, sp.animFrames, spriteFrames('veres').length]).toEqual([31, 0, 5, 25, 25]);
    expect(spellInfo(31)!.panelCostKey).toBe('Vampire1_MannaCost');
    expect(r.c.spells!.range(f.s, f.province, sp.id, r.body)).toBe(r.body.vision(v) * 3 - 3);
    const xp = v.xp;
    runSpell(f, r, 100);
    expect([f.s.save.game.tribes[0].mana.every(x => x === 0), v.xp]).toEqual([true, xp]);
    expect(r.events.some(e => e.type === 'spellCast')).toBe(false);
  });
  it.each([[31, 'Vampire', 'Vampire1_Wound', 'Vampire1_WoundFrame'], [32, 'BigVampire', 'Vampire2_Wound', 'Vampire2_WoundFrame']] as const)(
    '№%i: фаза 2 — один такт, фаза 3 — удар по цели и 8 соседям клетки приказа на кадрах 2, 12, 22; конец на кадре 25', (no, caste, wound, every) => {
      const f = arena();
      const v = put(f, caste, 40, 60, 0), t = dummy(f, 44, 60), n = dummy(f, 45, 60), far = dummy(f, 47, 60);
      const r = rig(f);
      make(f, r, v, no, { man: t.index });
      const ph: [number, number][] = [];
      let last = -1;
      const at: number[] = [];
      let seen = 0;
      const calls = runSpell(f, r, 100, (k, sp) => {
        if (sp.phase !== last) { ph.push([k - 1, sp.phase]); last = sp.phase; }
        const h = spellHits(r.events, t.index).length; if (h > seen) { at.push(k - 1); seen = h; }
      });
      expect(ph).toEqual([[0, PHASE.act], [1, PHASE.act2]]);
      expect(calls - 1).toBe(25);
      expect(at).toEqual([2, 2 + P[every], 2 + 2 * P[every]]);
      expect(spellHits(r.events, t.index).every(h => h.damage === P[wound])).toBe(true);
      expect([spellHits(r.events, n.index).length, spellHits(r.events, far.index).length]).toEqual([3, 0]);
    });
  it('цель ушла в соседнюю клетку — двойной удар (сама цель + соседи клетки приказа); цель-призрак — бьются только соседи', () => {
    const f = arena();
    const v = put(f, 'Vampire', 40, 60, 0), t = dummy(f, 44, 60);
    const r = rig(f);
    const sp = make(f, r, v, 31, { man: t.index })!;
    const g = r.c.g, idx = (x: number, y: number) => y * g.w + x + (y >> 1);
    runSpell(f, r, 100, k => { if (k === 2) { g.occ[idx(44, 60)] = 0; t.x = 45; g.occ[idx(45, 60)] = t.index; } });
    expect(spellHits(r.events, t.index).length).toBe(6);
    expect(cellOf(sp.targetX, sp.targetY)).toEqual({ x: 44, y: 60 });
  });
  it('автоатака вампира (§2.7, vslot13 / BloodThirst): враг рядом — заклинание 1-й кнопки №31 без маны, перезарядка VAMPIRE_GUARD_DELAY', () => {
    const f = arena();
    const v = put(f, 'Vampire', 40, 60, 0);
    dummy(f, 43, 60);
    let k = 0, cd = -1;
    while (k < 300) {
      frame(f); k++;
      if (ev(f, 'spellEnded').some(e => e.spell === 31)) { cd = liveOf(v).rt.cooldown; break; }
    }
    expect(ev(f, 'spellStarted').some(e => e.spell === 31)).toBe(true);
    expect(f.events.some(e => e.type === 'manHit' && e.kind === 'spell' && e.attacker === v.index)).toBe(true);
    expect(cd).toBeGreaterThan(0);
    expect(cd).toBeLessThanOrEqual(P.VAMPIRE_GUARD_DELAY);
  });
});

describe('ChPriest — снятие заклинания (cSpell_ChPriest::vslot8 0x825a980)', () => {
  function casting(f: Field) { // жрец Луны держит заклинание (currentSpell) — Moon2 в фазе 0
    const pr = priestAt(f, MOON, 44, 60);
    return pr;
  }
  it('цель не колдует / нет цели — удалить на первом такте, без ГСЧ; ChPriest — цена 0, анимации нет', () => {
    const f = arena();
    const j = put(f, 'ChPriest', 40, 60, 1), t = dummy(f, 42, 60, 0);
    const r = rig(f);
    const sp = make(f, r, j, 33, { man: t.index })!;
    expect([sp.cost, sp.animFrames, SPELL_CLASSES[33]!.sprite]).toEqual([0, 0, null]);
    const n0 = f.s.rng.main.count;
    r.c.spells!.insert(f.s, f.province, sp.id);
    expect(r.c.spells!.process(f.s, f.province, sp.id, r.body)).toBe(true);
    expect(f.s.rng.main.count).toBe(n0);
  });
  it('ошибка CHPRIEST_ALWAYS: в фазе 0 (первый такт) 1 вызов ГСЧ и отмена заклинания цели — всегда (20 зёрен)', () => {
    for (let s = 0; s < 20; s++) {
      const f = arena(); mana(f);
      const j = put(f, 'ChPriest', 40, 60, 1), pr = casting(f);
      const r = rig(f);
      for (let i = 0; i < s; i++) rngNext(f.s.rng.main);
      const victim = make(f, r, pr, 8)!; // Moon2 у жреца
      fightOf(pr).spell = victim.id;
      const sp = make(f, r, j, 33, { man: pr.index })!;
      r.c.spells!.insert(f.s, f.province, sp.id);
      const n0 = f.s.rng.main.count;
      expect(r.c.spells!.process(f.s, f.province, sp.id, r.body)).toBe(true);
      expect([f.s.rng.main.count - n0, victim.cancelled]).toEqual([1, true]);
    }
  });
  it('фаза 1: ждёт, пока frame ≤ 1, затем phase := 2 присваиванием; фаза 2: ждёт, пока frame ≤ 10; потом бросок', () => {
    const f = arena(); mana(f);
    const j = put(f, 'ChPriest', 40, 60, 1), pr = casting(f);
    const r = rig(f);
    const victim = make(f, r, pr, 8)!;
    fightOf(pr).spell = victim.id;
    const sp = make(f, r, j, 33, { man: pr.index }) as ActiveSpell;
    const w = { s: f.s, p: f.s.save.game.realm.provinces.items[f.province], province: f.province, P, rng: f.s.rng.main, emit: () => {}, body: r.body };
    const tick = SPELL_CLASSES[33]!.tick;
    sp.phase = PHASE.finished; sp.frame = 1;
    expect([tick(sp, w), sp.phase]).toEqual([false, PHASE.finished]);
    sp.frame = 2;
    expect([tick(sp, w), sp.phase]).toEqual([false, PHASE.act]);
    sp.frame = 10;
    expect(tick(sp, w)).toBe(false);
    sp.frame = 11;
    expect([tick(sp, w), victim.cancelled]).toEqual([true, true]);
  });
  it('иезуит в бою (cMan_ChPriest::vslot52 0x8244fc0): осмотр «кто колдует» → приказ на колдующего → его заклинание снято до списания маны', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, MOON, 44, 60);
    const j = put(f, 'ChPriest', 40, 60, 1);
    frame(f);
    frame(f, [{ type: 'cast', tribe: 0, province: f.province, spell: 8, caster: pr.index }]);
    for (let k = 0; k < 120 && !ev(f, 'spellEnded').some(e => e.spell === 8); k++) frame(f);
    expect(ev(f, 'spellStarted').some(e => e.spell === 33)).toBe(true);
    expect(ev(f, 'spellEnded').some(e => e.spell === 8)).toBe(true);
    expect(ev(f, 'spellCast').some(e => e.spell === 8)).toBe(false); // мана не списана
    expect(f.s.save.game.tribes[0].mana[MOON]).toBe(10000);
    expect(liveOf(j).rt.convertTimer).toBe(0); // vslot29 := 1, vslot53 −1 за кадр
  });
  // ошибка CHPRIEST_ANY_TRIBE (original-bugs.md): осмотр иезуита FUN_08244fa0 → FUN_08065e10 — маска всех племён, так что
  // иезуит снимает заклинание и у жреца СВОЕГО племени 📖 (эталоном не сверено).
  it('ошибка CHPRIEST_ANY_TRIBE: иезуит племени 0 снимает заклинание жреца племени 0 до списания маны', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, MOON, 44, 60);
    const j = put(f, 'ChPriest', 40, 60, 0);
    frame(f);
    frame(f, [{ type: 'cast', tribe: 0, province: f.province, spell: 8, caster: pr.index }]);
    for (let k = 0; k < 120 && !ev(f, 'spellEnded').some(e => e.spell === 8); k++) frame(f);
    expect(ev(f, 'spellStarted').some(e => e.spell === 33 && (e as { caster?: number }).caster === j.index)).toBe(true);
    expect(ev(f, 'spellEnded').some(e => e.spell === 8)).toBe(true);
    expect(ev(f, 'spellCast').some(e => e.spell === 8)).toBe(false); // мана не списана
    expect(f.s.save.game.tribes[0].mana[MOON]).toBe(10000);
  });
  // FUN_0814aea0 (тип 9 с колбэком иезуита) 0x814b1a0: никого не нашёл — найденный (+0x5) := 0, manRefs − 1. Порт держал
  // прежнего — иезуит снова шёл на жреца, уже без заклинания. ✅ эталон: этап 27, сцена chpriest (look2 +0x210, кадр 144).
  it('осмотр иезуита: колдующих больше нет — найденный := 0 (FUN_0814aea0, хвост 0x814b1a0); CastAt(0) → простой', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, MOON, 44, 60);
    const j = put(f, 'ChPriest', 40, 60, 1);
    frame(f);
    frame(f, [{ type: 'cast', tribe: 0, province: f.province, spell: 8, caster: pr.index }]);
    let k = 0;
    for (; k < 120 && !ev(f, 'spellEnded').some(e => e.spell === 8); k++) frame(f);
    expect(fightOf(j).look2?.found).toBe(pr.index); // нашёл колдующего жреца
    for (let n = 0; n < 40; n++) frame(f);
    expect(fightOf(pr).spell ?? 0).toBe(0);
    expect(fightOf(j).look2?.found).toBe(0); // следующий осмотр никого — 0
    expect(liveOf(j).rt.mode).toBe(6); // CastAt(0) — простой
  });
  it('ошибка CHPRIEST_IDLE_RESET: колдующих рядом нет — готовый осмотр (раз в ~10 кадров) даёт CastAt(никто) → userCmd 10 → FUN_080aa7d0 сбрасывает приказ в простой: иезуит не уходит, пока путь ищется дольше осмотра (✅ этап 27, сцена chpriest)', () => {
    const f = arena();
    const j = put(f, 'ChPriest', 40, 60, 1), s = put(f, 'Swordsman', 44, 60, 1);
    frame(f);
    frame(f, [{ type: 'manMove', tribe: 1, province: f.province, men: [j.index, s.index], x: 40, y: 140 }]);
    for (let k = 0; k < 100; k++) frame(f);
    expect(s.y).toBeGreaterThan(70); // мечник пошёл
    expect(j.y).toBeLessThan(66); // иезуит — шаг-другой и в простой (Rest)
    expect(liveOf(j).rt.mode).toBe(6);
  });
});
