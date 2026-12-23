// Люди, предметы и склад провинции для миссий (formulas.md §2.0): создание человека в клетке (prov vslot +0xe4), расстановка
// misiNNN.man (ManCfg_PlaceMen 0x82144c0, ManCfg_PlacementIntoArmy 0x8214950), герой (vslot +0x58 — cHero::SetHeroId,
// предметы FUN_080a8120), предмет на землю (prov vslot +0xd8 — cMitemObj), гибель (Man_Die 0x8098980, Man_Vaporize),
// драгоценности (Province_AddStock(…, 6, …)), «человек миссии» (Province_FindMissionMan 0x8211e10).
//
// Открытая провинция и есть модуль боя (SimContext.spellBody) — человек создаётся и гибнет через него (сетка людей, номера,
// живое состояние боя). Иначе (провинция закрыта, или бой — заглушка) — правкой списков сохранения конструктором ядра
// (createManObject: 2 Rnd на человека, как cMan::cMan). Клетка — поиск свободной у точки (freeCellNear ядра), если есть карта
// провинции (World.terrain); нет карты — сырая точка файла. Пометки: ✅ эталон / 📖 код / ❓ предположение.

import {
  addManToList, createManObject, dieOffMap, freeCellNear, manIndexAllocator, recalcStats, ringFreeCell, searchFreeFrom,
  type GameState, type Man, type ManList, type Params, type Province, type SimContext, type SpellBody,
} from '../core/index.ts';
import { alive } from './people.ts';
import { TRIBES } from './handler.ts';
import { manCfgOf, type ManCfgLine } from './mancfg.ts';

declare module '../core/command.ts' {
  interface EventMap {
    /** Предупреждение миссии (printf оригинала: «Failed to place man to (%d,%d)», «Failed to place hero», нет файла .man). */
    missionWarning: { mission: number; text: string };
  }
}

const HP = 0, ST = 1, ATT = 2, DEF = 3; // число: индексы характеристик
const DOING_GHOST = 10; // число: cMan +0x11c — призрак (Man_Vaporize)
const MAX_ITEMS = 2; // число: предметов у человека (FUN_080a8120: itemCount < 2)
const CASTE_MITEM = 5, ITEMS_TRIBE = 9; // число: cMitemObj — каста 5, племя 9
const JEWEL = 6; // число: ресурс 6 — драгоценности (Province_AddStock(prov, 6, …) → казна владельца, realm/province.ts)
const PCT = 100; // число: проценты (качество племени по умолчанию)
const RING_LIMIT = 0xf; // число: предел колец prov vslot +0x1c (литерал 0xf: ManCfg_PlaceMen, TwoRings::Start)

/** Типы магических предметов (cMI_<имя> ctor: +8) 📖 — readable/cMI_*.c. */
export const ITEM = {
  Mask_of_Death: 3, Mask_of_Protection: 6, Shield_of_Protection: 8, Shield_of_Fire: 11, Ghost_Shield: 13, // число: тип предмета (ctor +8)
  Axe_of_Flame: 14, Axe_of_Nature: 15, Head_Cutter_Axe: 19, Dragon_Ring: 21, Ring_of_Fire: 23, RingPiece1: 24, // число: тип предмета (ctor +8)
  RingPiece2: 25, RingTogether: 26, Spears_of_Piercing: 28, Jaguar_Killer: 30, Flame_Spears: 31, Snake_Bow: 34, // число: тип предмета (ctor +8)
  Heavens_Blade: 37, Axitars_Blade: 38, Falcon_Blade: 40, Earring_of_Life: 43, Earring_of_Shielding: 45, // число: тип предмета (ctor +8)
  Medalion_of_Antimagic: 46, Symbol_of_Power: 47, Symbol_of_Magic: 48, // число: тип предмета (ctor +8)
} as const;

/** Касты героев (cMan_Swordsman_Hero 33, cMan_Spearman_Hero 34, cMan_Archer_Hero 35) и прочие касты миссий 📖. */
export const CASTE = { jaguar: 2, scout: 31, swordHero: 33, spearHero: 34, archerHero: 35 } as const; // число: касты (CASTES)

/** Что нужно для правки людей провинции: состояние, контекст такта, номер миссии (для предупреждений). */
export interface BodyCtx { readonly s: GameState; readonly ctx: SimContext; readonly n: number }

export const provinceOf = (s: GameState, prov: number): Province => s.save.game.realm.provinces.items[prov];
/** Провинция открыта (реальный режим, prov vslot +0xe0). */
export const isOpen = (s: GameState, prov: number): boolean => s.screen.kind === 'province' && s.screen.province === prov;
/** Люди провинции через модуль боя — только для открытой провинции. */
export function bodyOf(b: BodyCtx, prov: number): SpellBody | null {
  return isOpen(b.s, prov) ? b.ctx.spellBody?.(b.s, prov) ?? null : null;
}

const warn = (b: BodyCtx, text: string): void => { b.ctx.emit({ type: 'missionWarning', mission: b.n, text }); };

/** Все люди списка: отряды (командир, его люди), одиночки. */
export function menIn(l: ManList | undefined): Man[] {
  if (!l) return [];
  const out: Man[] = [];
  for (const g of l.groups) out.push(g.leader, ...g.members);
  out.push(...l.singles);
  return out;
}
/** Человек провинции по номеру (cManREF); нет — null. */
export function manByIndex(p: Province, idx: number): Man | null {
  for (const l of p.men) for (const m of menIn(l)) if (m.index === idx) return m;
  return null;
}

/** Точка карты → клетка людей. Открытая провинция (реальный режим): prov vslot +0x1c(точка, 0xf) — cProvince::vslot5 0x81d0400
 *  (квадратные кольца, ядро `ringFreeCell`; ManCfg_PlaceMen 0x82144c0, герой — затем сразу vslot55); места нет — null
 *  («VOID_POS»). Закрытая — оригинал ставит на сырую точку и разводит людей при входе (FUN_081cd500); порт разводит сразу
 *  поиском FUN_08151160 (его расстановка при входе людей с местом не двигает) ❓. Нет карты — сама точка. */
function cellFor(b: BodyCtx, prov: number, x: number, y: number): { x: number; y: number } | null {
  const t = b.ctx.terrain?.(prov) ?? null;
  if (!t) return { x, y };
  return isOpen(b.s, prov) ? ringFreeCell(b.s.save, prov, t, x, y, RING_LIMIT) : freeCellNear(b.s.save, prov, t, x, y);
}
/** Клетка предмета: prov vslot +0x1c(точка, 0xf) (vslot5), затем prov vslot +0xd8 = cProvince::vslot52 0x81d0150 — в реальном
 *  режиме волна FUN_08151160 от найденной клетки (сама она в ответ не входит), иначе — она же (ядро `searchFreeFrom`) 📖;
 *  ✅ М8 (этап 28): половины кольца у эталона (141,200), (197,352) при точках файла (143,202), (199,354). */
function itemCellFor(b: BodyCtx, prov: number, x: number, y: number): { x: number; y: number } | null {
  const t = b.ctx.terrain?.(prov) ?? null;
  if (!t) return { x, y };
  const c = ringFreeCell(b.s.save, prov, t, x, y, RING_LIMIT);
  if (!c) return null;
  return isOpen(b.s, prov) ? searchFreeFrom(b.s.save, prov, t, c.x, c.y) : c;
}

const qualityOf = (s: GameState, tribe: number): readonly number[] => s.save.game.tribes[tribe]?.unkRect ?? [PCT, PCT, PCT, PCT];

/** prov vslot +0xe4 (CreateMan в клетке): новый человек касты `caste` племени `tribe` у точки (x, y); места нет — null.
 *  `raw` — клетка как есть, без поиска (вор М3: «сырые координаты клетки, без +0x1c»). */
export function createMan(b: BodyCtx, prov: number, caste: number, tribe: number, x: number, y: number, raw = false): Man | null {
  return createAt(b, prov, caste, tribe, x, y, raw ? { x, y } : cellFor(b, prov, x, y));
}
function createAt(b: BodyCtx, prov: number, caste: number, tribe: number, x: number, y: number, cell: { x: number; y: number } | null): Man | null {
  if (!cell) { warn(b, `Failed to place man to (${x},${y})`); return null; }
  const body = bodyOf(b, prov);
  if (body) {
    const m = body.createMan(cell.x, cell.y, caste, tribe);
    if (!m) warn(b, `Failed to place man to (${x},${y})`);
    return m;
  }
  const m = createManObject(caste, tribe, manIndexAllocator(b.s.save)(), qualityOf(b.s, tribe), b.ctx.params, b.ctx.rng);
  m.x = cell.x; m.y = cell.y;
  addManToList(provinceOf(b.s, prov).men[tribe], m);
  return m;
}

/** ManCfg_PlaceMen(misiNNN.man, prov, список): по строкам файла, по `count` человек каждой — createMan у точки строки.
 *  Возврат — поставленные (номера идут в список миссии). Нет файла — предупреждение, никого. */
export function placeManCfg(b: BodyCtx, prov: number, n = b.n): Man[] {
  const lines = manCfgOf(b.ctx.gameText, n);
  if (!lines) { warn(b, `no mission config misi${n}`); return []; }
  return placeLines(b, prov, lines);
}
export function placeLines(b: BodyCtx, prov: number, lines: readonly ManCfgLine[]): Man[] {
  const out: Man[] = [];
  for (const l of lines) for (let k = 0; k < l.count; k++) {
    const m = createMan(b, prov, l.caste, l.tribe, l.x, l.y);
    if (m) out.push(m);
  }
  return out;
}

/** ManCfg_PlacementIntoArmy 0x8214950: люди файла — без места (x/y не читаются), в список `into` (отряд Realm). */
export function manCfgIntoList(b: BodyCtx, into: ManList, n = b.n): number {
  const lines = manCfgOf(b.ctx.gameText, n);
  if (!lines) { warn(b, `no mission config misi${n}`); return 0; }
  const next = manIndexAllocator(b.s.save);
  let k = 0;
  for (const l of lines) for (let i = 0; i < l.count; i++) {
    const m = createManObject(l.caste, l.tribe, next(), qualityOf(b.s, l.tribe), b.ctx.params, b.ctx.rng);
    addManToList(into, m);
    k++;
  }
  return k;
}

// ------------------------------------------------------------------ герой и предметы

type HeroKey = keyof Params & `HERO${number}_${string}`;
const heroParam = (P: Params, id: number, what: string): number => P[`HERO${id}_${what}` as HeroKey];
/** Иммунитет героя к сфере (cHero::SetHeroId 0x80b23d0): 1, 8 Soul; 3 Moon; 5, 10, 14 Nature; 13 Stars; 18 Sun 📖. */
const HERO_IMMUNITY: Readonly<Record<number, number>> = { 1: 4, 3: 1, 5: 3, 8: 4, 10: 3, 13: 2, 14: 3, 18: 0 }; // число: номер героя → сфера
const HERO_OBSERVER = 12, HERO_ANTIMAGIC = 6; // число: Turmoth (обзор), Chimoki (сопротивление всем)
const FULL = 100; // число: иммунитет — сопротивление 100 %
const BYTE = 0xff; // число: обзор +0x86 — байт

/** man vslot +0x58 = cHero::SetHeroId 0x80b23d0 (повтор правила модуля боя src/combat/heroes.ts setHeroId — модули друг друга
 *  не видят): bonus := HERO<N>_MOD_*; иммунитет к сфере; №6 — сопротивление всем; №12 — обзор; пересчёт 📖. */
export function setHeroId(s: GameState, m: Man, id: number, P: Params): void {
  m.heroId = id;
  m.bonus[HP] = heroParam(P, id, 'MOD_HP'); m.bonus[ST] = heroParam(P, id, 'MOD_ST');
  m.bonus[ATT] = heroParam(P, id, 'MOD_ATT'); m.bonus[DEF] = heroParam(P, id, 'MOD_DEF');
  const imm = HERO_IMMUNITY[id];
  if (imm !== undefined) m.magicRes[imm] = FULL;
  if (id === HERO_ANTIMAGIC) m.magicRes = m.magicRes.map(() => P.HERO6_MAGICRESISTANCE);
  if (id === HERO_OBSERVER) m.visionBase = (m.visionBase + P.HERO12_VIS_MOD) & BYTE;
  recalcStats(m, qualityOf(s, m.tribe), P);
}

/** FUN_080a8120: мест нет (2 предмета) — не взят; иначе в конец и надеть (FUN_080a81f0: маска касты, прибавки cMI vslot1).
 *  Надевание — правило модуля боя (SpellBody.giveItem → combat/pickup.ts takeItem): у героя М2 эталона Axe of Nature надет —
 *  bonus HP/ATT = HERO10_MOD + AN_HP/AN_ATT ✅ (этап 41, b-m2). Без модуля боя (провинция закрыта/заглушка) — ненадетым ❓. */
export function giveItem(m: Man, type: number, body?: SpellBody | null): boolean {
  const it = { type, flag: 0, handle: 0 };
  if (body?.giveItem) return body.giveItem(m, it);
  if (m.items.length >= MAX_ITEMS) return false;
  m.items.push(it);
  return true;
}

/** Герой: каста героя племени игрока у точки карты, имя `manname_heroK` (SetHeroId K; 0 — не задаётся), предметы по порядку.
 *  Не встал — «Failed to place hero», предметов нет 📖. */
export function placeHero(b: BodyCtx, prov: number, caste: number, x: number, y: number, heroId: number, items: readonly number[]): Man | null {
  const m = createMan(b, prov, caste, b.s.save.game.playerTribe, x, y);
  if (!m) { warn(b, 'Failed to place hero'); return null; }
  if (heroId) setHeroId(b.s, m, heroId, b.ctx.params);
  const body = bodyOf(b, prov);
  for (const t of items) giveItem(m, t, body);
  return m;
}

/** prov vslot +0xd8: предмет на землю у точки карты — cMitemObj (каста 5, племя 9) с предметом ❓ (как выпадение
 *  cProvince::vslot52 → CreateManAt vslot55, combat/drop.ts). */
export function dropItem(b: BodyCtx, prov: number, x: number, y: number, type: number): Man | null {
  const o = createAt(b, prov, CASTE_MITEM, ITEMS_TRIBE, x, y, itemCellFor(b, prov, x, y));
  if (o) o.mitem = { unk: 0, item: { type, flag: 0, handle: 0 } };
  return o;
}

// ------------------------------------------------------------------ гибель, склад, поиск

/** Man_Die 0x8098980 (+ Man_Vaporize — тело сразу исчезает: призрак, doing 10). Открытая провинция — через модуль боя;
 *  иначе: HP 0, командир — его люди выходят в одиночки, человек — призрак (закрытая провинция: Man_Die зовёт Vaporize сам) 📖. */
export function killMan(b: BodyCtx, prov: number, m: Man, vaporize: boolean): void {
  if (!alive(m)) return;
  const body = bodyOf(b, prov);
  if (body) {
    body.die(m);
    if (vaporize) m.doing = DOING_GHOST;
    return;
  }
  const l = provinceOf(b.s, prov).men[m.tribe];
  const g = l?.groups.find(x => x.leader === m);
  if (g) { l.singles.push(...g.members); g.members = []; }
  dieOffMap(provinceOf(b.s, prov), m); // HP 0, призрак, с работы снят (FUN_080974d0; ✅ сцена dragon этапа 93: Quarry без работника)
}

/** Province_AddStock(prov, 6, n, 1): драгоценности — в казну владельца провинции (как addToStores Realm, r = 6) 📖. */
export function addJewels(s: GameState, prov: number, n: number): void {
  const t = s.save.game.tribes[provinceOf(s, prov).owner];
  if (t) t.jewel = (t.jewel + n) >>> 0;
}
export { JEWEL };

/** Province_FindMissionMan(prov, маска, −1, −1) 0x8211e10: первый живой человек с man+0x28 & маска по племенам 0…10: у
 *  отряда — сначала его люди, потом командир; затем одиночки 📖. */
export function findMissionMan(p: Province, mask: number): Man | null {
  for (let t = 0; t < Math.min(TRIBES, p.men.length); t++) {
    const l = p.men[t];
    for (const g of l.groups) for (const m of [...g.members, g.leader]) if (alive(m) && (m.unk28 & mask) !== 0) return m;
    for (const m of l.singles) if (alive(m) && (m.unk28 & mask) !== 0) return m;
  }
  return null;
}
