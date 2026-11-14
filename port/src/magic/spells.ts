// Таблица 33 заклинаний (cSpell_*) и реестр их классов — stages/4-balance/out/balance/spells.md «Таблица».
// Номер +0x3cc = сфера·6 + индекс + 1 (Sun 1…6, Moon 7…12, Stars 13…18, Nature 19…24, Soul 25…30), затем Vampire1 31,
// Vampire2 32, ChPriest 33 📖 (конструкторы cSpell_*: spellNo, сфера — третий аргумент cSpell::cSpell).
// Цена — `<Ключ><i>_MannaCost`, дальность приказа (vslot6 GetRange) — `<Ключ><i>_Range` (selap, [Spell_Cost_And_ConcTime]).
//
// Классы заклинаний — spells/*.ts, реестр SPELL_CLASSES — spells/index.ts (как добавить — README.md модуля).

import type { Man, ParamKey, Params } from '../core/index.ts';
import { SPHERE, SPHERES } from './mana.ts';
import { isPriest } from './men.ts';

/** Заклинаний в сфере: 4 у обычного жреца, 6 у верховного (SpellPanel_Build; spells.md) 📖. */
export const SPELLS_PER_SPHERE = 6; // число: cSpell +0x3cc = сфера·6 + индекс + 1
export const LOW_SPELLS = 4; // число: обычный жрец знает 1…4 своей сферы
export const SPELL_COUNT = 33; // число: 30 сфер + Vampire1, Vampire2, ChPriest
export const SPELL_VAMPIRE1 = 31, SPELL_VAMPIRE2 = 32, SPELL_CHPRIEST = 33; // число: spellNo 0x1f, 0x20, 0x21

/** Префикс ключей selap и имени класса по сфере (ключи Star*, класс cSpell_Stars*). */
const KEY = ['Sun', 'Moon', 'Star', 'Nature', 'Soul'] as const;
const CLS = ['Sun', 'Moon', 'Stars', 'Nature', 'Soul'] as const;

/** Имена english.sdb (sun1…soul6), порядок номеров 1…33; у ChPriest имени в sdb нет. */
const NAMES: readonly string[] = [
  'Sacred Fire', 'Arms of the Father', 'Daemon Ball', 'Cloud of the Dragon', 'Flash of Sun', 'Ring of Flame',
  'Anger of the Moon', 'Shield of the Sky', 'White Wind', 'Skin of Stone', 'Shroud of the Moon', 'Grey Death',
  'Charge of the Stars', 'Cloud of Sparks', 'Night Vortex', 'Dark Flower', 'Eyes of the Snake', 'Black Death',
  'Winged Eye', 'Ring of Love', 'Sprouting of Roots', 'White Collar', 'Help from Nature', 'Yellow Death',
  'Daemon of Blood', 'Protecting Veil', 'Charge of Souls', 'Spirit of Braveness', 'Mouth of the Void', 'Souls of Betrayal',
  'Daemon Touch', 'Advanced Daemon Touch', '(ChPriest)',
];

/** Цель приказа (spells.md «Ц»): enemy — враг, self — сам жрец, friend — свой (с отрядом), area — точка/область, icon —
 *  «нажать иконку», point — точка назначения. */
export type SpellTarget = 'enemy' | 'self' | 'friend' | 'area' | 'icon' | 'point';
const TARGETS: readonly SpellTarget[] = [
  'enemy', 'self', 'area', 'friend', 'area', 'area',
  'enemy', 'self', 'area', 'friend', 'friend', 'icon',
  'area', 'self', 'area', 'enemy', 'area', 'icon',
  'point', 'self', 'area', 'icon', 'friend', 'icon',
  'enemy', 'self', 'area', 'friend', 'point', 'icon',
  'enemy', 'enemy', 'enemy',
];

export interface SpellInfo {
  /** Номер 1…33 (+0x3cc). */
  no: number;
  /** Класс оригинала. */
  cls: string;
  name: string;
  /** Сфера +0x350: 0…4, 5 — нет (вампиры, иезуит). */
  sphere: number;
  /** Номер в сфере 1…6 (0 — вне сфер). */
  index: number;
  /** Цена в объекте заклинания (+0x3a0, конструктор). null — конструктор цену не пишет (0): Vampire1/2, ChPriest 📖 —
   *  `Vampire*_MannaCost` читает только панель (cVOSelectedMan 0x80d…, `panelCostKey`) ❓ spells.md считает иначе. */
  costKey: ParamKey | null;
  /** Цена на панели заклинаний (cVOSelectedMan: 32 ключа *_MannaCost). */
  panelCostKey: ParamKey | null;
  /** Дальность приказа vslot6; null — базовая cSpell::vslot6 0x8158d00 = 3·обзор − 3. */
  rangeKey: ParamKey | null;
  target: SpellTarget;
  /** Групповое (Sun4, Moon4, Moon5, Stars4, Soul4): действует на весь отряд цели (vslot11/12) 📖 spells.md. */
  group: boolean;
}

const GROUP: ReadonlySet<number> = new Set([4, 10, 11, 16, 28]); // число: номера Sun4, Moon4, Moon5, Stars4, Soul4

function build(): SpellInfo[] {
  const out: SpellInfo[] = [];
  for (let s = 0; s < SPHERES; s++)
    for (let i = 1; i <= SPELLS_PER_SPHERE; i++) {
      const no = s * SPELLS_PER_SPHERE + i;
      out.push({
        no, cls: `cSpell_${CLS[s]}${i}`, name: NAMES[no - 1], sphere: s, index: i,
        costKey: `${KEY[s]}${i}_MannaCost` as ParamKey, panelCostKey: `${KEY[s]}${i}_MannaCost` as ParamKey,
        rangeKey: `${KEY[s]}${i}_Range` as ParamKey, target: TARGETS[no - 1], group: GROUP.has(no),
      });
    }
  const extra = (no: number, cls: string, panel: ParamKey | null): SpellInfo =>
    ({ no, cls, name: NAMES[no - 1], sphere: SPHERE.none, index: 0, costKey: null, panelCostKey: panel, rangeKey: null, target: TARGETS[no - 1], group: false });
  out.push(extra(SPELL_VAMPIRE1, 'cSpell_Vampire1', 'Vampire1_MannaCost'), extra(SPELL_VAMPIRE2, 'cSpell_Vampire2', 'Vampire2_MannaCost'),
    extra(SPELL_CHPRIEST, 'cSpell_ChPriest', null));
  return out;
}

/** Все 33 по номеру: SPELLS[no − 1]. */
export const SPELLS: readonly SpellInfo[] = build();

export const spellInfo = (no: number): SpellInfo | null => (Number.isInteger(no) && no >= 1 && no <= SPELL_COUNT ? SPELLS[no - 1] : null);

/** Цена заклинания в объекте (+0x3a0) — она и списывается в Spell_Finish 📖 mana.md §4. */
export const spellCost = (sp: SpellInfo, P: Params): number => (sp.costKey ? P[sp.costKey] : 0);

/** Дальность приказа (vslot6 GetRange): `*_Range` или база 3·обзор − 3 (обзор заклинателя — поле cMan, какое ❓: берётся
 *  `vision` из аргумента). */
export const spellRange = (sp: SpellInfo, P: Params, casterVision: number): number =>
  sp.rangeKey ? P[sp.rangeKey] : casterVision * 3 - 3; // число: cSpell::vslot6 0x8158d00 (vision·3 − 3)

/** Касты вне сфер и их заклинание: Vampire → 31, BigVampire → 32, ChPriest → 33 (кто строит cSpell_* в cMan_*) 📖. */
const CASTE_SPELL: Readonly<Record<number, number>> = { 38: SPELL_VAMPIRE1, 39: SPELL_VAMPIRE2, 27: SPELL_CHPRIEST }; // число: касты Vampire, BigVampire, ChPriest

/** Знает ли человек заклинание: жрец сферы — кнопки 0…3 своей сферы, верховный (isHighPriest +0x210) — 0…5 📖 §2.1
 *  (SpellPanel_Build); по кнопке, не по номеру: у Природы Nature5 №23 на кнопке 3 — обычному жрецу ✅ e-nature5 (обычный
 *  жрец, кнопка 3 → №23), Nature4 №22 на кнопке 4 — только верховному ✅ e-nature4. Вампир, король вампиров, иезуит — своё
 *  одно 📖. */
export function knowsSpell(m: Man, sp: SpellInfo): boolean {
  if (sp.sphere === SPHERE.none) return CASTE_SPELL[m.caste] === sp.no;
  if (!isPriest(m) || m.sphere !== sp.sphere) return false;
  const b = buttonOf(m.caste, sp.no);
  return b >= 0 && b < (m.isHighPriest ? SPELLS_PER_SPHERE : LOW_SPELLS);
}

// ------------------------------------------------------------------ кнопки жреца (vslot29 «создать», vslot32 «тип цели»)

/** Тип цели кнопки (vslot32) 📖 mechanics.md §2.2: 1 — без цели (колдует сразу), 2 — враг, 3 — свой, 4 — точка. */
export const AIM = { none: 1, enemy: 2, friend: 3, point: 4 } as const; // число: коды vslot32
const AIMS: readonly number[] = [ // число: §2.2 — по номеру заклинания 1…33
  2, 1, 4, 3, 4, 4, // число: Sun1…6
  2, 1, 4, 3, 3, 1, // число: Moon1…6
  2, 1, 4, 2, 4, 1, // число: Stars1…6
  4, 1, 4, 1, 3, 1, // число: Nature1…6 (Nature4 — кнопка 5, Nature5 — кнопка 4)
  2, 1, 4, 3, 4, 1, // число: Soul1…6
  2, 2, 2, // число: Vampire1, Vampire2, ChPriest
];
/** Тип цели заклинания `no` (vslot32 кнопки, на которой оно стоит). */
export const aimOf = (no: number): number => AIMS[no - 1] ?? AIM.none;

/** vslot29 по касте: кнопка 0…5 → номер заклинания 📖 §2.2 (cMan_JudasPriest*::vslot29; у жреца Природы кнопки 4 и 5
 *  переставлены: 4 → Nature5 №23, 5 → Nature4 №22; вампиры и иезуит — своё на любой кнопке). */
const BUTTONS: Readonly<Record<number, readonly number[]>> = { // число: касты и номера заклинаний
  0: [1, 2, 3, 4, 5, 6], 21: [7, 8, 9, 10, 11, 12], 22: [13, 14, 15, 16, 17, 18], 23: [19, 20, 21, 23, 22, 24], 24: [25, 26, 27, 28, 29, 30], // число: касты → номера заклинаний §2.2
  38: [31], 39: [32], 27: [33], // число: касты → номера заклинаний §2.2
};
/** Заклинание кнопки `button` касты (vslot29); нет — 0. */
export function spellOfButton(caste: number, button: number): number {
  const b = BUTTONS[caste];
  if (!b) return 0;
  return b.length === 1 ? b[0] : b[button] ?? 0;
}
/** Кнопка заклинания `no` у касты (обратное vslot29); нет — −1. */
export function buttonOf(caste: number, no: number): number {
  const b = BUTTONS[caste];
  return b ? b.indexOf(no) : -1;
}
