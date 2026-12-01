// Реестр настоящих реализаций швов ядра (ModuleRegistry): что можно выбрать строкой набора модулей
// (`economy=original` в адресе лаборатории и play.html). Чего нет в строке — заглушка ядра (resolveModules).
// Этап, заменивший заглушку, добавляет сюда свою строку.

import type { ModuleRegistry } from './core/index.ts';
import {
  costOf, foodEaters, learnTimeOf, mapFlags, monthlyRate, originalEconomy, placeError, playerOnly, prodTimes, roomOf, specOf, storeFreeSpace,
  withPeople, type EconomyRuns,
} from './economy/index.ts';
import { C, R } from './economy/ids.ts';
import { originalCombat } from './combat/index.ts';
import { originalRealm } from './realm/index.ts';
import { originalMagic } from './magic/index.ts';
import { ANY_TRIBE, isMissionLocked, originalAi } from './ai/index.ts';
import { withTactics } from './ai/tactics/index.ts';
import { toyAi } from './ai/toy.ts';
import { economyRuns, ownAi, type Ai2Env, type BuildingRule, type Chain, type Rules } from './ai2/index.ts';
import { battleAiAllowed, missionAllows, originalMissions } from './missions/index.ts';
import { originalSound } from './sound/index.ts';

// ------------------------------------------------------------------ свой ИИ (этапы 43–46): что ему даёт сборка

/** Заперта ли провинция миссией (AIProvince_IsMissionLocked, F G6) — тот же предикат, что у оригинального ИИ. */
const missionLocked = (s: Parameters<typeof isMissionLocked>[0], province: number): boolean =>
  isMissionLocked(s, province, ANY_TRIBE, missionAllows);

/** Цепочка постройки для своего ИИ (ai2/rules.ts) — по таблице экономики (specOf): добывающие — по ресурсу, школы — по
 *  тому, чему учат (воины — казарма, шпион/торговец — дворец). */
function chainOf(type: number): Chain {
  const s = specOf(type);
  if (s.prod) return ({ [R.corn]: 'food', [R.meat]: 'food', [R.wood]: 'wood', [R.stone]: 'stone', [R.gold]: 'gold', [R.jade]: 'jade', [R.jewel]: 'jewel' } as Record<number, Chain>)[s.prod.resource] ?? 'other';
  if (s.kind === 'school') {
    const learns = Object.keys(s.learn ?? {}).map(Number);
    if (learns.includes(C.Swordsman)) return 'barrack';
    if (learns.includes(C.Spy) || learns.includes(C.Trader)) return 'palace';
    return 'school';
  }
  return ({ store: 'store', heal: 'heal', animal: 'animal', pyramid: 'pyramid', armoury: 'armoury' } as Record<string, Chain>)[s.kind] ?? 'other';
}

/** Знание правил для своего ИИ — из модуля экономики. */
export const AI2_RULES: Rules = {
  building(type, p): BuildingRule {
    const s = specOf(type), learns = Object.keys(s.learn ?? {}).map(Number);
    return {
      chain: chainOf(type), resource: s.prod?.resource ?? null, master: s.prod?.master ?? null, room: roomOf(type, p),
      cost: costOf(type, p), learns, learnDays: Object.fromEntries(learns.map(c => [c, learnTimeOf(type, c, p, 1)])), // сутки: daySeconds = 1
    };
  },
  eatPerDay: p => foodEaters(p).reduce((a, b) => a + b, 0), // FoodWindow_RecalcBalance: сытость 1 в сутки на едока
  storeFree: (p, params) => storeFreeSpace(p, params),
  // выработка по формуле панели (monthlyRate: без рабов — 0; ювелирка и шахты — без рецепта и запаса)
  rate(type, slaves, masters, params) {
    const t = prodTimes({ type } as Parameters<typeof prodTimes>[0], params);
    return t ? monthlyRate(t.tS, t.tM, slaves, masters) : 0;
  },
  // проверка места — cBuilding::vslot5 (placeError экономики, с полями карты у построек ИИ), как у команды build
  placer(s, province, terrain, params) {
    const p = s.save.game.realm.provinces.items[province];
    const flags = mapFlags(terrain, p);
    return (type, x, y, tribe) => placeError(s as Parameters<typeof placeError>[0], p, { type, x, y, tribe }, terrain, flags, params);
  },
};

export const AI2_ENV: Ai2Env = { locked: missionLocked, rules: AI2_RULES };

/** Экономика при ai=own (design.md §2.8): провинции игрока и племён своего ИИ, кроме запертых миссией. */
export const ownRuns: EconomyRuns = (st, p) => playerOnly(st, p) || economyRuns(st, st.save.game.realm.provinces.items.indexOf(p), missionLocked);

export const REGISTRY: ModuleRegistry = {
  economy: { original: originalEconomy, withPeople: () => originalEconomy({ runs: withPeople, impl: 'withPeople' }) }, // этап 7; withPeople — ведёт и провинции ИИ с людьми (этап 11, для ai=toy)
  combat: { original: originalCombat }, // этап 8
  realm: { original: originalRealm }, // этап 10
  magic: { original: () => originalMagic() }, // этап 9
  // этап 11 (toy — игрушечный ИИ, доказательство шва: src/ai/toy.ts); allows — «обработчик держит провинцию» (этап 12,
  // AIProvince_IsMissionLocked 0x8053b70: чистая функция над обработчиком в сохранении); original — с боевым ИИ (этап 17, withTactics)
  // own — свой ИИ (этап 43, src/ai2): племена 0…5 — он, племена 6, 7 — оригинальный ИИ державы делегатом; боевой ИИ — тот же
  // оригинальный (withTactics поверх составной)
  ai: {
    original: () => withTactics(originalAi(missionAllows), battleAiAllowed), toy: toyAi, // battleAiAllowed — vslot5 (боевой ИИ)
    own: () => withTactics(ownAi(originalAi(missionAllows), undefined, AI2_ENV), battleAiAllowed),
  },
  missions: { original: originalMissions }, // этап 12
  sound: { original: () => originalSound() }, // этап 21 (немой микшер; страница игры подставляет WebAudio — app/main.ts)
  // этап 44 (design.md §2.8): при ai=own экономика «original» ведёт и провинции своего ИИ (ownRuns); impl тот же —
  // набор описывается той же строкой, при ai=original экономика не меняется
  link(set, spec) {
    if (spec.ai === 'own' && spec.economy === 'original') set.economy = originalEconomy({ runs: ownRuns, impl: 'original' });
  },
};

/** Набор модулей страницы игры (/play.html) по умолчанию: настоящие — что готово (экономика, этап 7; движение и бой,
 *  этап 8; мана и заклинания, этап 9; Realm, этап 10; ИИ державы, этап 11; миссии, этап 12; звук, этап 21), остальное — заглушки. Адрес `?modules=…`
 *  заменяет его целиком (`?modules=economy=stub` — без экономики, боя и Realm). */
export const PLAY_MODULES = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
