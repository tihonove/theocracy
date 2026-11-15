// Реестр настоящих реализаций швов ядра (ModuleRegistry): что можно выбрать строкой набора модулей
// (`economy=original` в адресе лаборатории и play.html). Чего нет в строке — заглушка ядра (resolveModules).
// Этап, заменивший заглушку, добавляет сюда свою строку.

import type { ModuleRegistry } from './core/index.ts';
import { originalEconomy, withPeople } from './economy/index.ts';
import { originalCombat } from './combat/index.ts';
import { originalRealm } from './realm/index.ts';
import { originalMagic } from './magic/index.ts';
import { originalAi } from './ai/index.ts';
import { withTactics } from './ai/tactics/index.ts';
import { toyAi } from './ai/toy.ts';

export const REGISTRY: ModuleRegistry = {
  economy: { original: originalEconomy, withPeople: () => originalEconomy({ runs: withPeople, impl: 'withPeople' }) }, // этап 7; withPeople — ведёт и провинции ИИ с людьми (этап 11, для ai=toy)
  combat: { original: originalCombat }, // этап 8
  realm: { original: originalRealm }, // этап 10
  magic: { original: () => originalMagic() }, // этап 9
  ai: { original: () => withTactics(originalAi()), toy: toyAi }, // этап 11 (toy — игрушечный ИИ, доказательство шва: src/ai/toy.ts); original — с боевым ИИ (этап 17, withTactics)
};

/** Набор модулей страницы игры (/play.html) по умолчанию: настоящие — что готово (экономика, этап 7; движение и бой,
 *  этап 8; мана и заклинания, этап 9; Realm, этап 10; ИИ державы, этап 11), остальное — заглушки. Адрес `?modules=…`
 *  заменяет его целиком (`?modules=economy=stub` — без экономики, боя и Realm). */
export const PLAY_MODULES = 'economy=original,combat=original,magic=original,realm=original,ai=original';
