// Запас маны племени (cTribe +0x34 int[5]) и расход на заклинание — stages/4-balance/out/balance/mana.md §1, §4.
// Мана — u32 в сохранении (Tribe.mana, .tsg); сравнения — как в коде (знаковые у Add/Set, беззнаковые у Spend).
// Пометки: ✅ эталон, 📖 код, ❓ предположение.

import { CASTE_PROPS, MAX_XP, SPHERES, type Man, type Params, type Tribe } from '../core/index.ts';

/** Сферы: 0 Sun, 1 Moon, 2 Stars, 3 Nature, 4 Soul; 5 — «нет сферы» (вампиры, иезуит) 📖 mana.md «Коротко». */
export const SPHERE = { sun: 0, moon: 1, stars: 2, nature: 3, soul: 4, none: SPHERES } as const; // число: номера сфер cSpell +0x350
export { SPHERES };

const PCT = 100; // число: проценты MANA_TO_EXPERIENCE_PERCENT (Spell_Finish: /100)

/** Tribe_GetMana 0x815a080: mana[s] 📖. Сфера ≥ 5 — 0 ❓ (у оригинала — чтение за массивом). */
export function getMana(t: Tribe, sphere: number): number {
  return sphere < SPHERES ? t.mana[sphere] >>> 0 : 0;
}

/** Tribe_AddMana 0x815a100: mana[s] += n; больше MAX_MANA (знаковое сравнение) — MAX_MANA 📖 mana.md §1.
 *  Сфера ≥ 5 — ничего ❓ (оригинал пишет за массив; пирамиды и жертвы дают только 0…4). */
export function addMana(t: Tribe, n: number, sphere: number, P: Params): void {
  if (sphere >= SPHERES) return;
  const v = (t.mana[sphere] + n) | 0;
  t.mana[sphere] = (v > P.MAX_MANA ? P.MAX_MANA : v) >>> 0;
}

/** Tribe_SpendMana 0x815a140: сфера ≥ 5 — успех без списания; mana[s] ≥ n (беззнаково) — списать и успех; иначе отказ 📖. */
export function spendMana(t: Tribe, n: number, sphere: number): boolean {
  if (sphere >= SPHERES) return true;
  const m = t.mana[sphere] >>> 0;
  if (m < n >>> 0) return false;
  t.mana[sphere] = (m - (n >>> 0)) >>> 0;
  return true;
}

/** Tribe_SetMana 0x815a180 (консоль `mannaking`): mana[s] = n, больше MAX_MANA — MAX_MANA 📖 ✅ mana.md §1, §6. */
export function setMana(t: Tribe, n: number, sphere: number, P: Params): void {
  if (sphere >= SPHERES) return;
  const v = n | 0;
  t.mana[sphere] = (v > P.MAX_MANA ? P.MAX_MANA : v) >>> 0;
}

/** Округление x87 по умолчанию (fistp, к ближайшему, половина — к чётному) для дроби num/den, den > 0. */
export function roundHalfEven(num: number, den: number): number {
  const q = Math.floor(num / den), r = num - q * den, twice = r + r;
  if (twice > den) return q + 1;
  if (twice < den) return q;
  return q & 1 ? q + 1 : q;
}

/** Tribe_ManaJugFill 0x815a0a0: высота заливки кувшина маны на панели — ROUND((1 − G/(G + mana))·h), G = MANA_GRADIENT 📖
 *  mana.md §1 (при mana = G — половина). Порт считает дробь точно (h·mana/(G + mana)); x87 даёт то же, кроме равенства
 *  половине, где 64-битная мантисса могла уйти на ulp ❓. */
export function manaJugFill(t: Tribe, sphere: number, height: number, P: Params): number {
  const m = getMana(t, sphere), g = P.MANA_GRADIENT;
  return roundHalfEven(height * m, g + m);
}

/** Опыт жрецу за заклинание (Spell_Finish 0x8157ce0): (uint)(MANA_TO_EXPERIENCE_PERCENT·цена)/100 📖 mana.md §4
 *  (Anger of the Moon 25 маны → +8 при 33 %). */
export const manaXp = (cost: number, P: Params): number => Math.trunc((Math.imul(P.MANA_TO_EXPERIENCE_PERCENT, cost) >>> 0) / PCT);

/** Man_GetSacrificeMana 0x8093c90 + Man_GetSacrificeManaPerXP 0x8093cb0: мана за жертву человека —
 *  каста.sacrificeMana + ROUND(xp·каста.sacrificeManaPerXP / MAX_XP) (поля записи касты +0x28, +0x2c) 📖 mana.md §3
 *  (раб: 35 + xp·0/1000 = 35). Так же — герой Vatlar (cHero::vslot22 0x80b2730, H10 этапа 8): см. heroSacrificeMana. */
export function sacrificeMana(m: Man): number {
  const c = CASTE_PROPS[m.casteField];
  if (!c) return 0;
  return roundHalfEven((m.xp >>> 0) * c.mana1000, MAX_XP) + c.mana;
}

/** Номер героя Vatlar (cHero +0x27c heroId == 0xd) 📖 heroes-items.md №13. */
export const HERO_VATLAR = 13; // число: heroId Vatlar (cHero::vslot22: heroId == '\r')

/** cHero::vslot22 0x80b2730 (H10 этапа 8): если герой — Vatlar, его племени Tribe_AddMana(sacrificeMana(жертва)) 📖.
 *  Кто и когда зовёт vslot22 (cMan vtable +0x60), в разборе не найдено ❓; в какую сферу идёт мана — третий аргумент
 *  Tribe_AddMana Ghidra потеряла ❓. Поэтому здесь только число; место вызова — кусок «33 заклинания»/бой. */
export function heroSacrificeMana(hero: Man, victim: Man): number {
  return hero.heroId === HERO_VATLAR ? sacrificeMana(victim) : 0;
}
