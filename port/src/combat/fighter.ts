// Человек в бою: сохранённая часть (Man ядра) + поля объекта cMan, которых нет в сохранении (таймеры, перезарядка,
// счётчики), командир и подчинённые. Базовые изменения человека — сеттеры cMan (cMan.c, адреса в комментариях):
// каждый (кроме Man_AddHideTime) сначала проверяет «жив» и ничего не делает с мёртвым.
// Пометки: ✅ эталон / 📖 код / ❓ предположение. Источники — stages/4-balance/out/balance/combat.md, heroes-items.md.

import { IS_LEADER_CASTE, MAX_XP, NO_LEAD_PCT, recalcStats, SPHERES, type Man, type Params, type RngState } from '../core/index.ts';

/** cMan +0x11c doing: 2 умирает, 10 призрак (cMan.c: «жив = hp > 0 && doing ∉ {2, 10}») 📖. */
export const DOING_DYING = 2; // число: код doing (cMan +0x11c)
export const DOING_GHOST = 10; // число: код doing (cMan +0x11c)
/** Каста 5 — предмет на карте (cMitemObj): HP ≤ 0 возвращается к максимуму (Man_RecalcStats 0x80937f0) 📖. */
export const CASTE_MITEM = 5; // число: каста cMitemObj
const HP = 0, ST = 1, ATT = 2, DEF = 3; // число: индексы характеристик (cMan +0x60…)
const ALIVE_BIT = 0x10000; // число: +0x1a0 бит «hp > 0» (Man_RecalcStats 0x8093c30)
const PCT = 100; // число: проценты
const RES_MAX = 100; // число: предел meleeRes/missileRes (Man_AddMeleeRes 0x8099000)
const SPHERE_ALL = 5; // число: «все сферы» (Man_SetMagicRes 0x8098fa0)
const BYTE = 0xff; // число: байтовые поля cMan
const U16 = 0xffff; // число: short-поля cMan
export { HP, ST, ATT, DEF };

/** Состояние магического предмета вне сохранения (cMagicItem +0xc счётчик кадров, +0x18 «каждый второй»; начальное 0 ❓). */
export interface ItemRuntime { counter: number; toggle: number }

/** Поля cMan, которых нет в сохранении (structs.md; names/fields.combat.tsv). Начальные значения — 0 (Man_ResetRuntime
 *  0x8095690 обнуляет таймеры) 📖, tireCounter 0, vision = обзор касты ❓. */
export interface ManRuntime {
  /** +0x104 режим приказа, +0x108 подсостояние (таблица выносливости 0x8317100). */
  mode: number; status: number;
  /** +0xc8 оглушение, +0xca ослепление, +0xcc «страх» ❓ смысл (кадры). */
  stunTimer: number; blindTimer: number; fearTimer: number;
  /** +0xe0 невидимость, +0xe4 «засвет» (кадры). */
  hideTime: number; revealTime: number;
  /** +0xe8 «в лесу» ❓ имя (FUN_080adb60: ставит и hideTime = 1). */
  inForest: number;
  /** +0x1a8 перезарядка (кадры), +0x16a счётчик усталости, +0x16b бонус бега (%). */
  cooldown: number; tireCounter: number; runBonus: number;
  /** +0xb0 текущий обзор, +0x166 текущая скорость, +0x176 «охрана» (Man_GetAttackRange). */
  vision: number; speed: number; guardFlag: number;
  /** cMan::vslot53: регенерация за кадр (+? поле regen), cHero: счётчик кадров регенерации (байт). */
  regen: number; regenCounter: number;
  /** cMan_Shadow +0x20c healTimer (short, новая тень — −1): угасание Star6_Heal раз в Star6_HealFrame (этап 9). Нет — −1. */
  healTimer?: number;
  /** cMan_ChPriest +0x20c convertTimer: vslot29 := 1 (.data 0x84c8b4d), vslot53 −1 за кадр; vslot30 «готов» = 0 (этап 9). */
  convertTimer?: number;
  /** Последний стрелок (+shooter, Man_TakeMissileHit) — номер человека или 0. */
  shooter: number;
  /** По одному на предмет man.items (тот же порядок). */
  items: ItemRuntime[];
}

/** Человек в бою: сохранение + поля объекта + отряд (cMan +0xc командир, +0x10 подчинённые). */
export interface Fighter { man: Man; rt: ManRuntime; leader: Fighter | null; members: Fighter[] }

/** Что бою нужно от мира (даёт кадр провинции). Функции — чистые над этими данными; RNG — RandomServer ядра. */
export interface CombatEnv {
  readonly params: Params;
  readonly rng: RngState;
  /** gameInfo->playerTribe. */
  readonly playerTribe: number;
  /** Качество племени cTribe+0x4c (Tribe.unkRect) — HP, ST, ATT, DEF в %. */
  quality(tribe: number): readonly number[];
  /** Отношение племени `of` к племени `to` (cTribe +8+4·to; 5 — союз). */
  relation(of: number, to: number): number;
  /** Смерть (FUN_080974d0: снять предметы, выйти из отряда, призрак…) — кадр боя; вызывается при HP < 1 после пересчёта. */
  die?(f: Fighter): void;
}

export function newRuntime(m: Man): ManRuntime {
  return { mode: 0, status: 0, stunTimer: 0, blindTimer: 0, fearTimer: 0, hideTime: 0, revealTime: 0, inForest: 0, cooldown: 0,
    tireCounter: 0, runBonus: 0, vision: m.visionBase, speed: 0, guardFlag: 0, regen: 0, regenCounter: 0, shooter: 0,
    items: m.items.map(() => ({ counter: 0, toggle: 0 })) };
}

/** Боец из человека сохранения (без отряда). */
export const fighterOf = (man: Man, leader: Fighter | null = null): Fighter => ({ man, rt: newRuntime(man), leader, members: [] });

/** «Жив»: hp > 0 и doing ∉ {2, 10} — проверка в начале каждого сеттера cMan 📖. */
export const isAlive = (m: Man): boolean => m.cur[HP] > 0 && m.doing !== DOING_DYING && m.doing !== DOING_GHOST;

/** Проценты командира для пересчёта: каста не лидер и есть командир — его leadPct (Man_GetLeaderPct 0x8093c70), иначе 100 📖. */
export const leaderPctOf = (f: Fighter): readonly number[] =>
  !IS_LEADER_CASTE[f.man.caste] && f.leader ? f.leader.man.leadPct : NO_LEAD_PCT;

/** Проценты, которые пишет конструктор командира cFormationLeader 0x80ae850: HP 100, ST/ATT/DEF *_MUL_IN_FORMATION 📖. */
export const formationLeaderPct = (P: Params): number[] =>
  [PCT, P.STAMINA_MUL_IN_FORMATION, P.ATTACK_MUL_IN_FORMATION, P.DEFENSE_MUL_IN_FORMATION];

/** Man_RecalcStats 0x80937f0 целиком: максимумы (core recalcStats) с качеством племени и процентом командира; затем бит
 *  «жив» +0x1a0 и смерть: HP < 1 → у касты 5 HP := максимум, иначе HP := 0 и FUN_080974d0 (env.die) 📖. */
export function recalc(f: Fighter, env: CombatEnv): void {
  const m = f.man;
  recalcStats(m, env.quality(m.tribe), env.params, leaderPctOf(f));
  m.unk1a0 = (m.unk1a0 & ~ALIVE_BIT) >>> 0;
  if (m.cur[HP] < 1) {
    if (m.caste === CASTE_MITEM) m.cur[HP] = m.max[HP];
    else { m.cur[HP] = 0; env.die?.(f); }
  } else m.unk1a0 = (m.unk1a0 | ALIVE_BIT) >>> 0;
}

/** Man_AddHP 0x80988c0: hp += n, обрезка [0, max], пересчёт (смерть при 0) 📖. */
export function addHp(f: Fighter, n: number, env: CombatEnv): void {
  const m = f.man;
  if (!isAlive(m)) return;
  m.cur[HP] = Math.max(0, Math.min(m.cur[HP] + n, m.max[HP]));
  recalc(f, env);
}

/** Man_AddStamina 0x8098920: st += n (< 1 → 0, > max → max); пересчёт, только если ST изменилась 📖. */
export function addStamina(f: Fighter, n: number, env: CombatEnv): void {
  const m = f.man;
  if (!isAlive(m)) return;
  const old = m.cur[ST];
  let st = old + n;
  if (st < 1) st = 0;
  if (st > m.max[ST]) st = m.max[ST];
  m.cur[ST] = st;
  if (old !== st) recalc(f, env);
}

/** Man_AddXP 0x8098d70: xp = min(xp + n, MAX_XP) (сравнение беззнаковое), пересчёт 📖 ✅ (опыт = урон, этап 1). */
export function addXp(f: Fighter, n: number, env: CombatEnv): void {
  const m = f.man;
  if (!isAlive(m)) return;
  const x = (m.xp + n) >>> 0;
  m.xp = x > MAX_XP ? MAX_XP : x;
  recalc(f, env);
}

/** Man_AddBonusHP/ST/ATT/DEF 0x8098dc0/…/0x8098e40/0x8098e80: bonus[i] += n, пересчёт 📖 ✅ I1, BI1. */
export function addBonus(f: Fighter, stat: number, n: number, env: CombatEnv): void {
  if (!isAlive(f.man)) return;
  f.man.bonus[stat] = (f.man.bonus[stat] + n) | 0;
  recalc(f, env);
}

/** Man_AddVisionBonus 0x8098e00: обзор касты +0x86 += n (байт) 📖. */
export function addVisionBonus(f: Fighter, n: number): void {
  if (isAlive(f.man)) f.man.visionBase = (f.man.visionBase + n) & BYTE;
}

/** Man_SetMagicRes 0x8098fa0: ПРИСВАИВАЕТ сопротивление сфере `sphere` (5 — всем) значение n (short), пересчёт 📖. */
export function setMagicRes(f: Fighter, n: number, sphere: number, env: CombatEnv): void {
  if (!isAlive(f.man)) return;
  for (let i = 0; i < SPHERES; i++) if (sphere === SPHERE_ALL || sphere === i) f.man.magicRes[i] = n;
  recalc(f, env);
}

/** Знаковый байт (char +0x92/+0x93: movsbl/movsbw в Man_AddMeleeRes и Man_Take*Hit) 📖 — в .tsg u8. */
export const sbyte = (v: number): number => (v << 24) >> 24; // число: знаковое расширение байта

/** Man_AddMeleeRes 0x8099000 / Man_AddMissileRes 0x8099060: res += min(n, 100 − res) (res — знаковый байт), пересчёт 📖. */
export function addMeleeRes(f: Fighter, n: number, env: CombatEnv): void {
  if (!isAlive(f.man)) return;
  f.man.meleeRes = (f.man.meleeRes + Math.min(n, RES_MAX - sbyte(f.man.meleeRes))) & BYTE;
  recalc(f, env);
}
export function addMissileRes(f: Fighter, n: number, env: CombatEnv): void {
  if (!isAlive(f.man)) return;
  f.man.missileRes = (f.man.missileRes + Math.min(n, RES_MAX - sbyte(f.man.missileRes))) & BYTE;
  recalc(f, env);
}

/** Man_Stun 0x8098bf0 / Man_Blind 0x8098b70: живого остановить (Man_CmdStop 0x80a8dd0 — `stop`, кадр боя) и поставить
 *  таймер (short) 📖. Man_ClearStun 0x8098c40: таймер 0. */
export function stun(f: Fighter, frames: number, stop?: (f: Fighter) => void): void {
  if (!isAlive(f.man)) return;
  stop?.(f);
  f.rt.stunTimer = frames & U16;
}
export function blind(f: Fighter, frames: number, stop?: (f: Fighter) => void): void {
  if (!isAlive(f.man)) return;
  stop?.(f);
  f.rt.blindTimer = frames & U16;
}
export function clearStun(f: Fighter): void { if (isAlive(f.man)) f.rt.stunTimer = 0; }

/** Man_SetFear 0x8098d30: таймер +0xcc := n, если он 0 (Bone Horn) 📖; что он запрещает — ❓ (в поведение не превращаем). */
export function setFear(f: Fighter, frames: number): void {
  if (isAlive(f.man) && f.rt.fearTimer === 0) f.rt.fearTimer = frames & U16;
}

/** Man_SetPoison 0x8098c80: poisoned = (n ≠ 0); при poisonImmune — сразу 0 📖. */
export function setPoison(f: Fighter, n: number): void {
  if (!isAlive(f.man)) return;
  f.man.poisoned = n !== 0 && !f.man.poisonImmune ? 1 : 0;
}

/** Man_AddHideTime 0x8099140: hideTime += n (без проверки «жив») 📖. */
export function addHideTime(f: Fighter, n: number): void { f.rt.hideTime += n & U16; }

/** Man_IsHidden 0x80adba0: hideTime ≠ 0 и revealTime = 0 📖. */
export const isHidden = (f: Fighter): boolean => f.rt.hideTime !== 0 && f.rt.revealTime === 0;

/** FUN_080adbc0: «засвет» revealTime := 20 кадров (после атаки) 📖. */
export const REVEAL_FRAMES = 20; // число: 0x14 в коде 0x80adbc0 и cMan::Process 0x80a110b (не selap)
export function reveal(f: Fighter): void { f.rt.revealTime = REVEAL_FRAMES; }

/** FUN_080adb60: флаг «в лесу» +0xe8; ставший 1 при hideTime = 0 (не каста 5) получает hideTime = 1 📖. */
export function setInForest(f: Fighter, on: boolean): void {
  f.rt.inForest = on ? 1 : 0;
  if (on && f.rt.hideTime === 0 && f.man.caste !== CASTE_MITEM) f.rt.hideTime = 1;
}

/** Враг ли племя `other` для племени `own` (Man_TakeSpellHit 0x8098180, cMI_Mask_of_Death::Tick, cBullet): не своё,
 *  отношение `own → other` ≠ 5 (союз), не племя 9 (предметы на карте) 📖. */
export const ALLIANCE = 5; // число: отношение «союз» (cTribe +8+4i)
export const TRIBE_ITEMS = 9; // число: племя предметов на карте (cMitemObj)
export function isEnemyTribe(own: number, other: number, env: CombatEnv): boolean {
  return other !== own && env.relation(own, other) !== ALLIANCE && other !== TRIBE_ITEMS;
}
