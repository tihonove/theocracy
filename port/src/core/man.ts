// Пересчёт характеристик человека — общее для экономики (новый человек, обучение) и боя (опыт, прибавки, удары).
// Перенесено из src/economy/men.ts (этап 8, кусок Б): один Man_RecalcStats на порт.

import { CASTE_PROPS, IS_LEADER_CASTE, STAT_CAP, MAX_XP } from './castes.gen.ts';
import { manExtraOf, type Man, type ManList, type SaveData } from './save/index.ts';
import type { Params } from './params/index.ts';
import { rndScaled, type RngState } from './random.ts';

const STATS = 4; // число: HP, ST, ATT, DEF
const HP = 0, ST = 1, ATT = 2, DEF = 3; // число: индексы характеристик
const PCT = 100; // число: проценты
/** Проценты «без командира» (Man_RecalcStats 0x80937f0: FUN_080b7b90(100,100,100,100)). */
export const NO_LEAD_PCT: readonly number[] = [PCT, PCT, PCT, PCT];

/** Man_RecalcStats 0x80937f0 📖 ✅ (сверка этапа 7 со всеми пересчитанными людьми сохранений эталона):
 *  A = nov·q/100 + (vet − nov)·xp/MAX_XP; max = min(A·lp/100 + bonus, CAP); hp, st — доля от старых (old·new/oldMax,
 *  oldMax = 0 → new), обрезка [0, max]; att = maxAtt·(100 − k)·st/maxSt/100 + k·maxAtt/100 (k = ST_ATTACK_PERCENT, у def —
 *  ST_DEFENSE_PERCENT; maxSt = 0 → max), обрезка [0, max]. q — качество племени (cTribe+0x4c, в сохранении Tribe.unkRect;
 *  только в одиночной игре), lp — проценты командира (нет командира или каста-лидер — 100; выбирает вызывающий).
 *  Деления целые (как в коде). Смерть при hp ≤ 0 (Man_Die / заглушка касты 5) — дело вызывающего. */
export function recalcStats(m: Man, quality: readonly number[], params: Params, leadPct: readonly number[] = NO_LEAD_PCT): void {
  const props = CASTE_PROPS[m.casteField];
  if (!props) return;
  const old = { cur: m.cur.slice(), max: m.max.slice() };
  for (let i = 0; i < STATS; i++) {
    const a = Math.trunc((props.novice[i] * quality[i]) / PCT) + Math.trunc(((props.veteran[i] - props.novice[i]) * m.xp) / MAX_XP);
    m.max[i] = Math.min(Math.trunc((a * leadPct[i]) / PCT) + (m.bonus[i] | 0), STAT_CAP[i]);
  }
  for (const i of [HP, ST]) {
    const v = old.max[i] ? Math.trunc((m.max[i] * old.cur[i]) / old.max[i]) : m.max[i];
    m.cur[i] = Math.max(0, Math.min(v, m.max[i]));
  }
  const byStamina = (mx: number, k: number) => Math.max(0, Math.min(mx, m.max[ST] === 0 ? mx
    : Math.trunc(Math.trunc(((PCT - k) * mx * m.cur[ST]) / m.max[ST]) / PCT) + Math.trunc((mx * k) / PCT)));
  m.cur[ATT] = byStamina(m.max[ATT], params.ST_ATTACK_PERCENT);
  m.cur[DEF] = byStamina(m.max[DEF], params.ST_DEFENSE_PERCENT);
}

// ------------------------------------------------------------------ новый человек (общее для модулей; этап 12)
// Тот же конструктор, что newMan ИИ (src/ai/men.ts) и createMan экономики (src/economy/men.ts) — модули друг друга не
// видят, поэтому миссиям (этап 12) он дан ядром; совпадение с копией ИИ проверяет tests/missions-body.test.ts.

const POISON_IMMUNE: ReadonlySet<number> = new Set([3, 4, 13, 16, 31, 33, 34, 35, 38, 39, 40]); // число: касты (конструкторы: poisonImmune = 1)
const FIXED_DIR: ReadonlySet<number> = new Set([3, 4]); // число: касты Shadow, Stonewarrior — dir := 4
const FIXED_DIR_VALUE = 4; // число: dir := 4 (cMan_Shadow/cMan_Stonewarrior)
const DIRS = 8; // число: направлений, «8.0·Rnd» в cMan::cMan
const FOOD_MAX = 250; // число: FOOD_MAX — глобальная .data 0x84c862d (не selap; food.md)
export const HP_ALIVE_FLAG = 0x10000; // число: +0x1a0 бит «hp > 0» (0x8093c30)
const PATROL_BYTES = 18, UNK1FE_BYTES = 8, UNK1BE = 8, BYTE_FF = 0xff; // число: размеры полей сейва cMan
const RESOURCES_CARGO = 7; // число: 7 × u16 cargo (+0xb4)
const COMM1 = 10, SWORDSMAN = 26; // число: касты Comm1, Swordsman (cHero у Comm1 — каста подчинённых)
const MAGIC_SPHERES = 5; // число: magicRes — 5 сфер (+0x88)

/** FUN_081beb10(каста, племя): cMan::cMan 0x8093df0 (два Rnd: направление ⌊8·Rnd⌋, сытость ⌊Rnd·(FOOD_MAX − S + 1) + S⌋,
 *  S = FOOD_MAX − max(CORNSTRENGTH, MEATSTRENGTH)) + конструктор класса + Man_RecalcStats; без места (x = y = 0xffff), ни в
 *  какой список не входит 📖. `quality` — качество племени (Tribe.unkRect). */
export function createManObject(caste: number, tribe: number, index: number, quality: readonly number[], params: Params, rng: RngState): Man {
  const props = CASTE_PROPS[caste];
  if (!props) throw new Error(`CreateMan : Unknown caste ${caste}`);
  const P = params;
  const dir = rndScaled(rng, DIRS);
  const low = FOOD_MAX - Math.max(P.CORNSTRENGTH, P.MEATSTRENGTH);
  const food = rndScaled(rng, FOOD_MAX - low + 1, low);
  const extra = manExtraOf(caste);
  const leader = extra === 'leader' || extra === 'hero';
  const m: Man = {
    caste, voidPosReason: 0, unk100: 0, patrol: new Array<number>(PATROL_BYTES).fill(0), index,
    sphere: props.sphere, bonus: [0, 0, 0, 0], leadPct: leader ? [PCT, P.STAMINA_MUL_IN_FORMATION, P.ATTACK_MUL_IN_FORMATION,
      P.DEFENSE_MUL_IN_FORMATION] : [PCT, PCT, PCT, PCT],
    cur: [1, 1, 1, 1], max: [1, 1, 1, 1], xp: 0, food, visionBase: props.vision, unk87: 0,
    magicRes: new Array<number>(MAGIC_SPHERES).fill(props.resist), meleeRes: 0, missileRes: 0, tribe, unk1a0: 1 << tribe,
    casteField: caste, unkB1: 0, dir: FIXED_DIR.has(caste) ? FIXED_DIR_VALUE : dir, doing: 0,
    cargo: new Array<number>(RESOURCES_CARGO).fill(0), items: [], unkDa: 1, unkDc: 1, poisoned: 0,
    poisonImmune: POISON_IMMUNE.has(caste) ? 1 : 0, building: 0, x: VOID_POS, y: VOID_POS, unkF8: 0, unkFa: 0, unk1bc: 0, unk1bd: 0,
    unk1be: new Array<number>(UNK1BE).fill(0), unk28: 0, unk1fe: new Array<number>(UNK1FE_BYTES).fill(BYTE_FF), grids: null,
  };
  if (extra === 'worker' || extra === 'priest') m.workBuilding = 0; // жрецы — тоже cWorker (isWorkerCaste, этап 76) 📖
  if (extra === 'priest') m.isHighPriest = 0;
  if (leader) m.formationLeading = 1;
  if (extra === 'hero') m.heroId = caste === COMM1 ? SWORDSMAN : 0;
  if (extra === 'mitem') m.mitem = { unk: 0, item: null };
  recalcStats(m, quality, params);
  if (m.cur[HP] > 0) m.unk1a0 |= HP_ALIVE_FLAG;
  return m;
}
/** x = y = 0xffff — места нет (Man_SetPos(−1, −1)). */
export const VOID_POS = 0xffff; // число: cMan +0xeb/+0xed = −1 (short)

/** Номера людей (manByIndex): первый свободный с 1 (cMan::cMan 0x8093df0). Занятые — провинции, точки входа, отряды Realm, ИИ. */
export function manIndexAllocator(s: SaveData): () => number {
  const used = new Set<number>();
  const add = (l: ManList) => { for (const g of l.groups) { used.add(g.leader.index); for (const m of g.members) used.add(m.index); } for (const m of l.singles) used.add(m.index); };
  for (const p of s.game.realm.provinces.items) { p.men.forEach(add); for (const e of p.enterPositions) add(e.men); }
  for (const u of s.game.realm.realmUnits.items) add(u.men);
  for (const a of s.game.empireAI) if (a) add(a.men);
  let i = 1;
  return () => { while (used.has(i)) i++; used.add(i); return i; };
}

/** FUN_08147b60: в конец списка — лидерская каста в отряды, прочие в одиночки. */
export function addManToList(l: ManList, m: Man): void {
  if (IS_LEADER_CASTE[m.casteField]) l.groups.push({ leader: m, members: [] }); else l.singles.push(m);
}

const GRIDS = 4; // число: 4 сетки строя cFormationLeader
/** Обнулить клетки человека в сетках строя командира (FUN_0818fda0(сетка i, место +0x1be + 8i) := 0) — часть выхода из отряда
 *  FUN_080a7870 📖. Общее для боя, экономики, Realm и магии: человек, ушедший из отряда мимо него, оставался бы в окне строя
 *  (этап 105, замечание 71). */
export function clearPlaces(leader: Man, m: Man): void {
  const g = leader.grids;
  if (!g || !leader.formationLeading) return;
  for (let i = 0; i < GRIDS; i++) {
    const x = m.unk1be[2 * i], y = m.unk1be[2 * i + 1]; // число: место — пара (x, y) на сетку
    if (x >= 0 && y >= 0 && x < g.w && y < g.h) g.cells[i][x + y * g.w] = 0;
  }
}

const CASTE_LAMA = 28; // число: каста cMan_Lama (0x1c)
/** cMan_Lama::vslot3 0x82404c0 — его зовут Man_AddResource / Man_SubResource / Man_DropResource / Man_TakeResource после
 *  смены груза: картинка (+0xb1, shape — unkB1 сохранения) = 1, если у ламы есть груз (+0xb4, 7 ресурсов), иначе 0; у прочих
 *  каст vslot3 пустой (cMan::vslot3 0x80adce0) 📖, этап 48 (замечание 25). Длину анимации (FUN_0809bef0) не трогает ❓. */
export function cargoShape(m: Man): void {
  if (m.caste !== CASTE_LAMA) return;
  m.unkB1 = m.cargo.some(x => x !== 0) ? 1 : 0;
}
