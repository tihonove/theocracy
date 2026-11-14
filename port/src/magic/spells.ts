// Таблица 33 заклинаний (cSpell_*) и реестр их классов — stages/4-balance/out/balance/spells.md «Таблица».
// Номер +0x3cc = сфера·6 + индекс + 1 (Sun 1…6, Moon 7…12, Stars 13…18, Nature 19…24, Soul 25…30), затем Vampire1 31,
// Vampire2 32, ChPriest 33 📖 (конструкторы cSpell_*: spellNo, сфера — третий аргумент cSpell::cSpell).
// Цена — `<Ключ><i>_MannaCost`, дальность приказа (vslot6 GetRange) — `<Ключ><i>_Range` (selap, [Spell_Cost_And_ConcTime]).
//
// ТОЧКА РАСШИРЕНИЯ: класс заклинания — SpellClass (фазы cSpell::Process: vslot8 кадр, vslot10 отмена, vslot11/12 групповые).
// Следующий кусок дописывает классы в SPELL_CLASSES (номер → класс); команда cast без класса отвечает «не реализовано».

import type { Man, ParamKey, Params, GameState, Province, SimContext } from '../core/index.ts';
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

/** Знает ли человек заклинание: жрец сферы — 1…4 своей сферы, верховный (isHighPriest +0x210) — 1…6 📖 spells.md;
 *  вампир, король вампиров, иезуит — своё одно 📖. */
export function knowsSpell(m: Man, sp: SpellInfo): boolean {
  if (sp.sphere === SPHERE.none) return CASTE_SPELL[m.caste] === sp.no;
  if (!isPriest(m) || m.sphere !== sp.sphere) return false;
  return sp.index <= (m.isHighPriest ? SPELLS_PER_SPHERE : LOW_SPELLS);
}

// ------------------------------------------------------------------ живое заклинание и реестр классов

/** Фазы cSpell +0x3c4 (cSpell::Process 0x8158260 → vslot8) 📖: 1 концентрация, 2/3 действие, 4 конец. */
export const PHASE = { conc: 1, act: 2, act2: 3, end: 4 } as const; // число: коды фазы cSpell +0x3c4

/** Заклинание в работе (объект cSpell; в .tsg не пишется — живое состояние провинции, Province.magic). */
export interface ActiveSpell {
  /** Номер 1…33. */
  no: number;
  sphere: number;
  tribe: number;
  /** Заклинатель (Man.index, +0x354), цель-человек (+0x357, 0 — нет), точка (+0x361/+0x365). */
  caster: number;
  target: number;
  x: number;
  y: number;
  /** Цена (+0x3a0), снимается в конце концентрации. */
  cost: number;
  /** Фаза (+0x3c4) и кадр фазы (+0x3d0). */
  phase: number;
  frame: number;
  /** Своё состояние класса (счётчики, точки, затронутые люди) — сериализуемое. */
  data: Record<string, number | number[]>;
}

/** Что видит класс заклинания за кадр. */
export interface SpellWorld {
  s: GameState;
  p: Province;
  province: number;
  ctx: SimContext;
}

/** Класс заклинания (cSpell_<Имя>): виртуальные методы, которые порт должен повторить. */
export interface SpellClass {
  /** Длина концентрации в кадрах (анимация `.sp0` жреца; в selap «ConcTime» нет) 📖 spells.md. */
  concFrames(sp: ActiveSpell, w: SpellWorld): number;
  /** Конец концентрации и ману списали — подготовить действие (фаза 2). Нет — ничего. */
  begin?(sp: ActiveSpell, w: SpellWorld): void;
  /** vslot8 — кадр действия (фазы 2/3); true — кончилось (фаза 4, объект удаляется). */
  tick(sp: ActiveSpell, w: SpellWorld): boolean;
  /** vslot10 — отмена (нет маны, жрец убит). Нет — ничего. */
  cancel?(sp: ActiveSpell, w: SpellWorld): void;
}

/** Реестр классов: номер 1…33 → класс. ЗАПОЛНЯЕТ кусок «33 заклинания»; пока пуст — cast отвечает «не реализовано». */
export const SPELL_CLASSES: Readonly<Partial<Record<number, SpellClass>>> = {};
