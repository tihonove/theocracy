// Формулы человека за кадр: выносливость по состоянию, перезарядка от ST, скорость (бег, местность), обзор, дальность,
// невидимость/засвет, яд, ослепление. Источник — stages/4-balance/out/balance/combat.md §4, §7, §8 и разбор cMan::Process
// 0x80a0c60 по objdump (таблицы переходов 0x8317100, 0x8317168 из .rodata). Пометки: 📖 код, ❓ предположение.

import { CASTE_PROPS, IS_LEADER_CASTE, type Params } from '../core/index.ts';
import { CAP_VISION, CASTE_COMBAT, TIRE_DEFAULT, type CasteCombat } from './castes.gen.ts';
import { addHp, addStamina, isAlive, CASTE_MITEM, REVEAL_FRAMES, ST, type CombatEnv, type Fighter } from './fighter.ts';
import { CELL_DESERT, CELL_FOREST, CELL_SWAMP, heroRange, heroTerrainPct } from './heroes.ts';

const PCT = 100; // число: проценты
const PCT2 = 10000; // число: процент × процент (перезарядка /10000)
const BYTE = 0xff; // число: байт
const U16 = 0xffff; // число: short/ushort-поля
const I16 = 0x10000; // число: перенос short

export const combatOf = (caste: number): CasteCombat | null => CASTE_COMBAT[caste] ?? null;
export const isFighter = (f: Fighter): boolean => combatOf(f.man.caste)?.fighter ?? false;

// ------------------------------------------------------------------ выносливость (cMan::Process, combat.md §4)

/** Вид изменения ST по status (+0x108) — таблица переходов 0x8317100 (26 входов) 📖:
 *  walk 0, 2, 14, 15, 18; run 4; rest 1, 3, 13, 16; hit 6, 11, 20; shoot 8, 22; cast 23, 25; прочие — ничего. */
export type TireKind = 'walk' | 'run' | 'rest' | 'hit' | 'shoot' | 'cast';
const TIRE_TABLE: Readonly<Record<number, TireKind>> = {
  0: 'walk', 2: 'walk', 14: 'walk', 15: 'walk', 18: 'walk', 4: 'run', 1: 'rest', 3: 'rest', 13: 'rest', 16: 'rest', // число: status → вид
  6: 'hit', 11: 'hit', 20: 'hit', 8: 'shoot', 22: 'shoot', 23: 'cast', 25: 'cast', // число: status → вид
};
export const tireKindOf = (status: number): TireKind | undefined => TIRE_TABLE[status];

/** Нижняя граница T = maxSt·MIN_*_PERCENT/100 (целочисленно). */
const floorOf = (maxSt: number, pct: number): number => Math.trunc((maxSt * pct) / PCT);

/** Расход ST при выстреле по виду снаряда (vslot10; таблица 0x8317168): 0 ARROW, 1 SPEAR, 2 BULLET, 3 GUNBALL_SHOOT_STAMINA;
 *  4 — Fatal «Void missile type» 📖. */
export function shootStamina(missile: number, P: Params): number {
  const v = [P.ARROW_SHOOT_STAMINA, P.SPEAR_SHOOT_STAMINA, P.BULLET_SHOOT_STAMINA, P.GUNBALL_SHOOT_STAMINA][missile];
  if (v === undefined) throw new Error('Void missile type');
  return v;
}

/** Изменение ST за шаг усталости (или null — шага нет) по status, ST и maxSt (objdump 0x80a0d56…0x80a1049) 📖:
 *  ходьба: при ST > T (T = maxSt·MIN_WALK_STAMINA_PERCENT/100) — WALK_STAMINA·(ST − T)/(maxSt − T) (idiv к нулю);
 *  бег (4): то же, затем ·(100 + runBonus)/100; покой: +REST_STAMINA (всегда); удар: HIT_STAMINA при ST > maxSt·MIN_HIT/100;
 *  выстрел: *_SHOOT_STAMINA при ST > maxSt·MIN_SHOOT/100; заклинание: CAST_STAMINA при ST > maxSt·MIN_CAST/100.
 *  maxSt = 0 — ничего (кроме покоя). */
export function tireDelta(f: Fighter, P: Params): number | null {
  const kind = tireKindOf(f.rt.status);
  if (!kind) return null;
  if (kind === 'rest') return P.REST_STAMINA;
  const st = f.man.cur[ST], mx = f.man.max[ST];
  if (mx === 0) return null;
  switch (kind) {
    case 'walk': case 'run': {
      const t = floorOf(mx, P.MIN_WALK_STAMINA_PERCENT);
      if (t >= st) return null;
      const x = Math.trunc(Math.imul(st - t, P.WALK_STAMINA) / (mx - t));
      return kind === 'walk' ? x : Math.trunc(Math.imul(x, f.rt.runBonus + PCT) / PCT);
    }
    case 'hit': return floorOf(mx, P.MIN_HIT_STAMINA_PERCENT) < st ? P.HIT_STAMINA : null;
    case 'shoot': return floorOf(mx, P.MIN_SHOOT_STAMINA_PERCENT) < st ? shootStamina(combatOf(f.man.caste)?.missile ?? -1, P) : null;
    default: return floorOf(mx, P.MIN_CAST_STAMINA_PERCENT) < st ? P.CAST_STAMINA : null;
  }
}

/** Шаг усталости за кадр (cMan::Process 0x80a0d49): если флаг 0x84c76e3 (TIRE_DEFAULT), человек — боец (vslot2) и счётчик
 *  +0x16a = 0 — Man_AddStamina(tireDelta) и счётчик := TIRE_SPEED (байт); иначе счётчик −1 (байт). Итого раз в TIRE_SPEED+1
 *  кадров 📖. Вызывается для живого. */
export function tireStep(f: Fighter, env: CombatEnv, tire = (TIRE_DEFAULT as number) !== 0): void {
  if (!tire || !isFighter(f) || f.rt.tireCounter !== 0) { f.rt.tireCounter = (f.rt.tireCounter - 1) & BYTE; return; }
  const d = tireDelta(f, env.params);
  if (d !== null) addStamina(f, d, env);
  f.rt.tireCounter = env.params.TIRE_SPEED & BYTE;
}

// ------------------------------------------------------------------ перезарядка (combat.md §4)

/** Перезарядка после удара/выстрела (cMan::BloodThirst 0x809dd30, Man_Defend 0x809d3b0, Man_AttackStep 0x80a04b0): база
 *  vslot8/9 касты, затем base + (ATTACK_DELAY_PERCENT_NULLSTAMINA − 100)·(100 − 100·ST/maxSt)·base/10000 (short);
 *  ST < 0 или maxSt < 0 — 10000 📖. maxSt = 0 в коде — деление на 0 (не встречается ❓, здесь — как ST = 0). */
export const BROKEN_DELAY = 10000; // число: перезарядка при отрицательной ST (литерал 10000 в BloodThirst)
export function attackDelay(base: number, st: number, maxSt: number, P: Params): number {
  if (st < 0 || maxSt < 0) return BROKEN_DELAY;
  const stPct = maxSt === 0 ? 0 : Math.trunc((st * PCT) / maxSt);
  const v = Math.trunc(((P.ATTACK_DELAY_PERCENT_NULLSTAMINA - PCT) * (PCT - stPct) * (base & U16)) / PCT2) + base;
  return ((v & U16) ^ (I16 >> 1)) - (I16 >> 1); // (short)
}
/** Перезарядка человека после ближнего удара (`shoot` = false, vslot8) или выстрела (vslot9). */
export function setAttackCooldown(f: Fighter, shoot: boolean, P: Params): void {
  const c = combatOf(f.man.caste);
  const base = c ? (shoot ? c.shootDelay : c.meleeDelay) : 0;
  f.rt.cooldown = attackDelay(base, f.man.cur[ST], f.man.max[ST], P);
}

/** Перезарядка после заклинания (BloodThirst 0x809e97a): жрецы 0, 21–24 — PRIEST_GUARD_DELAY, вампир 38 —
 *  VAMPIRE_GUARD_DELAY, король вампиров 39 — VAMPIREKING_GUARD_DELAY; прочие — без изменения (null) 📖. */
const PRIESTS: ReadonlySet<number> = new Set([0, 21, 22, 23, 24]); // число: касты жрецов
const C_VAMPIRE = 38, C_BIGVAMPIRE = 39; // число: касты
export function spellDelay(caste: number, P: Params): number | null {
  return PRIESTS.has(caste) ? P.PRIEST_GUARD_DELAY : caste === C_VAMPIRE ? P.VAMPIRE_GUARD_DELAY
    : caste === C_BIGVAMPIRE ? P.VAMPIREKING_GUARD_DELAY : null;
}

// ------------------------------------------------------------------ таймеры кадра (cMan::Process 0x80a1066…0x80a12cf)

/** Невидимость и засвет за кадр 📖: hideTime ≠ 0 → −1; стал/был 0, человек не в здании, стоит в лесу (клетка 3) и не
 *  каста 5 → hideTime := 1 («засада»); hideTime = 0 → revealTime := 20; revealTime ≠ 0 → −1. `cell` — тип клетки под
 *  человеком (null — в здании). */
export function hideTick(f: Fighter, cell: number | null): void {
  if (f.rt.hideTime !== 0) f.rt.hideTime--;
  if (f.rt.hideTime === 0 && cell === CELL_FOREST && f.man.caste !== CASTE_MITEM) f.rt.hideTime = 1;
  if (f.rt.hideTime === 0) f.rt.revealTime = REVEAL_FRAMES;
  if (f.rt.revealTime !== 0) f.rt.revealTime--;
}

/** Яд (0x80a1176): отравленный теряет POISONDAMAGE HP, когда счётчик кадров игры (VM_GetFrameCounter) делится на 10 📖. */
export const POISON_PERIOD = 10; // число: «uVar20 == (uVar20 / 10) * 10» в cMan::Process (литерал)
export function poisonTick(f: Fighter, frame: number, env: CombatEnv): void {
  if (f.man.poisoned && (frame >>> 0) % POISON_PERIOD === 0) addHp(f, -env.params.POISONDAMAGE, env);
}

/** Перезарядка −1 за кадр (если ≠ 0), ослепление −1 за кадр (0x80a1265) 📖. Оглушение и «страх» в разобранной части
 *  cMan::Process не убывают ❓ — здесь не трогаются. */
export function timersTick(f: Fighter): void {
  if (f.rt.cooldown !== 0) f.rt.cooldown--;
  if (f.rt.blindTimer !== 0) f.rt.blindTimer--;
}

/** Порядок за кадр живого человека (cMan::Process): усталость, невидимость, (vslot53 регенерация), яд, перезарядка,
 *  ослепление; затем Tick предметов (items.ts) 📖. */
export function frameTick(f: Fighter, frame: number, cell: number | null, env: CombatEnv, regen?: (f: Fighter) => void): void {
  if (!isAlive(f.man)) return;
  tireStep(f, env);
  hideTick(f, cell);
  regen?.(f);
  poisonTick(f, frame, env);
  timersTick(f);
}

// ------------------------------------------------------------------ скорость (combat.md §7)

const C_JAGUAR = 2, C_MOJAGUAR = 29; // число: касты ягуара и его хозяина
const JAGUAR_FOLLOW_PCT = 125; // число: «·0x7d/100» в Man_GetTerrainSpeed 0x8099435
const MIN_SPEED = 20; // число: «< 0x14 → 0» у бойца (Man_GetTerrainSpeed 0x80995c0)
const RUN_BONUS = 50; // число: +0x16b := 0x32 (Man_UpdateSpeed 0x80996f9)
const RUN_CELLS = 11; // число: «< 0xb» клеток до цели (Man_UpdateSpeed)

/** Man_GetTerrainSpeed 0x8099400 📖: скорость касты (+0x34); ягуар в отряде (есть командир) — min(скорость ягуара,
 *  скорость хозяина ягуаров·125/100); боец — ·ST/maxSt (maxSt = 0 → 0); в открытой провинции (`cell` ≠ null): поправка
 *  героя (vslot28, ≠ 0 → ·P/100), иначе лес ·SPEED_PERCENT_IN_FOREST/100, болото …SWAMP, пустыня …DESERT; у бойца
 *  скорость < 20 → 0. Все промежуточные — ushort. */
export function terrainSpeed(f: Fighter, cell: number | null, P: Params): number {
  const m = f.man;
  let v = CASTE_PROPS[m.casteField]?.speed ?? 0;
  if (m.caste === C_JAGUAR && !IS_LEADER_CASTE[C_JAGUAR] && f.leader) {
    const j = Math.trunc(((CASTE_PROPS[C_MOJAGUAR]?.speed ?? 0) * JAGUAR_FOLLOW_PCT) / PCT);
    v = Math.min(CASTE_PROPS[C_JAGUAR]?.speed ?? 0, j);
  }
  const fighter = isFighter(f);
  if (fighter) {
    if (m.max[ST] === 0) return 0;
    v = Math.trunc(((v & U16) * m.cur[ST]) / m.max[ST]);
  }
  if (cell !== null) {
    const h = heroTerrainPct(f, cell, P);
    if (h) v = Math.trunc(((v & U16) * h) / PCT);
    else if (cell === CELL_FOREST) v = Math.trunc(((v & U16) * P.SPEED_PERCENT_IN_FOREST) / PCT);
    else if (cell === CELL_SWAMP) v = Math.trunc(((v & U16) * P.SPEED_PERCENT_IN_SWAMP) / PCT);
    else if (cell === CELL_DESERT) v = Math.trunc(((v & U16) * P.SPEED_PERCENT_IN_DESERT) / PCT);
  }
  if ((v & U16) < MIN_SPEED && fighter) v = 0;
  return v & U16;
}

/** Man_UpdateSpeed 0x80995f0 📖: бег в атаку — mode 4 (AttackPerson), status 4, цель жива, ST ≥ maxSt·RUN_STAMINA_PERCENT/100
 *  и до цели < 11 клеток → runBonus 50, иначе 0; speed = terrainSpeed·(100 + runBonus)/100. (Отряд, идущий за командиром,
 *  равняется на медленного — кадр боя.) `target` — цель атаки и расстояние до неё (FUN_080add00) в клетках. */
export const MODE_ATTACK = 4, STATUS_RUN = 4; // число: mode AttackPerson, status «бег к цели»
export function updateSpeed(f: Fighter, cell: number | null, P: Params, target?: { f: Fighter; cells: number }): number {
  f.rt.runBonus = 0;
  if (f.rt.mode === MODE_ATTACK && f.rt.status === STATUS_RUN && target && isAlive(target.f.man)
    && f.man.cur[ST] >= Math.trunc((P.RUN_STAMINA_PERCENT * f.man.max[ST]) / PCT) && target.cells < RUN_CELLS) f.rt.runBonus = RUN_BONUS;
  f.rt.speed = Math.trunc((terrainSpeed(f, cell, P) * (f.rt.runBonus + PCT)) / PCT) & U16;
  return f.rt.speed;
}

// ------------------------------------------------------------------ обзор и дальность (combat.md §3, §7)

/** Man_UpdateVision 0x8093cd0 📖: v = min(visionBase, CAP_VISION 20); в открытой провинции у появившегося на карте (`onMap`)
 *  «в лесу» (+0xe8) — v·VRADIUS_PERCENT_IN_FOREST/100 (байт; 0 → 1). Пересчёт тумана — вид. */
export function updateVision(f: Fighter, openProvince: boolean, onMap: boolean, P: Params): number {
  let v = Math.min(f.man.visionBase, CAP_VISION);
  if (openProvince && onMap && f.rt.inForest) {
    v = Math.trunc((v * P.VRADIUS_PERCENT_IN_FOREST) / PCT) & BYTE;
    if (v === 0) v = 1;
  }
  f.rt.vision = v;
  return v;
}

/** Man_GetAttackRange 0x80a6d20 📖: при флаге охраны +0x176 — дальность стрелка (vslot12; у Turmoth +HERO12_RANGE_MOD) /
 *  жреца (Sun1/Moon1/Star1/Soul1_Range; жрец Природы 0; иезуит 27, вампиры 38, 39 — 1000; cMan_ChPriest — только при
 *  convertTimer = 0 ❓, здесь — да) / прочих 2; без флага — глобальная `lookRange` (0x85a5870, что пишет — ❓). Итог —
 *  min(·, 3·обзор) (байт). */
const MELEE_RANGE = 2; // число: дальность по умолчанию (mov $0x2,%ebx в 0x80a6d67)
const FAR = 1000; // число: 0x3e8 — касты 27, 38, 39
const VISION_TO_RANGE = 3; // число: «lea (%eax,%eax,2)» — 3·обзор
const C_NATURE_PRIEST = 23; // число: каста жреца Природы (дальность 0)
export function attackRange(f: Fighter, P: Params, lookRange = 0): number {
  const v3 = f.rt.vision * VISION_TO_RANGE;
  let r: number;
  if (!f.rt.guardFlag) r = lookRange;
  else {
    const c = combatOf(f.man.caste);
    if (c?.shooter) r = heroRange(f, c.range, P);
    else if (c?.caster) {
      const byCaste: Readonly<Record<number, number>> = { 0: P.Sun1_Range, 21: P.Moon1_Range, 22: P.Star1_Range, // число: касты жрецов
        [C_NATURE_PRIEST]: 0, 24: P.Soul1_Range, 27: FAR, 38: FAR, 39: FAR }; // число: касты
      r = byCaste[f.man.caste] ?? MELEE_RANGE;
    } else r = MELEE_RANGE;
  }
  return (r >>> 0) < v3 ? r & BYTE : v3 & BYTE;
}
