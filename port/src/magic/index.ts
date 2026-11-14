// Модуль магии (этап 9): заменяет заглушку шва `magic` ядра (MagicModule, src/core/seams.ts).
// Реализация «original» — поведение оригинала:
//   • мана племени (mana.ts: Tribe_Add/Spend/Set/GetMana, кувшин, опыт за цену, мана за жертву);
//   • пирамиды (pyramid.ts): приток за проход провинций (шов provincesPass, до экономики), жертвоприношение, церемония;
//   • заклинания (spells.ts — таблица 33 и реестр классов SPELL_CLASSES; cast.ts — приказ, концентрация, Spell_Finish,
//     кадр действия); команды — commands.ts (cast, sacrifice, ceremony).
// Документы: stages/4-balance/out/balance/{mana,spells}.md; разбор кода — stages/9-magic/out/.

import type { MagicModule } from '../core/index.ts';
import { spellsFrame, type SpellClasses } from './cast.ts';
import { magicCommand } from './commands.ts';
import { pyramidsPass } from './pyramid.ts';
import { SPELL_CLASSES } from './spells.ts';

/** Магия оригинала. `classes` — реестр классов заклинаний (по умолчанию SPELL_CLASSES; подмена — для тестов). */
export function originalMagic(classes: SpellClasses = SPELL_CLASSES): MagicModule {
  return {
    impl: 'original',
    provinceFrame: (s, p, ctx) => spellsFrame(s, p, ctx, classes),
    provincesPass: (s, days, ctx) => pyramidsPass(s, days, ctx.params),
    command: (s, c, ctx) => magicCommand(s, c, ctx, classes),
  };
}

export * from './mana.ts';
export * from './men.ts';
export * from './pyramid.ts';
export * from './spells.ts';
export * from './cast.ts';
export * from './commands.ts';
