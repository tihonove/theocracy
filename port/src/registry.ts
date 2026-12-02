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
import { allDone, allowAutoBattle, allowSurrender, battleAiAllowed, keepsBattle, missionAllows, originalMissions } from './missions/index.ts';
import { originalSound } from './sound/index.ts';

export const REGISTRY: ModuleRegistry = {
  economy: { original: originalEconomy, withPeople: () => originalEconomy({ runs: withPeople, impl: 'withPeople' }) }, // этап 7; withPeople — ведёт и провинции ИИ с людьми (этап 11, для ai=toy)
  // этап 8; капитуляция спрашивает миссии провинции (слоты 13/14 — чистые функции над обработчиком в сохранении, этап 41);
  // флаг боя — слот 15 и FUN_0820f240 (этап 42)
  combat: { original: () => originalCombat({ autoBattle: allowAutoBattle, surrender: allowSurrender, keepsBattle, allDone }) },
  realm: { original: originalRealm }, // этап 10
  magic: { original: () => originalMagic() }, // этап 9
  // этап 11 (toy — игрушечный ИИ, доказательство шва: src/ai/toy.ts); allows — «обработчик держит провинцию» (этап 12,
  // AIProvince_IsMissionLocked 0x8053b70: чистая функция над обработчиком в сохранении); original — с боевым ИИ (этап 17, withTactics)
  ai: { original: () => withTactics(originalAi(missionAllows), battleAiAllowed), toy: toyAi }, // battleAiAllowed — vslot5 (боевой ИИ)
  missions: { original: originalMissions }, // этап 12
  sound: { original: () => originalSound() }, // этап 21 (немой микшер; страница игры подставляет WebAudio — app/main.ts)
};

/** Набор модулей страницы игры (/play.html) по умолчанию: настоящие — что готово (экономика, этап 7; движение и бой,
 *  этап 8; мана и заклинания, этап 9; Realm, этап 10; ИИ державы, этап 11; миссии, этап 12; звук, этап 21), остальное — заглушки. Адрес `?modules=…`
 *  заменяет его целиком (`?modules=economy=stub` — без экономики, боя и Realm). */
export const PLAY_MODULES = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
