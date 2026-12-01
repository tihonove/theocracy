// Свой ИИ (этапы 43–46) — вторая настоящая реализация шва `ai` ядра (AiModule, src/core/seams.ts), `ai=own`. Это НОВЫЙ
// модуль: формул оригинала у него нет; правила игры он не меняет — ходит теми же командами, что игрок (honesty.ts), людей
// берёт только настоящих. Проект — stages/43-ai2-design/out/design.md.
//
// Реализация составная (решено без человека, STAGE.md этапа 43, журнал):
//   - племена 0…5, кроме игрока (params.ts OWN_TRIBES), решает свой ИИ: think — слои province.ts (хозяйство, этап 44) и
//     realm.ts (держава, этап 45); шов «армии числом» (honesty.ts NUMBER_COMMANDS) и «числовые» вход/выход игрока
//     (AISpawnArmy/AIPlaceWorkers, AIMenToArmy) для них не исполняются — людей из числа свой ИИ не создаёт;
//   - племена 6 (испанцы) и 7 (нейтралы) — делегат: оригинальный ИИ державы, переданный сборкой (src/registry.ts) как
//     реализация того же шва `AiModule` (модуль `ai` отсюда не импортируется); его команды (aiEmpireStep и др.) исполняет он же;
//   - боевой ИИ провинции (provinceFrame, battleSetup, battleInit, refCount, сброс при выходе) — оригинальный (этап 17):
//     сборка надевает его поверх составной (withTactics), как и на оригинальный ИИ.
// Этап 43: свой ИИ пустой — think своих племён отдаёт []. Этап 44: в первые сутки (или при первом входе игрока в провинцию
// племени, если раньше) — разовая материализация армии-числа оригинала в людей (materialize.ts, design.md §2.3).

import { AI_TRIBES, type AiModule, type AiObservation, type Command, type GameState, type SimContext } from '../core/index.ts';
import { AI2_PARAMS, OWN_TRIBES } from './params.ts';
import { dishonest, NUMBER_COMMANDS } from './honesty.ts';
import { provinceLayer } from './province.ts';
import { realmLayer } from './realm.ts';
import { isMaterialized, materialize, neverLocked, type Locked } from './materialize.ts';
import { noRules, type Rules } from './rules.ts';

/** Что сборка даёт своему ИИ: какие провинции заперты миссией и знание правил игры (rules.ts). */
export interface Ai2Env { readonly locked: Locked; readonly rules: Rules }
export const EMPTY_ENV: Ai2Env = { locked: neverLocked, rules: noRules };

/** Решения своего ИИ за сутки для одного племени. */
export type OwnThink = (obs: AiObservation, ctx: SimContext, env: Ai2Env) => readonly Command[];

/** Племя ведёт свой ИИ: 0…5 и не игрок. */
export function isOwnTribe(s: Readonly<GameState>, tribe: number): boolean {
  return tribe >= 0 && tribe < OWN_TRIBES && tribe !== s.save.game.playerTribe;
}

/** Сутки своего ИИ: хозяйство провинций, затем держава. */
export function ownThink(obs: AiObservation, ctx: SimContext, env: Ai2Env = EMPTY_ENV): Command[] {
  return [...provinceLayer(obs, AI2_PARAMS, ctx, env), ...realmLayer(obs, AI2_PARAMS, ctx)];
}

const ownerOf = (s: GameState, province: number): number | undefined => s.save.game.realm.provinces.items[province]?.owner;

/** Составная реализация `ai=own`. `delegate` — ИИ державы для племён 6, 7 (оригинальный); `think` — свой (для тестов —
 *  подменяемый); `env` — из сборки: запертые миссией провинции (их свой ИИ не трогает, design.md §2.9) и знание правил. */
export function ownAi(delegate: AiModule, think: OwnThink = ownThink, env: Ai2Env = EMPTY_ENV): AiModule {
  const { locked } = env;
  return {
    impl: 'own',
    think(obs, ctx) {
      if (!isOwnTribe(obs.state, obs.tribe)) return delegate.think(obs, ctx);
      // сутки материализации: только она (её отдаёт обёртка, не правила ai2 — исключение честности, design.md §2.10)
      if (!isMaterialized(obs.state, obs.tribe)) return [{ type: 'ai2Materialize', tribe: obs.tribe }];
      const out: Command[] = [];
      for (const c of think(obs, ctx, env)) {
        const why = dishonest(c, obs.tribe);
        if (why) ctx.emit({ type: 'unhandled', command: c, reason: why });
        else out.push(c);
      }
      return out;
    },
    command(s, c, ctx) {
      if (c.type === 'ai2Materialize') {
        if (!isOwnTribe(s, c.tribe)) return false;
        materialize(s, c.tribe, delegate, locked, ctx);
        return true;
      }
      if (NUMBER_COMMANDS.has(c.type) && isOwnTribe(s, (c as { tribe: number }).tribe)) {
        // шаг автомата своему племени никто не шлёт — если прислали, ядро покажет «не исполнено»; остальное (Realm: аннексия
        // — AISpawnArmy/AIPlaceWorkers, AddForce, ArmyToUnit) — исполнено «ничем»: у своего ИИ людей из числа нет
        return c.type !== 'aiEmpireStep';
      }
      return delegate.command?.(s, c, ctx) ?? false;
    },
    provinceEnter(s, province, ctx) {
      const owner = ownerOf(s, province);
      if (owner !== undefined && isOwnTribe(s, owner)) {
        // люди своего ИИ уже в провинции — AISpawnArmy не нужен; игрок вошёл раньше первых суток — сначала материализация
        materialize(s, owner, delegate, locked, ctx);
        return;
      }
      delegate.provinceEnter?.(s, province, ctx);
    },
    provinceLeave(s, province, ownerAtEnter, ctx) {
      // владелец, чей ИИ забирает людей, — как у оригинала (cProvince::vslot2): нынешний, если он ИИ, иначе — при входе
      const now = ownerOf(s, province);
      const owner = now !== undefined && now < AI_TRIBES && now !== s.save.game.playerTribe ? now : ownerAtEnter;
      if (isOwnTribe(s, owner)) return; // AIMenToArmy не нужен: люди своего ИИ остаются людьми
      delegate.provinceLeave?.(s, province, ownerAtEnter, ctx);
    },
  };
}

export { AI2_PARAMS, OWN_TRIBES, PCT, type Ai2Params, type BuildChain } from './params.ts';
export { foodNeed, foodPerDay, planLabour, PRIO, wantedCaste, WORKERS, type LabourPlan, type Planned } from './labour.ts';
export { chainNeeded, findPlace, foodYield, noStores, planBuild, planTrash, type Placer } from './build.ts';
export { isDue, lackingExtraction, provinceLayer, select, type LayerEnv } from './province.ts';
export { dishonest, NUMBER_COMMANDS, PLAYER_COMMANDS } from './honesty.ts';
export { isMaterialized, liveMen, materialize, neverLocked, ownProvinces, type Locked } from './materialize.ts';
export { observe, observeProvince, type BuildingObservation, type Observation, type ObserveOptions, type ProvinceObservation } from './observe.ts';
export { CHAINS, noRules, type BuildingRule, type Chain, type Rules } from './rules.ts';

/** Ведёт ли экономика провинцию `province` при ai=own (design.md §2.8): провинции игрока и племён своего ИИ, кроме запертых
 *  миссией. Сборка (src/registry.ts) ставит это в `runs` экономики. */
export function economyRuns(s: Readonly<GameState>, province: number, locked: Locked): boolean {
  const p = s.save.game.realm.provinces.items[province];
  if (!p) return false;
  if (p.owner === s.save.game.playerTribe) return true;
  return isOwnTribe(s, p.owner) && !locked(s, province);
}
