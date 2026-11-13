// Критерий 10 этапа 8: проверки I1, BI1 и K1 из stages/4-balance/out/verified.md (сверены этапом 4 в эталоне, прогон C)
// воспроизводятся функциями порта с теми же числами. BI1 — настоящим изменённым selap.txt (как прогон B: расшифровать,
// заменить строки КЛЮЧ=значение, зашифровать; разбор — paramsFromSelap, тот же, что у игры).
import { describe, expect, it } from 'vitest';
import { equipItem, missileHit, type Fighter } from '../src/combat/index.ts';
import type { MagicItem } from '../src/core/index.ts';
import { fromPatchedSelap, selap } from './lib/economy.ts';
import { envOf, man, type TestEnv } from './lib/combat.ts';

const MDL = 5, AN = 15; // число: id предметов (MagicItem_Create): Desert Lion Mask, Axe of Nature

/** «mitem 5», «mitem 15», подобрать правым кликом: предмет в список человека, Equip. */
function pickUp(f: Fighter, type: number, env: TestEnv): void {
  const it: MagicItem = { type, flag: 0, handle: 0 };
  f.man.items.push(it); f.rt.items.push({ counter: 0, toggle: 0 });
  equipItem(f, it, env);
}

/** verified.md items_check: свой мечник (`man swordsman 0 1`), Desert Lion Mask + Axe of Nature, maninfo HP/ATT/DEF (максимумы). */
function itemsCheck(env: TestEnv): number[] {
  const f = man(env, 'Swordsman');
  expect([f.man.max[0], f.man.max[2], f.man.max[3]]).toEqual([120, 40, 30]); // maninfo «до»
  pickUp(f, MDL, env); pickUp(f, AN, env);
  return [f.man.max[0], f.man.max[2], f.man.max[3]];
}

describe('verified.md: предметы и бой (I1, BI1, K1) — критерий 10 этапа 8', () => {
  it('I1: Desert Lion Mask (MDL_DEF 15) + Axe of Nature (AN_ATT 20, AN_HP 50) — мечник 170/60/45 ✅', () => {
    expect(itemsCheck(envOf())).toEqual([170, 60, 45]);
  });
  it('BI1: изменённый selap.txt MDL_DEF=25, AN_ATT=30, AN_HP=60 — 180/70/55 ✅', () => {
    const P = fromPatchedSelap({ MDL_DEF: 25, AN_ATT: 30, AN_HP: 60 }), S = selap();
    expect([P.MDL_DEF, P.AN_ATT, P.AN_HP, S.MDL_DEF, S.AN_ATT, S.AN_HP]).toEqual([25, 30, 60, 15, 20, 50]);
    expect(Object.keys(S).filter(k => (S as never)[k] !== (P as never)[k]).sort()).toEqual(['AN_ATT', 'AN_HP', 'MDL_DEF']);
    expect(itemsCheck(envOf(undefined, P))).toEqual([180, 70, 55]);
  });
  it('K1: свой лучник (ATT 25) по мечнику племени 1 (DEF 30) — урон 25·70/100 = 17, первый опыт лучника 17 ✅', () => {
    const env = envOf(), archer = man(env, 'Archer', 0), sword = man(env, 'Swordsman', 1);
    expect([archer.man.cur[2], sword.man.cur[3], archer.man.xp]).toEqual([25, 30, 0]);
    expect(missileHit(sword, archer, 100, env)?.damage).toBe(17);
    expect(archer.man.xp).toBe(17);
  });
});
