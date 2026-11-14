// Реестр настоящих реализаций швов ядра (ModuleRegistry): что можно выбрать строкой набора модулей
// (`economy=original` в адресе лаборатории и play.html). Чего нет в строке — заглушка ядра (resolveModules).
// Этап, заменивший заглушку, добавляет сюда свою строку.

import type { ModuleRegistry } from './core/index.ts';
import { originalEconomy, withPeople } from './economy/index.ts';
import { originalRealm } from './realm/index.ts';
import { originalAi } from './ai/index.ts';
import { toyAi } from './ai/toy.ts';

export const REGISTRY: ModuleRegistry = {
  economy: { original: originalEconomy, withPeople: () => originalEconomy({ runs: withPeople, impl: 'withPeople' }) }, // этап 7; withPeople — ведёт и провинции ИИ с людьми (этап 11, для ai=toy)
  realm: { original: originalRealm }, // этап 10
  ai: { original: () => originalAi(), toy: toyAi }, // этап 11 (toy — игрушечный ИИ, доказательство шва: src/ai/toy.ts)
};

/** Набор модулей страницы игры (/play.html) по умолчанию: настоящие — что готово (экономика, этап 7; Realm, этап 10; ИИ, этап 11),
 *  остальное — заглушки. Адрес `?modules=…` заменяет его целиком (`?modules=economy=stub` — без экономики). */
export const PLAY_MODULES = 'economy=original,realm=original,ai=original';
