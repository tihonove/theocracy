// Удар, снаряд, заклинание: урон и опыт (Man_TakeMeleeHit 0x8097860, Man_TakeMissileHit 0x8097c90, Man_TakeSpellHit
// 0x8098180). Случайности в уроне нет. Цепочка поправок: предметы атакующего (vslot4) → класс/герой атакующего (vslot23) →
// командир атакующего (vslot25) → предметы жертвы (vslot5) → класс/герой жертвы (vslot24) → командир жертвы (vslot26) →
// (ближний и снаряд: не меньше 0) → сопротивление жертвы. vslot25/26 у всех классов (cMan, cHero, командиры) возвращают
// урон без изменений (cMan::vslot25/26 0x80ad220/0x80ad210, cHero::vslot25/26 0x80b2950/0x80b2960; других
// переопределений в классах cMan_* нет) 📖 — поэтому здесь их нет.
// Ответный удар (guard, Man_CanRetaliate, случайный шаг ±4) и реакция отряда на стрелка — поведение, кадр боя: здесь —
// только признак. Источник — combat.md §3, §5. ✅ этап 1: 28 за удар, опыт = урон; ✅ K1: 17.

import { extDiv, extFromDouble, extFromInt, extToInt32, type Params } from '../core/index.ts';
import { addHp, addXp, isAlive, isEnemyTribe, sbyte, ATT, DEF, TRIBE_ITEMS, type CombatEnv, type Fighter } from './fighter.ts';
import { afterHit, classTaken, heroDealt, type SpellRef } from './heroes.ts';
import { HIT_MELEE, HIT_MISSILE, HIT_SPELL, itemsDealt, itemsTaken, type ItemWorld } from './items.ts';

const PCT = 100; // число: проценты
const PCT2 = 10000; // число: процент × процент (Man_TakeMissileHit: /10000)
const NO_SPHERE = 5; // число: сфера заклинания «вампиры» — без сопротивления (Man_TakeSpellHit)
const HUNDRED = extFromDouble(100.0); // число: double 100.0 (.rodata 0x83168b8, опыт за заклинание)
/** Обрезка сопротивления в [0, 100] (short), как в Man_Take*Hit 📖. */
const clampRes = (r: number): number => Math.max(0, Math.min(PCT, r));

/** Итог удара: урон после всех поправок; жертва убита этим ударом. */
export interface HitResult { damage: number; killed: boolean }

/** Базовый урон ближнего удара: ATT·(100 − DEF)/100 (целочисленно) 📖 ✅ 28. */
export const meleeBase = (att: number, def: number): number => Math.trunc(((PCT - def) * att) / PCT);
/** Базовый урон снаряда: ATT·(100 − DEF)·процент/10000 📖 ✅ K1 17. */
export const missileBase = (att: number, def: number, pct: number): number => Math.trunc(((PCT - def) * att * pct) / PCT2);
/** Сопротивление: d·(100 − res)/100, res в [0, 100] 📖. */
export const resisted = (d: number, res: number): number => Math.trunc((d * (PCT - clampRes(res))) / PCT);

/** Опыт атакующему: d·XP_PER_HIT_HP, при смерти жертвы ещё XP_FOR_KILL (Man_TakeMeleeHit, Man_TakeMissileHit) 📖. */
function hitXp(att: Fighter, victim: Fighter, d: number, env: CombatEnv): boolean {
  addXp(att, Math.imul(d, env.params.XP_PER_HIT_HP), env);
  const killed = !isAlive(victim.man);
  if (killed) addXp(att, env.params.XP_FOR_KILL, env);
  return killed;
}

/** Man_TakeMeleeHit 0x8097860: ближний удар `att` по `victim` (живой). d = ATT·(100−DEF)/100, поправки, ≥ 0,
 *  × (100 − meleeRes)/100; Man_AddHP(−d); vslot27 атакующего (вампиризм); опыт. Ответный удар — дело кадра боя
 *  (между vslot27 и опытом в коде; ГСЧ опыт не трогает). null — жертва уже мертва. */
export function meleeHit(victim: Fighter, att: Fighter, env: CombatEnv, w?: ItemWorld): HitResult | null {
  if (!isAlive(victim.man)) return null;
  let d = meleeBase(att.man.cur[ATT], victim.man.cur[DEF]);
  d = itemsDealt(att, victim, HIT_MELEE, d, env, w);
  d = heroDealt(att, victim, d, env.params);
  d = itemsTaken(victim, att, HIT_MELEE, d, env);
  d = classTaken(victim, att, d);
  d = resisted(Math.max(0, d), sbyte(victim.man.meleeRes)); // char +0x92 (movsbw)
  addHp(victim, -d, env);
  afterHit(att, d, env);
  return { damage: d, killed: hitXp(att, victim, d, env) };
}

/** Man_TakeMissileHit 0x8097c90: снаряд стрелка `shooter` (null — стрелка уже нет в manByIndex) с процентом `pct`
 *  (прямое 100; ядро — по кольцам, bulletRingPercent). `snapshotAtt` — ATT, запомненный снарядом (+0x49; −1 — нет, так в
 *  игре всегда: cMissile ctor пишет −1): нет — живой ATT стрелка и поправки его предметов и героя; есть — только он.
 *  Дальше (если стрелок есть) — поправки жертвы, ≥ 0, × (100 − missileRes)/100; Man_AddHP(−d); стрелок запоминается
 *  (+shooter), vslot27, опыт 📖 ✅ K1. */
export function missileHit(victim: Fighter, shooter: Fighter | null, pct: number, env: CombatEnv, snapshotAtt = -1, w?: ItemWorld): HitResult | null {
  if (!isAlive(victim.man)) return null;
  let d = 0;
  if (snapshotAtt < 0) {
    if (shooter) {
      d = missileBase(shooter.man.cur[ATT], victim.man.cur[DEF], pct);
      d = itemsDealt(shooter, victim, HIT_MISSILE, d, env, w);
      d = heroDealt(shooter, victim, d, env.params);
    }
  } else d = missileBase(snapshotAtt, victim.man.cur[DEF], pct);
  if (shooter) {
    d = itemsTaken(victim, shooter, HIT_MISSILE, d, env);
    d = classTaken(victim, shooter, d);
  }
  d = resisted(Math.max(0, d), sbyte(victim.man.missileRes)); // char +0x93 (movsbw)
  addHp(victim, -d, env);
  if (!shooter) return { damage: d, killed: !isAlive(victim.man) };
  victim.rt.shooter = shooter.man.index;
  afterHit(shooter, d, env);
  return { damage: d, killed: hitXp(shooter, victim, d, env) };
}

/** Ядро пушки (cBullet, вид 0x10): процент по кольцу k = 0, 1, 2 вокруг клетки попадания — (байт)(100 / 2^k) = 100/50/25;
 *  бьёт только врагов стрелка (relation жертвы к стрелку ≠ 5, не своё, не племя 9) 📖. */
export const BULLET_RINGS = 3; // число: кольца 0…2 (цикл local_129 < 3 в cBullet)
export const bulletRingPercent = (k: number): number => Math.trunc(PCT / (1 << k));
export const bulletHits = (victimTribe: number, shooterTribe: number, env: CombatEnv): boolean => isEnemyTribe(victimTribe, shooterTribe, env);

/** Заклинание в уроне: сфера (+0x350) и заклинатель (null — его нет или он призрак). */
export interface SpellHit extends SpellRef { caster: Fighter | null }

/** Man_TakeSpellHit 0x8098180: только врагам заклинателя (своё племя, союз с ним и предметы — мимо; заклинатель племени 9
 *  бьёт всех); d·(100 − magicRes[сфера])/100 (сфера 5 — без сопротивления; отрицательное сопротивление = 0); поправки с
 *  видом 2 (только при живом заклинателе); НЕ обрезается снизу; Man_AddHP(−d); vslot27 заклинателя; опыт живому
 *  заклинателю (int)(d·SPELLHIT_TO_EXPERIENCE_PERCENT/100.0) (= 0) 📖. Без заклинателя проверка «враг» не делается ❓
 *  (оригинал читал бы племя по нулевому указателю). null — не задело. */
export function spellHit(victim: Fighter, spell: SpellHit, d: number, env: CombatEnv, w?: ItemWorld): HitResult | null {
  if (!isAlive(victim.man)) return null;
  const c = spell.caster;
  if (c && c.man.tribe !== TRIBE_ITEMS && !isEnemyTribe(victim.man.tribe, c.man.tribe, env)) return null;
  if (spell.sphere !== NO_SPHERE) d = Math.trunc(((PCT - clampRes(victim.man.magicRes[spell.sphere])) * d) / PCT);
  if (c) {
    d = itemsDealt(c, victim, HIT_SPELL, d, env, w, spell);
    d = heroDealt(c, victim, d, env.params);
    d = itemsTaken(victim, c, HIT_SPELL, d, env, spell);
    d = classTaken(victim, c, d, spell);
  }
  addHp(victim, -d, env);
  if (!c) return { damage: d, killed: !isAlive(victim.man) };
  afterHit(c, d, env);
  if (isAlive(c.man)) addXp(c, spellHitXp(d, env.params), env);
  return { damage: d, killed: !isAlive(victim.man) };
}

/** Опыт за попадание заклинанием: (int)(d·SPELLHIT_TO_EXPERIENCE_PERCENT/100.0), x87 с отсечением 📖 (= 0 при selap 0). */
export const spellHitXp = (d: number, P: Params): number =>
  extToInt32(extDiv(extFromInt(d * P.SPELLHIT_TO_EXPERIENCE_PERCENT), HUNDRED));

/** Опыт жрецу за заклинание (Spell_Finish 0x8157ce0): (uint)(MANA_TO_EXPERIENCE_PERCENT·цена)/100 📖. */
export const manaXp = (cost: number, P: Params): number => Math.trunc((Math.imul(P.MANA_TO_EXPERIENCE_PERCENT, cost) >>> 0) / PCT);
