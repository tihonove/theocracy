// Модуль магии (этап 9): заменяет заглушку шва `magic` ядра (MagicModule, src/core/seams.ts).
// Реализация «original» — поведение оригинала:
//   • мана племени (mana.ts: Tribe_Add/Spend/Set/GetMana, кувшин, опыт за цену, мана за жертву);
//   • пирамиды (pyramid.ts): приток за проход провинций (шов provincesPass, до экономики), жертвоприношение, церемония;
//   • заклинания: таблица 33 и кнопки жрецов (spells.ts), объект cSpell и его помощники (base.ts, geometry.ts), жизнь объекта
//     для автомата жреца — шов SpellCaster (cast.ts; жрец — модуль боя, combat/cast.ts), классы — spells/*.ts (реестр
//     SPELL_CLASSES, памятка — README.md); команды — commands.ts (cast, sacrifice, ceremony).
// Документы: stages/4-balance/out/balance/{mana,spells}.md; разбор кода — stages/9-magic/out/.

import type { MagicModule } from '../core/index.ts';
import { leaveProvinceSpells, spellCaster, type SpellClasses } from './cast.ts';
import { magicCommand } from './commands.ts';
import { pyramidsPass } from './pyramid.ts';
import { SPELL_CLASSES } from './spells/index.ts';

/** Магия оригинала. `classes` — реестр классов заклинаний (по умолчанию SPELL_CLASSES; подмена — для тестов). Заклинания
 *  шагает шаг 11 кадра боя (ufoList), поэтому свой кадр провинции пуст. */
export function originalMagic(classes: SpellClasses = SPELL_CLASSES): MagicModule {
  return {
    impl: 'original',
    provinceFrame: () => {},
    provincesPass: (s, days, ctx) => pyramidsPass(s, days, ctx.params),
    command: (s, c, ctx) => magicCommand(s, c, ctx),
    caster: ctx => spellCaster(ctx, classes),
    provinceLeave: (s, p, ctx) => leaveProvinceSpells(s, p, ctx, classes),
  };
}

export * from './mana.ts';
export * from './men.ts';
export * from './pyramid.ts';
export * from './spells.ts';
export * from './geometry.ts';
export * from './base.ts';
export * from './cast.ts';
export * from './commands.ts';
export { SPELL_CLASSES } from './spells/index.ts';
