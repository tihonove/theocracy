// Герои 1…19 и магические предметы 1…50 (src/combat/heroes.ts, items.ts): stages/4-balance/out/balance/heroes-items.md
// §1, §2 и псевдокод cHero.c, cMI_*.c (адреса — в названиях). ✅ — verified.md I1/BI1 (combat-verified.test.ts); прочее 📖.
import { describe, expect, it } from 'vitest';
import { rngInit, rndScaled, type MagicItem } from '../src/core/index.ts';
import {
  afterHit, classTaken, equipItem, heroDealt, heroIdOf, heroRange, heroRegen, heroTerrainPct, isHero, itemsDealt, itemsTaken,
  itemsTick, meleeHit, missileHit, regenTick, setHeroId, spellHit, terrainSpeed, unequipItem, updateVision, attackRange,
  CELL_FOREST, HIT_MELEE, HIT_MISSILE, HIT_SPELL, ITEMS, ITEM_COUNT, HP, ST, ATT, DEF, type Fighter,
} from '../src/combat/index.ts';
import { selap } from './lib/economy.ts';
import { envOf, man, world, type TestEnv } from './lib/combat.ts';

const P = selap();

/** Дать предмет (как подобрать: в список, затем Equip). */
function give(f: Fighter, type: number, env: TestEnv): MagicItem {
  const it: MagicItem = { type, flag: 0, handle: 0 };
  f.man.items.push(it); f.rt.items.push({ counter: 0, toggle: 0 });
  equipItem(f, it, env);
  return it;
}
function hero(env: TestEnv, cls: string, id: number, tribe = 0): Fighter {
  const f = man(env, cls, tribe);
  setHeroId(f, id, env);
  return f;
}

// heroes-items.md §1, таблица: HP, ST, ATT, DEF прибавки (selap effective)
const HERO_MODS: [number, string, number, number, number, number][] = [
  [1, 'Shibiri', -50, -1500, 10, 10], [2, 'Kathapi', 25, 1500, 20, 2], [3, 'Toomoo', 25, 3000, 20, 2], [4, 'Shaloc', 25, 3000, -10, 6],
  [5, 'Kukurbuki', 0, 3000, 10, 2], [6, 'Chimoki', 25, 0, -10, 2], [7, 'Koloth', 50, 4000, 40, -5], [8, 'Akrisi', -25, 1500, 20, 2],
  [9, 'Umochi', 0, -2000, 10, 6], [10, 'Garkuna', 50, 2000, 25, 0], [11, 'Jarakhi', 0, 3000, 10, 6], [12, 'Turmoth', 50, 2000, 10, 5],
  [13, 'Vatlar', 50, -4000, 25, 12], [14, 'Pocotli', -25, 4000, 25, 8], [15, 'Fakhuma', 50, 2000, 25, 0], [16, 'HuorMuah', 50, -4000, 40, 0],
  [17, 'Skalaki', 50, 1000, 30, 5], [18, 'Morhamum', 50, 0, 30, -2], [19, 'Tlechlal', 25, 0, 40, 8],
];

describe('heroes-items.md §1 — cHero::SetHeroId 0x80b23d0 (прибавки, иммунитеты)', () => {
  it.each(HERO_MODS)('№%i %s: bonus = %i/%i/%i/%i', (id, _n, hp, st, att, def) => {
    const env = envOf(), f = hero(env, 'Swordsman_Hero', id);
    expect(f.man.bonus).toEqual([hp, st, att, def]);
    expect(f.man.max).toEqual([Math.min(250 + hp, 300), Math.min(20000 + st, 25000), 77 + att, Math.min(61 + def, 90)]);
  });
  it('пример документа: Shibiri (мечник) HP 200, ATT 87, DEF 71 (heroes-items.md «Что проверить» п. 1)', () => {
    const env = envOf(), f = hero(env, 'Swordsman_Hero', 1);
    expect([f.man.max[HP], f.man.max[ATT], f.man.max[DEF]]).toEqual([200, 87, 71]);
  });
  it('иммунитеты: 1, 8 Soul; 3 Moon; 5, 10, 14 Nature; 13 Stars; 18 Sun; 6 — все сферы 90 %', () => {
    const env = envOf(), res = (id: number) => hero(env, 'Swordsman_Hero', id).man.magicRes;
    expect([1, 8, 3, 5, 10, 14, 13, 18].map(id => res(id).indexOf(100))).toEqual([4, 4, 1, 3, 3, 3, 2, 0]);
    expect(res(6)).toEqual([90, 90, 90, 90, 90]);
    expect(res(4)).toEqual([50, 50, 50, 50, 50]); // без особого — сопротивление касты
  });
  it('номер ставится один раз; вне 1…19 — ошибка (Fatal оригинала)', () => {
    const env = envOf(), f = hero(env, 'Archer_Hero', 2);
    expect(() => setHeroId(f, 3, env)).toThrow(/already set/);
    expect(() => setHeroId(man(env, 'Archer_Hero'), 20, env)).toThrow(/Wrong id/);
    expect([isHero(f), heroIdOf(f), heroIdOf(man(env, 'Comm1'))]).toEqual([true, 2, 0]);
  });
  it('№12 Turmoth: обзор +4, дальность лучника 17 + 4 (cMan_Archer_Hero::GetRange 0x8255900)', () => {
    const env = envOf(), t = hero(env, 'Archer_Hero', 12), o = hero(env, 'Archer_Hero', 2);
    expect([t.man.visionBase, heroRange(t, 17, P), heroRange(o, 17, P)]).toEqual([15, 21, 17]);
    t.rt.guardFlag = 1; updateVision(t, false, true, P);
    expect(attackRange(t, P)).toBe(21);
  });
});

describe('heroes-items.md §1 — бонусы урона героя (cHero::ModifyDamageDealt 0x80b27d0), vslot24, vslot27', () => {
  it('Fakhuma ×200 по мечнику; Toomoo ×120 по жрецу Луны, каменному воину, Wonderbow; Pocotli ×150 по ягуару и жрецу Природы; Morhamum ×250 по жрецу', () => {
    const env = envOf(), d = 40;
    const vs = (id: number, target: string) => heroDealt(hero(env, 'Swordsman_Hero', id), man(env, target, 1), d, P);
    expect([vs(15, 'Swordsman'), vs(15, 'Archer')]).toEqual([80, 40]);
    expect([vs(3, 'JudasPriest2'), vs(3, 'Stonewarrior'), vs(3, 'Dragonkiller'), vs(3, 'Swordsman')]).toEqual([48, 48, 48, 40]);
    expect([vs(14, 'Jaguar'), vs(14, 'JudasPriest4'), vs(14, 'Archer')]).toEqual([60, 60, 40]);
    expect([vs(18, 'JudasPriest'), vs(18, 'JudasPriest5'), vs(18, 'Swordsman')]).toEqual([100, 100, 40]);
  });
  it('Kathapi (и Shibiri) ×115 по герою Jarakhi; Jarakhi ×115 по герою Kathapi; не-герой — без изменений', () => {
    const env = envOf(), jar = hero(env, 'Spearman_Hero', 11, 1), kat = hero(env, 'Spearman_Hero', 2, 1);
    expect([heroDealt(hero(env, 'Swordsman_Hero', 2), jar, 100, P), heroDealt(hero(env, 'Swordsman_Hero', 1), jar, 100, P),
      heroDealt(hero(env, 'Swordsman_Hero', 11), kat, 100, P), heroDealt(man(env, 'Swordsman'), jar, 100, P)]).toEqual([115, 115, 115, 100]);
  });
  it('Garkuna (№10): удар ягуара = 0 (cHero::vslot24 0x80b2920; документ: «не найдено»); король вампиров: заклинание Soul = 0', () => {
    const env = envOf(), g = hero(env, 'Swordsman_Hero', 10), j = man(env, 'Jaguar', 1);
    expect(meleeHit(g, j, env)?.damage).toBe(0);
    expect(classTaken(g, man(env, 'Swordsman', 1), 30)).toBe(30);
    const bv = man(env, 'BigVampire', 1), c = man(env, 'JudasPriest5');
    expect([spellHit(bv, { caster: c, sphere: 4 }, 50, env)?.damage, classTaken(bv, c, 50, { sphere: 0 })]).toEqual([0, 50]);
  });
  it('после удара (vslot27): Shibiri +d HP; король вампиров +d/4; тень +Star6_HitHealPercent·d/100', () => {
    const env = envOf(), s = hero(env, 'Swordsman_Hero', 1), v = man(env, 'Swordsman', 1);
    s.man.cur[HP] = 100;
    const d = meleeHit(v, s, env)!.damage;
    expect([d, s.man.cur[HP]]).toEqual([60, 160]);
    const bv = man(env, 'BigVampire'); bv.man.cur[HP] = 100; afterHit(bv, 30, env);
    const sh = man(env, 'Shadow'); sh.man.cur[HP] = 10; afterHit(sh, 25, env);
    expect([bv.man.cur[HP], sh.man.cur[HP]]).toEqual([107, 12]);
  });
});

describe('heroes-items.md §1 — регенерация (cHero::Regenerate 0x80b2970), скорость в лесу (0x80b2ad0)', () => {
  it('Kukurbuki, Koloth: +1 HP за кадр до максимума; Fakhuma +8 ST за кадр', () => {
    const env = envOf(), k = hero(env, 'Swordsman_Hero', 5), ko = hero(env, 'Swordsman_Hero', 7), fa = hero(env, 'Swordsman_Hero', 15);
    k.man.cur[HP] = 100; ko.man.cur[HP] = 299; fa.man.cur[ST] = 100;
    for (let i = 0; i < 3; i++) { heroRegen(k, env); heroRegen(ko, env); heroRegen(fa, env); }
    expect([k.man.cur[HP], ko.man.cur[HP], fa.man.cur[ST]]).toEqual([103, 300, 124]);
  });
  it('Shibiri лечит отряд: +2 HP каждому раз в 10 кадров; regen-поле (cMan::vslot53) — Man_AddHP', () => {
    const env = envOf(), s = hero(env, 'Swordsman_Hero', 1), m1 = man(env, 'Swordsman', 0, 0, s);
    m1.man.cur[HP] = 50;
    for (let i = 0; i < 20; i++) heroRegen(s, env);
    expect(m1.man.cur[HP]).toBe(54);
    m1.rt.regen = 5; regenTick(m1, env);
    expect(m1.man.cur[HP]).toBe(59);
  });
  it('Skalaki (№17) в лесу 250 % вместо 60 %: лучник-герой 110 → 275', () => {
    const env = envOf(), sk = hero(env, 'Archer_Hero', 17), o = hero(env, 'Archer_Hero', 2);
    expect([heroTerrainPct(sk, CELL_FOREST, P), heroTerrainPct(sk, 0, P)]).toEqual([250, 0]);
    expect([terrainSpeed(sk, CELL_FOREST, P), terrainSpeed(o, CELL_FOREST, P)]).toEqual([275, 66]);
  });
});

// heroes-items.md §2: прибавки предмета к максимумам мечника (120/40/30) — HP, ATT, DEF; обзор — отдельно
const ITEM_STATS: [number, string, number, number, number][] = [
  [5, 'MDL', 0, 0, 15], [9, 'SI', 180, 0, 0], [12, 'SLS', 0, 0, 10], [13, 'SGH', 0, 10, 7], [14, 'AF', 0, 60, 0], [15, 'AN', 50, 20, 0],
  [16, 'AS', 0, 20, 10], [17, 'AD', 0, 20, 5], [18, 'AW', 0, 25, 0], [19, 'AHC', 0, 80, 5], [21, 'RD', 0, 80, 0], [22, 'RR', 0, 10, 0],
  [26, 'RPT', 0, 0, 0], [27, 'SL', 0, 50, 0], [28, 'SP', 0, 35, 0], [30, 'SJK', 0, 80, 0], [31, 'SF', 0, 30, 0], [32, 'SG', 0, 20, 8],
  [33, 'BJ', 0, 25, 0], [35, 'BA', 0, 40, 0], [36, 'SWM', 0, 30, 0], [39, 'SWMB', 0, 20, 20], [41, 'SWNB', 0, 20, 0],
  [42, 'SWDB', 0, 35, 15], [45, 'ERS', 0, 15, 10], [47, 'MSP', 0, 0, 30], [49, 'MPI', 0, 25, 0],
];

describe('heroes-items.md §2 — Equip/Unequip (Man_AddBonus*, Man_AddVisionBonus, Man_SetMagicRes)', () => {
  it('таблица на все 50 id', () => {
    expect(Object.keys(ITEMS).map(Number)).toEqual(Array.from({ length: ITEM_COUNT }, (_, i) => i + 1));
  });
  it.each(ITEM_STATS)('id %i %s: HP +%i, ATT +%i, DEF +%i; снятие возвращает как было', (id, _c, hp, att, def) => {
    const env = envOf(), f = man(env, 'Swordsman');
    const it = give(f, id, env);
    expect([f.man.max[HP], f.man.max[ATT], f.man.max[DEF], it.flag]).toEqual([120 + hp, 40 + att, 30 + def, 1]);
    unequipItem(f, it, env);
    expect([f.man.max[HP], f.man.max[ATT], f.man.max[DEF], it.flag, ...f.man.bonus]).toEqual([120, 40, 30, 0, 0, 0, 0, 0]);
  });
  it('Mask of Eagle (4), Falcon Blade (40): обзор +4; без эффекта: 1, 24, 25', () => {
    const env = envOf(), f = man(env, 'Swordsman');
    const a = give(f, 4, env), b = give(f, 40, env);
    expect(f.man.visionBase).toBe(15);
    unequipItem(f, a, env); unequipItem(f, b, env);
    for (const id of [1, 24, 25]) give(f, id, env);
    expect([f.man.visionBase, ...f.man.max]).toEqual([7, 120, 12000, 40, 30]);
  });
  it('Warp Medallion (46): сопротивление всем := 100; снятие := −100 (родное теряется)', () => {
    const env = envOf(), f = man(env, 'JudasPriest');
    const it = give(f, 46, env);
    expect(f.man.magicRes).toEqual([100, 100, 100, 100, 100]);
    unequipItem(f, it, env);
    expect(f.man.magicRes).toEqual([-100, -100, -100, -100, -100]);
  });
});

describe('heroes-items.md §2 — ModifyDamageTaken (vslot5)', () => {
  it('Mask of Protection (6), Earring of Balance (44): ближний = 0, снаряд проходит; Shield of Four Winds (10): снаряды = 0', () => {
    const env = envOf(), a = man(env, 'Swordsman', 6), ar = man(env, 'Archer', 6); // племя 6: качество 100 %
    for (const id of [6, 44]) {
      const v = man(env, 'Swordsman'); give(v, id, env);
      expect([meleeHit(v, a, env)?.damage, missileHit(v, ar, 100, env)?.damage]).toEqual([0, 17]);
    }
    const w = man(env, 'Swordsman'); give(w, 10, env);
    expect([missileHit(w, ar, 100, env)?.damage, meleeHit(w, a, env)?.damage]).toEqual([0, 28]);
  });
  it('Moon Shield (8): каждый второй ближний удар = 0 (первый проходит)', () => {
    const env = envOf(), a = man(env, 'Swordsman', 6), v = man(env, 'Swordsman');
    give(v, 8, env);
    expect([1, 2, 3, 4].map(() => meleeHit(v, a, env)?.damage)).toEqual([28, 0, 28, 0]);
    expect(missileHit(v, man(env, 'Archer', 6), 100, env)?.damage).toBe(17);
  });
  it('Shield of Reflection (11): атакующий теряет (int)(d·100/100.0), урон владельцу тот же', () => {
    const env = envOf(), a = man(env, 'Swordsman', 6), v = man(env, 'Swordsman');
    give(v, 11, env);
    expect([meleeHit(v, a, env)?.damage, a.man.cur[HP]]).toEqual([28, 92]);
  });
  it('заклинания: Salamander Ring (23) — Солнце 0; Shield of Lonely Star (12) — Звёзды 0; Symbol of Magic (48) — по владельцу ½, свои 0', () => {
    const env = envOf(), c = man(env, 'JudasPriest', 1);
    const v = (id: number) => { const f = man(env, 'Swordsman'); give(f, id, env); return f; };
    const rf = v(23), sls = v(12), msm = v(48);
    expect([spellHit(rf, { caster: c, sphere: 0 }, 40, env)?.damage, spellHit(rf, { caster: c, sphere: 1 }, 40, env)?.damage]).toEqual([0, 40]);
    expect([spellHit(sls, { caster: c, sphere: 2 }, 40, env)?.damage, spellHit(sls, { caster: c, sphere: 0 }, 40, env)?.damage]).toEqual([0, 40]);
    expect(spellHit(msm, { caster: c, sphere: 0 }, 41, env)?.damage).toBe(20);
    expect(spellHit(man(env, 'Swordsman', 1), { caster: msm, sphere: 0 }, 40, env)?.damage).toBe(0);
    expect(itemsTaken(msm, null, HIT_MELEE, 28, env)).toBe(28);
  });
  it('Mask of GOD (7): свой урон ×10, по владельцу 0 (любой вид)', () => {
    const env = envOf(), g = man(env, 'Swordsman'), v = man(env, 'Swordsman', 1);
    give(g, 7, env);
    expect([itemsDealt(g, v, HIT_MELEE, 28, env), itemsTaken(g, v, HIT_SPELL, 28, env), itemsTaken(g, v, HIT_MISSILE, 28, env)]).toEqual([280, 0, 0]);
  });
});

describe('heroes-items.md §2 — ModifyDamageDealt (vslot4): яд, оглушение, вампиризм, бонусы', () => {
  it('Snake Bow (34), Axitars Blade (38): цель отравлена (у неуязвимых к яду — нет)', () => {
    const env = envOf(), a = man(env, 'Archer'), s = man(env, 'Swordsman');
    give(a, 34, env); give(s, 38, env);
    const v1 = man(env, 'Swordsman', 1), v2 = man(env, 'Swordsman', 1), h = man(env, 'Swordsman_Hero', 1);
    missileHit(v1, a, 100, env); meleeHit(v2, s, env); meleeHit(h, s, env);
    expect([v1.man.poisoned, v2.man.poisoned, h.man.poisoned]).toEqual([1, 1, 0]);
  });
  it('Stunning Mace (20): оглушение (int)(Rnd·51 + 100) с остановкой; Moonstone Spears (29): 500', () => {
    const env = envOf(), a = man(env, 'Swordsman'), v = man(env, 'Swordsman', 1), w = world();
    give(a, 20, env);
    const want = rndScaled({ ...env.rng }, 51, 100);
    meleeHit(v, a, env, w);
    expect([v.rt.stunTimer, w.stopped]).toEqual([want, [v]]);
    expect(want).toBeGreaterThanOrEqual(100); expect(want).toBeLessThanOrEqual(150);
    const sp = man(env, 'Spearman'); give(sp, 29, env);
    const v2 = man(env, 'Swordsman', 1);
    missileHit(v2, sp, 100, env);
    expect(v2.rt.stunTimer).toBe(500);
  });
  it('Daemon Blade (37): владелец +(int)(d·0,3) HP (x87): 28 → 8', () => {
    const env = envOf(), a = man(env, 'Swordsman'), v = man(env, 'Swordsman', 1);
    give(a, 37, env); a.man.cur[HP] = 50;
    meleeHit(v, a, env);
    expect(a.man.cur[HP]).toBe(58);
  });
  it('Jade Bow (33): снаряд по ягуару и жрецу Природы ×150 %; Night Blade (41): по жрецам Луны и Звёзд ×2 (документ: только ATT)', () => {
    const env = envOf(), a = man(env, 'Archer'), s = man(env, 'Swordsman');
    give(a, 33, env); give(s, 41, env);
    const jag = man(env, 'Jaguar', 1), nat = man(env, 'JudasPriest4', 1), sw = man(env, 'Swordsman', 1);
    expect([itemsDealt(a, jag, HIT_MISSILE, 41, env), itemsDealt(a, nat, HIT_MISSILE, 41, env), itemsDealt(a, sw, HIT_MISSILE, 41, env),
      itemsDealt(a, jag, HIT_MELEE, 41, env)]).toEqual([61, 61, 41, 41]);
    expect([itemsDealt(s, man(env, 'JudasPriest2', 1), HIT_MELEE, 30, env), itemsDealt(s, man(env, 'JudasPriest3', 1), HIT_MELEE, 30, env),
      itemsDealt(s, sw, HIT_MELEE, 30, env)]).toEqual([60, 60, 30]);
  });
  it('снятый предмет (flag 0) не действует', () => {
    const env = envOf(), a = man(env, 'Swordsman'), v = man(env, 'Swordsman', 1);
    const it = give(a, 7, env); unequipItem(a, it, env);
    expect(itemsDealt(a, v, HIT_MELEE, 28, env)).toBe(28);
  });
});

describe('heroes-items.md §2 — Tick (vslot3, каждый кадр)', () => {
  it('Earring of Life (43), Lizard Ring (22): +1 HP за кадр', () => {
    const env = envOf(), f = man(env, 'Swordsman'), w = world();
    give(f, 43, env); give(f, 22, env); f.man.cur[HP] = 50;
    for (let i = 0; i < 5; i++) itemsTick(f, env, w);
    expect(f.man.cur[HP]).toBe(60);
  });
  it('Mask of Death (3): врагу перед владельцем −4 HP за кадр, своему — нет', () => {
    const env = envOf(), f = man(env, 'Swordsman'), e = man(env, 'Swordsman', 1), own = man(env, 'Swordsman');
    give(f, 3, env);
    itemsTick(f, env, world({ front: e })); itemsTick(f, env, world({ front: own })); itemsTick(f, env, world());
    expect([e.man.cur[HP], own.man.cur[HP]]).toEqual([116, 120]);
  });
  it('Mask of the Snake (2): раз в 10 кадров всем в радиусе, кроме племени игрока, stunTimer := Rnd 100…150; Rnd — каждый кадр', () => {
    const env = envOf(undefined, undefined, rngInit()), f = man(env, 'Swordsman', 1), e = man(env, 'Swordsman', 2), mine = man(env, 'Swordsman');
    give(f, 2, env);
    const w = world({ around: [e, mine, f] });
    for (let i = 0; i < 9; i++) itemsTick(f, env, w);
    expect([e.rt.stunTimer, env.rng.count]).toEqual([0, 9]);
    const r = { ...env.rng }; rndScaled(r, 51, 100);
    const wantE = rndScaled(r, 51, 100), wantF = rndScaled(r, 51, 100);
    itemsTick(f, env, w);
    expect([e.rt.stunTimer, mine.rt.stunTimer, f.rt.stunTimer, f.rt.items[0].counter, env.rng.count]).toEqual([wantE, 0, wantF, 0, 12]);
  });
  it('Bone Horn (50): раз в min(MBH_TIME, 10) кадров — fearTimer 500 не игроку в направлении взгляда', () => {
    const env = envOf(), f = man(env, 'Swordsman', 1), ahead = man(env, 'Swordsman', 2), side = man(env, 'Swordsman', 2), mine = man(env, 'Swordsman');
    give(f, 50, env);
    const w = world({ around: [ahead, side, mine], dir: (_a, b) => (b === side ? (f.man.dir + 1) & 7 : f.man.dir) });
    for (let i = 0; i < 10; i++) itemsTick(f, env, w);
    expect([ahead.rt.fearTimer, side.rt.fearTimer, mine.rt.fearTimer]).toEqual([500, 0, 0]);
  });
  it('у призрака предметы не тикают', () => {
    const env = envOf(), f = man(env, 'Swordsman');
    give(f, 43, env); f.man.cur[HP] = 50; f.man.doing = 10;
    itemsTick(f, env, world());
    expect(f.man.cur[HP]).toBe(50);
  });
});

export const _ST = ST;
