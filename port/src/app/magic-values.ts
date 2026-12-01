// Числа магии для панелей и таблиц лаборатории — адаптер «состояние → число» (слой app), как economy-values.ts этапа 15.
// Своих формул нет: всё — функции модуля магии (port/src/magic/), состояние только читается.
//   'bld.pyramid.ceremony' — кнопка Ceremony пирамиды (cVOBldPyramid::vslot6 0x80f0660): нет кнопки, если у племени игрока
//     уже есть верховный сферы пирамиды или пирамида не High; недоступна, если Pyramid_CanCeremony = 0 (canCeremony);
//   'bld.pyramid.sacrifice' — кнопка Sacrifice: есть, если FUN_081b9d20 (canSacrifice);
//   'man.spellNo' — нажатая кнопка панели заклинаний выделенного жреца (Man.spellNo +0x1b4 — в .tsg нет; держит приложение:
//     app/magic-orders.ts SpellSelection).
// Работает, только когда магия набора модулей настоящая (`magic=original`); на заглушке места пусты (поля todo панели).

import { menOf, type Building, type GameState, type ModuleSet, type Params, type Province } from '../core/index.ts';
import {
  canCeremony, canSacrifice, getMana, highPriestCandidate, jewelsMissing, manaPeriod, pyramidKind, sacrificePeriod, slavesNeededOf, SPELLS, SPELLS_PER_SPHERE, SPHERES,
} from '../magic/index.ts';
import { STUB_VALUES, type PanelCtx, type PanelValues } from '../view/panels/index.ts';
import type { SpellSelection } from './magic-orders.ts';
import { insideCountOf } from '../core/index.ts';

/** Магия набора модулей настоящая. */
export const magicReal = (m: Pick<ModuleSet, 'magic'> | null | undefined): boolean => !!m && m.magic.impl !== 'stub';

export const SPHERE_NAMES: readonly string[] = ['Sun', 'Moon', 'Stars', 'Nature', 'Soul'];

const provinceOf = (s: GameState, i: number): Province | undefined => s.save.game.realm.provinces.items[i];
const selectedMan = (c: PanelCtx, index: number) => provinceOf(c.state, c.province)?.men.flatMap(menOf).find(m => m.index === index);
const pyramidOf = (c: PanelCtx): { p: Province; b: Building } | null => {
  const p = provinceOf(c.state, c.province), b = p?.buildings.find(x => x.index === c.ui.selectedBuilding);
  return p && b && b.pyramid && pyramidKind(b.type) ? { p, b } : null;
};

/** Кнопка Ceremony: null — нет, 0 — недоступна, 1 — доступна (vslot6: hasHighPriest[сфера] игрока == 0 и vslot +0xbc). */
export function ceremonyButton(s: GameState, p: Province, b: Building, P: Params): number | null {
  const k = pyramidKind(b.type);
  const player = s.save.game.tribes[s.save.game.playerTribe];
  if (!k || !k.high || !player || (k.sphere < SPHERES && player.hasHighPriest[k.sphere])) return null;
  return canCeremony(s, p, b, P) ? 1 : 0;
}

/** Подсказка кнопки Ceremony (cVOBldPyramid::vslot6 0x80f0660; этап 16): можно — HTLE_GT_Bld_CeremonyB (цена); нельзя: нет
 *  внутри жреца касты пирамиды (vtable+0xd8 — educatedCaste) — _NoPriest; нет кандидата (Pyramid_FindHighPriestCandidate) —
 *  _NoXP; не хватает драгоценностей (vtable+0x110) — _NoJewel; иначе подсказка прежняя (null). Кнопки нет — null. */
export function ceremonyHelpKey(s: GameState, p: Province, b: Building, P: Params): string | null {
  if (ceremonyButton(s, p, b, P) === null) return null;
  if (canCeremony(s, p, b, P)) return 'HTLE_GT_Bld_CeremonyB';
  const caste = b.school?.educatedCaste;
  const inside = new Set(b.workers);
  const priests = p.men.flatMap(menOf).filter(m => inside.has(m.index) && m.caste === caste).length;
  if (!priests) return 'HTLE_GT_Bld_CeremonyB_NoPriest';
  if (!highPriestCandidate(p, b, P)) return 'HTLE_GT_Bld_CeremonyB_NoXP';
  if (jewelsMissing(s, p, P)) return 'HTLE_GT_Bld_CeremonyB_NoJewel';
  return null;
}

/** Заклинание кнопки i (0…5) панели жреца сферы s — SpellPanel_Build 0x80d14c0: локальная таблица 36 цен = *_MannaCost по порядку
 *  адресов 0x84c7b28… (Sun1…Soul6), но места 21 и 22 (Природа, кнопки 3 и 4) — Nature5 и Nature4 (local_d0 ← 0x84c7b80,
 *  local_cc ← 0x84c7b7c); имена этих кнопок — тоже natural5 / natural4 (вид, spellNameKey). Номер в сфере 1…6. */
const PANEL_SPELL_NO: readonly (readonly number[])[] = [[1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6], [1, 2, 3, 5, 4, 6], [1, 2, 3, 4, 5, 6]]; // число: SpellPanel_Build — порядок чтения *_MannaCost

/** Цена в подсказке кнопки заклинания (SpellPanel_Build 0x80d14c0, «%s - %d mana - %s»): selap `<Сфера><n>_MannaCost` (panelCostKey
 *  модуля магии) для заклинания кнопки; не жрец (сфера ≥ 5) или нет кнопки — null. stages/4-balance/out/balance/params.tsv
 *  (Spell_Cost_And_ConcTime, «080d14c0 SpellPanel_Build [r]»). */
export function spellPanelCost(sphere: number, i: number, P: Params): number | null {
  const n = PANEL_SPELL_NO[sphere]?.[i];
  const key = n === undefined ? null : SPELLS[sphere * SPELLS_PER_SPHERE + n - 1]?.panelCostKey;
  return key ? P[key] : null;
}

/** Источники мест магии; `spellNo` — выбранная кнопка жреца (нет — место пусто: панель берёт 0). */
export function magicPanelValues(params: Params, spellNo?: (man: number) => number | undefined): PanelValues {
  const v: PanelValues = {
    'bld.pyramid.ceremony': c => { const x = pyramidOf(c); return x ? ceremonyButton(c.state, x.p, x.b, c.params ?? params) : null; },
    'bld.pyramid.sacrifice': c => { const x = pyramidOf(c); return x && canSacrifice(x.p, x.b) ? 1 : null; },
    'bld.pyramid.ceremonyHelp': c => { const x = pyramidOf(c); return x ? ceremonyHelpKey(c.state, x.p, x.b, c.params ?? params) : null; },
  };
  // этап 31, кусок А: цены кнопок заклинаний выделенного одного жреца (подсказка «%s - %d mana - %s»)
  for (let i = 0; i < SPELLS_PER_SPHERE; i++)
    v[`man.spellCost.${i}` as 'man.spellCost.0'] = c => {
      const m = c.ui.selectedMen.length === 1 ? selectedMan(c, c.ui.selectedMen[0]!) : undefined;
      return m ? spellPanelCost(m.sphere, i, c.params ?? params) : null;
    };
  if (spellNo) v['man.spellNo'] = c => (c.ui.selectedMen.length === 1 ? spellNo(c.ui.selectedMen[0]!) ?? null : null);
  return v;
}

/** Числа панелей набора модулей: экономика (`econ`, app/economy-panels.ts) и поверх — магия, если она настоящая. */
export function withMagicValues(econ: PanelValues, m: Pick<ModuleSet, 'magic'> | null | undefined, params: Params, sel?: SpellSelection): PanelValues {
  if (!magicReal(m)) return econ;
  const mv = magicPanelValues(params, sel ? i => sel.get(i) : undefined);
  return econ === STUB_VALUES ? mv : { ...econ, ...mv };
}

// ---------------------------------------------------------------- таблицы лаборатории

/** Мана племени по сферам (Tribe_GetMana). */
export const manaRow = (s: GameState, tribe: number): number[] => {
  const t = s.save.game.tribes[tribe];
  return SPHERE_NAMES.map((_, i) => (t ? getMana(t, i) : 0));
};

export interface PyramidRow {
  index: number; type: string; sphere: string; high: boolean; ready: boolean;
  /** Секунд Realm на +1 ману (vslot67) и накоплено (manaClock +0x389). */
  manaPeriod: number; manaClock: number;
  /** Идёт жертва (+0x230), касты в очереди (каста: осталось × мана на голову), часы жертвы (+0x381) и период. */
  sacrificing: boolean; queue: string; sacrificeClock: number; sacrificePeriod: number;
  inside: number; slavesNeeded: number; canSacrifice: boolean;
  candidate: number | null; jewelsMissing: number; ceremony: number | null;
}

/** Пирамиды провинции. */
export function pyramidRows(s: GameState, prov: number, P: Params, typeName: (t: number) => string): PyramidRow[] {
  const p = provinceOf(s, prov);
  if (!p) return [];
  return p.buildings.filter(b => b.pyramid && pyramidKind(b.type)).map(b => {
    const k = pyramidKind(b.type)!, py = b.pyramid!;
    const queue = py.victimsLeft.map((n, c) => (n ? `${c}: ${n}×${py.manaPerVictim[c]}` : '')).filter(Boolean).join(', ');
    return {
      index: b.index, type: typeName(b.type), sphere: SPHERE_NAMES[k.sphere] ?? String(k.sphere), high: k.high, ready: !b.underConstruction && !b.unkB9,
      manaPeriod: manaPeriod(k, P), manaClock: py.tail[2] ?? 0, // число: tail[2] — manaClock +0x389 (pyramid.ts)
      sacrificing: !!py.unk230, queue, sacrificeClock: py.tail[0] ?? 0, sacrificePeriod: sacrificePeriod(P), // число: tail[0] — sacrificeClock +0x381
      inside: insideCountOf(b), slavesNeeded: slavesNeededOf(b), canSacrifice: canSacrifice(p, b),
      candidate: highPriestCandidate(p, b, P)?.index ?? null, jewelsMissing: jewelsMissing(s, p, P), ceremony: ceremonyButton(s, p, b, P),
    };
  });
}
