// Команды магии: cast (ядро) и кнопки пирамиды (свои, слияние CommandMap) — «Begin sacrifice» и «Ceremony»
// (cVOBldPyramid::Notify 0x80f1270: сообщение 0xe9 → Pyramid_StartSacrifice, 0xe8 → Pyramid_DoCeremony) 📖.

import { isCommand, type Command, type GameState, type SimContext } from '../core/index.ts';
import { castCommand, type SpellClasses } from './cast.ts';
import { canSacrifice, doCeremony, pyramidAt, startSacrifice } from './pyramid.ts';

declare module '../core/command.ts' {
  interface CommandMap {
    /** Кнопка пирамиды «Begin sacrifice» (sdb HTLE_GT_Bld_Kill): Pyramid_StartSacrifice 0x81b9e40. */
    sacrifice: { tribe: number; province: number; building: number };
    /** Кнопка пирамиды «Ceremony» (sdb HTLE_GT_Bld_CeremonyB): Pyramid_DoCeremony 0x81ba2f0. */
    ceremony: { tribe: number; province: number; building: number };
  }
  interface EventMap {
    /** Жертвоприношение началось: убито `victims`. */
    sacrificeStarted: { province: number; building: number; victims: number };
    /** Церемония: жрец `man` стал верховным в сфере `sphere`. */
    highPriest: { province: number; building: number; man: number; sphere: number };
  }
}

/** Команда магии (шов SimModule.command): true — своя (исполнена или отвергнута событием unhandled). */
export function magicCommand(s: GameState, c: Command, ctx: SimContext, classes: SpellClasses): boolean {
  if (isCommand(c, 'cast')) return castCommand(s, c, ctx, classes);
  if (!isCommand(c, 'sacrifice') && !isCommand(c, 'ceremony')) return false;
  const reject = (why: string) => { ctx.emit({ type: 'unhandled', command: c, reason: `магия: ${why}` }); return true; };
  const p = s.save.game.realm.provinces.items[c.province];
  const b = p ? pyramidAt(p, c.building) : null;
  if (!p || !b || b.tribe !== c.tribe) return reject('нет пирамиды');
  if (b.underConstruction) return reject('пирамида строится'); // панель пирамиды — у готового здания ❓
  if (isCommand(c, 'sacrifice')) {
    if (!canSacrifice(p, b)) return reject('некого принести в жертву'); // FUN_081b9d20 — доступность кнопки ❓
    ctx.emit({ type: 'sacrificeStarted', province: c.province, building: b.index, victims: startSacrifice(p, b) });
    return true;
  }
  const m = doCeremony(s, p, b, ctx.params);
  if (!m) return reject('церемония недоступна'); // Pyramid_DoCeremony без Pyramid_CanCeremony ничего не делает
  ctx.emit({ type: 'highPriest', province: c.province, building: b.index, man: m.index, sphere: m.sphere });
  return true;
}
