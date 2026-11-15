// Юнит-тесты маны племени и опыта жреца (src/magic/mana.ts, men.ts): у каждой формулы — раздел
// stages/4-balance/out/balance/mana.md и функция оригинала. Числа selap.txt — колонка effective params.tsv. Сверено с эталоном ✅:
// мана за раба 35 (m-sacrifice), цена и опыт ⌊33·цена/100⌋ (spells.json, magic-oracle.test.ts), отказ по мане (c-nomana-moon2);
// записи — stages/9-magic/out/records/, тест по срезу маны — magic-oracle-mana.test.ts.
import { describe, expect, it } from 'vitest';
import { CASTE_PROPS, type Tribe } from '../src/core/index.ts';
import {
  addMana, addXp, alive, getMana, heroSacrificeMana, manaJugFill, manaXp, manByIndex, menOf, roundHalfEven, sacrificeMana, setMana,
  spendMana, SPHERE, isPriest, leaveBuilding, dieInBuilding,
} from '../src/magic/index.ts';
import { addPyramid, casteId, hall, manInside, priest, selap, start, withParams, MOON, SUN } from './lib/magic.ts';

const P = selap();
const tribe = (mana: number[] = [0, 0, 0, 0, 0]): Tribe =>
  ({ id: 0, jewel: 0, relation: [], modification: [], mana: mana.slice(), hasHighPriest: [0, 0, 0, 0, 0], unkRect: [100, 100, 100, 100], unkFlag: 0 });

describe('mana.md — параметры selap.txt (effective params.tsv)', () => {
  it('MAX_MANA 70000, MANA_GRADIENT 1000, MANA_TO_EXPERIENCE_PERCENT 33, START_MANA 0', () => {
    expect([P.MAX_MANA, P.MANA_GRADIENT, P.MANA_TO_EXPERIENCE_PERCENT, P.START_MANA]).toEqual([70000, 1000, 33, 0]);
  });
});

describe('mana.md §1 — Tribe_AddMana 0x815a100 / SpendMana 0x815a140 / SetMana 0x815a180 / GetMana 0x815a080', () => {
  it('AddMana: прибавка с потолком MAX_MANA', () => {
    const t = tribe([10, 0, 0, 0, 69990]);
    addMana(t, 25, SPHERE.sun, P);
    addMana(t, 25, SPHERE.soul, P);
    expect(t.mana).toEqual([35, 0, 0, 0, 70000]);
  });
  it('AddMana: сфера ≥ 5 — ничего ❓ (оригинал пишет за массив)', () => {
    const t = tribe([1, 2, 3, 4, 5]);
    addMana(t, 100, SPHERE.none, P);
    expect(t.mana).toEqual([1, 2, 3, 4, 5]);
  });
  it('SpendMana: хватает — списать и да; не хватает — нет, ничего не меняется; сфера 5 — да без списания', () => {
    const t = tribe([30, 10, 0, 0, 0]);
    expect(spendMana(t, 30, SPHERE.sun)).toBe(true);
    expect(spendMana(t, 11, SPHERE.moon)).toBe(false);
    expect(spendMana(t, 10, SPHERE.none)).toBe(true);
    expect(t.mana).toEqual([0, 10, 0, 0, 0]);
  });
  it('SetMana (mannaking): обрезка по MAX_MANA ✅ (mana.md §6); GetMana; сфера ≥ 5 — 0 и без записи', () => {
    const t = tribe();
    setMana(t, 100, MOON, P);
    setMana(t, 1000000, SUN, P);
    setMana(t, 5, SPHERE.none, P);
    expect([getMana(t, SUN), getMana(t, MOON), getMana(t, SPHERE.none)]).toEqual([70000, 100, 0]);
  });
});

describe('mana.md §1 — Tribe_ManaJugFill 0x815a0a0: ROUND((1 − G/(G+mana))·h)', () => {
  it.each([
    // мана, высота → заливка (📖: при mana = G — половина)
    [0, 100, 0], [1000, 100, 50], [3000, 100, 75], [70000, 100, 99], [1000, 61, 30] /* 30,5 → к чётному 30 */, [3000, 62, 46] /* 46,5 → к чётному 46 */,
  ])('mana %i, h %i → %i', (mana, h, want) => {
    const t = tribe([mana, 0, 0, 0, 0]);
    expect(manaJugFill(t, SUN, h, P)).toBe(want);
  });
  it('округление x87: половина — к чётному', () => {
    expect([roundHalfEven(5, 2), roundHalfEven(7, 2), roundHalfEven(7, 3), roundHalfEven(8, 3)]).toEqual([2, 4, 2, 3]);
  });
});

describe('mana.md §4 — опыт жрецу Spell_Finish 0x8157ce0: ⌊MANA_TO_EXPERIENCE_PERCENT·цена/100⌋', () => {
  it.each([[25, 8] /* Anger of the Moon (mana.md §4, «Что проверить» 1) */, [10, 3], [30, 9], [300, 99], [600, 198], [0, 0]])('цена %i → +%i', (cost, xp) => {
    expect(manaXp(cost, P)).toBe(xp);
  });
  it('по другому проценту (изменённый selap): 100 % → опыт = цена', () => {
    expect(manaXp(25, withParams({ MANA_TO_EXPERIENCE_PERCENT: 100 }))).toBe(25);
  });
});

describe('mana.md §3 — Man_GetSacrificeMana 0x8093c90 + PerXP 0x8093cb0: sacrificeMana + ROUND(xp·perXP/1000)', () => {
  it('раб: 35 при любом опыте (perXP 0; при опыте 0 — ✅ m-sacrifice)', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc1');
    for (const xp of [0, 500, 1000]) expect(sacrificeMana(manInside(s, p, b, 'Slave', { xp }))).toBe(35);
  });
  it('жрец Солнца (250 + xp·200/1000): xp 0 → 250, 1000 → 450, 3 → 251 (0,6 → 1), 5 → 251 (1,0)', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc1');
    expect(CASTE_PROPS[casteId('JudasPriest')]).toMatchObject({ mana: 250, mana1000: 200 });
    expect([0, 1000, 3, 5].map(xp => sacrificeMana(manInside(s, p, b, 'JudasPriest', { xp })))).toEqual([250, 450, 251, 251]);
  });
  it('мечник (60 + xp·30/1000): xp 50 → 61,5 → 62 (к чётному), xp 150 → 64,5 → 64', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc1');
    expect([50, 150].map(xp => sacrificeMana(manInside(s, p, b, 'Swordsman', { xp })))).toEqual([62, 64]);
  });
  it('H10 — cHero::vslot22 0x80b2730: только Vatlar (heroId 13) даёт ману за жертву, прочие — 0', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc1');
    const victim = manInside(s, p, b, 'Swordsman', { xp: 0 });
    const hero = manInside(s, p, b, 'Swordsman_Hero');
    hero.heroId = 13;
    expect(heroSacrificeMana(hero, victim)).toBe(60);
    hero.heroId = 12;
    expect(heroSacrificeMana(hero, victim)).toBe(0);
  });
  it('каста без записи (9) — 0', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc1');
    const m = manInside(s, p, b, 'Slave');
    m.casteField = 9;
    expect(sacrificeMana(m)).toBe(0);
  });
});

describe('люди магии (men.ts): поиск, Man_AddXP 0x8098d70, смерть в здании, выход из здания', () => {
  it('menOf: члены отряда, командир, одиночки; manByIndex: 0 и чужой номер — null', () => {
    const s = start(), p = hall(s);
    const all = [...menOf(p)];
    expect(all.length).toBeGreaterThan(0);
    expect(manByIndex(p, all[0].man.index)).toBe(all[0].man);
    expect(manByIndex(p, 0)).toBeNull();
    expect(manByIndex(p, 65000)).toBeNull();
  });
  it('Man_AddXP: опыт с потолком 1000, пересчёт максимумов (жрец Луны xp 0 → 1000 — ветеран)', () => {
    const s = start(), p = hall(s), m = priest(s, p, MOON);
    const before = m.max.slice();
    addXp(s, p, m, 400, P);
    expect(m.xp).toBe(400);
    addXp(s, p, m, 5000, P);
    expect(m.xp).toBe(1000);
    expect(m.max[0]).toBe(CASTE_PROPS[m.casteField]!.veteran[0]);
    expect(m.max[0]).toBeGreaterThanOrEqual(before[0]);
  });
  it('Man_AddXP мёртвому — ничего', () => {
    const s = start(), p = hall(s), m = priest(s, p, MOON);
    m.cur[0] = 0;
    addXp(s, p, m, 10, P);
    expect(m.xp).toBe(0);
    expect(alive(m)).toBe(false);
  });
  it('Man_AddXP подчинённому в отряде — проценты командира (leadPct) входят в пересчёт', () => {
    const s = start(), p = hall(s), m = priest(s, p, MOON), lead = priest(s, p, MOON);
    lead.leadPct = [200, 100, 100, 100];
    p.men[0].singles = p.men[0].singles.filter(x => x !== m && x !== lead);
    p.men[0].groups.push({ leader: lead, members: [m] });
    addXp(s, p, m, 0, P);
    expect(m.max[0]).toBe(Math.min(CASTE_PROPS[m.casteField]!.novice[0] * 2, 300));
  });
  it('смерть в здании: HP 0, призрак, из здания и из списков, AssignedMen −1', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc1');
    const m = manInside(s, p, b, 'Slave');
    dieInBuilding(p, b, m);
    expect([m.cur[0], m.doing, m.building, b.menInside, b.workers.length, b.assignedMen[25]]).toEqual([0, 10, 0, 0, 0, 0]);
    expect(manByIndex(p, m.index)).toBeNull();
  });
  it('выход из здания: +0xfc = 2, +0x100 = хэндл здания', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc2');
    const m = manInside(s, p, b, 'JudasPriest', { assign: false });
    leaveBuilding(b, m);
    expect([m.building, m.voidPosReason, m.unk100, b.menInside]).toEqual([0, 2, b.index, 0]);
  });
  it('isPriest: касты JudasPriest…JudasPriest5', () => {
    const s = start(), p = hall(s);
    expect([0, 1, 2, 3, 4].map(sp => isPriest(priest(s, p, sp)))).toEqual([true, true, true, true, true]);
    const b = addPyramid(p, 'Pyramc1');
    expect(isPriest(manInside(s, p, b, 'Slave'))).toBe(false);
  });
});
