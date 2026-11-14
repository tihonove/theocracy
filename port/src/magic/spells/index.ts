// Реестр классов заклинаний: номер 1…33 (cSpell +0x3cc) → класс. Как добавить класс — ../README.md.
// Кусок Г1: Sun1…Sun6, Moon1…Moon6. Г2 — Stars, Nature; Г3 — Soul, Vampire1/2, ChPriest.

import type { SpellClass } from '../base.ts';
import { Sun1 } from './sun1.ts';
import { Sun2 } from './sun2.ts';
import { Sun3 } from './sun3.ts';
import { Sun4 } from './sun4.ts';
import { Sun5 } from './sun5.ts';
import { Sun6 } from './sun6.ts';
import { Moon1 } from './moon1.ts';
import { Moon2 } from './moon2.ts';
import { Moon3 } from './moon3.ts';
import { Moon4 } from './moon4.ts';
import { Moon5 } from './moon5.ts';
import { Moon6 } from './moon6.ts';
import { Stars1 } from './stars1.ts';
import { Stars2 } from './stars2.ts';
import { Stars3 } from './stars3.ts';
import { Stars4 } from './stars4.ts';
import { Stars5 } from './stars5.ts';
import { Stars6 } from './stars6.ts';
import { Vampire1, Vampire2 } from './vampire.ts';
import { ChPriest } from './chpriest.ts';

export const SPELL_CLASSES: Readonly<Partial<Record<number, SpellClass>>> = {
  1: Sun1, 2: Sun2, 3: Sun3, 4: Sun4, 5: Sun5, 6: Sun6, // число: номера cSpell +0x3cc
  7: Moon1, 8: Moon2, 9: Moon3, 10: Moon4, 11: Moon5, 12: Moon6, // число: номера cSpell +0x3cc
  13: Stars1, 14: Stars2, 15: Stars3, 16: Stars4, 17: Stars5, 18: Stars6, // число: номера cSpell +0x3cc
  31: Vampire1, 32: Vampire2, 33: ChPriest, // число: номера cSpell +0x3cc
};

export { Sun1, Sun2, Sun3, Sun4, Sun5, Sun6, Moon1, Moon2, Moon3, Moon4, Moon5, Moon6 };
export { Stars1, Stars2, Stars3, Stars4, Stars5, Stars6, Vampire1, Vampire2, ChPriest };
