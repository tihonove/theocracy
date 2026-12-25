// Магические предметы 1…50 (cMagicItem и cMI_*, фабрика MagicItem_Create 0x820d1f0): 5 крючков —
// Equip (vslot1), Unequip (vslot2), Tick (vslot3, каждый кадр из cMan::Process), ModifyDamageDealt (vslot4, свой удар),
// ModifyDamageTaken (vslot5, удар по владельцу). Вид удара: 0 ближний, 1 снаряд, 2 заклинание.
// Источник — stages/4-balance/out/balance/heroes-items.md §2 и псевдокод cMI_<класс>.c; где код расходится с таблицей
// документа — по коду (помечено «документ: …»). 📖 по коду, ✅ I1/BI1 (verified.md).

import { extDiv, extFromDouble, extFromInt, extMul, extToInt32, rndScaled, type MagicItem, type Params } from '../core/index.ts';
import {
  addBonus, addHp, addVisionBonus, isEnemyTribe, setFear, setMagicRes, setPoison, stun, ATT, DEF, HP,
  type CombatEnv, type Fighter, type ItemRuntime,
} from './fighter.ts';
import { C_JAGUAR, C_MOONPRIEST, C_NATUREPRIEST, C_STARPRIEST, type SpellRef } from './heroes.ts';

export const HIT_MELEE = 0, HIT_MISSILE = 1, HIT_SPELL = 2; // число: вид удара (Man_Take*Hit: 0, 1, 2)
export type HitKind = 0 | 1 | 2; // число: id предмета (вид удара)

/** Что предметам нужно от карты (кадр боя): соседняя клетка перед владельцем (смещения DAT_085c1060 по dir и чётности
 *  строки), люди в радиусе (cLookAroundInterface FUN_08065e10; порядок обхода — как в оригинале ❓), направление от
 *  владельца к человеку (FUN_0820dc00), остановка (Man_CmdStop). */
export interface ItemWorld {
  inFront(f: Fighter): Fighter | null;
  around(f: Fighter, radius: number): Fighter[];
  dirTo(from: Fighter, to: Fighter): number;
  stop?(f: Fighter): void;
  /** Молния cLightningUFO в клетке людей (x, y) — в хвост ufoList провинции (prov.vslot +0x9c; lightning.ts, этап 23). */
  lightning?(x: number, y: number): void;
}

export interface ItemHooks {
  equip?(o: Fighter, env: CombatEnv): void;
  unequip?(o: Fighter, env: CombatEnv): void;
  tick?(o: Fighter, st: ItemRuntime, env: CombatEnv, w: ItemWorld): void;
  dealt?(o: Fighter, target: Fighter, kind: HitKind, d: number, env: CombatEnv, w: ItemWorld | undefined, spell?: SpellRef): number;
  taken?(o: Fighter, attacker: Fighter | null, kind: HitKind, d: number, env: CombatEnv, st: ItemRuntime, spell?: SpellRef): number;
}

type K = keyof Params;
const PCT = 100; // число: проценты
const HUNDRED = extFromDouble(100.0); // число: double 100.0 (.rodata, «(double)X / 100.0» в cMI_Heavens_Blade, cMI_Shield_of_Fire)
/** (int)(d · (X / 100.0)) на x87 с отсечением (fldcw RC=11) — cMI_Heavens_Blade 0x81fee30, cMI_Shield_of_Fire 📖. */
const pctX87 = (d: number, x: number): number => extToInt32(extMul(extFromInt(d), extDiv(extFromInt(x), HUNDRED)));

/** Прибавки к характеристикам при надевании/снятии (Man_AddBonus*, Man_AddVisionBonus). */
function stats(...b: [number, K][]): ItemHooks {
  return {
    equip: (o, env) => { for (const [s, k] of b) addBonus(o, s, env.params[k], env); },
    unequip: (o, env) => { for (const [s, k] of b) addBonus(o, s, -env.params[k], env); },
  };
}
const vision = (k: K): ItemHooks => ({
  equip: (o, env) => addVisionBonus(o, env.params[k]),
  unequip: (o, env) => addVisionBonus(o, -env.params[k]),
});
const zeroTaken = (kind: HitKind): ItemHooks => ({ taken: (_o, _a, k, d) => (k === kind ? 0 : d) });
const heal = (k: K): ItemHooks => ({ tick: (o, _s, env) => addHp(o, env.params[k], env) });

const MH_PERIOD = 10; // число: Mask of the Snake — раз в 10 кадров (cMI_Mask_of_Hypnosis::Tick 0x81fd400, литерал)
const MBH_PERIOD_CAP = 10; // число: Bone Horn — период min(MBH_TIME, 10) (cMI_Bone_Horn::Tick 0x81ff710, литерал)
const NIGHT_BLADE_MUL = 2; // число: cMI_Night_Blade::vslot4 0x81ff120 — урон ×2 (литерал)
const GOD_MUL = 10; // число: cMI_Mask_of_God::vslot4 0x81fd900 — урон ×10 (литерал)
const SPHERE_SUN = 0, SPHERE_STARS = 2, SPHERE_ALL = 5; // число: сферы (+0x350 заклинания; 5 — все в Man_SetMagicRes)
const ANTIMAGIC = 100; // число: cMI_Medalion_of_Antimagic: Man_SetMagicRes(100, 5) / (−100, 5) — литералы
const U16 = 0xffff; // число: short-таймер оглушения

const rndTime = (env: CombatEnv, min: number, max: number): number => rndScaled(env.rng, max - min + 1, min);

/** Таблица предметов по id 1…50 (MagicItem_Create 0x820d1f0; имена — english.sdb MI_<код>). */
export const ITEMS: Readonly<Record<number, ItemHooks>> = {
  1: {}, // число: id предмета; ML Mask of the Brave (cMI_Mask_of_Loyality): эффекта нет
  /** MH Mask of the Snake 0x81fd400: счётчик++; Rnd время (если < 10 — второй Rnd и сравнение с ним), иначе ждать 10
   *  кадров; затем всем в радиусе MH_RANGE, кроме племени ИГРОКА (не владельца — так в коде 📖), stunTimer := MH_TIME_MIN…MAX
   *  (свой Rnd каждому, без остановки; MaskOfSnake_Hypnotize 0x820dd10); счётчик 0. */
  2: { // число: id предмета
    tick(o, st, env, w) {
      const P = env.params;
      st.counter = (st.counter + 1) & 0xff; // число: байт +0xc
      const t = rndTime(env, P.MH_TIME_MIN, P.MH_TIME_MAX);
      if (t < MH_PERIOD) { if (st.counter < rndTime(env, P.MH_TIME_MIN, P.MH_TIME_MAX)) return; }
      else if (st.counter < MH_PERIOD) return;
      for (const x of w.around(o, P.MH_RANGE))
        if (x.man.tribe !== env.playerTribe) x.rt.stunTimer = rndTime(env, P.MH_TIME_MIN, P.MH_TIME_MAX) & U16;
      st.counter = 0;
    },
  },
  /** MD Mask of Death 0x81fd5d0…: каждый кадр врагу в клетке перед владельцем −MD_HP 📖. */
  3: { // число: id предмета
    tick(o, _st, env, w) {
      const t = w.inFront(o);
      if (t && isEnemyTribe(o.man.tribe, t.man.tribe, env)) addHp(t, -env.params.MD_HP, env);
    },
  },
  4: vision('ME_VRAD'), // число: id предмета; ME Mask of Eagle
  5: stats([DEF, 'MDL_DEF']), // число: id предмета; MDL Desert Lion Mask ✅ I1, BI1
  6: zeroTaken(HIT_MELEE), // число: id предмета; MP Mask of Protection: ближний по владельцу = 0
  /** MG Mask of GOD: свой урон ×10, урон по владельцу (любой) 0 ❓ отладочный. */
  7: { dealt: (_o, _t, _k, d) => Math.imul(d, GOD_MUL), taken: () => 0 }, // число: id предмета
  /** SPT Moon Shield 0x81fd960: ближний удар — флаг ^= 1; пропускает урон при флаге 1 (первый удар проходит, второй — 0;
   *  начальный флаг 0 ❓). */
  8: { // число: id предмета
    taken(_o, _a, kind, d, _env, st) {
      if (kind !== HIT_MELEE) return d;
      st.toggle ^= 1;
      return st.toggle ? d : 0;
    },
  },
  9: stats([HP, 'SI_HP']), // число: id предмета; SI Immortal Shield
  10: zeroTaken(HIT_MISSILE), // число: id предмета; SFW Shield of Four Winds: снаряды = 0
  /** SFI Shield of Reflection 0x81fdae0: ближний удар — атакующий теряет (int)(d·SF_HP_PERCENT/100.0); урон не меняется. */
  11: { // число: id предмета
    taken(_o, a, kind, d, env) {
      if (kind === HIT_MELEE && a) addHp(a, -pctX87(d, env.params.SF_HP_PERCENT), env);
      return d;
    },
  },
  /** SLS Shield of Lonely Star: DEF +SLS_DEF; заклинания Звёзд (сфера 2) по владельцу = 0 (документ: только DEF) 📖. */
  12: { ...stats([DEF, 'SLS_DEF']), taken: (_o, _a, k, d, _e, _s, spell) => (k === HIT_SPELL && spell?.sphere === SPHERE_STARS ? 0 : d) }, // число: id предмета
  /** SGH Ghost Shield: ATT +GS_ATT, DEF +GS_DEF (снятие — DEF, затем ATT) 📖. */
  13: { // число: id предмета
    equip: (o, env) => { addBonus(o, ATT, env.params.GS_ATT, env); addBonus(o, DEF, env.params.GS_DEF, env); },
    unequip: (o, env) => { addBonus(o, DEF, -env.params.GS_DEF, env); addBonus(o, ATT, -env.params.GS_ATT, env); },
  },
  14: stats([ATT, 'AF_ATT']), // число: id предмета; AF Axe of Flame
  15: stats([ATT, 'AN_ATT'], [HP, 'AN_HP']), // число: id предмета; AN Axe of Nature ✅ I1, BI1
  16: stats([ATT, 'AS_ATT'], [DEF, 'AS_DEF']), // число: id предмета; AS Shark Axe
  17: stats([ATT, 'AD_ATT'], [DEF, 'AD_DEF']), // число: id предмета; AD Ray Axe
  18: stats([ATT, 'AW_ATT']), // число: id предмета; AW Warrior's Axe
  19: stats([ATT, 'AHC_ATT'], [DEF, 'AHC_DEF']), // число: id предмета; AHC Headcutter's Axe
  /** ASM Stunning Mace 0x81fe610: при попадании (любом) цель оглушена на (int)(Rnd·(MAX−MIN+1) + MIN) (short) с остановкой. */
  20: { dealt: (_o, t, _k, d, env, w) => { stun(t, rndTime(env, env.params.ASM_TIME_MIN, env.params.ASM_TIME_MAX), w?.stop); return d; } }, // число: id предмета
  21: stats([ATT, 'DR_ATT']), // число: id предмета; RD Dragon Ring
  22: { ...stats([ATT, 'RR_ATT']), ...heal('RR_HP') }, // число: id предмета; RR Lizard Ring: ATT +RR_ATT, +RR_HP за кадр
  /** RF Salamander Ring 0x81fdef0: заклинания Солнца (сфера 0) по владельцу = 0. */
  23: { taken: (_o, _a, k, d, _e, _s, spell) => (k === HIT_SPELL && spell?.sphere === SPHERE_SUN ? 0 : d) }, // число: id предмета
  24: {}, 25: {}, // число: id предмета; RP1, RP2 Ring Piece 1, 2 — сюжетные
  26: stats([DEF, 'RT_DEF']), // число: id предмета; RPT Ring of Concordance (RT_DEF = 0 в selap)
  /** SL Spears of Lightning: ATT +SL_ATT; vslot4 0x81fe700 — при любом своём ударе (ближний, бросок — при вылете, заклинание)
   *  молния cLightningUFO в клетке цели (только вид: ни урона, ни ГСЧ — lightning.ts), урон возвращается как был 📖. */
  27: { ...stats([ATT, 'SL_ATT']), dealt: (_o, t, _k, d, _env, w) => { w?.lightning?.(t.man.x, t.man.y); return d; } }, // число: id предмета
  28: stats([ATT, 'SP_ATT']), // число: id предмета; SP Spears of Thunder
  29: { dealt: (_o, t, _k, d, env, w) => { stun(t, env.params.SM_TIME, w?.stop); return d; } }, // число: id предмета; SM Moonstone Spears 0x81fe8b0
  30: stats([ATT, 'SJK_ATT']), // число: id предмета; SJK Jaguar Killer
  31: stats([ATT, 'SF_ATT']), // число: id предмета; SF Flame Spears
  32: stats([ATT, 'SG_ATT'], [DEF, 'SG_DEF']), // число: id предмета; SG Grappling Spears
  /** BJ Jade Bow 0x81febd0: ATT +BJ_ATT; снаряд по ягуару ×BJ_JAGUAR_PERCENT, по жрецу Природы ×BJ_NATUREPRIEST_PERCENT
   *  (беззнаковое деление на 100). */
  33: { // число: id предмета
    ...stats([ATT, 'BJ_ATT']),
    dealt(_o, t, k, d, env) {
      if (k !== HIT_MISSILE) return d;
      const p = t.man.caste === C_JAGUAR ? env.params.BJ_JAGUAR_PERCENT : t.man.caste === C_NATUREPRIEST ? env.params.BJ_NATUREPRIEST_PERCENT : 0;
      return p ? Math.trunc((Math.imul(d, p) >>> 0) / PCT) | 0 : d;
    },
  },
  34: { dealt: (_o, t, _k, d, env) => { setPoison(t, env.params.BS_POISON); return d; } }, // число: id предмета; BS Snake Bow 0x81fec70: яд
  35: stats([ATT, 'BA_ATT']), // число: id предмета; BA Vulture Bow
  36: stats([ATT, 'SWM_ATT']), // число: id предмета; SWM Sword of Might
  /** SWHB Daemon Blade 0x81fee30: владелец +(int)(d·(SWHB_HIT_PERCENT/100.0)) HP (x87, отсечение). */
  37: { dealt: (o, _t, _k, d, env) => { addHp(o, pctX87(d, env.params.SWHB_HIT_PERCENT), env); return d; } }, // число: id предмета
  38: { dealt: (_o, t, _k, d, env) => { setPoison(t, env.params.SWAB_POISON); return d; } }, // число: id предмета; SWAB Axitars Blade 0x81feed0: яд
  39: stats([ATT, 'SWMB_ATT'], [DEF, 'SWMB_DEF']), // число: id предмета; SWMB Stark Blade
  40: vision('SWFB_VRAD'), // число: id предмета; SWFB Falcon Blade
  /** SWNB Night Blade: ATT +SWNB_ATT; по жрецам Луны и Звёзд (касты 21, 22) урон ×2 (0x81ff120; документ: только ATT) 📖. */
  41: { // число: id предмета
    ...stats([ATT, 'SWNB_ATT']),
    dealt: (_o, t, _k, d) => (t.man.caste === C_MOONPRIEST || t.man.caste === C_STARPRIEST ? Math.imul(d, NIGHT_BLADE_MUL) : d),
  },
  42: stats([ATT, 'SWDB_ATT'], [DEF, 'SWDB_DEF']), // число: id предмета; SWDB Blade of Death
  43: heal('ERL_HP'), // число: id предмета; ERL Earring of Life 0x81ff2b0: +ERL_HP за кадр
  44: zeroTaken(HIT_MELEE), // число: id предмета; ERB Earring of Balance 0x81ff330: ближний = 0
  /** ERS Earring of Shielding: надевание DEF, затем ATT; снятие ATT, затем DEF. */
  45: { // число: id предмета
    equip: (o, env) => { addBonus(o, DEF, env.params.ERS_DEF, env); addBonus(o, ATT, env.params.ERS_ATT, env); },
    unequip: (o, env) => { addBonus(o, ATT, -env.params.ERS_ATT, env); addBonus(o, DEF, -env.params.ERS_DEF, env); },
  },
  /** MEA Warp Medallion: сопротивление всем сферам := 100; при снятии := −100 (≡ 0 в уроне; родное теряется) 📖. */
  46: { // число: id предмета
    equip: (o, env) => setMagicRes(o, ANTIMAGIC, SPHERE_ALL, env),
    unequip: (o, env) => setMagicRes(o, -ANTIMAGIC, SPHERE_ALL, env),
  },
  47: stats([DEF, 'MSYP_DEF']), // число: id предмета; MSP Symbol of Power
  /** MSM Symbol of Magic 0x81ff5e0/0x81ff600: свои заклинания — урон 0; заклинания по владельцу — d >> 1. */
  48: { dealt: (_o, _t, k, d) => (k === HIT_SPELL ? 0 : d), taken: (_o, _a, k, d) => (k === HIT_SPELL ? d >> 1 : d) }, // число: id предмета
  49: stats([ATT, 'MPI_ATT']), // число: id предмета; MPI Polearm of Ice
  /** MBH Bone Horn 0x81ff710: счётчик++; раз в min(MBH_TIME, 10) кадров всем в радиусе MBH_RANGE, кто в направлении взгляда
   *  владельца (FUN_0820dc00 == dir) и не племени игрока — fearTimer := MBH_TIME, если 0 (BoneHorn_ScareEnemy 0x820dc90);
   *  счётчик 0. Смысл fearTimer — ❓. */
  50: { // число: id предмета
    tick(o, st, env, w) {
      const P = env.params;
      st.counter = (st.counter + 1) & 0xff; // число: байт +0xc
      if (st.counter < Math.min(P.MBH_TIME, MBH_PERIOD_CAP)) return;
      for (const x of w.around(o, P.MBH_RANGE))
        if (w.dirTo(o, x) === o.man.dir && x.man.tribe !== env.playerTribe) setFear(x, P.MBH_TIME);
      st.counter = 0;
    },
  },
};

export const ITEM_COUNT = 50; // число: предметов (MagicItem_Create: id 1…50)
const hooks = (it: MagicItem): ItemHooks => ITEMS[it.type] ?? {};
/** Надет (cMagicItem +2 equipped; в сохранении — MagicItem.flag ✅ этап 101: надетый 1, ненадетый 0 — сохранения e101). */
export const equipped = (it: MagicItem): boolean => it.flag !== 0;

/** cMagicItem::vslot1 + vslot1 класса: владелец (+0 — номер человека, в сохранении MagicItem.handle), equipped := 1, прибавки 📖.
 *  Предмет должен быть в o.man.items. Владелец в сохранении ✅ этап 101 (e101: надетый лук — handle = номер лучника). */
export function equipItem(o: Fighter, it: MagicItem, env: CombatEnv): void {
  it.handle = o.man.index;
  it.flag = 1;
  hooks(it).equip?.(o, env);
}
/** vslot2 класса + cMagicItem::vslot2: снять прибавки, владелец := 0, equipped := 0 📖 ✅ этап 101 (e101: снятый и брошенный — handle 0). */
export function unequipItem(o: Fighter, it: MagicItem, env: CombatEnv): void {
  hooks(it).unequip?.(o, env);
  it.handle = 0;
  it.flag = 0;
}

/** Предметы человека за кадр (cMan::Process 0x80a12f0: Tick первого, затем второго, если их 2). cMagicItem::vslot3 —
 *  владелец есть и не призрак; крючки сами проверяют «жив» в сеттерах 📖. */
export function itemsTick(o: Fighter, env: CombatEnv, w: ItemWorld): void {
  o.man.items.forEach((it, i) => {
    if (o.man.doing === DOING_GHOST_ITEM) return;
    hooks(it).tick?.(o, o.rt.items[i] ??= { counter: 0, toggle: 0 }, env, w);
  });
}
const DOING_GHOST_ITEM = 10; // число: doing призрака (cMagicItem::vslot3 0x81fd260)

/** Поправки предметов атакующего (vslot4 надетых, по порядку) 📖. */
export function itemsDealt(att: Fighter, target: Fighter, kind: HitKind, d: number, env: CombatEnv, w?: ItemWorld, spell?: SpellRef): number {
  att.man.items.forEach(it => { if (equipped(it)) d = hooks(it).dealt?.(att, target, kind, d, env, w, spell) ?? d; });
  return d;
}
/** Поправки предметов жертвы (vslot5 надетых, по порядку) 📖. */
export function itemsTaken(victim: Fighter, attacker: Fighter | null, kind: HitKind, d: number, env: CombatEnv, spell?: SpellRef): number {
  victim.man.items.forEach((it, i) => {
    if (equipped(it)) d = hooks(it).taken?.(victim, attacker, kind, d, env, victim.rt.items[i] ??= { counter: 0, toggle: 0 }, spell) ?? d;
  });
  return d;
}
