// Герои 1…19 (cHero, cHero.c) и классовые поправки удара (vslot23…28 классов cMan_*): прибавки и иммунитеты SetHeroId,
// бонусы урона по целям, «урон по мне», «после удара» (вампиризм), регенерация, скорость в лесу, дальность Turmoth.
// Источник — stages/4-balance/out/balance/heroes-items.md §1, combat.md §3; адреса — в комментариях. 📖 по коду.

import type { Params } from '../core/index.ts';
import { addHp, recalc, ATT, DEF, HP, ST, type CombatEnv, type Fighter } from './fighter.ts';

/** Классы героя cMan_Swordsman_Hero 33, cMan_Spearman_Hero 34, cMan_Archer_Hero 35 (vslot21 = 1 — «герой») 📖. */
export const HERO_CASTES: ReadonlySet<number> = new Set([33, 34, 35]); // число: касты героев (cHero)
export const isHero = (f: Fighter): boolean => HERO_CASTES.has(f.man.caste);
export const heroIdOf = (f: Fighter): number => (isHero(f) ? f.man.heroId ?? 0 : 0);

const HEROES = 19; // число: номера героев 1…19 (cHero::SetHeroId: «Wrong id!» при id−1 > 0x12)
const FULL = 100; // число: иммунитет — сопротивление 100 % (SetHeroId)
const SPHERE_SUN = 0, SPHERE_MOON = 1, SPHERE_STARS = 2, SPHERE_NATURE = 3, SPHERE_SOUL = 4; // число: сферы magicRes
const SPHERES_ALL = 5; // число: сфер (цикл HERO6)
const PCT = 100; // число: проценты
const BYTE = 0xff; // число: байт (обзор +0x86, regenCounter)
/** Иммунитет героя к сфере (SetHeroId 0x80b23d0): 1, 8 Soul; 3 Moon; 5, 10, 14 Nature; 13 Stars; 18 Sun 📖. */
const HERO_IMMUNITY: Readonly<Record<number, number>> = { 1: SPHERE_SOUL, 3: SPHERE_MOON, 5: SPHERE_NATURE, 8: SPHERE_SOUL, // число: номер героя → сфера
  10: SPHERE_NATURE, 13: SPHERE_STARS, 14: SPHERE_NATURE, 18: SPHERE_SUN }; // число: номер героя → сфера
const HERO_OBSERVER = 12, HERO_ANTIMAGIC = 6; // число: Turmoth (обзор), Chimoki (сопротивление всем)

type HeroKey = keyof Params & `HERO${number}_${string}`;
const heroParam = (P: Params, id: number, what: string): number => P[`HERO${id}_${what}` as HeroKey];

/** cHero::SetHeroId 0x80b23d0: номер 1…19 (повторно — ошибка); bonus HP/ST/ATT/DEF := HERO<N>_MOD_* (присвоение, не
 *  прибавка); иммунитет к сфере; №6 — HERO6_MAGICRESISTANCE всем сферам; №12 — обзор +HERO12_VIS_MOD; пересчёт 📖. */
export function setHeroId(f: Fighter, id: number, env: CombatEnv): void {
  const m = f.man, P = env.params;
  if (m.heroId) throw new Error('cHero::SetHeroId : Hero id is already set');
  if (id < 1 || id > HEROES) throw new Error('cHero::SetHeroId : Wrong id!');
  m.heroId = id;
  m.bonus[HP] = heroParam(P, id, 'MOD_HP'); m.bonus[ST] = heroParam(P, id, 'MOD_ST');
  m.bonus[ATT] = heroParam(P, id, 'MOD_ATT'); m.bonus[DEF] = heroParam(P, id, 'MOD_DEF');
  const imm = HERO_IMMUNITY[id];
  if (imm !== undefined) m.magicRes[imm] = FULL;
  if (id === HERO_ANTIMAGIC) for (let i = 0; i < SPHERES_ALL; i++) m.magicRes[i] = P.HERO6_MAGICRESISTANCE;
  if (id === HERO_OBSERVER) m.visionBase = (m.visionBase + P.HERO12_VIS_MOD) & BYTE;
  recalc(f, env);
}

const C_JAGUAR = 2, C_STONEW = 4, C_MOONPRIEST = 21, C_STARPRIEST = 22, C_NATUREPRIEST = 23, C_SWORDSMAN = 26, // число: касты
  C_SHADOW = 3, C_BIGVAMPIRE = 39, C_DRAGONK = 40; // число: касты
const NO_SPHERE = 5; // число: сфера «не жрец» (+0x1b8)
const H_SHIBIRI = 1, H_KATHAPI = 2, H_TOOMOO = 3, H_KUKURBUKI = 5, H_KOLOTH = 7, H_GARKUNA = 10, H_JARAKHI = 11, // число: номера героев
  H_POCOTLI = 14, H_FAKHUMA = 15, H_SKALAKI = 17, H_MORHAMUM = 18; // число: номера героев
const udiv100 = (x: number): number => Math.trunc((x >>> 0) / PCT) | 0; // uint param_4·P / 100 (cHero::vslot23)

/** cHero::ModifyDamageDealt (vslot23) 0x80b27d0: d·P/100 (беззнаково) по цели: №1, №2 — герой Jarakhi (11) ×HERO2_JARAKHI;
 *  №3 — жрец Луны ×MOONPRIEST, каменный воин ×STONEW, Wonderbow ×DRAGONK; №11 — герой Kathapi (2) ×HERO11_KATHAPI;
 *  №14 — ягуар ×JAGUAR, жрец Природы ×NATUREPRIEST; №15 — мечник ×HERO15_SWORDSMAN_ATT; №18 — жрец (сфера ≠ 5) ×PRIEST.
 *  Вид удара не важен 📖. У не-героев (cMan::vslot23) — без изменений. */
export function heroDealt(att: Fighter, target: Fighter, d: number, P: Params): number {
  const t = target.man.caste;
  const mul = (p: number) => udiv100(Math.imul(d, p));
  switch (heroIdOf(att)) {
    case H_SHIBIRI: case H_KATHAPI:
      return heroIdOf(target) === H_JARAKHI ? mul(P.HERO2_JARAKHI_HIT_PERCENT) : d;
    case H_TOOMOO:
      return t === C_MOONPRIEST ? mul(P.HERO3_MOONPRIEST_HIT_PERCENT) : t === C_STONEW ? mul(P.HERO3_STONEW_HIT_PERCENT)
        : t === C_DRAGONK ? mul(P.HERO3_DRAGONK_HIT_PERCENT) : d;
    case H_JARAKHI:
      return heroIdOf(target) === H_KATHAPI ? mul(P.HERO11_KATHAPI_HIT_PERCENT) : d;
    case H_POCOTLI:
      return t === C_JAGUAR ? mul(P.HERO14_JAGUAR_HIT_PERCENT) : t === C_NATUREPRIEST ? mul(P.HERO14_NATUREPRIEST_HIT_PERCENT) : d;
    case H_FAKHUMA:
      return t === C_SWORDSMAN ? mul(P.HERO15_SWORDSMAN_ATT_PERCENT) : d;
    case H_MORHAMUM:
      return target.man.sphere !== NO_SPHERE ? mul(P.HERO18_PRIEST_HIT_PERCENT) : d;
    default:
      return d;
  }
}

/** Заклинание в цепочке урона: сфера +0x350 (0 Sun … 4 Soul, 5 — вампиры) 📖. */
export interface SpellRef { sphere: number }

/** «Урон по мне» класса (vslot24): cHero 0x80b2920 — №10 Garkuna: удар ягуара (каста 2) = 0 (в heroes-items.md «в коде не
 *  найдено» — найдено здесь 📖); cMan_BigVampire 0x8256560 — заклинание сферы 4 (Soul) = 0 📖. Прочие — без изменений. */
export function classTaken(victim: Fighter, attacker: Fighter | null, d: number, spell?: SpellRef): number {
  if (heroIdOf(victim) === H_GARKUNA && attacker?.man.caste === C_JAGUAR) return 0;
  if (victim.man.caste === C_BIGVAMPIRE && spell && spell.sphere === SPHERE_SOUL) return 0;
  return d;
}

/** «После удара» (vslot27, d — нанесённый урон): cHero 0x80b2ab0 — №1 Shibiri +d HP себе; cMan_BigVampire 0x8256540 —
 *  +d/4 (к нулю); cMan_Shadow 0x8240f60 — +Star6_HitHealPercent·d/100 📖. Прочие — ничего. */
export function afterHit(att: Fighter, d: number, env: CombatEnv): void {
  if (heroIdOf(att) === H_SHIBIRI) addHp(att, d, env);
  else if (att.man.caste === C_BIGVAMPIRE) addHp(att, Math.trunc(d / 4), env); // число: >> 2 со сдвигом к нулю (0x8256540)
  else if (att.man.caste === C_SHADOW) addHp(att, Math.trunc((env.params.Star6_HitHealPercent * d) / PCT), env);
}

/** cHero::Regenerate (vslot53) 0x80b2970, раз в кадр: regenCounter++ (байт); №5, №7 — hp += HERO<N>_REG_HP раз в
 *  HERO<N>_REG_FRAME кадров; №15 — st += HERO15_REG_ST; затем пересчёт (обрезка до максимума); №1 — каждому подчинённому
 *  hp += HERO1_TEAMREG_HP раз в HERO1_TEAMREG_FRAME и его пересчёт (без проверки «жив» 📖). Затем cMan::vslot53 (regenTick) 📖. */
export function heroRegen(f: Fighter, env: CombatEnv): void {
  const P = env.params, m = f.man, id = heroIdOf(f);
  f.rt.regenCounter = (f.rt.regenCounter + 1) & BYTE;
  const c = f.rt.regenCounter;
  if (id === H_KUKURBUKI && c % P.HERO5_REG_FRAME === 0) { m.cur[HP] += P.HERO5_REG_HP; recalc(f, env); }
  else if (id === H_KOLOTH && c % P.HERO7_REG_FRAME === 0) { m.cur[HP] += P.HERO7_REG_HP; recalc(f, env); }
  else if (id === H_FAKHUMA && c % P.HERO15_REG_FRAME === 0) { m.cur[ST] += P.HERO15_REG_ST; recalc(f, env); }
  else if (id === H_SHIBIRI && c % P.HERO1_TEAMREG_FRAME === 0 && f.members.length > 0)
    for (const x of f.members) { x.man.cur[HP] += P.HERO1_TEAMREG_HP; recalc(x, env); }
  regenTick(f, env);
}

/** cMan::vslot53 0x80a6c90: regen ≠ 0 → Man_AddHP(regen) 📖 (поле regen заполняют заклинания — этап 9). */
export function regenTick(f: Fighter, env: CombatEnv): void {
  if (f.rt.regen !== 0) addHp(f, f.rt.regen, env);
}

/** cMan_Shadow::vslot53 0x8240f00 (тень Stars6, этап 9) 📖: gameInfo.flag50 = 0 ❓ и healOn = 1 (ctor 0x8240e60) — таймер
 *  healTimer (short, −1 у новой): < 1 → Man_AddHP(Star6_Heal), := Star6_HealFrame; −1; затем база cMan::vslot53 (regen). */
export function shadowRegen(f: Fighter, env: CombatEnv): void {
  let t = f.rt.healTimer ?? -1;
  if (t < 1) { addHp(f, env.params.Star6_Heal, env); t = env.params.Star6_HealFrame; }
  f.rt.healTimer = ((t - 1) << 16) >> 16; // число: short
  regenTick(f, env);
}

/** cMan_ChPriest::vslot53 0x8245790 (иезуит, этап 9) 📖: convertTimer ≠ 0 → −1; регенерации базы нет. */
export function chPriestTimer(f: Fighter): void {
  if (f.rt.convertTimer) f.rt.convertTimer--;
}

/** cHero::GetTerrainSpeed (vslot28) 0x80b2ad0: №17 Skalaki в лесу (клетка 3) — HERO17_SPEEDPERCENT_IN_FOREST (байт),
 *  иначе 0 (обычные поправки местности) 📖. */
export const CELL_FOREST = 3, CELL_SWAMP = 6, CELL_DESERT = 7; // число: типы клеток (Man_GetTerrainSpeed 0x8099400)
export function heroTerrainPct(f: Fighter, cell: number, P: Params): number {
  return heroIdOf(f) === H_SKALAKI && cell === CELL_FOREST ? P.HERO17_SPEEDPERCENT_IN_FOREST & BYTE : 0;
}

/** cMan_Archer_Hero::GetRange (vslot12) 0x8255900: №12 Turmoth — база + HERO12_RANGE_MOD (байт) 📖. */
export function heroRange(f: Fighter, base: number, P: Params): number {
  return heroIdOf(f) === HERO_OBSERVER ? (base + P.HERO12_RANGE_MOD) & BYTE : base;
}

export { C_STARPRIEST, C_MOONPRIEST, C_JAGUAR, C_NATUREPRIEST };
