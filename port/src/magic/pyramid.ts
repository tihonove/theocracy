// Пирамида (cPyramidBuilding, cPyramidBuilding.c): приток маны, жертвоприношение, церемония верховного жреца —
// stages/4-balance/out/balance/mana.md §2, §3, §5. Поля сохранения (core: Building.pyramid): unk230 = sacrificing (+0x230),
// victimsLeft[42] (+0x231), manaPerVictim[42] (+0x2d9), tail = [sacrificeClock +0x381, sacrificeCaste +0x385,
// manaClock +0x389] (cPyramidBuilding::vslot2 0x81bc5f0 — порядок записи; имена — stages/4-balance/out/names/fields.tsv).
// sacrificePeriod +0x38d в сохранение не пишется: конструкторы ставят SACRIFICE_MINUTES·60 — порт берёт его из параметров.
// Пометки: ✅ эталон, 📖 код, ❓ предположение.

import {
  BUILDING_TYPES, CASTE_COUNT, SECONDS_PER_DAY, SECONDS_PER_MINUTE,
  type Building, type GameState, type Man, type Params, type Province, type Tribe,
} from '../core/index.ts';
import { addMana, sacrificeMana, SPHERE, SPHERES } from './mana.ts';
import { dieInBuilding, isPriest, leaveBuilding, manByIndex } from './men.ts';

const T_CLOCK = 0, T_CASTE = 1, T_MANA = 2; // число: индексы Building.pyramid.tail (+0x381, +0x385, +0x389)
const C_SLAVE = 25; // число: каста раба (0x19 в Pyramid_StartSacrifice)
const NO_CASTE = CASTE_COUNT; // 0x2a — «нет касты» очереди жертв

/** Сфера пирамиды по классу (vslot49): a — Soul, b — Nature, c — Sun, d — Moon, e — Stars 📖 mana.md §2 (cBld_Pyram*::vslot49). */
const SPHERE_OF_LETTER: Readonly<Record<string, number>> = { a: SPHERE.soul, b: SPHERE.nature, c: SPHERE.sun, d: SPHERE.moon, e: SPHERE.stars };
const PYRAMID_NAME = /^Pyram(?:id)?([a-e])([12])$/i;

export interface PyramidKind { sphere: number; high: boolean }

/** Пирамида ли тип и какая: сфера (vslot49) и High (vslot45 = 1 только у cBld_Pyram?2; база cBuilding — 0) 📖. */
export function pyramidKind(type: number): PyramidKind | null {
  const m = PYRAMID_NAME.exec(BUILDING_TYPES[type] ?? '');
  if (!m) return null;
  return { sphere: SPHERE_OF_LETTER[m[1].toLowerCase()], high: m[2] === '2' };
}

/** Типы всех 10 пирамид (порядок BUILDING_TYPES). */
export const PYRAMID_TYPES: readonly number[] = BUILDING_TYPES.map((_, t) => t).filter(t => pyramidKind(t) !== null);

/** cBld_Pyram*::vslot67 GetManaPeriod: <SMALL|BIG>PYRAMID_DAYS_TO_ONE_MANA·86400 игровых секунд на +1 ману 📖 mana.md §2. */
export function manaPeriod(k: PyramidKind, P: Params): number {
  return (k.high ? P.BIGPYRAMID_DAYS_TO_ONE_MANA : P.SMALLPYRAMID_DAYS_TO_ONE_MANA) * SECONDS_PER_DAY;
}

/** Период выдачи жертвы sacrificePeriod +0x38d = SACRIFICE_MINUTES·60 (конструктор 0x81b9ab0, Pyramid_ResetSacrificePeriod 0x81bc780) 📖. */
export const sacrificePeriod = (P: Params): number => P.SACRIFICE_MINUTES * SECONDS_PER_MINUTE;

/** Поля пирамиды; у здания без них (не пирамида) — null. */
type Pyr = NonNullable<Building['pyramid']>;
const pyr = (b: Building): Pyr | null => b.pyramid ?? null;

/** Готова и не снесена (Building_Emulate 0x81b6590: +0xb8 == 0 и +0xb9 == 0 — только тогда vslot14) 📖. */
const working = (b: Building): boolean => !b.underConstruction && !b.unkB9;

/** cPyramidBuilding::Tick (vslot14) 0x81b9ba0 за `sec` игровых секунд 📖 mana.md §2, §3:
 *  manaClock += sec; n = manaClock / T; manaClock %= T; n > 0 — Tribe_AddMana(**племя игрока**, n, сфера);
 *  идёт жертва — sacrificeClock += sec; пока period < clock: clock −= period, +manaPerVictim[каста] маны, victimsLeft−−;
 *  кончилась каста — следующая непустая (нет — конец). Арифметика u32. */
export function pyramidTick(s: GameState, b: Building, sec: number, P: Params): void {
  const k = pyramidKind(b.type), py = pyr(b);
  if (!k || !py) return;
  const player = s.save.game.tribes[s.save.game.playerTribe];
  const T = manaPeriod(k, P);
  const clock = (py.tail[T_MANA] + sec) >>> 0;
  const n = Math.trunc(clock / T);
  py.tail[T_MANA] = clock % T;
  if (n !== 0 && player) addMana(player, n, k.sphere, P);
  if (!py.unk230) return;
  py.tail[T_CLOCK] = (py.tail[T_CLOCK] + sec) >>> 0;
  const period = sacrificePeriod(P);
  while (period < py.tail[T_CLOCK]) {
    py.tail[T_CLOCK] = (py.tail[T_CLOCK] - period) >>> 0;
    let c = py.tail[T_CASTE];
    if (c >= NO_CASTE) break; // ❓ у оригинала — чтение за массивом; при sacrificing очередь не пуста
    if (player) addMana(player, py.manaPerVictim[c], k.sphere, P);
    const left = py.victimsLeft[c];
    py.victimsLeft[c] = (left - 1) >>> 0;
    if (left === 1) {
      py.manaPerVictim[c] = 0;
      while (c < NO_CASTE && py.victimsLeft[c] === 0) c++;
      py.tail[T_CASTE] = c;
      if (c === NO_CASTE) break;
    }
  }
  py.unk230 = py.tail[T_CASTE] < NO_CASTE ? 1 : 0;
}

/** School_SlavesNeeded 0x81b9420 (с записью): без «вечного» обучения — count := min(count +0x228, AssignedMen[раб] +0xf0) и
 *  ответ count; у пирамид educateForever = 0 (конструкторы) 📖. */
function slavesNeeded(b: Building): number {
  const n = slavesNeededOf(b);
  if (b.school) b.school.educateCount = n;
  return n;
}

/** School_SlavesNeeded без записи — для показа (cVOBldPyramid::vslot2 0x80f1320 → cVOAdjustableNumber): min(count, рабов). */
export function slavesNeededOf(b: Building): number {
  return b.school ? Math.min(b.school.educateCount >>> 0, b.assignedMen[C_SLAVE]) : 0;
}

/** Кто следующий в жертву (цикл Pyramid_StartSacrifice 0x81b9e40 и FUN_081b9d20 «есть кого»): обход людей внутри по
 *  порядку, первые School_SlavesNeeded **рабов** подряд пропускаются (они учатся), первый же следующий — жертва.
 *  ВНИМАНИЕ (как в коде 📖): жертвой становится **любой** человек внутри, не только раб — например жрец, стоящий первым. */
function nextVictim(p: Province, b: Building): Man | null {
  let skipped = 0;
  for (const idx of b.workers) {
    const m = manByIndex(p, idx);
    if (!m) continue;
    if (skipped >= slavesNeeded(b) || m.casteField !== C_SLAVE) return m;
    skipped++;
  }
  return null;
}

/** FUN_081b9d20: есть ли кого принести в жертву (кнопка «Begin sacrifice» на панели cVOBldSacrifice ❓) 📖. */
export function canSacrifice(p: Province, b: Building): boolean {
  return !!pyr(b) && nextVictim(p, b) !== null;
}

/** Pyramid_StartSacrifice 0x81b9e40 (кнопка «Begin sacrifice», sdb HTLE_GT_Bld_Kill) 📖 mana.md §3:
 *  1) manaPerVictim[i] *= victimsLeft[i] (среднее → сумма); 2) пока есть жертва: victimsLeft[каста]++,
 *  manaPerVictim[каста] += sacrificeMana(человек), Man_Die; 3) manaPerVictim[i] /= victimsLeft[i] (среднее, целое);
 *  4) sacrificeCaste — первая непустая каста, sacrificing = есть очередь. sacrificeClock не сбрасывается. Возвращает число жертв. */
export function startSacrifice(p: Province, b: Building): number {
  const py = pyr(b);
  if (!py) return 0;
  for (let i = 0; i < CASTE_COUNT; i++) py.manaPerVictim[i] = Math.imul(py.manaPerVictim[i], py.victimsLeft[i]) >>> 0;
  let killed = 0;
  for (let m = nextVictim(p, b); m; m = nextVictim(p, b)) {
    const c = m.casteField;
    py.victimsLeft[c] = (py.victimsLeft[c] + 1) >>> 0;
    py.manaPerVictim[c] = (py.manaPerVictim[c] + sacrificeMana(m)) >>> 0;
    dieInBuilding(p, b, m);
    killed++;
  }
  for (let i = 0; i < CASTE_COUNT; i++) if (py.victimsLeft[i]) py.manaPerVictim[i] = Math.trunc(py.manaPerVictim[i] / py.victimsLeft[i]);
  let c = 0;
  while (c < NO_CASTE && py.victimsLeft[c] === 0) c++;
  py.tail[T_CASTE] = c;
  py.unk230 = c < NO_CASTE ? 1 : 0;
  return killed;
}

/** Драгоценности провинции для церемонии — FUN_081d45c0(province, 6, 1) = Tribe_GetJewels(владелец провинции) 📖. */
const jewelsOf = (s: GameState, p: Province): number => s.save.game.tribes[p.owner]?.jewel ?? 0;

/** cPyramidBuilding::JewelsMissing (vslot66) 0x81ba2c0: сколько драгоценностей не хватает до EGY_DB_FOPAP_ARA 📖 mana.md §5. */
export function jewelsMissing(s: GameState, p: Province, P: Params): number {
  const j = jewelsOf(s, p);
  return j < P.EGY_DB_FOPAP_ARA ? P.EGY_DB_FOPAP_ARA - j : 0;
}

/** Pyramid_FindHighPriestCandidate 0x81ba150: первый человек внутри — жрец (vslot42 = 6) сферы пирамиды с опытом
 *  ≥ HIGHPRIEST_MINXP 📖. */
export function highPriestCandidate(p: Province, b: Building, P: Params): Man | null {
  const k = pyramidKind(b.type);
  if (!k) return null;
  for (const idx of b.workers) {
    const m = manByIndex(p, idx);
    if (m && isPriest(m) && m.sphere === k.sphere && (m.xp >>> 0) >= P.HIGHPRIEST_MINXP) return m;
  }
  return null;
}

/** Pyramid_CanCeremony 0x81ba0d0: High-пирамида (vslot45), в её сфере у племени здания нет верховного (cTribe +0x51),
 *  драгоценностей ≥ EGY_DB_FOPAP_ARA, есть кандидат — он и возвращается 📖 mana.md §5. */
export function canCeremony(s: GameState, p: Province, b: Building, P: Params): Man | null {
  const k = pyramidKind(b.type);
  const t: Tribe | undefined = s.save.game.tribes[b.tribe];
  if (!k || !k.high || !t) return null;
  if (k.sphere < SPHERES && t.hasHighPriest[k.sphere]) return null;
  if (jewelsOf(s, p) < P.EGY_DB_FOPAP_ARA) return null;
  return highPriestCandidate(p, b, P);
}

/** Pyramid_DoCeremony 0x81ba2f0 (кнопка Ceremony, sdb HTLE_GT_Bld_CeremonyB) 📖 mana.md §5: можно — у владельца провинции
 *  −min(EGY_DB_FOPAP_ARA, казна) (FUN_081d4770(prov, 6, n, 1) → Tribe_SubJewels), жрец верховный (vslot34
 *  cMan_JudasPriest*: isHighPriest +0x210 := 1, poisonImmune +0xdf := 1), hasHighPriest[сфера] := 1, жрец выходит из
 *  здания (cProvince::vslot36 LeaveBuilding). Возвращает нового верховного или null.
 *  ❓ В записи эталона m-ceremony жрец после церемонии остался внутри (поле здания +0xe9 не сброшено): вероятно,
 *  GetLeavingPos 0x81b4360 не нашёл клетку у двери — не проверено; порт выводит жреца по коду. */
export function doCeremony(s: GameState, p: Province, b: Building, P: Params): Man | null {
  const m = canCeremony(s, p, b, P);
  if (!m) return null;
  const owner = s.save.game.tribes[p.owner];
  if (owner) owner.jewel = (owner.jewel - Math.min(P.EGY_DB_FOPAP_ARA, owner.jewel)) >>> 0;
  m.isHighPriest = 1;
  m.poisonImmune = 1;
  const k = pyramidKind(b.type)!;
  s.save.game.tribes[b.tribe].hasHighPriest[k.sphere] = 1;
  if (m.building) leaveBuilding(b, m);
  return m;
}

/** Мана пирамид за проход провинций после суток Realm (шов MagicModule.provincesPass; FUN_081faba0 → cProvince::Emulate
 *  vslot57 0x81db390 → Building_Emulate → vslot14) 📖 mana.md §2: только провинции **игрока** (у прочих Emulate не идёт);
 *  lastEmulateDay = 0 или сегодня — пропуск (как экономика); Δt = (сегодня − lastEmulateDay)·86400 — тот же, что у выработки
 *  (Province_Emulate считает его один раз и отдаёт всем зданиям), без ограничения сутками кадра: после прыжка даты (консоль
 *  `date`) первый проход даёт приток за весь прыжок ✅ эталон c6 этапа 13 (+180 маны Звёзд за 361 сутки; этап 20, Р-2).
 *  `days` (сутки кадра) не нужен. На заглушке экономики lastEmulateDay не двигается — Δt растёт каждые сутки (у оригинала
 *  заглушки нет). */
export function pyramidsPass(s: GameState, _days: number, P: Params): void {
  const g = s.save.game, day = g.realm.day;
  for (const p of g.realm.provinces.items) {
    if (p.owner !== g.playerTribe) continue;
    const last = p.lastEmulateDay;
    if (last === 0 || last === day) continue;
    const sec = (day - last) * SECONDS_PER_DAY;
    if (sec <= 0) continue;
    for (const b of p.buildings) if (b.pyramid && working(b)) pyramidTick(s, b, sec, P);
  }
}

/** Пирамида по хэндлу в провинции. */
export const pyramidAt = (p: Province, index: number): Building | null =>
  p.buildings.find(b => b.index === index && pyramidKind(b.type) !== null && !!b.pyramid) ?? null;
