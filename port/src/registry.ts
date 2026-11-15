// Реестр настоящих реализаций швов ядра (ModuleRegistry): что можно выбрать строкой набора модулей
// (`economy=original` в адресе лаборатории и play.html). Чего нет в строке — заглушка ядра (resolveModules).
// Этап, заменивший заглушку, добавляет сюда свою строку.

import type { ModuleRegistry } from './core/index.ts';
import { originalEconomy } from './economy/index.ts';
import { originalCombat } from './combat/index.ts';
import { originalRealm } from './realm/index.ts';
import { originalMagic } from './magic/index.ts';

export const REGISTRY: ModuleRegistry = {
  economy: { original: originalEconomy }, // этап 7
  combat: { original: originalCombat }, // этап 8
  realm: { original: originalRealm }, // этап 10
  magic: { original: () => originalMagic() }, // этап 9
};

/** Набор модулей страницы игры (/play.html) по умолчанию: настоящие — что готово (экономика, этап 7; движение и бой,
 *  этап 8; мана и заклинания, этап 9; Realm, этап 10), остальное — заглушки. Адрес `?modules=…` заменяет его целиком (`?modules=economy=stub` —
 *  без экономики, боя и Realm). */
export const PLAY_MODULES = 'economy=original,combat=original,magic=original,realm=original';
